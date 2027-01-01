// What a press in the window does, with a stand-in for Herdr and its elements.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

const h = (globalThis.window_ = { texts: [], sent: [], answers: [], pressed: {}, said: [], clipboard: [] });
const STAND_IN = {
  "gpui-kit": `
    const h = globalThis.window_;
    /** An element takes every call. It remembers what a press on its id does, and its words. */
    export const div = () => { let id; const e = new Proxy({}, { get: (_, name) => (...a) => {
      if (name === "id") id = a[0];
      if (name === "when" && a[0]) a[1](e);
      if (name === "on_click" || name === "on_key_down") h.pressed[id] = a[0];
      for (const x of a.flat()) if (name.startsWith("child") && typeof x === "string") h.said.push(x);
      return e; } }); return e; };
    export const svg = div;
    export class View {}`,
  "gpui-base": `export { div as h_flex, div as v_flex } from "gpui-kit"; export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };`,
  herdr: `
    const h = globalThis.window_;
    export const hc = async args => args[0] === "read" ? { code: 0, stdout: JSON.stringify({ text: h.texts.shift() }) }
      : (h.sent.push(args), new Promise(answer => h.answers.push(answer)));
    export const agents = () => [{ address: "t2", tab: "b", tab_name: "1", program: { name: "Codex" } }];
    export const panes = () => [], spaces = () => [], theme = () => ({}), settings = () => ({}), home = () => "/home/anna";
    export const props = () => ({ overlay: "o" }), focused = () => ({ terminal: "t1" }), terminalRows = () => null;
    export const checking = () => false, closeOverlay = () => {}, run = () => {};`,
};
registerHooks({
  resolve: (name, context, next) =>
    STAND_IN[name] ? { url: `stand-in:${name}`, shortCircuit: true } : next(name, context),
  load: (url, context, next) =>
    url.startsWith("stand-in:")
      ? { format: "module", source: STAND_IN[url.slice(9)], shortCircuit: true }
      : next(url, context),
});
const { default: Main } = await import("../hush/mods/hush/main.js");
const { FIRST, message } = await import("../hush/mods/hush/terminal.js");

const settled = () => new Promise(done => setTimeout(done, 20));
let view, drawn, cx;
/** Draws, and gives back the presses of this drawing. */
const draw = () => {
  h.pressed = {};
  h.said = [];
  view.render();
  return h.pressed;
};
beforeEach(async () => {
  for (const answer of h.answers) answer({ code: 0 }); // nothing of the test before is under way
  await settled();
  Object.assign(h, { texts: ["TOKEN=abc123 one", "TOKEN=abc123 two"], sent: [], answers: [], clipboard: [] });
  drawn = 0;
  cx = {
    notify: () => drawn++,
    focus_handle: () => ({ focus() {} }),
    spawn: work => void work(cx),
    write_to_clipboard: text => h.clipboard.push(text),
    stop_propagation() {},
  };
  view = new Main();
  view.init({}, cx);
  await settled();
});
const press = (element, ...event) => element(...event, cx);

test("copy and send give what this drawing showed", async () => {
  const now = draw();
  assert.ok(
    h.said.some(s => s.includes(FIRST)),
    "the line before the text stands in the window",
  );
  press(now.copy, {});
  press(now["send-t2"], {});
  assert.deepEqual(h.clipboard, ["TOKEN=[hidden] one"]);
  assert.deepEqual(h.sent, [["send", "t2", message("TOKEN=[hidden] one")]]);
});

test("a press from an older drawing hands on nothing and only draws anew", async () => {
  const old = draw();
  press(old.again, {});
  press(old.copy, {}); // while it reads
  await settled();
  const before = drawn;
  press(old.copy, {});
  press(old["send-t2"], {});
  press(old.window, { key: "enter" });
  assert.deepEqual([h.clipboard, h.sent, drawn - before], [[], [], 3]);
  press(draw().copy, {});
  assert.deepEqual(h.clipboard, ["TOKEN=[hidden] two"]);
});

test("a second press while one is under way does nothing", async () => {
  const now = draw();
  press(now["send-t2"], {});
  press(now["send-t2"], {});
  assert.equal(h.sent.length, 1);
  h.answers[0]({ code: 1, stderr: "busy" });
  await settled();
  press(draw()["send-t2"], {}); // it did not arrive: again is allowed
  assert.equal(h.sent.length, 2);
  press(now.again, {});
  press(now.again, {});
  await settled();
  assert.equal(h.texts.length, 0);
});

test("while a text is under way its agent gets no other, also after Read again and in a new window", async () => {
  press(draw()["send-t2"], {});
  press(draw().again, {});
  await settled();
  press(draw()["send-t2"], {});
  assert.ok(h.said.includes("Sending to Codex"));
  const other = new Main();
  h.texts.push("three");
  other.init({}, cx);
  await settled();
  view.send(view.shown, { address: "t2", label: "Codex" }, cx);
  other.send(other.shown, { address: "t2", label: "Codex" }, cx);
  assert.equal(h.sent.length, 1);
  h.answers[0]({ code: 1, stderr: '{"error":{"kind":"blocked"}}' });
  await settled();

  const now = draw();
  assert.ok(h.said.some(s => s.startsWith("Not sent to Codex: it waits")));
  press(now["send-t2"], {});
  assert.deepEqual(h.sent[1], ["send", "t2", message("TOKEN=[hidden] two")]);
});
