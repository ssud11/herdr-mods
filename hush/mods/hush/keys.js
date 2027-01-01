// Private keys: whole, cut off above or below, in one line with \n, or only their middle.
// Certificates and public keys look alike and are meant for everybody: they stay.
import { jumps } from "./values.js";

const BEGIN = /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/g,
  END = /-----END (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/g,
  PUBLIC = /-----(BEGIN|END) (?![A-Z0-9 ]*PRIVATE)[A-Z0-9 ]+-----/g,
  LEAD = /^[\s│┃|>+]*(?:\d+[\s:│|]+)?["']?/; // a frame, a line number, a quote

/** A line of the letters of a key, without what stands around it. */
const bodyOf = line => line.replace(LEAD, "").replace(/(?:\\n|[\s"',│┃|])+$/, "");
const isBody = line => {
  const body = bodyOf(line);
  return /^[A-Za-z0-9+/]+={0,2}$|^=[A-Za-z0-9+/]{4}$|^(?:Proc-Type|DEK-Info|Version|Comment): /.test(body);
};

const lineEnd = (s, at) => {
  const end = s.indexOf("\n", at);
  return end < 0 ? s.length : end;
};
/** Where the lines of a key end that begin below this place. An empty line may stand between its head and its body. */
function bodyBelow(s, to) {
  while (to < s.length && s[to] === "\n") {
    const end = lineEnd(s, to + 1),
      line = s.slice(to + 1, end),
      following = s.slice(end + 1, lineEnd(s, end + 1));
    if (!isBody(line) && (line.trim() || !isBody(following))) break;
    to = end;
  }
  return to;
}
/** Where the lines of a key begin that end above this place. */
function bodyAbove(s, from) {
  while (from > 0 && s[from - 1] === "\n") {
    const above = s.lastIndexOf("\n", from - 2) + 1;
    if (!isBody(s.slice(above, from - 1))) break;
    from = above;
  }
  return from;
}

/** Certificates and public keys, as [from, to]. */
export const publicBlocks = s =>
  [...s.matchAll(PUBLIC)].map(m =>
    m[1] === "BEGIN" ? [m.index, bodyBelow(s, m.index + m[0].length)] : [bodyAbove(s, m.index), m.index],
  );

export function* privateKeys(s) {
  if (!/PRIVATE|Private|[A-Za-z0-9+/]{40}/.test(s)) return;
  const begins = [...s.matchAll(BEGIN)],
    ends = [...s.matchAll(END)].map(m => [m.index, m.index + m[0].length]);
  for (const [n, begin] of begins.entries()) {
    const after = begin.index + begin[0].length,
      end = ends.find(([from]) => from > begin.index),
      other = begins[n + 1]?.index ?? s.length;
    if (end && end[0] < other && end[0] - after < 20000) yield [begin.index, end[1]];
    else yield [begin.index, bodyBelow(s, after + /^(?:\\n|[A-Za-z0-9+/=])*/.exec(s.slice(after))[0].length)];
  }
  // Only the end is left: the beginning has scrolled away.
  for (const [from, to] of ends) yield [bodyAbove(s, from), to];
  // Only the middle is left: two or more full lines of the same length, and nothing that says it is public.
  const open = publicBlocks(s);
  const MIDDLE =
    /(?:^[ \t│┃|>+]*(?:\d+[ \t:│|]+)?[A-Za-z0-9+/]{48,76}[ \t│┃|]*\n){2,}[ \t│┃|>+]*(?:\d+[ \t:│|]+)?(?:[A-Za-z0-9+/]{1,76}={0,2}(?=[ \t│┃|]*(?:\n|$)))?/gm;
  for (const m of s.matchAll(MIDDLE)) {
    const [one, two] = m[0].split("\n").map(bodyOf);
    if (one.length !== two.length || !/[a-z]/.test(one) || !/[A-Z]/.test(one) || jumps(one) < 0.35) continue;
    if (open.some(([from, to]) => m.index >= from && m.index < to)) continue;
    yield [m.index + LEAD.exec(m[0])[0].length, m.index + m[0].trimEnd().length];
  }
  // The form of PuTTY says how many lines there are.
  for (const m of s.matchAll(/^Private-Lines: (\d+)\n/gm)) {
    const from = m.index + m[0].length;
    yield [from, from + s.slice(from).split("\n").slice(0, Number(m[1])).join("\n").length];
  }
}
