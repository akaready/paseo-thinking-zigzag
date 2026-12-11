# Thinking Zigzag

Folds a coding agent's thinking and tool calls in a turn into one quiet line in Paseo's chat. Every message the agent writes stays visible, in order.

<img src="media/turn-open.png" alt="An opened turn under its zig-zag summary line" width="720">

Plugins are made with 🤍 for the Paseo community. Free to use, fork, and hack on for <a href="LICENSE" target="_blank" rel="noopener noreferrer">non-commercial use</a>.

Plug-ins take effort, hours, and credits to build. If you find them helpful for you and your workflows, a star ⭐ on the repo, a <a href="https://buymeacoffee.com/akaready" target="_blank" rel="noopener noreferrer">coffee</a> ☕, and a link back to <a href="https://akaready.com" target="_blank" rel="noopener noreferrer">@akaready</a> 🔗 all go a long way. Optional of course, but always appreciated.

Enjoy! 🙏

<p align="left">
  <a href="https://buymeacoffee.com/akaready" target="_blank" rel="noopener noreferrer">
    <img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" height="40" alt="Buy me a coffee">
  </a>
</p>

&nbsp;

## 📦 Install

Plugins run trusted, unsandboxed code, so turn them on first under **Settings → Plugins → Enable plugins**. Then:

```bash
paseo plugin install github:akaready/paseo-thinking-zigzag
```

Update it later with `paseo plugin update thinking-zigzag`. Requires Paseo 0.11.2 or later.

&nbsp;

## ✨ What It Does

- **One line per turn.** A zig-zag from both edges meets a summary in the middle, such as `25 thoughts · 28 commands · 3 edits · 1 failed`. It sits where the turn's first thought or tool call was, with even spacing above and below.
- **Folds the work, never the messages.** Thinking and tool calls fold into the line. Every message the agent writes stays in the chat, during the turn, after it ends, and after a host restart.
- **Gives each turn its own line.** When a background task or subagent finishes and the agent starts a new turn on its own, that turn gets its own line.
- **Replaces "View turn details".** With Paseo's Chat display on Collapse turns, the plugin opens the turns Paseo collapses and hides Paseo's row, so the zig-zag line is the only summary.
- **Opens in place.** Click the line and the turn slides open below it. It lists the turn's thoughts and tool calls with their counts; open a tool call to see its output, diff, or log.
- **Holds the view.** While a turn is open, the chat stops following new output so the view stays put while the agent keeps working, and follows again when you close it. Click anywhere outside the open turn to close it.
- **Jumps to the work.** Click a count in the line, such as `3 edits`, to open the turn at those steps. Switch between the timeline and a view grouped by type, show step durations, and pick a colour for each type of step.
- **Shows screenshots.** When the agent took screenshots, click their count to open only a row of thumbnails; click one to see it full size over the chat, and step through them with the arrows or arrow keys. Any image the agent put in the chat opens the same viewer when clicked, and the arrows step through every screenshot on the page, thumbnails and message images alike. Links, buttons and selected text keep their own clicks.
- **Shows status.** The summary pulses while the agent is still working, and counts failed tool calls in red.

&nbsp;

## 📝 Notes

- If another plugin hides Thinking rows, such as Mono's "Hide Thinking in timeline" setting, turn that off, or thoughts are left out.
- While a chat is open, the plugin reads the agent's timeline from your Paseo host and follows its live events, to know where each turn ends.
- The one-line summary per turn and closing by clicking outside work on desktop and the web app, including Safari on iPad. In Paseo's phone and tablet apps, each stretch of work between messages gets its own line, and Paseo still leaves a small gap for every thought and tool call in it.
- Under Collapse turns, a line can blink when its turn ends, and an opened one closes; Chat display set to Collapse tool calls or Full avoids that. The phone and tablet apps need one of those two settings, since the plugin cannot open Paseo's turns there.
- Paseo only knows where a turn ended until its host restarts. For older history the plugin works it out from the messages, which is reliable for Claude agents.
- Plan approvals and spoken messages keep Paseo's own rendering. Tool output is trimmed to 40 lines.
- It works by reading and restyling Paseo's web chat, so a later Paseo release could change how it behaves.
