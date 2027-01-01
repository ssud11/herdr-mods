// What counts as a secret. Each rule reads a text and gives the places to hide, as [from, to].
// First come names: where a name, a flag, a header or an address says that a value is secret, it is hidden whatever it looks like.
// Where nothing says so, the look decides: known beginnings (known.js), private keys (keys.js), and long random strings.
// When in doubt a rule hides. Ports, times, commit hashes, paths, UUIDs and counts stay readable (values.js).
import { privateKeys, publicBlocks } from "./keys.js";
import { KNOWN } from "./known.js";
import {
  ELSEWHERE,
  EXPLAINS,
  MAY_NAME,
  harmless,
  isCode,
  isRandom,
  jumps,
  kindOf,
  looksSecret,
  saysOf,
  stop,
  valueAt,
} from "./values.js";

const r = String.raw,
  /** A value of a command, in quotes or not. */
  WORD = r`("(?:\\.|[^"\\\n])*"?|'(?:''|[^'\n])*'?|[^\s"'|;&<>]+)`;

/** The place of a group of a match, without its quotes, when there is something to hide. */
function* group(m, n, offset = 0) {
  const raw = m[n];
  if (raw === undefined) return;
  const at = offset + m.index + m[0].lastIndexOf(raw),
    quote = /^["']/.exec(raw)?.[0] ?? "",
    text = quote ? raw.slice(1, raw.length > 1 && raw.endsWith(quote) ? -1 : undefined) : raw;
  if (!harmless(text, "sure", { quoted: Boolean(quote) })) yield [at + quote.length, at + quote.length + text.length];
}

// ---- a name, a sign and a value -------------------------------------------------------------------

/** session:727cd665, the short number by which a program names one of its sessions. A secret one is longer. */
const SHORT_SESSION = /\bsess(?:ion)? (?=\d*[a-f])[\da-f]{6,12}$/i;
const SIGN = /=>|:=|={1,3}|!==?|[:：＝](?!:|\/\/)/g,
  /** What may stand between a name and its sign: closing quotes and brackets, marks of Markdown, spaces. */
  BETWEEN = /(?:\\{0,3}["'`\])*]){0,4}[ \t]{0,40}$/,
  /** The name right before a sign: one word, or up to six in a sentence, with a remark in brackets. */
  NAME =
    /(?:^|[^\p{L}\p{N}_$.-]|[\])]\.)(-{0,2}[\p{L}_$][\p{L}\p{M}\p{N}_$.-]*(?: [\p{L}\p{N}][\p{L}\p{M}\p{N}_.@-]*){0,5})(?:\s?\([^()\n]{0,30}\))?$/u,
  /** What may stand before a name that begins its line: a frame, a place from a search, a line number, a sign of a change, a list mark. */
  LEAD =
    /^[\s│┃|>]*(?:[\w./\\-]+:\d+[:-]\s*|[\w./-]+\.\w+:\s*|\d+[\s:│|]+)?[-+]?\s*(?:[-*•]\s+)?(?:(?:export|set|declare -\w+|typeset -\w+|ENV|ARG|const|let|var)\s+|\$env:|\$)?["']?$/;

/** KEY=value, "key": "value", key: value, --key=value, and "password for anna: value". */
function* named(s) {
  if (!MAY_NAME.test(s)) return;
  const signs = new RegExp(SIGN);
  for (let m; (m = signs.exec(s));) {
    if (s[m.index - 1] === ":") continue; // Type::name
    const lineStart = s.lastIndexOf("\n", m.index - 1) + 1,
      newline = s.indexOf("\n", m.index),
      lineEnd = newline < 0 ? s.length : newline,
      near = s.slice(Math.max(lineStart, m.index - 90), m.index);
    if (!MAY_NAME.test(near)) continue;
    // the user of an address (see addresses), a variable with a default, the name of a resource at Amazon
    if (/:\/\/[^\s/]*$|\$\{\w*$|\barn:[\w:/-]*$|\bchecksum\/\w*$/.test(near)) continue;
    const between = BETWEEN.exec(near)[0],
      name = NAME.exec(near.slice(0, near.length - between.length))?.[1],
      kind = name && (kindOf(name) ?? (saysOf(name) ? "sure" : null));
    if (!kind) continue;
    const at = m.index - between.length,
      from = m.index + m[0].length + /^[ \t]*\*{0,2}[ \t]*/.exec(s.slice(m.index + m[0].length, lineEnd))[0].length,
      value = valueOf(s, { name, kind, at, from, sign: m[0], between, lineStart, lineEnd });
    if (!value || (kind === "maybe" && SHORT_SESSION.test(`${name} ${s.slice(value.from, value.to)}`))) continue;
    yield [value.from, value.to];
    signs.lastIndex = Math.max(signs.lastIndex, value.to);
  }
}

function valueOf(s, { name, kind, at, from, sign, between, lineStart, lineEnd }) {
  const rest = s.slice(from, Math.min(lineEnd, from + 1000)).trimEnd(),
    lead = s.slice(lineStart, at - name.length);
  // Nothing on this line, a place to fill in, an object whose names are read one by one, or a list: see below()
  if (!rest || /^(?:<[^<>\n]*>|\([^()\n]*\)|\[|\{(?!\{?[\w.]+\}))/.test(rest)) return null;
  const colon = /[:：]$/.test(sign),
    compares = /==|!=|=>/.test(sign),
    inQuotes = /^\\*["'`]/.test(between),
    around = inQuotes ? "" : quoteAround(s, lineStart, at),
    inside = around && new RegExp(`${around}(?:export |set )?$`).test(lead) ? around : "", // the quote begins with the name
    first = LEAD.test(lead) && !compares && !inQuotes && !around,
    spaced = /\s$/.test(between) && /\s/.test(s[from - 1]),
    // Such a line holds nothing but the name and its value, so the value goes up to its end, also over spaces.
    whole =
      first && (colon || spaced || !/\s/.test(rest) || /[:+-]\s*$/.test(lead) || inListing(s, lineStart, lineEnd)),
    value = valueAt(s, from, lineEnd, { whole, inside, until: around }),
    many = /(?:tokens|secrets|passwords|credentials|keys|cookies)\d*$/i.test(name);
  if (compares && !value.quoted) return null;
  if (harmless(value.text, kind, { quoted: value.quoted, many })) return null;
  if (value.quoted) return value;
  if (
    !colon &&
    /(?:^|\s)(?:let|const|var|mut|val|final|static|if|this\.\w+|self\.\w+)\s/.test(`${lead}${name} `) &&
    !/^\d{4,}/.test(value.text)
  )
    return null; // code: let token = other
  if (!around && /\{$/.test(rest)) return null; // the beginning of a block
  if (
    colon
      ? isSentence(name, value.text, s.slice(value.to, Math.min(lineEnd, value.to + 100)).trim())
      : whole && isCode(value.text.split(/\s/)[0])
  )
    return null;
  return value;
}
/** "token: only with a badge" is the title of a test, "fix password: trim spaces" that of a commit. */
function isSentence(name, text, following) {
  const words = text.split(/\s+/),
    plain = words.every(w => /^[\p{L}'’,.;:!?()-]+$/u.test(w));
  if (words.length === 1) return Boolean(following) && (EXPLAINS.test(text) || (plain && !looksSecret(text)));
  const phrase = /^\S*(?:pass|kennwort)\S*$|(?:phrase|words|mnemonic|seed)/i.test(name); // may be words: "correct horse battery staple"
  return EXPLAINS.test(text) || (plain && !phrase);
}
/** The open quote in which this place of a line stands, or "". In a very long line only the last part is asked. */
function quoteAround(s, lineStart, at) {
  let open = "";
  for (let i = Math.max(lineStart, at - 400); i < at; i++) {
    const c = s[i];
    if (c === "\\") i++;
    else if (c === open) open = "";
    else if (!open && /["'`]/.test(c) && /[\s=(:,[{]/.test(s[i - 1] ?? " ")) open = c;
  }
  return open;
}
/** One of several lines that all read NAME=value, as env prints them. */
function inListing(s, lineStart, lineEnd) {
  const ASSIGNS = /^\s*(?:export )?[A-Za-z_][\w.]*=/;
  return (
    ASSIGNS.test(s.slice(s.lastIndexOf("\n", lineStart - 2) + 1, Math.max(0, lineStart - 1))) ||
    ASSIGNS.test(s.slice(lineEnd + 1, lineEnd + 80))
  );
}

/** A name whose value stands further down: alone on the next line, as a list in brackets, or as a block in YAML. */
function* below(s) {
  if (!MAY_NAME.test(s)) return;
  const HEAD = /^([^\n]*?)["'`*]*[ \t]*([:=：])[ \t]*(?:(\[)[^\n]*|([|>][-+]?\d?)|["'`*]*)[ \t]*$/gm;
  for (const m of s.matchAll(HEAD)) {
    const name = MAY_NAME.test(m[1]) && NAME.exec(m[1].slice(-90))?.[1];
    if (!name || kindOf(name) !== "sure") continue;
    const next = m.index + m[0].length + 1;
    if (m[3]) yield* list(s, m.index + m[0].indexOf("[", m[1].length) + 1);
    else if (m[4]) yield* block(s, next, /^[\s│┃]*/.exec(m[0])[0].length);
    else if (!/^(?:enter|type|repeat|retype)\b/i.test(name)) yield* nextLine(s, next, name, m[2] === "="); // whoever asks for a password does not show it
  }
}
function* list(s, from) {
  const end = stop(/\]/, s, from, Math.min(s.length, from + 4000));
  for (const m of s.slice(from, end).matchAll(/(["'])((?:\\.|(?!\1)[^\\\n])+)\1/g))
    if (!harmless(m[2], "sure", { quoted: true }) && !/^[A-Z][A-Z0-9_]+$|^[a-z]+(?:_[a-z]+)+$/.test(m[2]))
      yield [from + m.index + 1, from + m.index + m[0].length - 1];
}
function* block(s, from, indent) {
  for (const line of s.slice(from).split("\n")) {
    const own = /^[\s│┃]*/.exec(line)[0].length;
    if (line.trim() && own <= indent) return;
    if (line.trim()) yield [from + own, from + line.trimEnd().length];
    from += line.length + 1;
  }
}
function* nextLine(s, from, name, assigned) {
  const m = /^(?:[ \t│┃]*\n)?([ \t│┃>]*(?:[-*•][ \t]+)?)([^\n]+)/.exec(s.slice(from, from + 400));
  if (!m) return;
  const text = m[2].replace(/[\s│┃]+$/, ""),
    quote = /^["'`]/.exec(text)?.[0] ?? "",
    value = quote ? text.slice(1).replace(/["'`][;,]?$/, "") : text,
    at = from + m[0].length - m[2].length + quote.length;
  if (/^[+-]?\s*[\w"'.-]+\s*:(?:\s|$)|^[$#%>❯]\s|^[-=─]+$|[:{]$/.test(text)) return; // another name, a prompt, a rule
  if (assigned && !quote && (/=/.test(value) || !looksSecret(value))) return; // NAME= alone is an empty one
  if (/\s/.test(value) && !/(?:phrase|mnemonic|words)/i.test(name)) return;
  if (!harmless(value, "sure", { quoted: Boolean(quote), many: /s$/.test(name) })) yield [at, at + value.length];
}

/** Names that take their value without a sign: --password x, password "x", ENV TOKEN x, and a row with a name and a value. */
function* flagged(s) {
  for (const m of s.matchAll(new RegExp(r`(?<![\w-])--?([A-Za-z][\w-]*)[ \t]+(?!-)${WORD}`, "g")))
    if (kindOf(m[1]) === "sure" || /^(?:[\w-]*pass|auth|pin|[\w-]*creds)$/.test(m[1]))
      if (
        !NO_ARGUMENT.test(m[2]) &&
        !(m[1] === "auth" && !/[:\d]/.test(m[2])) &&
        !(/cookie/.test(m[1]) && !m[2].includes("=")) &&
        !asksItself(s, m)
      )
        yield* group(m, 2);
  for (const m of s.matchAll(/["']--?([\w-]+)["']\s*,\s*("[^"\n]+"|'[^'\n]+')/g))
    if (kindOf(m[1]) === "sure" || /pass$/.test(m[1])) yield* group(m, 2); // the same as a list
  for (const m of s.matchAll(
    new RegExp(
      r`\b(?:setx|set -[gxUl]+|ENV|ARG|setenv|configure set|config set|secret set)[ \t]+(\S+)[ \t]+(?![-=])${WORD}`,
      "g",
    ),
  ))
    if (kindOf(m[1]) === "sure") yield* group(m, 2);
  for (const m of s.matchAll(
    /\b(?:password|passwd|passphrase|psk|identified by|securestring(?: -string)?)[ \t]+("[^"\n]{2,}"|'(?:''|[^'\n]){2,}')/gi,
  ))
    yield* group(m, 1);
  for (const m of s.matchAll(/^[ \t]*(?:requirepass|masterauth)[ \t]+(\S+)/gm)) yield* group(m, 1); // redis.conf
  for (const m of s.matchAll(/\b(?:login|user(?:name)?|account)[ \t]+\S+\s+(?:password|passwd)[ \t]+(\S+)/g))
    yield* group(m, 1); // .netrc
  // "spring.datasource.password x" and "PASS x": one space says less, so here the value has to look like one
  const ONE_SPACE = /^[^\w\n]*([\w.-]+) (\S+)$/,
    ROW =
      /^\s*[│┃|]?\s*([\p{L}_][\p{L}\p{N}_.-]{1,40}(?: [\p{L}\p{N}_.-]{1,20}){0,3})(?:\s*[│┃|]\s*|\s{2,}|\t+)([^\s│┃|]+)\s*[│┃|]?\s*$/u;
  for (const [at, line] of linesWith(s, MAY_NAME)) {
    const one = ONE_SPACE.exec(line),
      row = one ? null : ROW.exec(line);
    if (one && (kindOf(one[1]) === "sure" || one[1] === "PASS") && looksSecret(one[2])) yield* group(one, 2, at);
    if (row && kindOf(row[1]) === "sure") yield* group(row, 2, at);
  }
}
/** The lines in which something stands, as [where they begin, text]. */
function* linesWith(s, what) {
  let at = 0;
  for (const line of s.split("\n")) {
    if (line.length < 2000 && what.test(line)) yield [at, line];
    at += line.length + 1;
  }
}

/** Where the secret lies, or the words after a flag in an explanation. */
const NO_ARGUMENT = /^(?:pass|env|file|fd):|^(?:via|option|flag|argument|parameter|is|on|in|and|or|can|may|must)\b/;
/** "mysql --password shop": mysql asks for the password, and shop is the database. */
const asksItself = (s, m) =>
  m[1] === "password" && /\b(?:mysql|mariadb)[\w-]*[^\n|;&]*$/.test(s.slice(s.lastIndexOf("\n", m.index) + 1, m.index));

/** Name and value as two fields, {"name": "DB_PASSWORD", "value": "x"}, or as <password>x</password>. */
function* paired(s) {
  const FIELDS = new RegExp(
    r`\b(?:name|key|id)["']?\s*[:=]\s*(["']?)([\w.-]+)\1[\s,;]*["']?value["']?\s*[:=][ \t]*("(?:\\.|[^"\\\n])*"|'[^'\n]*'|[^\s,}>]+)`,
    "gi",
  );
  for (const m of s.matchAll(FIELDS)) if (kindOf(m[2]) === "sure") yield* group(m, 3);
  for (const m of s.matchAll(/\bvalue=("[^"\n]*"|'[^'\n]*')\s+(?:name|key|id)=["']([\w.-]+)["']/gi))
    if (kindOf(m[2]) === "sure") yield* group(m, 1);
  for (const m of s.matchAll(/\(\s*(["'])([\w.-]{2,60})\1\s*,\s*("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g))
    if (kindOf(m[2]) === "sure") yield* group(m, 3); // define("DB_PASSWORD", "x")
  for (const m of s.matchAll(/["']([\w.-]{2,60})["']\]?\s*=>\s*string\(\d+\)\s*("[^\n]*")/g))
    if (kindOf(m[1]) === "sure") yield* group(m, 2); // var_dump
  for (const m of s.matchAll(/\bname="([\w.-]{2,60})"[^\n]*\n(?:[\w-]+:[^\n]*\n)*\n([^\n]+)/g))
    if (kindOf(m[1]) === "sure") yield* group(m, 2); // a form that is sent
  for (const m of s.matchAll(/##vso\[task\.setvariable variable=([\w.-]+)([^\]\n]*)\]([^\n]+)/g))
    if (kindOf(m[1]) === "sure" || /issecret=true/i.test(m[2])) yield* group(m, 3);
  for (const m of s.matchAll(/::add-mask::([^\n]+)/g)) yield* group(m, 1);
  for (const m of s.matchAll(/<([\w:.-]{2,60})(?:\s[^<>\n]*)?>([^<>\n]+)<\/\1>/g))
    if (kindOf(m[1]) === "sure") yield* group(m, 2);
}

const SAID_ELSEWHERE = r`(?<![a-z])(?:${ELSEWHERE})[ \t:：]*(?:(?:es|est|é|ist|это|是|है|হল|ہے|هي|هو)[ \t:：]*)?["'“«]?([!-~]{6,})`;
/** "Your password is x", "the code is 123 456", and the codes listed below "Recovery codes". */
function* said(s) {
  const SAID =
    /\b(?:password|passphrase|passcode|pin|token|secret|otp|(?:api|access|secret|private|encryption|recovery|licen[cs]e) key|(?:verification|security|one-time|login|log-in|sign-in|signin|access|confirmation|device|recovery|2fa|mfa|authentication|authorization|pairing) code)(?: for [\w.@-]+)? (?:is|was|=|has been set to|changed to|set to)(?: now)?:?\s+(["'`“]?)(\d{3}[ -]\d{3}\b|[^\s"'`”]+)/gi;
  for (const m of s.matchAll(SAID)) {
    const value = m[2].replace(/[.,;:!?)]+$/, ""),
      at = m.index + m[0].length - m[2].length;
    if (
      m[1]
        ? !harmless(value, "sure", { quoted: true })
        : (looksSecret(value) && !isCode(value)) || /^\d[\d -]{3,}$/.test(value)
    )
      yield [at, at + value.length];
  }
  // in other languages: 密码是 x, mi clave es x, पासवर्ड x है
  for (const m of s.matchAll(new RegExp(SAID_ELSEWHERE, "gi"))) {
    const value = m[1].replace(/[.,;:!?)"']+$/, "");
    if (looksSecret(value) && !isCode(value)) yield* group({ 0: m[0], 1: value, index: m.index }, 1);
  }
  for (const m of s.matchAll(/\byour [\w ]{0,40}code(?: is|:)\s+((?=[A-Z-]*\d)[A-Z\d-]{4,10})\b/gi)) yield* group(m, 1);
  // WDJB-MJHT, as a program asks for it in the browser
  for (const m of s.matchAll(/\bcodes?\b[^\n]{0,40}?\s([A-Z0-9]{4}-[A-Z0-9]{4})(?![\w-])/g)) yield* group(m, 1);
  for (const m of s.matchAll(/^[^\n]*\b(?:recovery|backup|scratch|one-time) (?:pass)?codes?\b[^\n]*$/gim))
    yield* codes(s, m.index + m[0].length + 1);
}
function* codes(s, at) {
  let others = 0;
  for (const line of s.slice(at, at + 2000).split("\n")) {
    const words = [...line.matchAll(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g)].filter(w => !/^\d{1,2}$/.test(w[0])); // 1. 2. 3.
    if (words.length && words.every(([w]) => w.length >= 6 && /[\d-]/.test(w)))
      for (const w of words) yield [at + w.index, at + w.index + w[0].length];
    else if (words.length && ++others > 2) return;
    at += line.length + 1;
  }
}

// ---- tables and files that say it once for many values --------------------------------------------

/** The column under TOKEN or password, drawn with | or │, parted by tabs, commas or semicolons, or by spaces under capitals. */
function* columns(s) {
  if (!MAY_NAME.test(s)) return;
  const lines = [];
  let start = 0;
  for (const text of s.split("\n")) {
    lines.push({ text, start });
    start += text.length + 1;
  }
  for (const [i, { text }] of lines.entries()) {
    if (!MAY_NAME.test(text)) continue;
    const ruled = isRule(lines[i + 1]?.text ?? ""),
      sign = [/[│┃|]/, /\t/, /,/, /;/].find((part, n) => text.split(part).length > (ruled || n === 2 ? 1 : 2));
    const single = /^\s*-{3,}\s*$/.test(lines[i + 1]?.text ?? ""); // one column of psql
    if (sign || single) yield* partedColumns(lines, i, sign ?? /\n/);
    else if (/^[A-Z][A-Z0-9_-]*(?:\s+[A-Z][A-Z0-9_-]*)*\s{2,}[A-Z][A-Z0-9_ -]+$/.test(text.trim()))
      yield* spacedColumns(lines, i);
  }
}
/** The line under the head of a table. */
const isRule = text => /[-=─━]{3}/.test(text) && /^[\s\-+=─━┼├┤╋┠┨|│:]+$/.test(text);
/** The cells of a line, as [from, text]. In quotes a comma is no end. */
function cellsOf(line, sign) {
  const cells = [],
    drawn = /[│┃|]/.test(line); // there a quote is a letter like any other
  let from = 0,
    quoted = false;
  for (let i = 0; i <= line.length; i++) {
    if (line[i] === '"' && !drawn) quoted = !quoted;
    if (i < line.length && (quoted || !sign.test(line[i]))) continue;
    cells.push([from, line.slice(from, i)]);
    from = i + 1;
  }
  return cells;
}
const unquoted = s => s.trim().replace(/^["']|["']$/g, "");
function* partedColumns(lines, head, sign) {
  const names = cellsOf(lines[head].text, sign).map(([, text]) => unquoted(text));
  if (
    (names.filter(Boolean).length < 2 && sign.source !== "\\n") ||
    !names.every(n => /^[\p{L}\p{N}_ .-]{0,30}$/u.test(n) && n.split(" ").length <= 3)
  )
    return;
  const telling = names.flatMap((n, i) => (kindOf(n) === "sure" ? [i] : []));
  if (!telling.length) return;
  for (const { text, start } of lines.slice(head + 1)) {
    if (isRule(text)) continue;
    const cells = cellsOf(text, sign);
    if (cells.length !== names.length || !text.trim() || /^\(\d+ rows?\)/.test(text)) return;
    for (const n of telling) yield* cellValue(start, cells[n]);
  }
}
function* cellValue(start, [from, text]) {
  const value = unquoted(text),
    at = start + from + text.indexOf(value);
  if (!harmless(value, "sure", { quoted: true })) yield [at, at + value.length];
}
/** INSERT INTO people (name, password) VALUES ('anna', 'x'), (...) */
function* inserts(s) {
  for (const m of s.matchAll(/\binsert\s+into\s+[^\s(]+\s*\(([^()]{1,1000})\)\s*values\s*/gi)) {
    const telling = m[1].split(",").flatMap((n, i) => (kindOf(n.replace(/[`"'\s]/g, "")) === "sure" ? [i] : []));
    if (!telling.length) continue;
    const ROW = /\s*,?\s*\(((?:'(?:''|\\.|[^'\\])*'|"[^"]*"|[^()'"])*)\)/y;
    ROW.lastIndex = m.index + m[0].length;
    for (let row; (row = ROW.exec(s));) {
      const cells = [...row[1].matchAll(/(?:'(?:''|\\.|[^'\\])*'|"[^"]*"|[^,'"])+/g)].map(c => [c.index, c[0]]);
      for (const n of telling) if (cells[n]) yield* cellValue(row.index + row[0].length - 1 - row[1].length, cells[n]);
    }
  }
}
function* spacedColumns(lines, head) {
  const telling = [...lines[head].text.matchAll(/\S+(?: \S+)*/g)]
    .filter(m => kindOf(m[0]) === "sure")
    .map(m => m.index);
  for (const { text, start } of lines.slice(head + 1)) {
    if (!text.trim()) return;
    for (const at of telling) {
      const value = /^\S*/.exec(text.slice(at))[0];
      if (!/\S/.test(text[at - 1] ?? " ") && !harmless(value, "sure")) yield [start + at, start + at + value.length];
    }
  }
}

/** A Secret of Kubernetes: every value in it, whatever its name. */
function* kubernetes(s) {
  if (!/\bkind["']?\s*:\s*["']?Secret\b/.test(s)) return;
  for (const head of s.matchAll(/^([ \t]*)["']?(?:data|stringData)["']?:[ \t]*\{?[ \t]*$/gm)) {
    let at = head.index + head[0].length + 1;
    for (const line of s.slice(at).split("\n")) {
      const m = /^(\s+["']?[\w.-]+["']?\s*:\s*["']?)([^\s"',]+)/.exec(line);
      if (!m || /^\s*/.exec(line)[0].length <= head[1].length) break;
      if (!harmless(m[2], "sure", { quoted: true })) yield [at + m[1].length, at + m[0].length];
      at += line.length + 1;
    }
  }
}

// ---- headers, addresses, commands -----------------------------------------------------------------

/** Authorization, Cookie and Set-Cookie with all that follows; the kind, as in "Bearer", stays. */
function* headers(s) {
  for (const m of s.matchAll(
    /(["'`]?)\b(?:(?:proxy-)?authorization|(?:set-)?cookie)(["'`]?)\s*(?:[:=]|=>)\s*(["'`]?)(?=\S)/gi,
  )) {
    const from = m.index + m[0].length,
      newline = s.indexOf("\n", from),
      lineEnd = newline < 0 ? s.length : newline,
      quote = m[3] || (m[2] ? "" : m[1] || quoteAround(s, s.lastIndexOf("\n", m.index) + 1, m.index)),
      to = quote ? stop(new RegExp(quote), s, from, lineEnd) : lineEnd,
      text = s.slice(from, to).replace(/[\s│┃]+$/, ""),
      scheme = /^(?:basic|bearer|token|digest|negotiate|apikey|aws4-hmac-sha256)\s+(?=\S)/i.exec(text)?.[0] ?? "",
      value = text.slice(scheme.length),
      isText = !scheme && (EXPLAINS.test(value) || /^[a-z]+(?: [a-z]+)*$/i.test(value)); // "authorization: not needed here"
    if (!isText && !harmless(value, "sure", { quoted: Boolean(quote) }))
      yield [from + scheme.length, from + text.length];
  }
  for (const m of s.matchAll(/\b(?:bearer|basic)[ \t]+([\w.~+/=-]{6,})/gi))
    if (looksSecret(m[1]) || m[1].length >= 30) yield* group(m, 1);
}

/** The password in scheme://user:password@host, secrets behind the "?", and webhooks, whose address is the secret. */
function* addresses(s) {
  const HOOK =
    /^(?:hooks\.slack\.com\/(?:services|workflows|triggers)\/|(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/|[\w.-]+\.webhook\.office\.com\/|maker\.ifttt\.com\/trigger\/|hooks\.zapier\.com\/hooks\/)(?!\[hidden\])/i;
  for (const m of s.matchAll(/(?<![a-z0-9+.-])[a-z][a-z0-9+.:-]{0,30}:\/\/([^\s"'`<>│┃]+)/gi)) {
    const rest = m[1],
      at = m.index + m[0].length - rest.length,
      host = /^[^/?#]*/.exec(rest)[0],
      colon = rest.indexOf(":");
    // A password may hold a "/" or an "@", so it goes up to the last "@", unless what stands before the "/" is a host with its port.
    const user = host.includes("@")
      ? host.lastIndexOf("@")
      : host.includes(":") && !/:\d{1,5}$/.test(host)
        ? rest.lastIndexOf("@")
        : -1;
    if (colon >= 0 && colon < user) {
      const password = rest.slice(colon + 1, user);
      if (/^(?:password|secret|token|pass)$/.test(password) || !harmless(password, "sure", { quoted: true }))
        yield [at + colon + 1, at + user];
    } else if (user >= 12 && looksSecret(rest.slice(0, user))) yield [at, at + user];
    for (const q of rest.matchAll(/[?&;#]([\w.-]{1,40})=(\{[^}\s]*\}|[^&;#\s]+)/g))
      if (
        kindOf(q[1]) === "sure" ||
        /^(?:key|sig|signature|code|auth|x-(?:amz|goog)-(?:signature|credential|security-token))$/i.test(q[1])
      )
        if (!harmless(q[2], "sure", { quoted: true }))
          yield [at + q.index + q[1].length + 2, at + q.index + q[0].length];
    const hook = HOOK.exec(rest);
    if (hook) yield [at + hook[0].length, at + rest.length];
  }
  // the same without a scheme: user:password@tcp(host), user:password@host.example
  const BARE =
    /(?<![\w./@:-])(?!(?:npm|file|link|patch|workspace|docker|git|ssh|https?|mailto|sips?|xmpp|acct):)[\w.-]{1,60}:([^\s:@/"'`]{3,200})@(?:tcp\(|unix\(|(?!sha\d)[a-z][\w-]*(?:\.[\w-]+|:\d))/gi;
  for (const m of s.matchAll(BARE)) {
    const at = m.index + m[0].indexOf(":") + 1;
    if (!harmless(m[1], "sure", { quoted: true })) yield [at, at + m[1].length];
  }
}

/** An option of a command: the command stands before it, also some lines above when they end with "\\". */
const option = (command, name) => r`${name}(?<=\b(?:${command})\b(?:[^\n|;&]|\\\n){0,400}?\s${name})`;
/** Commands that take a password in a way of their own. */
const COMMANDS = [
  option("mysql\\w*|mariadb[\\w-]*", "-p") + r`(?=\S)${WORD}`,
  r`\bsshpass\s+-p\s*${WORD}`,
  option("redis-cli", "-a") + r`\s*${WORD}`,
  option("snmp\\w+", "-[AX]") + r`\s+${WORD}`,
  option("(?:docker|podman|nerdctl|helm|buildah|skopeo|az|oc|cf)\\b[^\\n|;&]{0,200}?\\blogin", "-p") + r`\s+${WORD}`,
  option("mongo\\w*|clickhouse-client|rabbitmqadmin|sqlcmd|twine|nuget", "-[pP]") + r`\s+${WORD}`,
  option("7za?|rar|unrar", "-h?p") + r`(?=\S)${WORD}`,
  option("(?:un)?zip|mosquitto_\\w+", "-P") + r`\s*${WORD}`,
  option("ldap\\w+", "-w") + r`\s+${WORD}`,
  option("openssl", "-[kK]") + r`\s+${WORD}`,
  option("openssl", "-pass(?:in|out)?") + r`\s+["']?pass:${WORD}`,
  option("ssh-keygen", "-[NP]") + r`\s+${WORD}`,
  option("gh\\s+secret\\s+set", "(?:-b|--body)") + r`[ =]${WORD}`,
  r`\bhtpasswd\s+-\w*b\w*\s+\S+\s+\S+\s+${WORD}`,
  r`\bnet\s+user\s+\S+\s+(?!\/)${WORD}`,
  r`\bnet\s+use\s+[^\n]*?\\\\\S+\s+(?!\/)${WORD}`,
  r`\brabbitmqctl\s+(?:add_user|change_password|authenticate_user)\s+\S+\s+${WORD}`,
  r`\bmc\s+(?:alias\s+set|config\s+host\s+add)\s+\S+\s+\S+\s+\S+\s+${WORD}`,
  r`\bconnect\s+to\s+\S+\s+user\s+\S+\s+using\s+${WORD}`, // db2
  r`\bvault\s+login\s+(?!-)${WORD}`,
  r`\b(?:poetry|composer)\s+config\s+(?:-\S+\s+)*(?:http-basic\.\S+\s+\S+|(?:pypi-token|github-oauth|gitlab-token|bearer)\.\S+)\s+${WORD}`,
  r`\brclone\s+obscure\s+${WORD}`,
  r`\b(?:echo|printf)\s+(?:-\w+\s+|'%s(?:\\n)?'\s+)?${WORD}\s*\|[^\n]{0,200}(?:--password-stdin|--with-token|\bsudo\s+(?:-S|--stdin)|\bpasswd\b|\bsecrets?\s+(?:create|put|set|versions))`,
  r`\bsudo\s+-S[^\n]{0,80}<<<\s*${WORD}`,
  r`\b(?:sqlplus\b[^\n|;&]{0,200}?|conn(?:ect)?)\s["']?[\w.-]+\/("[^"\n]+"|[^\s@"'\/]+)@`,
  r`\blftp\b[^\n|;&]{0,200}?\s-u\s+["']?[^\s,"']+,([^\s"']+)`,
  r`\bPWD=\{([^}\n]+)\}`, // ODBC
  r`^[^\n]{0,60}> ?AUTH\s+(?:[\w.-]+\s+(?=["'\w]))?${WORD}\s*$`, // redis-cli
  r`^[^\n]{0,30}?\b[A-Za-z]*\d+\s+LOGIN\s+(?:"[^"\n]*"|[\w.@-]+)\s+("[^"\n]*"|\S+)\s*$`, // IMAP
  r`^[^:\s]+:(?:\d{2,5}|\*):[^:\n]*:[^:\n]*:((?:\\.|[^\s:])+)$`, // .pgpass
].map(rule => new RegExp(rule, "gm"));
/** Functions that take a name and then a password. */
const TEXT = r`("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')`,
  CALLS = [
    r`(?:\.login|Basic_?Auth(?:entication)?|NetworkCredential|UsernamePasswordCredentials|PasswordAuthentication)\(\s*(?:${TEXT}|[\w.]+)\s*,\s*${TEXT}`,
    r`(?:PlainAuth|\bPDO(?:->__construct)?|mysqli?(?:_connect|->__construct)?|getConnection)\(\s*${TEXT}\s*,\s*${TEXT}\s*,\s*${TEXT}`,
  ].map(rule => new RegExp(rule, "gi"));
/** Commands that take name:password. The name stays. */
const LOGINS = [
  option("curl|wget|https?|xh", "(?:-u|--user|--proxy-user|-U|-a|-\\w{1,6}u)") + r`[ =]?${WORD}`,
  r`\b(?:echo|printf)\s+${WORD}\s*\|[^\n]{0,60}\bchpasswd\b`,
  option("smbclient", "-U") + r`\s*${WORD}`,
  r`^\[?[\w.-]+\.\w+\]?(?::\d+)?[ \t]+([\w.@+-]+:(?!\/\/)\S{6,})$`, // what a mail server logs in with
  r`^\s*-?-?(?:proxy-)?user\s*[=: ]\s*("[^"\n]*"|\S+)\s*$`, // .curlrc
].map(rule => new RegExp(rule, "gm"));
function* commands(s) {
  for (const rule of COMMANDS) for (const m of s.matchAll(rule)) yield* group(m, 1);
  for (const rule of CALLS) for (const m of s.matchAll(rule)) yield* group(m, m.length - 1);
  for (const rule of LOGINS)
    for (const m of s.matchAll(rule)) {
      const both = m[1].replace(/^["']|["']$/g, ""),
        cut = both.search(/[:%]/) + 1,
        password = both.slice(cut),
        at = m.index + m[0].lastIndexOf(m[1]) + m[1].indexOf(both) + cut;
      if (cut > 1 && !/^\d+:\d+$/.test(both) && !harmless(password, "sure", { quoted: true }))
        yield [at, at + password.length];
    }
}

/** What a command prints that has nothing else to say than a secret: the line below it. */
const PRINTS = [
  r`printenv\s+(\w+)[^\n]*`,
  r`echo\s+["']?\$\{?(\w+)\}?["']?`,
  r`pass\s+(?:show\s+)?(?!(?:ls|insert|edit|git|init|rm|mv|cp|find|grep|generate)\b)[\w./@-]+`,
  r`security\s+find-(?:generic|internet)-password\b[^\n]*\s-w\b[^\n]*`,
  r`(?:gopass|secret-tool\s+lookup|op\s+read|bw\s+get\s+(?:password|totp)|keyring\s+get)\s[^\n]*`,
  r`vault\s+(?:kv\s+get|read)\s[^\n]*-field[= ][^\n]*`,
  r`aws\s+(?:secretsmanager\s+get-secret-value|ecr\s+get-login-password|ssm\s+get-parameter\b[^\n]*--with-decryption)\b[^\n]*`,
  r`gcloud\s+(?:auth\s+(?:application-default\s+)?print-(?:access|identity)-token|secrets\s+versions\s+access)\b[^\n]*`,
  r`(?:gh|glab)\s+auth\s+token\b[^\n]*`,
  r`kubectl\s[^\n]*\bsecrets?\b[^\n]*(?:jsonpath|go-template)[^\n]*[.{]data[^\n]*`,
  r`podman\s+secret\s+inspect\s+--showsecret\b[^\n]*`,
  r`(?:terraform|tofu)\s+output\s+(?:-\S+\s+)*(\w+)`,
  r`openssl\s+rand\b[^\n]*`,
  r`pwgen\b[^\n]*`,
  r`cat\s+[^\n|;]*(?:password|passwd|secret|token|vault[_-]?pass)[\w.-]*`,
  r`(?:p|print|puts|console\.log)[ (]\s*([\w.]*(?:\[["']\w+["']\])+|[\w.]+)\)?`,
].map(command => new RegExp(r`(?:[$%#>❯]|\(Pdb\)|^)\s*(?:sudo\s+)?${command}[ \t]*$`));
const PROMPT = /^[^\n]{0,80}?(?:[$%#❯]|[\w)\]:\\]>)\s+\S/,
  OTHER_OUTPUT = /^(?:error|fatal|usage|warning|cat:|\w+:\s|[{}[\]<#-])|(?:^|\s)[$%#❯]\s|^\S+@\S+[:~]/i;
function* printed(s) {
  for (const [at, line] of linesWith(s, PROMPT)) {
    const from = at + line.length + (line.endsWith("\\") ? 0 : 1);
    if (from >= s.length || line.endsWith("\\")) continue;
    const value = s.slice(from).split("\n", 1)[0].trim();
    if (!value || OTHER_OUTPUT.test(value)) continue;
    const known = PRINTS.some(rule => {
      const m = rule.exec(line);
      return (
        m &&
        (!m[1] || kindOf(m[1].replace(/["'\]]+$/, "").replace(/\[["']/g, ".")) === "sure") &&
        !(/\bcat\s/.test(m[0]) && /\s/.test(value))
      );
    });
    // Any other command that speaks of a password, and answers with a single word that looks like one.
    const speaks =
      !/public/i.test(line) &&
      !/\s/.test(value) &&
      looksSecret(value) &&
      !/^[+-]?[\w./:-]+=|^[\w.-]+:|^[\w-]+\.[a-z]{1,5}$|^[0-9a-f-]{36}$|^\w+\/[\w./:-]+$/.test(value) &&
      /passw|secret|token|credential|api[-_]?key/i.test(line);
    if (/\bcat\s+\S*(?:secrets?|passw(?:or)?d\w*)$/.test(line) && /^[\w.@-]+:[^\s:]+$/.test(value)) {
      yield* accounts(s, from);
      continue;
    }
    if (!known && !speaks) continue;
    const begin = s.indexOf(value, from),
      quote = /^["']/.test(value) ? 1 : 0;
    if (!harmless(value, "sure", { quoted: true })) yield [begin + quote, begin + value.length - quote];
  }
}

/** A file of names and passwords: anna:secret, one in each line. */
function* accounts(s, at) {
  for (const line of s.slice(at, at + 4000).split("\n")) {
    const m = /^([\w.@-]+):([^\s:]+)$/.exec(line.trim());
    if (!m) return;
    yield* group(m, 2, at + line.indexOf(m[0]));
    at += line.length + 1;
  }
}

// ---- by their look --------------------------------------------------------------------------------

/** A known beginning stands at the beginning of a word, also behind a \n that is written out, as in JSON. */
const KNOWN_TOKEN = new RegExp(r`(?:(?<![A-Za-z0-9_])|(?<=\\[nrt]))(?:${KNOWN.map(k => `(?:${k})`).join("|")})`, "g");
function* tokens(s) {
  for (const m of s.matchAll(KNOWN_TOKEN)) {
    const stands = /[xX*]{8}|(.)\1{11}/.test(m[0]); // ghp_xxxxxxxx stands for one and is none
    const from = m.index + (m[0].startsWith("bot") ? 3 : 0);
    if (!stands) yield [from, m.index + m[0].length];
  }
}

/**
 * A password that somebody thought up: a word in quotes, or alone on its line, with letters, a digit, and a sign between them
 * that other texts seldom have there, as in Fog!2Wind. Addresses of people, versions, colours and patterns are none.
 */
function* thoughtUp(s) {
  const WORD = /(?<=[\s(=,:])(["'])([^\s"'`\\<>{}[\]|/]{8,40})\1|^[ \t]*([^\s"'`\\<>{}[\]|/]{8,40})[ \t]*$/gm,
    SIGNED = /[A-Za-z0-9_.)][!*+&#$%;^~?@]+[A-Za-z0-9_(]/;
  for (const m of s.matchAll(WORD)) {
    const text = m[2] ?? m[3];
    if (
      !SIGNED.test(text) ||
      !/\d/.test(text) ||
      !/[A-Za-z]{2}/.test(text) ||
      SIGNED_TEXT.some(what => what.test(text))
    )
      continue;
    const at = m.index + m[0].indexOf(text);
    yield [at, at + text.length];
  }
}
/** What else has letters, digits and signs. */
const SIGNED_TEXT = [
  /^[+-]?[\w.@-]+[:=,]/, // name=value, name:value: other rules know them
  /^[\w.+-]+@[\w.-]+$/, // somebody's address, or a package with its version
  /^v?\d+\.\d/, // 1.2.3+build
  /^[#$*.]|^--?\w|[*+?]$/, // a colour, a variable, a pattern, an option
  /%[sdif\d]|&\w+;|[?&]\w*=|;[qv]=/, // printf, &amp;, the questions of an address, a header
  /\w\(|\);?$|;$|::|\$[({\w]+\}?$/, // code
  /^[A-Za-z_][\w.]*(?:[+*%&]|&&)[\w.]+$/, // a + b
];

/** Long and random, and no secret: ids of payments and messages, checksums, public keys, pictures. */
const OPEN_ID =
    /^(?:evt|cus|pi|ch|in|sub|si|price|prod|acct|req|tok|pm|seti|txn|msg|run|call|toolu|chatcmpl|resp)[-_][A-Za-z0-9]+$|^[A-Z]{2}[0-9a-f]{32}$/,
  OPEN_BEGINNING = /^(?:sha\d{1,3}-|AAAA[A-Z]3Nz|AAAAE2Vj|AAAAG|iVBORw0KGgo|R0lGOD)/,
  BEFORE_OPEN =
    /(?:sha-?\d{1,3}[-:=]{1,2}|MD5:|h1:|;base64,|ssh-\w+ |ecdsa-\S+ |public[ -]?key["']?\s*(?:[:=]|\n)\s*["']?|(?:digest|checksum|integrity|etag|fingerprint|websocket-accept)["']?[:=]\s*["']?)$/i;
/** Nothing says what it is, but it is long and random. A "/" may belong to it, or part the folders of a path. */
function* randoms(s) {
  const open = publicBlocks(s);
  for (const m of s.matchAll(/[A-Za-z0-9_+-][A-Za-z0-9_+/-]{23,}={0,2}/g)) {
    const before = s.slice(Math.max(0, m.index - 40), m.index),
      pieces = m[0].split("/");
    if (OPEN_ID.test(m[0]) || OPEN_BEGINNING.test(m[0]) || BEFORE_OPEN.test(before)) continue;
    if (open.some(([from, to]) => m.index >= from && m.index < to)) continue;
    if (!/:\/\/\S*$/.test(before) && isRandom(m[0]) && pieces.every(p => p.length < 6 || jumps(p) >= 0.3)) {
      yield [m.index, m.index + m[0].length];
      continue;
    }
    let at = m.index;
    for (const piece of pieces) {
      if (isRandom(piece)) yield [at, at + piece.length];
      at += piece.length + 1;
    }
  }
}

export const RULES = [
  privateKeys,
  tokens,
  headers,
  addresses,
  commands,
  flagged,
  named,
  below,
  paired,
  said,
  printed,
  columns,
  inserts,
  kubernetes,
  thoughtUp,
  randoms,
];
