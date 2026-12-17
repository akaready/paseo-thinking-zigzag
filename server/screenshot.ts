import { execFile } from "node:child_process";
import { readdir, readFile, mkdtemp, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { extname, isAbsolute, join, resolve } from "node:path";
import { promisify } from "node:util";
import type { RpcInput } from "@getpaseo/plugin";
import { MAX_SCREENSHOT_BYTES, readScreenshot } from "../shared/screenshot";

const run = promisify(execFile);

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

const MAX_CACHED = 200;
const thumbnails = new Map<string, { mime: string; base64: string }>();

/** A scaled copy, made by macOS's sips. Cached by file and version so each thumbnail scales once. */
async function thumbnail(file: string, maxEdge: number, modified: number, size: number) {
  const key = `${file}:${modified}:${size}:${maxEdge}`;
  const cached = thumbnails.get(key);
  if (cached) return cached;
  const dir = await mkdtemp(join(tmpdir(), "zigzag-shot-"));
  try {
    const out = join(dir, "thumb.png");
    await run("sips", ["-Z", String(maxEdge), file, "--out", out]);
    const shot = { mime: "image/png", base64: (await readFile(out)).toString("base64") };
    if (thumbnails.size >= MAX_CACHED) thumbnails.delete(thumbnails.keys().next().value!);
    thumbnails.set(key, shot);
    return shot;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const SKIP = new Set(["node_modules", ".git", ".next", "dist", "build", ".cache"]);
const MAX_DIRS = 1500;
const MAX_DEPTH = 5;

async function modifiedOf(file: string): Promise<number | null> {
  try {
    const info = await stat(file);
    return info.isFile() ? info.mtimeMs : null;
  } catch {
    return null;
  }
}

/**
 * Finds a relative path. A shell command often runs from a subfolder (`cd scratch && node shot.js
 * shots/a.png`), so the path the panel sees is relative to a folder it never learns. Try the agent's
 * directory first, then search the folders beneath it and take the newest match.
 */
async function locate(cwd: string, path: string): Promise<string> {
  const direct = resolve(cwd, path);
  if (await modifiedOf(direct) !== null) return direct;
  let best: { file: string; modified: number } | null = null;
  let seen = 0;
  let level = [cwd];
  for (let depth = 0; depth <= MAX_DEPTH && level.length && seen < MAX_DIRS; depth += 1) {
    const next: string[] = [];
    for (const dir of level) {
      if (seen++ >= MAX_DIRS) break;
      const file = join(dir, path);
      const modified = await modifiedOf(file);
      if (modified !== null && (!best || modified > best.modified)) best = { file, modified };
      const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
      for (const entry of entries) {
        if (entry.isDirectory() && !SKIP.has(entry.name)) next.push(join(dir, entry.name));
      }
    }
    level = next;
  }
  return best?.file ?? direct;
}

/** Reads an image a turn produced. Relative paths resolve against the agent's directory. */
export async function readScreenshotFile({ cwd, path, maxEdge }: RpcInput<typeof readScreenshot>) {
  const mime = MIME[extname(path).toLowerCase()];
  if (!mime) throw new Error("Not an image: " + path);
  const home = path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(1)) : path;
  const file = isAbsolute(home) ? home : await locate(cwd, home);
  const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return null;
    throw error;
  });
  // A path named in a command may never have been written, which is an answer, not a failure.
  if (!info) return { mime: "", base64: "", missing: true };
  if (!info.isFile()) throw new Error("Not a file: " + file);
  if (maxEdge && process.platform === "darwin") {
    try {
      return await thumbnail(file, maxEdge, info.mtimeMs, info.size);
    } catch {
      // Fall through to the full image when sips cannot read it.
    }
  }
  if (info.size > MAX_SCREENSHOT_BYTES) throw new Error("Larger than 8 MB: " + file);
  return { mime, base64: (await readFile(file)).toString("base64") };
}
