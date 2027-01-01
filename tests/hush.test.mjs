// What is hidden and what stays. The table is in cases.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { clean, hide, HIDDEN } from "../hush/mods/hush/redact.js";
import { made, read, READABLE, SECRET, TOKENS } from "./cases.mjs";

for (const [set, hides] of [
  [SECRET, true],
  [READABLE, false],
])
  for (const [group, texts] of Object.entries(set))
    test(`${hides ? "hides" : "leaves"}: ${group}`, async t => {
      for (const text of texts)
        await t.test(text.slice(0, 70).replace(/\n/g, "⏎"), () => {
          const { given, wanted } = read(text),
            out = hide(given);
          assert.equal(out.text, clean(wanted));
          assert.equal(hide(out.text).text, out.text, "a second time changes nothing");
          assert.equal(out.count > 0, hides);
        });
    });

test("719 more, written by somebody who did not know the rules", () => {
  const lines = readFileSync(new URL("./more-cases.jsonl", import.meta.url), "utf8")
    .trim()
    .split("\n");
  for (const line of lines) {
    const { given, wanted } = read(JSON.parse(line));
    assert.equal(hide(given).text, clean(wanted));
  }
  assert.equal(lines.length, 719);
});

// ---- lines that a program broke ------------------------------------------------------------------

const pieces = (text, width) => text.match(new RegExp(`[^\\n]{1,${width}}`, "g"));
/** What is left of a secret: its longest run of letters that can still be read, lines and frames apart. */
function left(secret, shown) {
  const read = shown.replaceAll(HIDDEN, "\u0001").replace(/[\s│]/g, "");
  for (let n = secret.length; n > 0; n--)
    for (let i = 0; i + n <= secret.length; i++) if (read.includes(secret.slice(i, i + n))) return n;
  return 0;
}
const WRAPPED = [
  ...Object.values(TOKENS).map(secret => ["got ", secret, " back, and go on"]),
  ["export DB_PASSWORD=", made("x9", 30), ""],
  ["the line before that says something, then password: ", "hunter2-and-more", ""],
  ["connect to postgres://shop:", made("q7", 20), "@db.example.com:5432/shop"],
  ["curl -s -H 'Authorization: Bearer ", made("z3", 50), "' https://api.example.com/v1/models"],
];
const BOXES = {
  "at the edge of the window": (text, width) => [pieces(text, width).join("\n"), width],
  "in a box": (text, width) => [
    pieces(text, width - 4)
      .map(l => `│ ${l.padEnd(width - 4)} │`)
      .join("\n"),
    width,
  ],
  "in the left of two columns": (text, width) => [
    pieces(text, width)
      .map(l => `${l.padEnd(width)}│ 12:30 all is well`)
      .join("\n"),
    width + 40,
  ],
};
for (const [where, box] of Object.entries(BOXES))
  test(`a secret broken ${where} is hidden in all its parts`, () => {
    for (const [before, secret, after] of WRAPPED)
      for (let width = 24; width <= 120; width++) {
        const out = (([text, columns]) => hide(text, { width: columns }))(box(before + secret + after, width));
        assert.ok(left(secret, out.text) < 4, `width ${width}, ${left(secret, out.text)} letters left\n${out.text}`);
      }
  });

test("a line that ends by itself is not joined to the next one", () => {
  const text = "API_KEY=abc123\nPORT=3000\necho done";
  assert.equal(hide(text, { width: 80 }).text, "API_KEY=[hidden]\nPORT=3000\necho done");
  // The terminal gives a line longer than its window in one piece, so this one ends where it ends.
  const long = `> Authorization: Bearer ${made("", 90)}\n> Accept: text/html`;
  assert.equal(hide(long, { width: 60 }).text, "> Authorization: Bearer [hidden]\n> Accept: text/html");
});

test("a line is as long as it is wide in the terminal", () => {
  const letters = new Intl.Segmenter(),
    BEFORE = [
      "中",
      "日本語の長い文 ",
      "한국어 ",
      "全角：ＡＢＣ　",
      "ok 👍🏽 ",
      "👨‍👩‍👧 und 🇩🇪 ",
      "❤️☎️1️⃣ ",
      "❤ ",
      "cafe\u0301 ",
      "e\u0301中👩🏽‍💻e\u0301 ",
    ],
    wide = letter =>
      /^(?:\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Hangul}|[：ＡＢＣ　の長])$|\ufe0f|\p{Emoji_Presentation}/u.test(
        letter,
      )
        ? 2
        : 1;
  /** Broken as a program does it: letter by letter, a wide one only where two columns are left. */
  const broken = (text, width) => {
    let out = "",
      column = 0;
    for (const { segment } of letters.segment(text)) {
      if (column + wide(segment) > width) ((out += "\n"), (column = 0));
      out += segment;
      column += wide(segment);
    }
    return out;
  };
  for (const before of BEFORE)
    for (const [name, secret] of [
      ["DB_PASSWORD=", "abcdef123"],
      ["password: ", "密码中文九个字母好"],
      ["got ", TOKENS.github],
    ])
      for (let width = 24; width <= 90; width += 3) {
        const text = broken("x".repeat(width % 17) + " " + before.repeat(1 + (width % 3)) + name + secret, width),
          out = hide(text, { width }).text;
        assert.ok(
          left(secret, out) < 2 || (secret === TOKENS.github && left(secret, out) < 4),
          `width ${width}\n${text}\n${out}`,
        );
      }
  const chinese = "中".repeat(30) + " DB_PASSWORD=";
  assert.equal(hide(broken(`${chinese}abcdef123`, 80), { width: 80 }).text, `${chinese}[hidden]\n[hidden]`);
});

test("signs that nobody sees split no token", () => {
  for (const unseen of ["\u200d", "\ufe0f", "\ufe0f\u200d", "\u200b"]) {
    const split = TOKENS.github.slice(0, 2) + unseen + TOKENS.github.slice(2);
    assert.equal(hide(`❤️ got ${split}`).text, "❤️ got [hidden]");
  }
});

// ---- promises -------------------------------------------------------------------------------------

test("the number says how many secrets there are, not how many marks", () => {
  assert.equal(hide("PORT=3000").count, 0);
  assert.equal(hide("API_KEY=abc123 PASSWORD=x9k2").count, 2);
  const [broken, width] = BOXES["in a box"](`token: ${TOKENS.github}`, 24);
  assert.equal(hide(broken, { width }).count, 1);
});

test("a long and hostile text takes its time evenly", () => {
  const long = [
    "a",
    "a.",
    "=",
    "[",
    '"',
    "{",
    "password",
    "password=",
    "://",
    "a:",
    "-p ",
    "│ ",
    "A1b",
    "-----BEGIN ",
    "\\",
  ];
  for (const part of long) {
    const start = performance.now();
    hide(part.repeat(40000 / part.length), { width: 100 });
    hide((part.repeat(100 / part.length) + "\n").repeat(400), { width: 100 });
    assert.ok(performance.now() - start < 2000, `${part}: ${Math.round(performance.now() - start)} ms`);
  }
});

test("only the end is given back, and a secret that begins above it stays hidden", () => {
  const key = [
    "-----BEGIN PRIVATE " + "KEY-----",
    ...Array.from({ length: 6 }, () => "word" + made("", 20, "big")),
    "-----END PRIVATE " + "KEY-----",
  ];
  const text = ["API_KEY=abc123", ...key, "PORT=3000", "done"].join("\n");
  assert.deepEqual(hide(text, { lines: 3 }), { text: "[hidden]\nPORT=3000\ndone", count: 1, cut: false });
  assert.deepEqual(hide(text, { lines: 2 }), { text: "PORT=3000\ndone", count: 0, cut: false });
  assert.equal(hide("a\nb\nc", { lines: 9 }).text, "a\nb\nc");
  assert.equal(hide("one\ntwo\nthree", { letters: 9 }).text, "two\nthree");
  assert.equal(hide("x".repeat(50), { letters: 9 }).text, "x".repeat(9));
});

test("the limit holds after hiding, and cuts through no letter and no mark", () => {
  const many = Array.from({ length: 3000 }, (_, i) => `a${i}=1 pw=x${i}`).join(" ");
  for (let letters = 50; letters < 90; letters++) {
    const { text } = hide(many, { letters });
    assert.ok(text.length <= letters && !/^(?:hidden|[hiden]*\])/.test(text), text);
    assert.equal(hide(many, { letters }).count, text.split(HIDDEN).length - 1);
  }
  for (const letter of ["👍", "👨‍👩‍👧", "👍🏽", "❤️", "e\u0301", "🇩🇪"])
    for (let letters = 20; letters < 40; letters++) {
      const { text } = hide(letter.repeat(30), { letters });
      assert.ok(text.length <= letters && text.isWellFormed() && letter.repeat(30).endsWith(text));
      assert.equal(text, letter.repeat(text.length / letter.length), `${letter} ${letters}`);
    }
});

test("where the beginning is out of sight, the first line is hidden", () => {
  const whole = hide("rse battery staple\nPORT=3000", { cut: true });
  assert.deepEqual(whole, { text: "[hidden]\nPORT=3000", count: 0, cut: true });
  assert.equal(hide("rse battery staple\nPORT=3000", { cut: true, lines: 1 }).cut, false, "it is not in sight");
  for (const rest of ["Lm4x9", "vXw9Lm4", "tery", "q7!", "ab/cd", "=="])
    assert.equal(hide(`${rest} goes on\nok`, { cut: "maybe" }).text, `${/\w/.test(rest) ? HIDDEN : rest} goes on\nok`);
  const long = made("q7", 50);
  assert.equal(
    hide(`${long.slice(0, 40)}\n${long.slice(40)}\nok`, { cut: "maybe", width: 40 }).text,
    "[hidden]\n[hidden]\nok",
  );
  for (const other of [
    "Loading the shop",
    "PORT=3000 x",
    "host: db",
    "2027-01-01T01:22:03Z ok",
    "12:30 ok",
    "/home/anna x",
    "~/shop x",
    "https://example.com/a x",
    "# The shop",
    "  two x",
    "│ a",
    "1834 x",
  ])
    assert.deepEqual(hide(`${other}\nok`, { cut: "maybe" }), { text: `${other}\nok`, count: 0, cut: false });
});

test("SERVICES.md lists exactly the services that have a rule", () => {
  const at = f => readFileSync(new URL(`../hush/${f}`, import.meta.url), "utf8"),
    names = lines => [...new Set(lines.flatMap(l => l[1].split(", ")))].sort();
  const rules = names([...at("mods/hush/known.js").matchAll(/^ {2}r`.*`, \/\/ (.+)$/gm)]);
  assert.deepEqual(names([...at("SERVICES.md").matchAll(/^\*\*.+:\*\* (.+)$/gm)]), rules);
  assert.ok(rules.length > 50, "the README says more than 50");
});
