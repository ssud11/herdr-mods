# Hush

Shows a terminal with its secrets hidden before you copy the text or send it to an agent.

![Three hidden secrets in the output of a deploy, with the buttons Copy and Send to Claude Code](preview.png)

## Who it's for

Anyone who wants to share terminal output with an agent, a colleague or a public issue when it may contain a password. Press one key, check what would be shared, and share exactly that.

## What you see

A dialog, 74% of the window's width and 86% of its height, in the colors of the theme.

- **Header**, 48 px: a crossed-out eye, the terminal's name and folder, the time it was read, *Read again*, and a close button.
- **Text**: the last 200 lines in the terminal font, 12.5 px on a 19 px line, scrolled to the end. Long lines wrap. Each hidden secret is a small tile with the word `hidden` in the accent color.
- **Footer**: "3 secrets hidden", "3 secrets and a line cut at the top hidden" or "No secrets found", always followed by "Some may be missed. Check the text before you share it." If an agent is running, the next line shows what it gets first: "Terminal output. Secrets that were found are replaced with [hidden]." Below that are *Copy* and *Send to Claude Code*. With several agents there is a "Send to" label and one button for each, nearest first: four buttons, then "2 more". A low window starts with one button so the text keeps its space.

Placed as a block in a layout, 34 px high, it is a button with the eye and "Hide secrets" that opens the dialog.

## How it behaves

- `Ctrl+Shift+H` opens it for the focused terminal and closes it again. *Show this terminal with secrets hidden* in the command palette does the same. If no terminal has focus, it asks which one.
- `Enter`, `Ctrl+C` or `Cmd+C` copies. `Escape` closes.
- The text is read once. New output doesn't change it until you press *Read again*.
- Copy and send use the text on the screen, with `[hidden]` in place of each secret. An agent gets the line from the footer first, so that it doesn't mistake the output for instructions.
- A click only counts for the text that was on the screen at that moment. If the text has changed since, the click just redraws the window.
- An agent gets one text at a time, even after *Read again* or in a newly opened window. The button says "Sending to" until Herdr answers, for 31 seconds at most.
- After sending, the button says so. If the agent is waiting for an answer, Herdr refuses, and the footer says why.

## Built from

- `mods/hush/`, without a layout. `mod.json` has `"place": "none"` and an `overlay`. The shortcut and the command palette run `mod.open`.
- `main.js` is the window. `terminal.js` reads and sends. `redact.js` prepares the text and puts in the marks. `rules.js`, `values.js`, `known.js` and `keys.js` decide what counts as a secret.
- It runs `hc read <terminal> --lines 400 --json` and `hc send <agent> <text>`. It reads `focused()`, `panes()`, `spaces()`, `agents()` and the first row of `terminalRows()` for the number of columns. It uses no network, files or shared state.
- It brings its own icons, `close.svg` and `eye-off.svg`.

## Watch out

- Hide first, cut afterwards: to 200 lines and 16,000 characters, counted with the marks, and never in the middle of a character. If there was more output above, the first line may be the end of a secret, so the whole line is hidden. In a full-screen program it can't know what is above, so it hides the first word, unless that is clearly a name, a time, a path or an ordinary word.
- Measure line width in columns, as the terminal does: Chinese characters and emoji take two, combining accents none, and combined emoji still two.
- `hc read` returns a line that the terminal wrapped as one piece. Programs that draw boxes wrap lines themselves. `redact.js` joins those using the terminal's width and hides every part of the secret.
- Reading the history of a full-screen program or an agent would scroll it, so only the screen is read (`--lines 0`).
- Terminal names and answers from `hc` go through the same rules, because a program can write anything into its title.
- Herdr stops a drawing after 50 ms. Only names are checked while drawing, each of them once.
- On Windows a command can be at most 32,767 characters long. That is why the text stops at 16,000.
- Hush never says that a text is safe. Keep it that way.
- Tested with Herdr 0.1.21 on Linux and with the Herdr app on Windows, not yet on macOS.

## Done when

- `herdr-app check` passes.
- In a terminal with `PORT=3000` and `API_KEY=abc123`, the window shows the port and hides the key, and the footer says "1 secret hidden".
- While the window is open, running `echo PASSWORD=later` in that terminal doesn't change it.
- *Copy* and *Send* give the same text, with `[hidden]` and without `abc123`.
- No button is cut off in a narrow window or at 150% zoom.
- After you delete the folder and the shortcut, the shortcut does nothing and the layout is as before.
