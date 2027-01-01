// Shows the end of a terminal with its secrets hidden. Only what is shown here can be copied or sent.
// It opens over the window for the terminal that has the keyboard. Placed in a layout, it is a button that opens it.
import { View, div, svg } from "gpui-kit";
import { ScrollHandle, h_flex, v_flex } from "gpui-base";
import { checking, closeOverlay, focused, props, run, settings, theme } from "herdr";
import { HIDDEN } from "./redact.js";
import { FIRST, choices, read, receivers, send } from "./terminal.js";

const NAME = "hush"; // the name of this folder
const going = new Map(); // since when a text is under way, by agent, also for a window opened anew; Herdr gives up after 30 s
const underWay = address => Date.now() - (going.get(address) ?? 0) < 31000;

export default class Main extends View {
  init(_props, cx) {
    this.overlay = props()?.overlay;
    this.scroll = ScrollHandle.new();
    this.keyboard = cx.focus_handle();
    if (checking() || !this.overlay) return;
    const terminal = focused()?.terminal; // asked before this window takes the keyboard
    this.keyboard.focus();
    if (terminal) this.show(terminal, cx);
  }

  show(address, cx) {
    if (this.reading) return;
    Object.assign(this, { shown: null, fault: "", sent: {}, copied: false, reading: true });
    cx.spawn(async cx => {
      try {
        this.shown = await read(address);
        this.scroll.scroll_to_item(this.shown.text.split("\n").length); // the room below the last line
      } catch (error) {
        this.fault = String(error?.message ?? error).slice(0, 300);
      }
      this.reading = false;
      cx.notify();
    });
    cx.notify();
  }
  // A press hands on the text that its drawing showed. When another one stands here by now, it only draws that.
  copy(shown, cx) {
    if (shown?.text && this.shown === shown) {
      cx.write_to_clipboard(shown.text);
      this.copied = true;
    }
    cx.notify();
  }
  send(shown, agent, cx) {
    if (this.shown !== shown || this.sent[agent.address] || underWay(agent.address)) return cx.notify();
    going.set(agent.address, Date.now());
    this.fault = "";
    cx.spawn(async cx => {
      const why = await send(agent.address, shown.text);
      going.delete(agent.address);
      if (this.shown === shown) this.sent = { ...this.sent, [agent.address]: !why }; // it may be another text by now
      if (why) this.fault = `Not sent to ${agent.label}: ${why}`;
      cx.notify();
    });
    cx.notify();
  }

  render() {
    const t = theme(),
      { shown } = this;
    if (!this.overlay) return this.opener(t);
    return v_flex()
      .id("window")
      .track_focus(this.keyboard)
      .on_key_down((e, cx) => this.key(shown, e, cx))
      .on_size_change((size, cx) => ((this.small = size.height / (settings().zoom ?? 1) < 480), cx.notify()))
      .size_full()
      .min_h(0)
      .rounded(8)
      .bg(t.popover)
      .text_color(t.foreground)
      .text_size(13)
      .child(this.head(t))
      .child(this.shown ? this.lines(t) : this.nothing(t))
      .children(this.shown?.text ? [this.foot(t)] : []);
  }
  key(shown, e, cx) {
    if (e.key === "escape") closeOverlay(this.overlay);
    else if (e.key === "enter" || e.keystroke === "ctrl-c" || e.keystroke === "cmd-c") this.copy(shown, cx);
    else return;
    cx.stop_propagation();
  }

  /** The button in a layout. */
  opener(t) {
    return h_flex()
      .id("open")
      .size_full()
      .items_center()
      .gap(7)
      .px(16)
      .text_size(12)
      .text_color(t.muted)
      .cursor_pointer()
      .hover(s => s.text_color(t.foreground).bg(t.hover))
      .on_click(() => run("mod.open", { name: NAME }))
      .child(this.icon("eye-off", 15))
      .child(div().min_w(0).truncate().child("Hide secrets"));
  }

  head(t) {
    const { shown } = this;
    return h_flex()
      .flex_none()
      .h(48)
      .pl(16)
      .pr(10)
      .gap(10)
      .items_center()
      .border_b(1)
      .border_color(t.border)
      .child(this.icon("eye-off", 16).text_color(t.muted))
      .child(
        h_flex()
          .flex_1()
          .min_w(0)
          .gap(8)
          .items_center()
          .child(
            div()
              .min_w(0)
              .truncate()
              .font_semibold()
              .child(shown?.name ?? "Secrets hidden"),
          )
          .children(shown ? [div().min_w(0).truncate().text_size(12).text_color(t.muted).child(shown.folder)] : []),
      )
      .children(
        shown
          ? [
              div()
                .flex_none()
                .text_size(12)
                .text_color(t.muted)
                .child(`as of ${timeOf(shown.at)}`),
            ]
          : [],
      )
      .children(shown ? [this.button(t, "again", "Read again", cx => this.show(shown.address, cx))] : [])
      .child(
        h_flex()
          .id("close")
          .flex_none()
          .size(30)
          .items_center()
          .justify_center()
          .rounded(7)
          .text_color(t.muted)
          .cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => closeOverlay(this.overlay))
          .child(this.icon("close", 15)),
      );
  }

  /** Before there is a text: it is being read, it could not be read, or nobody said which terminal. */
  nothing(t) {
    const list = this.reading || this.fault ? [] : choices();
    const says = this.reading ? "Reading…" : this.fault || (list.length ? "Which terminal?" : "No terminal is open.");
    return v_flex()
      .id("nothing")
      .flex_1()
      .min_h(0)
      .overflow_y_scroll()
      .items_center()
      .justify_center()
      .gap(8)
      .p(24)
      .text_color(t.muted)
      .child(div().text_center().child(says))
      .children(
        list.map(c =>
          this.button(t, `terminal-${c.address}`, c.folder ? `${c.name}  ${c.folder}` : c.name, cx =>
            this.show(c.address, cx),
          ),
        ),
      );
  }

  lines(t) {
    const all = this.shown.text.split("\n");
    return v_flex()
      .id("lines")
      .track_scroll(this.scroll)
      .flex_1()
      .min_h(95)
      .overflow_y_scrollbar()
      .px(16)
      .pt(16)
      .bg(t.background)
      .font_family(settings().font_family ?? "monospace")
      .text_size(12.5)
      .line_height("19px")
      .children(
        this.shown.text
          ? all.map(line => this.line(t, line))
          : [div().text_color(t.muted).child("This terminal is empty.")],
      )
      .child(div().flex_none().h(16));
  }
  /** A line breaks where the window ends, like in a terminal. Around a hidden place it breaks between words. */
  line(t, line) {
    const text = part => div().min_w(0).whitespace_normal().child(part.replaceAll(" ", "\u00a0"));
    if (!line) return div().h(19);
    if (!line.includes(HIDDEN)) return text(line);
    const pill = () =>
      div()
        .flex_none()
        .px(6)
        .my(1)
        .rounded(4)
        .bg(soft(t.accent))
        .text_color(t.accent)
        .text_size(11.5)
        .line_height("17px")
        .child("hidden");
    const words = part => (line.length <= 60 ? [part].filter(Boolean) : (part.match(/^\s+|\S+\s*/g) ?? [])).map(text);
    return h_flex()
      .flex_wrap()
      .children(line.split(HIDDEN).flatMap((part, i) => [...(i ? [pill()] : []), ...words(part)]));
  }

  foot(t) {
    const { shown } = this,
      { count, cut } = shown,
      secrets = `${count} ${count === 1 ? "secret" : "secrets"}${cut ? " and a line cut at the top" : ""}`,
      agents = receivers(shown.address),
      near = this.all ? agents : agents.slice(0, this.small ? 1 : 4); // the text needs its room
    return v_flex()
      .id("foot")
      .min_h(0)
      .overflow_y_scroll()
      .px(16)
      .py(13)
      .gap(11)
      .border_t(1)
      .border_color(t.border)
      .child(
        h_flex()
          .flex_wrap()
          .gap_x(8)
          .gap_y(2)
          .child(
            div()
              .font_semibold()
              .child(count || cut ? `${secrets} hidden` : "No secret recognised"),
          )
          .child(div().min_w(0).text_color(t.muted).child("It can miss some. Read the text before you hand it on.")),
      )
      .children(
        agents.length
          ? [div().text_size(12).text_color(t.muted).child(`An agent gets this line first: “${FIRST}”`)]
          : [],
      )
      .children(this.fault ? [div().id("fault").text_color(t.blocked).child(this.fault)] : [])
      .child(
        h_flex()
          .flex_wrap()
          .gap(8)
          .items_center()
          .child(this.button(t, "copy", this.copied ? "Copied" : "Copy", cx => this.copy(shown, cx), { main: true }))
          .children(agents.length > 1 ? [div().ml(6).text_color(t.muted).child("Send to")] : [])
          .children(near.map(a => this.receiver(t, shown, a, agents.length > 1)))
          .children(
            near.length < agents.length
              ? [this.button(t, "more", `${agents.length - near.length} more`, cx => ((this.all = true), cx.notify()))]
              : [],
          ),
      );
  }
  receiver(t, shown, agent, oneOfMany) {
    const sent = this.sent[agent.address],
      does = underWay(agent.address) ? "Sending to " : sent ? "Sent to " : oneOfMany ? "" : "Send to ";
    return this.button(t, `send-${agent.address}`, does + agent.label, cx => this.send(shown, agent, cx), {
      off: sent,
    });
  }

  button(t, id, label, does, { main = false, off = false } = {}) {
    return h_flex()
      .id(id)
      .h(32)
      .max_w_full()
      .px(13)
      .items_center()
      .rounded(8)
      .border(1)
      .border_color(main ? t.solid : t.input)
      .bg(main ? t.solid : t.raised)
      .text_color(main ? t.solid_foreground : off ? t.muted : t.foreground)
      .when(!off, e =>
        e
          .cursor_pointer()
          .hover(s => s.opacity(0.85))
          .on_click((_e, cx) => does(cx)),
      )
      .child(div().min_w(0).truncate().child(label));
  }
  icon = (name, size) => svg(`mods/${NAME}/${name}.svg`).size(size).flex_none();
}

const timeOf = date =>
  [date.getHours(), date.getMinutes(), date.getSeconds()].map(n => String(n).padStart(2, "0")).join(":");
/** The same colour, seen through. */
const soft = colour => (/^#[0-9a-f]{6}$/i.test(colour) ? `${colour}24` : colour);
