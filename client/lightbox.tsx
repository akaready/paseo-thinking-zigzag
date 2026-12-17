import { Icon } from "@getpaseo/plugin/client/react-native";
import { useRpc } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Image, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { readScreenshot } from "../shared/screenshot";
import { chatColumn, chatShots, createLayer, onKeys, onSpacePan, trapFocus, watchChat, type Shot } from "./web";

const ZOOM_STEP = 1.5;
const ZOOM_MAX = 6;

type Reader = (input: { cwd: string; path: string }) => Promise<{ mime: string; base64: string; missing?: boolean }>;

// Paseo gives a plugin no always-mounted place to draw, so the viewer is drawn by the timeline rows,
// which exist in any chat with agent work. Every row mounts a host, the first one draws, and the
// next takes over if it unmounts. The viewer itself goes into a layer of the page, over the chat.
interface Open {
  shots: Shot[];
  start: number;
  column: { left: number; width: number } | null;
  layer: { node: unknown; remove(): void };
  unwatch: () => void;
  id: number;
}
interface Snapshot {
  open: Open | null;
  host: symbol | undefined;
}
let open: Open | null = null;
const hosts: symbol[] = [];
const listeners = new Set<() => void>();
let snapshot: Snapshot = { open: null, host: undefined };
let opened = 0;
let portal: ((node: ReactNode, container: unknown) => ReactNode) | null = null;

function publish() {
  snapshot = { open, host: hosts[0] };
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Loads what the viewer needs to draw outside its row. Call once at start. Web only. */
export function prepareLightbox() {
  if (Platform.OS !== "web") return;
  import("react-dom").then(
    (mod) => {
      portal = mod.createPortal as unknown as typeof portal;
    },
    () => {},
  );
}

/** Closes the viewer, if one is open. */
export function closeLightbox() {
  if (!open) return;
  open.unwatch();
  open.layer.remove();
  open = null;
  publish();
}

/**
 * Opens the viewer on `shots[index]`; `anchor` is any element of the chat, which it covers. Returns
 * false when it cannot, so the caller leaves the click to Paseo.
 */
export function openLightbox(shots: Shot[], index: number, anchor: unknown): boolean {
  if (!shots[index] || open || !portal || !hosts.length) return false;
  const layer = createLayer();
  if (!layer) return false;
  open = { shots, start: index, column: chatColumn(anchor), layer, unwatch: watchChat(anchor, closeLightbox), id: (opened += 1) };
  publish();
  return true;
}

/** Opens the viewer from a screenshot a plugin row draws, which may be the only one the page has. */
export function openFileShot(anchor: unknown, path: string, cwd: string) {
  const shots = chatShots(anchor);
  const at = shots.findIndex((shot) => shot.key === "path:" + path);
  if (at >= 0) return void openLightbox(shots, at, anchor);
  void openLightbox([{ key: "path:" + path, label: "Show screenshot " + path, path, cwd }], 0, anchor);
}

/** Mounted by every timeline row; draws the viewer in the first one. */
export function LightboxHost() {
  const me = useRef(Symbol("host")).current;
  const read = useRpc(readScreenshot);
  useEffect(() => {
    hosts.push(me);
    publish();
    return () => {
      hosts.splice(hosts.indexOf(me), 1);
      publish();
    };
  }, []);
  const now = useSyncExternalStore(subscribe, () => snapshot);
  if (!now.open || now.host !== me || !portal) return null;
  const { shots, start, column, layer, id } = now.open;
  return portal(<Lightbox key={id} shots={shots} start={start} column={column} read={read} onClose={closeLightbox} />, layer.node);
}

function Lightbox({
  shots,
  start,
  column,
  read,
  onClose,
}: {
  shots: Shot[];
  start: number;
  column: { left: number; width: number } | null;
  read: Reader;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState(1);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const dialogRef = useRef<View>(null);
  const [panning, setPanning] = useState(false);
  const vertical = useRef<ScrollView>(null);
  const horizontal = useRef<ScrollView>(null);
  const offset = useRef({ x: 0, y: 0 });
  const shot = shots[index]!;
  const showShot = (to: number) => {
    if (!shots[to]) return;
    setZoom(1);
    setIndex(to);
  };
  const zoomBy = (factor: number) =>
    setZoom((now) => Math.min(ZOOM_MAX, Math.max(1, Math.round(now * factor * 100) / 100)));

  // Arrows step through the chat's screenshots, + and - zoom, 0 resets, Escape closes.
  useEffect(
    () =>
      onKeys((key) => {
        if (key === "Escape") return onClose();
        if (key === "+" || key === "=") return zoomBy(ZOOM_STEP);
        if (key === "-" || key === "_") return zoomBy(1 / ZOOM_STEP);
        if (key === "0") return setZoom(1);
        showShot(index + (key === "ArrowLeft" ? -1 : key === "ArrowRight" ? 1 : 0));
      }),
    [index],
  );
  // Hold Space and drag to move around a zoomed image.
  useEffect(
    () =>
      onSpacePan(setPanning, (dx, dy) => {
        offset.current = { x: Math.max(0, offset.current.x - dx), y: Math.max(0, offset.current.y - dy) };
        horizontal.current?.scrollTo({ x: offset.current.x, animated: false });
        vertical.current?.scrollTo({ y: offset.current.y, animated: false });
      }),
    [],
  );
  // Focus moves into the viewer when it opens and goes back to where it was when it closes.
  useEffect(() => {
    const returnTo = '[aria-label="' + shots[start]!.label.replace(/["\\]/g, "\\$&") + '"]';
    return trapFocus(dialogRef.current, returnTo);
  }, []);

  const arrow = (step: -1 | 1) => (
    <LightboxButton
      label={step < 0 ? "Previous screenshot" : "Next screenshot"}
      icon={step < 0 ? "ChevronLeft" : "ChevronRight"}
      disabled={!shots[index + step]}
      onPress={() => showShot(index + step)}
    />
  );
  const fit = { width: Math.max(0, stage.width), height: Math.max(0, stage.height) };
  return (
    <Pressable
      accessibilityLabel="Close screenshot"
      onPress={onClose}
      style={[styles.lightbox, column ? { left: column.left, right: undefined, width: column.width } : null]}
    >
      {/* Clicks on the image or its toolbar stay; only the backdrop around them closes. */}
      <Pressable
        ref={dialogRef}
        accessible={false}
        role="dialog"
        aria-modal
        aria-label="Screenshot viewer"
        onPress={(event) => event.stopPropagation?.()}
        style={[styles.stage, styles.noOutline]}
        {...({ tabIndex: -1 } as object)}
      >
        <View
          style={styles.view}
          onLayout={(event) => setStage({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
        >
          {fit.width && fit.height ? (
            <ScrollView
              ref={vertical}
              style={[fit, panning ? styles.grab : null]}
              contentContainerStyle={{ minHeight: fit.height, justifyContent: "center" }}
              scrollEventThrottle={16}
              onScroll={(event) => void (offset.current.y = event.nativeEvent.contentOffset.y)}
            >
              <ScrollView
                ref={horizontal}
                horizontal
                style={{ width: fit.width, flexGrow: 0, flexShrink: 0 }}
                contentContainerStyle={{ minWidth: fit.width, justifyContent: "center" }}
                scrollEventThrottle={16}
                onScroll={(event) => void (offset.current.x = event.nativeEvent.contentOffset.x)}
              >
                <LightboxImage shot={shot} read={read} stage={fit} zoom={zoom} />
              </ScrollView>
            </ScrollView>
          ) : null}
        </View>
        <View style={styles.bar} accessibilityRole="toolbar">
          {shots.length > 1 ? (
            <>
              {arrow(-1)}
              <Text style={styles.count}>{index + 1} / {shots.length}</Text>
              {arrow(1)}
              <View style={styles.divider} />
            </>
          ) : null}
          <LightboxButton label="Zoom out" icon="ZoomOut" disabled={zoom <= 1} onPress={() => zoomBy(1 / ZOOM_STEP)} />
          <Text style={styles.count}>{Math.round(zoom * 100)}%</Text>
          <LightboxButton label="Zoom in" icon="ZoomIn" disabled={zoom >= ZOOM_MAX} onPress={() => zoomBy(ZOOM_STEP)} />
          <LightboxButton label="Reset zoom" icon="Maximize" disabled={zoom === 1} onPress={() => setZoom(1)} />
          <View style={styles.divider} />
          <LightboxButton label="Close" icon="X" onPress={onClose} />
        </View>
      </Pressable>
    </Pressable>
  );
}

/** The screenshot at the viewer's size, which grows with the zoom. A file is read from the daemon. */
function LightboxImage({
  shot,
  read: readFile,
  stage,
  zoom,
}: {
  shot: Shot;
  read: Reader;
  stage: { width: number; height: number };
  zoom: number;
}) {
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [read, setRead] = useState<{ uri?: string; note: string; retry?: boolean }>({ note: "Loading" });
  const [attempt, setAttempt] = useState(0);
  const name = (shot.path ?? shot.label).split("/").pop() ?? shot.label;
  useEffect(() => {
    if (shot.src) return;
    let alive = true;
    setRead({ note: "Loading" });
    const reading = readFile({ cwd: shot.cwd ?? "", path: shot.path ?? "" });
    reading.then(
      (file) => {
        if (!alive) return;
        setRead(file.missing ? { note: "No file at " + name } : { uri: "data:" + file.mime + ";base64," + file.base64, note: "" });
      },
      () => alive && setRead({ note: "Could not load " + name, retry: true }),
    );
    return () => {
      alive = false;
    };
  }, [shot.key, attempt]);
  const uri = shot.src ?? read.uri;
  useEffect(() => {
    setNatural(null);
    if (uri) Image.getSize(uri, (width, height) => setNatural({ width, height }), () => {});
  }, [uri]);
  // The image fits the stage at 100%, keeping its shape, so zooming never adds blank margins.
  const fitScale = natural ? Math.min(stage.width / natural.width, stage.height / natural.height) : 0;
  const size = natural
    ? { width: natural.width * fitScale * zoom, height: natural.height * fitScale * zoom }
    : { width: stage.width, height: stage.height };
  if (!uri) {
    return (
      <View style={[styles.empty, size]}>
        <Text style={styles.note}>{read.note}</Text>
        {read.retry ? (
          <Pressable accessibilityRole="button" accessibilityLabel={"Reload " + name} onPress={() => setAttempt((n) => n + 1)}>
            <Text style={styles.retry}>Reload</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return <Image accessibilityLabel={shot.label} source={{ uri }} resizeMode="contain" style={size} />;
}

/** A viewer toolbar button: 44px to tap, with a ring all round for the pointer and the keyboard. */
function LightboxButton({
  label,
  icon,
  disabled = false,
  onPress,
}: {
  label: string;
  icon: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={(event) => {
        event.stopPropagation?.();
        onPress();
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        styles.button,
        styles.noOutline,
        hovered && !disabled ? styles.buttonHover : null,
        focused ? styles.buttonFocus : null,
        disabled ? styles.buttonOff : null,
      ]}
    >
      <Icon name={icon} size={22} color="#ffffff" />
    </Pressable>
  );
}

// The viewer is always dark, so it takes nothing from the theme.
const styles = {
  lightbox: {
    position: "fixed" as unknown as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10000,
    padding: 32,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    // The chat behind blurs rather than showing through.
    backdropFilter: "blur(14px)",
    WebkitBackdropFilter: "blur(14px)",
  } as object,
  stage: {
    width: "100%" as const,
    maxWidth: 1100,
    height: "100%" as const,
    alignItems: "center" as const,
    gap: 16,
    cursor: "default",
  } as object,
  view: { flex: 1, width: "100%" as const, overflow: "hidden" as const, borderRadius: 8 },
  empty: { alignItems: "center" as const, justifyContent: "center" as const },
  note: { color: "rgba(255, 255, 255, 0.7)", fontSize: 13, textAlign: "center" as const },
  retry: { color: "#ffffff", fontSize: 13, textDecorationLine: "underline" as const, paddingTop: 6 },
  bar: {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    gap: 8,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.24)",
    backgroundColor: "rgba(28, 28, 28, 0.92)",
  },
  divider: { width: 1, height: 28, marginHorizontal: 4, backgroundColor: "rgba(255, 255, 255, 0.24)" },
  button: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    backgroundColor: "#3a3a3a",
  },
  buttonHover: { backgroundColor: "#505050" },
  buttonFocus: { borderColor: "#ffffff" },
  buttonOff: { opacity: 0.35 },
  count: {
    minWidth: 52,
    textAlign: "center" as const,
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 13,
    fontVariant: ["tabular-nums" as const],
  },
  // The browser's focus outline sits outside the control, where it would be clipped; the ring shows focus instead.
  grab: { cursor: "grab" } as object,
  noOutline: { outlineStyle: "none" } as object,
};
