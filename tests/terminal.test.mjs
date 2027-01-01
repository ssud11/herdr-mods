// What is read, kept and sent, with a stand-in for Herdr.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const herdr = (globalThis.herdr = {
  text: "",
  columns: 80,
  asked: [],
  answer: { code: 0, stdout: "", stderr: "" },
  panes: [],
  agents: [],
});
const STAND_IN = `
  const h = globalThis.herdr;
  export const hc = async args => (h.asked.push(args), args[0] === "read" ? { code: 0, stdout: JSON.stringify({ text: h.text }), stderr: "" } : h.answer);
  export const panes = () => h.panes;
  export const agents = () => h.agents;
  export const spaces = () => [{ id: "s1", tabs: [{ id: "tab1" }, { id: "tab2" }] }, { id: "s2", tabs: [{ id: "tab3" }] }];
  export const home = () => "/home/anna";
  export const terminalRows = () => ({ rows: [{ cells: Array.from({ length: h.columns }, () => ({ text: "", wide: false })) }] });`;
registerHooks({
  resolve: (name, context, next) =>
    name === "herdr" ? { url: "stand-in:herdr", shortCircuit: true } : next(name, context),
  load: (url, context, next) =>
    url === "stand-in:herdr" ? { format: "module", source: STAND_IN, shortCircuit: true } : next(url, context),
});
const { message, read, receivers, send } = await import("../hush/mods/hush/terminal.js");

beforeEach(() => {
  herdr.asked = [];
  herdr.answer = { code: 0, stdout: "", stderr: "" };
  herdr.panes = [
    {
      terminal: "t1",
      tab: "tab1",
      program: { name: "bash" },
      cwd: "/home/anna/shop",
      status: null,
      scroll: { total: 90, len: 48 },
    },
  ];
  herdr.agents = [];
});
const linesAsked = () => herdr.asked[0][herdr.asked[0].indexOf("--lines") + 1];

test("what is sent is what was shown, also when the terminal goes on", async () => {
  herdr.text = "PORT=3000\nAPI_KEY=abc123\n";
  const shown = await read("t1");
  herdr.text += "PASSWORD=later\n";
  assert.equal(shown.text, "PORT=3000\nAPI_KEY=[hidden]");
  assert.equal(shown.count, 1);
  assert.equal(await send("t2", shown.text), null);
  assert.deepEqual(herdr.asked[1], ["send", "t2", message("PORT=3000\nAPI_KEY=[hidden]")]);
  assert.ok(message(shown.text).endsWith(`\n\n${shown.text}`));
  assert.ok(!JSON.stringify([shown, herdr.asked]).match(/abc123|later/));
});

test("a shell is read with its history, an agent and a full-screen program only as they stand", async () => {
  await read("t1");
  assert.equal(linesAsked(), "400");
  for (const change of [{ status: "idle" }, { scroll: null }]) {
    herdr.asked = [];
    herdr.panes = [{ ...herdr.panes[0], status: null, scroll: {}, ...change }];
    await read("t1");
    assert.equal(linesAsked(), "0");
  }
});

test("a long text is cut above, and a secret that begins there stays hidden", async () => {
  const key = "-----BEGIN PRIVATE " + "KEY-----\n" + "QUJD\n".repeat(250) + "-----END PRIVATE " + "KEY-----";
  herdr.text = `first\n${key}\nlast`;
  assert.equal((await read("t1")).text, "first\n[hidden]\nlast");
  herdr.text = `PASSWORD=${"correct horse ".repeat(3000)}\nlast`; // its name is out of reach
  assert.equal((await read("t1")).text, "[hidden]\nlast");
  herdr.text = "PASSWORD=x1\n".repeat(4000);
  assert.ok((await read("t1")).text.length <= 16000);
  herdr.text = "one line of some length\n".repeat(5000);
  const { text } = await read("t1");
  assert.ok(text.split("\n").length === 200 && text.length <= 16000);
  herdr.text = "wide ".repeat(20000);
  assert.ok((await read("t1")).text.length <= 16000);
});

test("the first line is hidden when there is more above it than was read", async () => {
  herdr.text = "rse battery staple\nlast";
  assert.equal((await read("t1")).text, herdr.text);
  for (const [status, total] of [
    [null, 449],
    ["idle", 49],
  ]) {
    herdr.panes = [{ ...herdr.panes[0], status, scroll: { total, len: 48 } }];
    assert.equal((await read("t1")).text, "[hidden]\nlast");
  }
});

test("names and folders are hidden like the text", async () => {
  herdr.panes[0].name = "psql password=abc123";
  const { name, folder } = await read("t1");
  assert.deepEqual([name, folder], ["psql password=[hidden]", "~/shop"]);
});

test("agents: the nearest first, never the terminal itself, and told apart", () => {
  const agent = (address, tab, space, tab_name, name = "Claude Code") => ({
    address,
    tab,
    space,
    space_name: space,
    tab_name,
    pane_name: null,
    program: { name },
  });
  herdr.agents = [
    agent("t9", "tab3", "s2", "docs"),
    agent("t1", "tab1", "s1", "1"),
    agent("t3", "tab2", "s1", "2"),
    agent("t4", "tab1", "s1", "1", "Codex"),
  ];
  herdr.panes.push({ terminal: "t3", tab: "tab2", cwd: "/home/anna/api" });
  assert.deepEqual(receivers("t1"), [
    { address: "t4", label: "Codex" },
    { address: "t3", label: "Claude Code (~/api)" },
    { address: "t9", label: "Claude Code (docs)" },
  ]);
  herdr.agents = [
    agent("t3", "tab2", "s1", "docs"),
    agent("t9", "tab3", "s2", "docs"),
    { ...agent("t5", "tab3", "s2", "x"), pane_name: "Claude Code (docs)" },
  ];
  const labels = receivers("t1").map(a => a.label);
  assert.equal(new Set(labels).size, 3, labels.join());
});

test("a refusal is told in words", async () => {
  herdr.answer = { code: 1, stdout: "", stderr: '{"error":{"kind":"blocked","message":"t2 is blocked"}}' };
  assert.match(await send("t2", "x"), /waits for an answer/);
  herdr.answer = { code: 1, stdout: "", stderr: "no such terminal, token=abc123" };
  assert.equal(await send("t2", "x"), "no such terminal, token=[hidden]");
});
