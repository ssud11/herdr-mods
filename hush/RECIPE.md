# Hush

Show a terminal with its secrets hidden, before it is copied or sent to an agent.

![Three hidden secrets in the output of a deploy, with the buttons Copy and Send to Claude Code](preview.png)

## For whom

Somebody who wants to show an agent, a colleague or a public issue what stands in a terminal, where a password may stand too. They press one key, read what would go out, and hand on exactly that.

## What you see

A dialog over the window, 74 % of its width and 86 % of its height, in the colours of the theme.

- **Head**, 48 px: a crossed-out eye, the name of the terminal and its folder, at the right the time at which it was read, *Read again*, and a cross to close.
- **Text**: the last 200 lines in the terminal font, 12.5 px on 19 px, scrolled to the end. Long lines break. Each hidden place is a small tile with the word `hidden` in the accent colour.
- **Foot**: "3 secrets hidden", "3 secrets and a line cut at the top hidden", or "No secret recognised", always followed by "It can miss some. Read the text before you hand it on." Then, when an agent runs, the line it gets first: "Output of a terminal. Secrets that were recognised are replaced by [hidden]." Below it *Copy*, and *Send to Claude Code* for the agents that run, the nearest first. With more than one agent there is "Send to" and a button for each, four at first and "2 more" for the rest; in a low window one at first, so that the text keeps its room.

Placed as a block in a layout it is a button instead: the eye and "Hide secrets". It opens the dialog.

## How it behaves

- `Ctrl+Shift+H` opens it for the terminal that has the keyboard, and closes it again. So does the entry *Show this terminal with secrets hidden* in the command palette. When no terminal has the keyboard, it asks which one.
- `Enter`, `Ctrl+C` or `Cmd+C` copies. `Escape` closes.
- The text is read once. What the terminal prints later does not change it; *Read again* does.
- Copied and sent is the text on the screen, with `[hidden]` in each hidden place. An agent gets the line from the foot before it, so that it does not take the text for an order.
- A press belongs to the text that was drawn with it. When another text has come in the meantime, it only draws anew. While a text is on its way to an agent, that agent gets no other, also after *Read again* and in a window opened anew; the button says "Sending to" until Herdr answers, at most 31 seconds.
- After sending, the button says so. When an agent waits for an answer, Herdr refuses, and the foot says why.

## Built from

- `mods/hush/`, no layout. `mod.json` has `"place": "none"` and an `overlay`; the key and the palette run `mod.open`.
- `main.js` the window; `terminal.js` reads and sends; `redact.js` prepares the text and puts the marks in; `rules.js`, `values.js`, `known.js` and `keys.js` say what a secret is.
- It runs `hc read <terminal> --lines 400 --json` and `hc send <agent> <text>`. It reads `focused()`, `panes()`, `spaces()`, `agents()`, and the first row of `terminalRows()` for the number of columns. No network, no files, no shared state.
- `close.svg` and `eye-off.svg` are its own.

## Watch out

- Hide first, cut afterwards: to 200 lines and 16,000 letters, counted with the marks in them, and never through a letter. Where there is more above than was read, the first line may be the rest of a secret, so it is hidden whole. Of a full-screen program nobody knows what lies above: there the first word is hidden, unless it is plainly a name, a time, a path or a Word.
- Count the width of a line in columns, as the terminal does: Chinese letters and emoji take two, a combining accent none, an emoji put together of several still two.
- `hc read` gives a line that the terminal broke in one piece. Programs that draw boxes break lines by themselves; `redact.js` puts those together by the width of the terminal and hides the secret in each of its parts.
- Reading the history of a full-screen program or an agent would scroll it. There it reads only the screen (`--lines 0`).
- Names of terminals and the answers of `hc` go through the same rules: a program can write anything into its title.
- Herdr stops a drawing after 50 ms. Only names are searched while drawing, each once.
- On Windows a program takes at most 32,767 letters, so the text ends at 16,000.
- It never says that a text is safe. Keep it that way.
- Tried with Herdr 0.1.21 on Linux and with the Herdr app on Windows, not yet on macOS.

## Done when

- `herdr-app check` passes.
- In a terminal with `PORT=3000` and `API_KEY=abc123`, the key shows the port and hides the key, and the foot says "1 secret hidden".
- While the window is open, `echo PASSWORD=later` in that terminal changes nothing in it.
- *Copy* and *Send* give the same text, with `[hidden]` and without `abc123`.
- In a narrow window and at 150 % zoom no button is cut off.
- After the folder and the key are deleted, the key does nothing and the layout is as before.
