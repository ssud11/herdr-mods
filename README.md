# Mods for Herdr

Small mods for [Herdr](https://herdr.dev), the app for terminals and coding agents. Each one stands in a folder of its own, with its own licence, and is installed alone.

| Mod | What it does | Licence |
|---|---|---|
| [Hush](hush) | Shows a terminal with its secrets hidden, before you copy it or send it to an agent | [MIT](hush/LICENSE) |

## Hush

Your agent needs to see why the deploy failed. The same terminal shows the database password.

Press `Ctrl+Shift+H` in a terminal. Hush shows its last lines with passwords, tokens and keys replaced by `hidden`, and says how many there were. You read it. Then you copy it, or send it to an agent that runs in Herdr. Exactly the text you saw goes out, never the original, also when the terminal has gone on in the meantime. An agent gets one line before it, which says that this is the output of a terminal. That line stands in the window too.

![A terminal with three secrets hidden, and buttons to copy it or send it to an agent](hush/preview.png)

**Hush can miss a secret.** It works with fixed rules, and no rule knows every password. It never tells you that a text is safe. Read it before you hand it on.

**For whom:** you work with agents in Herdr and sometimes want to show them a terminal, or paste one into a chat or an issue.

**For whom not:** you need a guarantee, or protection from a program that reads your terminals by itself. Hush guards only what you hand on through it. An agent that can read your files or run commands still can.

### Install

Say to an agent in Herdr:

> Add the Herdr mod at https://github.com/ssud11/herdr-mods/tree/main/hush

It copies one folder and adds one key. Your layout stays as it is.

By hand, in `~/.config/herdr-app` (the same place on Linux, macOS and Windows, below your user folder):

1. Make the folder `mods` if there is none, and copy `hush/mods/hush` into it, so that there is a file `mods/hush/mod.json`.
2. Is there no `keys.json`? Then copy `hush/keys.json` there. Otherwise add one line to its `"global"` part, and a comma behind the line before it. So this

   ```json
   {
     "global": {
       "ctrl-shift-t": "tab.new"
     }
   }
   ```

   becomes

   ```json
   {
     "global": {
       "ctrl-shift-t": "tab.new",
       "ctrl-shift-h": "mod.open:hush"
     }
   }
   ```

Herdr sees both at once.

### Use

- **The key:** `Ctrl+Shift+H`. To change it, change the line in `keys.json`.
- **With the mouse:** click *Search or run* and choose *Show this terminal with secrets hidden*.
- **A button of its own:** if you have your own layout, ask your agent to add a block with the mod `hush` to it, 34 px high. It opens the same window.
- In the window, `Enter` copies and `Esc` closes.

### What it hides

- Values whose name says it: `DB_PASSWORD=…`, `"apiKey": "…"`, `client_secret: …`, `--token …`, also in YAML, JSON, XML, `.env`, tables and SQL
- Passwords in addresses (`postgres://shop:…@db`), and secrets behind a `?`
- `Authorization`, `Cookie` and `Bearer` headers
- Private keys, also when only a part of one is on the screen
- Tokens of more than 50 services by their form, and long random strings
- All of this also when a program broke it over several lines or drew a box around it

Ports, times, versions, commit hashes, checksums, UUIDs, paths and public keys stay readable.

### What it does not do

- **It misses** secrets that nothing points to: a password in the middle of a sentence or as the third word of a rare command, a token in lower case without a known beginning (it looks like a hash), a secret inside a picture, or one in two columns that are drawn without a line between them.
- **It hides too much** now and then, for instance a random file name. Where it is in doubt, it hides.
- **Expect it to miss some: in the last blind test about one in six, mostly passwords said in a chat and the output of tools it does not know.** A blind test is a set of invented texts by somebody who did not know the rules. After each one the rules were mended, so the next number is for a better version and for harder texts:

  | Blind test | Secrets missed | Texts in which something harmless was hidden |
  |---|---|---|
  | 1, everyday texts | 28 of 163 | 34 of 299 |
  | 2, rare commands and formats | 36 of 143 | 16 of 240 |
  | 3, everyday texts | 4 of 132 | 13 of 240 |
  | 4, output of tools and chats, also in other languages | 10 of 60 | 0 of 60 without a secret, 3 of 60 with one |
- It shows the last 200 lines, at most 16,000 letters. Of a full-screen program or an agent it shows the screen only. Where there is more above than it could read, it hides the first line whole, because that may be the rest of a secret. In a full-screen program nobody can tell, so there it hides the first word, unless that is plainly something else. The window then says "a line cut at the top". More than the first word of such a rest it cannot know.
- Names, e-mail addresses, host names and folders stay as they are.

### What happens with your text

Hush has no network code and no telemetry, and writes no file. It reads the terminal with Herdr's own `hc read`, keeps only the hidden version, and forgets it when the window closes. What you copy is in your clipboard. What you send to an agent goes where that agent sends what it reads, usually to the company that runs its model. To hand over the text it starts Herdr's `hc send` with it, so for a moment other programs on your machine could see the hidden version in the list of processes.

### Remove

Say to your agent: *Remove the Herdr mod hush.* Or by hand, in `~/.config/herdr-app`: delete the folder `mods/hush`, the button if you added one, and the line with `hush` in `keys.json`. Is that the last line of its part, then the comma behind the line before it goes too, or Herdr cannot read the file. So this

```json
{
  "global": {
    "ctrl-shift-t": "tab.new",
    "ctrl-shift-h": "mod.open:hush"
  }
}
```

becomes

```json
{
  "global": {
    "ctrl-shift-t": "tab.new"
  }
}
```

Nothing else was changed. Herdr itself keeps the name in its list of mods it has seen.

### Tried with

Herdr 0.1.21 on Linux, and the Herdr app on Windows. **Not tried yet on macOS.** It uses nothing that is special to one system, but if you run it there, please [say how it went](https://github.com/ssud11/herdr-mods/issues).

## Tests

`node --test tests/hush.test.mjs tests/terminal.test.mjs tests/window.test.mjs` needs Node 22.15 or newer and nothing else. [tests/cases.mjs](tests/cases.mjs) is the table of what has to be hidden and what has to stay. All secrets in it are invented. If Hush missed one of yours, [write an issue](https://github.com/ssud11/herdr-mods/issues) with the form of it, never with the secret.

## Thanks

To [Herdr](https://herdr.dev) for an app that can be changed this easily, and to Stefano Ginella, whose [Power Tools](https://github.com/stefanoginella/herdr-powertools) showed how a home for several mods can look.

Built with the help of Claude Code and Codex. What a folder says nothing else about is under the [MIT licence](LICENSE).
