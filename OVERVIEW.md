Thinking Zigzag folds the thinking and tool calls of an agent's turn into one quiet line. Every message the agent writes stays in the chat, in order.

The line is a zig-zag from both edges that meets a summary in the middle, such as `25 thoughts · 28 commands · 3 edits`. It counts the agent's thinking and its tool calls; the agent's messages are never folded into it. Hover the line to highlight it. Click it to open the turn in place, and the chat below slides down to make room. Click anywhere outside it, or the line again, to close it. The summary pulses while the agent is still working, and counts failed tool calls in red.

An opened turn lists its thoughts and tool calls under one section with its counts; click the section to open it. Each tool call reads as one line, such as the command it ran or the file it edited; click it to show its output, diff, or log.

Click a count in the line, such as `3 edits`, to open the turn at those steps. The opened turn's toolbar switches between the timeline and a view grouped by type, shows how long each step took, and sets a colour for each type of step.

When the agent took screenshots, the line counts them too. Click that count to open only a row of thumbnails, and click a thumbnail to see it full size over the chat; the arrows under it or the arrow keys step through them, and Escape or the close button closes it. Any image the agent put in a message opens the same viewer when clicked, and the arrows then step through every screenshot the chat has on the page. Links, buttons and selected text keep their own clicks. The full screenshot view works on desktop and web.

While a turn is open on desktop or web, the chat stops following new output, so the view stays put while the agent keeps working. Closing it follows the latest output again, unless you scrolled away in the meantime.

A turn is whatever Paseo counts as one, not just what follows your message. When a background task or subagent finishes and the agent starts working again on its own, that is a new turn with its own line, and the reply that ended the turn before it stays in the chat. Paseo only knows where a turn ended until its host restarts. For older history the plugin works it out from the messages themselves, which is reliable for Claude agents; for other agents, turns the agent started on its own may then read as one.

Paseo's own Chat display setting can fold a turn too, behind a "View turn details" row. When it is set to Collapse turns, the plugin opens those turns and hides Paseo's row on desktop and web, so the zig-zag line is the only summary. A line can blink for a moment when such a turn ends, and an opened one closes. Setting Chat display to Collapse tool calls or Full avoids that. In the phone and tablet apps the plugin cannot open Paseo's turns, so use one of those two settings there.

While a chat is open, the plugin reads the agent's timeline from your Paseo host and follows its live events. That is how it knows where each turn ends. A turn that starts above what the chat has loaded is read from the timeline too, so its counts and sections stay complete.

Plan approvals and spoken messages keep Paseo's own rendering. Tool output is trimmed to its last 40 lines for commands and logs, and its first 40 for everything else.

If another plugin hides Thinking rows, such as Mono's "Hide Thinking in timeline" setting, turn that off. Otherwise thoughts are left out.

Grouping a turn into one line and closing it by clicking outside work on desktop and web. In the phone and tablet apps, the line follows stretches of work between messages, so each stretch of work between messages gets its own line, and Paseo still leaves a small gap for every thought and tool call in it; tap a line to open and close it. These behaviors depend on how Paseo's web chat lays out and scrolls its rows, so a later Paseo release could change them.
