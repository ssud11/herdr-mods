# Mods for Herdr

Small mods for [Herdr](https://herdr.dev), the app for terminals and coding agents. Each mod has its own folder and is installed separately.

| Mod | What it does |
|---|---|
| [Hush](#hush) | Share your terminal and Herdr chats with your secrets hidden |

## Hush

Use Hush to share your terminal and Herdr chats with one shortcut: copy the text or send it to an agent. It also hides your secrets, based on names like `DB_PASSWORD` and the known token formats of more than 50 services.

Press `Ctrl+Shift+H` in a terminal. Every secret Hush finds is replaced by `hidden`. Check the text, then copy it or send it to an agent in Herdr.

![A terminal with three secrets hidden, and buttons to copy the text or send it to an agent](hush/preview.png)

**Hush can miss a secret.** It looks for known patterns, and no set of patterns catches everything. Always check the text before you share it.

Hush only covers what you share through it. An agent that can read your files or run commands can still find secrets on its own.

### Install

Tell an agent in Herdr:

> Add the Herdr mod at https://github.com/ssud11/herdr-mods/tree/main/hush

It copies one folder and adds one keyboard shortcut. Your layout doesn't change.

To install it yourself, go to `~/.config/herdr-app` (the same path on Linux, macOS and Windows):

1. Copy the folder `hush/mods/hush` to `mods/hush`.
2. Add the shortcut to `keys.json`. If you don't have that file, copy `hush/keys.json`.

   ```json
   {
     "global": {
       "ctrl-shift-h": "mod.open:hush"
     }
   }
   ```

Herdr picks up both changes right away.

### Usage

- Press `Ctrl+Shift+H`, or open the command palette and choose *Show this terminal with secrets hidden*.
- `Enter` copies the text and `Esc` closes the window.
- Hush takes a snapshot when it opens. *Read again* takes a new one.
- To use another shortcut, change it in `keys.json`.
- If you have your own layout, you can ask your agent to add a Hush button to it.

### What it hides

- Values with a telling name, such as `DB_PASSWORD=…`, `"apiKey": "…"` or `--token …`, including in YAML, JSON, XML, `.env` files, tables and SQL
- Passwords in URLs (`postgres://shop:…@db`) and secrets in query strings
- `Authorization`, `Cookie` and `Bearer` headers
- Private keys, even if only part of one is visible
- Tokens from [more than 50 services](hush/SERVICES.md), and long random strings

This also works when a secret is wrapped over several lines or sits inside a box.

Ports, times, versions, commit hashes, checksums, UUIDs, paths and public keys stay readable.

### Limitations

- **Missed secrets.** In our last blind test, Hush missed 10 of 60 secrets, mostly passwords mentioned in chat and output from tools it doesn't know. [All test results](hush/BLIND-TESTS.md)
- **False positives.** Sometimes it hides something harmless, such as a random file name. When in doubt, it hides.
- **Recent output only.** It shows the last 200 lines, up to 16,000 characters. For full-screen programs and agents, it shows only what is on the screen.
- **Secrets only.** Names, email addresses, host names and paths are not hidden.

### Privacy

Hush has no network code and no telemetry, and it doesn't write any files. It keeps only the hidden version of the text, until you close the window.

Text you send to an agent usually goes on to the company that runs its model. While it is being sent, other programs on your computer could briefly see the hidden version in the process list.

### Uninstall

Tell your agent: *Remove the Herdr mod hush.*

To remove it yourself, delete `~/.config/herdr-app/mods/hush` and the `hush` line in `keys.json`. If you added a button to your layout, remove that too.

### Compatibility

Works with Herdr 0.1.21 on Linux and with the Herdr app on Windows. It hasn't been tested on macOS yet. If you try it there, please [let us know how it went](https://github.com/ssud11/herdr-mods/issues).

## Tests

```
node --test tests/hush.test.mjs tests/terminal.test.mjs tests/window.test.mjs
```

You need Node 22.15 or newer and nothing else. All secrets in the tests are made up.

If Hush misses one of yours, please [open an issue](https://github.com/ssud11/herdr-mods/issues) and describe what it looks like. Never include the secret itself.

## Thanks

To [Herdr](https://herdr.dev) for an app that is so easy to extend, and to Stefano Ginella, whose [Power Tools](https://github.com/stefanoginella/herdr-powertools) gave us the idea for this repository.

Built with the help of Claude Code and Codex.

## License

[MIT](LICENSE), unless a mod's folder says otherwise.
