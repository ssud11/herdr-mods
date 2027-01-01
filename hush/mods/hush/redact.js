// Replaces every secret it recognises with [hidden]. Fixed rules only: no network, no files, no model.
// What counts as a secret stands in rules.js. This file prepares the text and puts the marks in.
import { publicBlocks } from "./keys.js";
import { RULES } from "./rules.js";

export const HIDDEN = "[hidden]";

/** Terminal text without colour codes, control characters, and invisible letters that could split a word. */
export const clean = text =>
  String(text ?? "")
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[PX^_][^\x1b]*\x1b\\|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[ -/]*[0-~]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\0-\x08\x0b-\x1f\x7f-\x9f\xad\u061c\u180e\u200b\u200c\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "")
    .replace(/[\u200d\ufe00-\ufe0f](?<!\p{Extended_Pictographic}[\ufe0f\p{Emoji_Modifier}]?.)/gu, "") // only an emoji keeps them
    .replace(/[\u2028\u2029]/g, "\n")
    .replace(/[\xa0\u2000-\u200a\u202f\u205f]/g, " ")
    .replace(/\u3000/g, "  "); // as wide as two

/**
 * The text with its secrets hidden, and how many there were.
 * width: the columns of the terminal. It tells a line that a program broke at the edge from one that simply ended.
 * cut: where the beginning is out of sight the first line may be the rest of a secret, so it is hidden whole. "maybe": only its first word, unless it is plainly something else.
 * lines, letters: give back only the end of what is left after hiding.
 */
export function hide(raw, { width = 0, cut = false, lines = Infinity, letters = Infinity } = {}) {
  const text = clean(raw),
    marked = new Uint8Array(text.length),
    found = [],
    views = [{ text }, withoutWrittenColours(text), withBrokenLinesJoined(text, width)].filter(Boolean);
  for (const view of views)
    for (const rule of RULES)
      for (const [from, to] of rule(view.text)) {
        let begin = -1,
          end = -1;
        for (let i = from; i < to; i++) {
          const place = view.at ? view.at[i] : i;
          if (place < 0) continue;
          marked[place] = 1;
          if (begin < 0) begin = place;
          end = place + 1;
        }
        if (end > begin) found.push([begin, end]);
      }
  const { text: seen, at } = views.at(-1), // a rest may itself go on in the next line
    rest = cut && (cut === true ? /^.*/ : REST).exec(seen)?.[0];
  for (let i = 0; i < (rest?.length ?? 0); i++) if (!at || at[i] >= 0) marked[at ? at[i] : i] = 1;
  const { out, placeOf } = withMarks(text, marked),
    start = startOfEnd(out, lines, letters),
    count = countApart(found.filter(([, end]) => end > placeOf(start)));
  return { text: out.slice(start), count, cut: Boolean(rest) && !start };
}
/** A first word that may be the rest of something: no name with a sign, Word, time, number, path, address or mere signs. */
const REST =
  /^(?![\w.-]+[=:](?:[^=\s]|\s|$)|[A-Z][a-z]+[.,]?(?:\s|$)|\d{4}-\d\d-\d\d|\d[\d:.,]*(?:\s|$)|[~.]{0,2}\/|[a-z]+:\/\/|[^\p{L}\p{N}]+(?:\s|$))\S+/u;

/** Where the last lines begin that fit. Of a line that is too long, the last letters, but no half one and no half mark. */
function startOfEnd(out, lines, letters) {
  let start = out.length + 1;
  while (lines-- > 0 && start > 0) {
    const above = out.lastIndexOf("\n", start - 2) + 1;
    if (out.length - above > letters) break;
    if (start === above) return 0;
    start = above;
  }
  if (start <= out.length) return start;
  start = Math.max(0, out.length - letters);
  const mark = out.lastIndexOf(HIDDEN, start);
  if (mark >= 0 && mark < start && start < mark + HIDDEN.length) return mark + HIDDEN.length;
  const SECOND = /^(?:[\udc00-\udfff\u200d]|\p{M}|\p{RI}|\p{Emoji_Modifier})/u; // the later part of a letter
  while (start > 0 && (out[start - 1] === "\u200d" || SECOND.test(out.slice(start, start + 2)))) start++;
  return start;
}

/** The text with the marks in it, and which place of the text stands at a place of that. */
function withMarks(text, marked) {
  const pieces = [];
  let out = "";
  for (let i = 0; i < text.length;) {
    const from = i;
    while (i < text.length && marked[i] === marked[from]) i++;
    pieces.push([out.length, from]);
    out += marked[from] ? HIDDEN : text.slice(from, i);
  }
  const placeOf = at => {
    const [begin, from] = pieces.findLast(([begin]) => begin <= at) ?? [0, 0];
    return marked[from] ? from : from + at - begin;
  };
  return { out, placeOf };
}

/** Two findings that overlap are one secret. */
function countApart(found) {
  let count = 0,
    end = -1;
  for (const [from, to] of found.sort((a, b) => a[0] - b[0])) {
    if (from >= end) count++;
    end = Math.max(end, to);
  }
  return count;
}

// ---- views ---------------------------------------------------------------------------------------
// A rule reads a view: a text, and for each of its letters the place in the real text (-1: a letter that is not there).
// The first view is the text itself. The others are null when they would show nothing new.

/** Some logs show a colour as letters: \u001b[31m or ^[[31m. They can stand in the middle of a token. */
function withoutWrittenColours(text) {
  const codes = [...text.matchAll(/(?:\\u001b|\\x1b|\\033|\\e|\^\[)\[[\d;]*m/gi)];
  if (!codes.length) return null;
  const at = [];
  let out = "",
    done = 0;
  const take = to => {
    for (let i = done; i < to; i++) at.push(i);
    out += text.slice(done, to);
  };
  for (const code of codes) {
    take(code.index);
    done = code.index + code[0].length;
  }
  take(text.length);
  return { text: out, at };
}

/**
 * Programs that draw boxes or columns break long lines by themselves. Here such lines are one again, without the frame between them.
 * A line that fills its room goes on at once in the next one; a line that stops where the next word had no room goes on after a space.
 */
function withBrokenLinesJoined(text, width) {
  const at = [];
  let out = "",
    start = 0,
    joins = 0;
  const lines = text.split("\n").map(line => {
    const cells = cellsOf(line).map(([from, to, framed]) => ({ from: start + from, to: start + to, framed })),
      columns = cells.map((c, i) => widthOf(text.slice(i ? cells[i - 1].from : start, c.from))),
      all = { start, width: widthOf(line), cells, shape: columns.join() };
    start += line.length + 1;
    return all;
  });
  const open = publicBlocks(text), // the lines of a certificate are full and no broken line
    room = width || widest(lines.map(l => l.width));
  for (let first = 0; first < lines.length;) {
    let last = first;
    while (lines[last + 1]?.shape === lines[first].shape) last++;
    for (let cell = 0; cell < lines[first].cells.length; cell++)
      for (let n = first; n <= last; n++) {
        const { from, to, framed } = lines[n].cells[cell],
          end = from + text.slice(from, to).trimEnd().length,
          next = n < last ? lines[n + 1].cells[cell] : null,
          free = framed ? Math.max(0, to - leading(text, from, end) - end) : room - lines[n].width + to - end, // a frame has the same margin on both sides
          certificate = open.some(block => from >= block[0] && from < block[1]),
          go = certificate ? "\n" : goesOn(text, { from, end, next, free });
        // what was joined to the line before begins at its first letter
        const begin = out.endsWith("\n") || !out ? from : from + leading(text, from, end);
        for (let i = begin; i < end; i++) at.push(i);
        out += text.slice(begin, end) + go;
        for (const _ of go) at.push(-1);
        if (go !== "\n" || cell) joins++;
      }
    first = last + 1;
  }
  return joins ? { text: out, at } : null;
}
const leading = (text, from, to) => /^\s*/.exec(text.slice(from, to))[0].length;

/** How many columns a text takes in the terminal: wide letters and emoji two, what sits on another letter none. */
const WIDE =
  /\p{RI}{2}|\ufe0f?\u20e3|\p{Extended_Pictographic}(?:[\ufe0f\p{Emoji_Modifier}]|\u200d\p{Extended_Pictographic})+|\p{Emoji_Presentation}|[\u1100-\u115f\u2e80-\ua4cf\ua960-\ua97f\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff01-\uff60\uffe0-\uffe6\u{1b000}-\u{1b2ff}\u{20000}-\u{3fffd}]/gu;
const widthOf = text => text.replace(/[^ -~]+/g, wideAs).length;
/** As many plain letters as these take columns. What encloses a digit, as in 1️⃣, adds one. */
const wideAs = part =>
  part
    .replace(WIDE, all => (all.endsWith("\u20e3") ? "1" : "22"))
    .replace(/[\p{M}\p{Cf}]/gu, "")
    .replace(/[^]/gu, "1");

/** Without the width of the terminal, a length that several lines share at their longest stands for it. */
function widest(lengths) {
  const most = Math.max(0, ...lengths);
  return most >= 40 && lengths.filter(l => l === most).length > 2 ? most : Infinity;
}

/** What stands between a line and the next one: nothing, a space, or a real end. */
function goesOn(text, { from, end, next, free }) {
  if (end === from || !next) return "\n";
  const word = text.slice(next.from, next.to).trim().split(/\s/, 1)[0];
  if (!word) return "\n";
  if (free < 0) return "\n"; // longer than the window: the terminal broke it, and has put it together again
  if (free === 0 || (free === 1 && widthOf(word) > 1 && word.search(WIDE) === 0)) return ""; // a wide letter needs two columns
  const inToken = free <= 8 && /[\w+/=-]{16}$/.test(text.slice(from, end));
  if (inToken && !/^(?:[a-z]+|[\w.-]+[=:].*|[$#%>])$/.test(word)) return ""; // a program that leaves a margin
  return widthOf(word) >= free ? " " : "\n";
}

/** The parts of a line between upright frames, as [from, to, whether a frame stands behind it]. */
function cellsOf(line) {
  const FRAME = /^\s*\|.*\|\s*$/.test(line) ? /[│┃║|]/g : /[│┃║]/g,
    cells = [];
  let from = 0;
  for (const frame of line.matchAll(FRAME)) {
    if (line.slice(from, frame.index).trim() || from) cells.push([from, frame.index, true]);
    from = frame.index + 1;
  }
  if (line.slice(from).trim() || !cells.length) cells.push([from, line.length, false]);
  return cells;
}
