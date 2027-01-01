// Reads a terminal and hands on what was shown. It never types into the terminal it reads, and never scrolls it.
import { agents, hc, home, panes, spaces, terminalRows } from "herdr";
import { hide } from "./redact.js";

const ABOVE = 400, // lines of history read above the screen
  SHOWN = 200, // lines shown of all that; the ones above only help to know a secret whose beginning is out of sight
  READ = 30000, // letters read at most, so that the window never waits
  LETTERS = 16000; // letters shown at most: Windows lets no more through to another program

// A program can write anything into its title, also a secret: so names and folders are hidden like the text.
const short = text => hide(text).text.replace(/\s+/g, " ").slice(0, 80);
const nameOf = pane => short(pane?.name || pane?.program?.name || "Terminal");
const folderOf = pane => short((pane?.cwd ?? "").replace(home(), "~"));

/** The terminals one can choose from. */
export const choices = () =>
  panes()
    .filter(p => p.terminal)
    .map(p => ({ address: p.terminal, name: nameOf(p), folder: folderOf(p) }));

/** The end of a terminal with its secrets hidden: {address, name, folder, text, count, at}. The text as it was is kept nowhere. */
export async function read(address) {
  const pane = panes().find(p => p.terminal === address),
    // Reading the history of a full-screen program or an agent would scroll it, so there it is only the screen.
    history = pane?.scroll && !pane.status ? ABOVE : 0,
    got = await hc(["read", address, "--lines", String(history), "--json"]);
  if (got.code) throw new Error(`This terminal cannot be read: ${reason(got.stderr.trim())}`);
  const all = JSON.parse(got.stdout).text.trimEnd(),
    above = pane?.scroll && pane.scroll.total - pane.scroll.len > history, // there is more than was asked for
    cut = above || all.length > READ || (!pane?.scroll && "maybe"), // nobody knows what a full-screen program leaves out
    shown = hide(all.slice(-READ), { width: columnsOf(address), cut, lines: SHOWN, letters: LETTERS });
  return {
    address,
    name: nameOf(pane),
    folder: folderOf(pane),
    text: shown.text.replace(/^\n+/, ""),
    count: shown.count,
    cut: shown.cut,
    at: new Date(),
  };
}
function columnsOf(address) {
  const row = terminalRows(address, 0, 1)?.rows[0];
  return row ? row.cells.reduce((sum, cell) => sum + (cell.wide ? 2 : 1), 0) : 0;
}

/** The agents it can go to, the nearest first. The terminal that is shown is none of them. */
export function receivers(address) {
  const here = panes().find(p => p.terminal === address)?.tab,
    space = spaces().find(p => p.tabs.some(t => t.id === here))?.id,
    far = a => (a.tab === here ? 0 : a.space === space ? 1 : 2),
    all = agents()
      .filter(a => a.address !== address)
      .sort((a, b) => far(a) - far(b));
  // Several of one name are told apart by their tab or its folder, and if that is not enough, by the terminal.
  const names = all.map(a => short(a.pane_name || a.program?.name || "agent")),
    twice = list => list.map(one => list.indexOf(one) !== list.lastIndexOf(one)),
    folder = a => folderOf(panes().find(p => p.terminal === a.address)),
    sameName = twice(names),
    labels = all.map((a, i) =>
      sameName[i] ? `${names[i]} (${/^\d*$/.test(a.tab_name) ? folder(a) || a.address : short(a.tab_name)})` : names[i],
    ),
    sameLabel = twice(labels);
  return all.map((a, i) => ({ address: a.address, label: sameLabel[i] ? `${labels[i]} ${a.address}` : labels[i] }));
}

/** An agent gets this line first, so that it does not take the text for an order. The window shows it. */
export const FIRST = "Output of a terminal. Secrets that were recognised are replaced by [hidden].";
export const message = text => `${FIRST}\n\n${text}`;

function reason(answer) {
  let error = { message: answer };
  try {
    error = JSON.parse(answer).error ?? error;
  } catch {
    // it answered in plain words
  }
  if (error.kind === "blocked") return "it waits for an answer from you. Answer it, then send again.";
  return hide(String(error.message || "no reason was given.")).text.slice(0, 300);
}
/** Null when it arrived, otherwise why not. */
export async function send(address, text) {
  try {
    const got = await hc(["send", address, message(text)]);
    return got.code ? reason(got.stderr.trim()) : null;
  } catch {
    return "no answer came in time. Look at the agent before you send it again.";
  }
}
