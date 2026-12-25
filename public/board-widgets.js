// Widgets on a board: one session a widget (however many cards show it), a view in every card, undo with the board's own,
// and the dialogs a person makes, edits and saves widgets with. The page only loads widget.js once a board has a widget.
import {WidgetSession} from "./widget-session.js";
import {swapFetch} from "./update-hold.js";
import {escape as esc, makeDialog, toast} from "./workspace.js";

export const widgetHost = (itemId, title) => `<div class="widget-host" data-widget="${esc(itemId)}" role="group" aria-label="${esc(title)}"></div>`;

// Bytes on their way with keepalive: the browser refuses a request that would take them past 64 KB together.
let kept = 0;
/** Posts to this workspace; a refusal carries its status and code, an unreachable server does not. `keepalive`: where it fits. */
export async function post(workspaceId, url, body, {keepalive = false} = {}) {
  const text = JSON.stringify(body), size = keepalive ? new TextEncoder().encode(text).length : 0, keep = keepalive && kept + size < 60000;
  if (keep) kept += size;
  try {
    const response = await swapFetch(url, {method: "POST", headers: {"Content-Type": "application/json", "x-tinka-workspace": workspaceId}, body: text, ...(keep ? {keepalive} : {})}, {workspaceId});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || `Request failed (${response.status})`), {status: response.status, code: data.code});
    return data;
  } finally { if (keep) kept -= size; }
}
/** Saves a widget's changes, also when the page is left straight after. An error without a status says whether the server is there (`reached`). */
export const sender = workspaceId => async (itemId, body) => {
  try { return await post(workspaceId, "/api/operations", {type: "updateWidget", operationId: crypto.randomUUID(), ...body, itemId}, {keepalive: true}); }
  catch (error) { throw error.status ? error : Object.assign(new Error(error.message), {reached: await fetch("/api/health", {cache: "no-store", signal: AbortSignal.timeout(2000)}).then(r => r.ok, () => false)}); }
};

const FIELD = "input,textarea";
/** Takes what is typed and not yet saved as a change, as leaving the field does. */
const finishField = field => field?.matches?.(FIELD) && field.closest(".widget") && field.dispatchEvent(new Event("blur"));
/** Leaving the page: what is typed is saved, and the browser asks first when a change could not be sent yet. */
export function guardLeaving(sessions) {
  window.addEventListener("beforeunload", e => { finishField(document.activeElement); if ([...sessions()].some(s => s.offline && s.busy)) e.preventDefault(); });
  window.addEventListener("pagehide", () => finishField(document.activeElement));
}
/**
 * Takes in what the server holds. A new description draws the widget anew: the person stays in the same control, with what
 * they had typed, and the widget stays scrolled where it was.
 */
export function receive(session, content, revision, from) {
  const was = session.base, focus = document.activeElement, host = focus?.closest?.(".widget");
  const redraws = was && (was.widget !== content.widget || JSON.stringify(was.uses || {}) !== JSON.stringify(content.uses || {}));
  if (!redraws || !host || ![...session.views].some(view => view.host === host)) return session.receive(content, revision, from);
  const row = focus.closest("[data-row]")?.dataset.row, among = (root, el) => [...root.querySelectorAll("[data-w]")].filter(x => x.tagName === el.tagName);
  const place = () => (row && host.querySelector(`[data-row="${CSS.escape(row)}"]`)) || (row ? null : host);
  const label = focus.getAttribute("aria-label")?.split(":")[0], index = among(place() || host, focus).indexOf(focus), {scrollTop} = host;
  const typed = focus.matches(FIELD) ? {value: focus.value, from: focus.selectionStart, to: focus.selectionEnd} : null;
  // The old field saves nothing as it goes (Escape puts its saved value back): the words go on in the new one.
  const hush = e => e.stopImmediatePropagation(), leaving = ["blur", "change", "focusout"];
  for (const type of leaving) host.addEventListener(type, hush, true);
  try { session.receive(content, revision, from); } finally { for (const type of leaving) host.removeEventListener(type, hush, true); }
  host.scrollTop = scrollTop;
  if (focus.isConnected) return;
  if (typed) focus.dispatchEvent(new KeyboardEvent("keydown", {key: "Escape"}));
  const all = place() ? among(place(), focus) : [], next = all.find(x => x.getAttribute("aria-label")?.split(":")[0] === label) || all[index];
  if (!next) return host.closest(".workspace-card")?.focus({preventScroll: true});
  next.focus({preventScroll: true});
  if (typed && next.matches(FIELD) && next.value !== typed.value) { next.value = typed.value; next.dispatchEvent(new Event("input", {bubbles: true})); }
  if (typed) try { next.setSelectionRange(typed.from, typed.to); } catch {}
}

export class BoardWidgets {
  constructor(board) {
    this.board = board; this.sessions = new Map(); this.views = new Map();
    this.send = sender(board.config.workspaceId);
    // The opened view and this board show the same widget: each tells the other what it saved (widget-page.js).
    this.channel = new BroadcastChannel(`fribblr-widgets-${board.config.workspaceId}`);
    this.channel.onmessage = ({data}) => { const session = this.sessions.get(data.itemId); if (session) receive(session, data.content, data.revision, {told: true}); };
    guardLeaving(() => this.sessions.values());
    const world = document.getElementById("world");
    world.addEventListener("click", e => this.paperPress(e)); world.addEventListener("dblclick", e => this.paperPress(e));
    // The field being typed in, for when its card goes away under it (mount).
    window.addEventListener("focusin", e => { const host = e.target.closest?.("#world .widget"); if (host || this.typing?.host.isConnected) this.typing = host && e.target.matches(FIELD) ? {host, field: e.target, title: host.getAttribute("aria-label")} : null; });
    world.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest(".widget")) requestAnimationFrame(() => this.keepInView()); });
    window.addEventListener("message", e => { if (e.origin === location.origin && e.data?.type === "widget-saved") { this.remember(e.data.itemId, e.data.inverse, e.data.label); this.resize(e.data.sizes); } else if (e.origin === location.origin && e.data?.type === "widget-undo") this.board.replayMovement(e.data.redo ? "redo" : "undo", {inReader: true}); });
    // One Tab stop for the board: Tab goes on from a card into its own widget, and past every other widget's controls.
    window.addEventListener("keydown", e => {
      if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
      const here = document.activeElement?.closest?.(".workspace-card") || this.board.boardFocus.element(this.board.boardFocus.stop);
      const others = [...this.views.keys()].filter(host => !here?.contains(host));
      for (const host of others) host.inert = true;
      setTimeout(() => { for (const host of others) host.inert = false; }, 0);
    }, true);
  }
  session(itemId) {
    let session = this.sessions.get(itemId);
    if (!session) this.sessions.set(itemId, session = new WidgetSession(itemId, {send: this.send, failed: toast, changed: () => this.follow(session), saved: done => {
      this.adopt(session, done);
      this.remember(itemId, done.inverse, done.label); this.resize(done.sizes); this.tell(session);
    }}));
    return session;
  }
  /** What this page just saved, taken into its own copy of the board: the whole board is not read and drawn again for it. */
  adopt(session, {revision}) {
    const {board} = this, {client, snapshot} = board, item = snapshot.items[session.itemId];
    if (revision !== client.revision + 1) return;                            // someone else wrote in between: the board reads it all
    const whole = snapshot.revision === client.revision; client.revision = revision;
    if (!whole || !item || snapshot.decorations?.some(d => d.container)) return;   // a container lays its cards out again
    snapshot.revision = this.own = revision; item.content = structuredClone(session.base); item.updatedAt = new Date().toISOString();
    const now = {at: item.updatedAt, what: ["content"], basis: "recorded"};
    for (const [dates, id] of [[snapshot.changes?.items, item.id], [snapshot.changes?.boards, snapshot.id]]) if (dates?.[id]) dates[id] = now;
    clearTimeout(this.ages); this.ages = setTimeout(() => board.redate?.(), 1000);
  }
  /** Whether the board on this page already holds this revision by its own saves (canvas.js asks before reading it again). */
  async holds(revision) {
    await Promise.all([...this.sessions.values()].map(s => s.settled()));
    return revision <= this.own && this.board.snapshot.revision === this.own;
  }
  /** A press on a widget's empty paper: one selects its card, two open it. Its controls and the card's own buttons are left alone. */
  paperPress(e) {
    const card = e.target.closest('.workspace-card[data-kind="widget"]'), {board} = this;
    if (!card || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || board.panTool || board.hooks.viewOnly) return;
    if (e.target.closest("[data-w],button,a,input,textarea,.workspace-resize,[data-resize-edge]")) return;
    if (e.type === "dblclick") card.querySelector("[data-open]:not(:disabled)")?.click(); else if (e.detail === 1) board.selectOnly(card.dataset.placement);
  }
  /** The line rows are added in moves down as they come: it stays in sight in a card that scrolls. */
  keepInView() {
    const el = document.activeElement, host = el?.closest?.("#world .widget"); if (!host || host.scrollHeight <= host.clientHeight) return;
    const view = host.getBoundingClientRect(), box = (el.closest(".w-add") || el).getBoundingClientRect(), scale = view.height / host.offsetHeight || 1;
    if (box.bottom > view.bottom) host.scrollTop += (box.bottom - view.bottom) / scale; else if (box.top < view.top) host.scrollTop -= (view.top - box.top) / scale;
  }
  tell(session) { this.channel.postMessage({itemId: session.itemId, content: session.base, revision: session.revision}); }
  tellAll() { for (const session of this.sessions.values()) this.tell(session); }
  remember(itemId, inverse, label) { if (inverse?.changes?.length || inverse?.widget !== undefined) this.board.history?.add({widget: {itemId, ...inverse}}, label); }
  /** The server sized the cards to what is in them: shown now, not at the next refresh. */
  resize(sizes) {
    let any = false;
    for (const [id, size] of Object.entries(sizes || {})) {
      const p = this.board.snapshot.placements.find(p => p.id === id), card = document.querySelector(`#world .workspace-card[data-placement="${CSS.escape(id)}"]`);
      if (!p) continue; const same = p.width === size.width && p.height === size.height; Object.assign(p, size); if (same) continue; any = true; if (card) Object.assign(card.style, {width: `${size.width}px`, height: `${size.height}px`});
    }
    if (any) { this.board.syncGeometry(); this.keepInView(); }
  }
  /** Cards that follow their rows change size with them at once; what the server then answers is the same, or stands. */
  follow(session) {
    const {snapshot, mode} = this.board, sizes = {}; if (!this.fit || !snapshot || mode !== "canvas") return;
    for (const p of snapshot.placements) if (p.itemId === session.itemId && (p.presentation?.mode || "panel") === "panel" && (p.fitted === p.height || p.fittedWidth === p.width))
      sizes[p.id] = this.cardSize(this.inTheWay(snapshot), p, session.spec, session.data);
    this.resize(sizes);
  }
  /** The room a widget's card wants, as the server works it out. */
  size(itemId) { const {spec, data} = this.session(itemId); return this.fit?.(spec, data); }
  /** After every render of the board: views for new cards, fresh content for the rest. */
  async mount(world) {
    const gone = this.typing && !this.typing.host.isConnected ? this.typing : null;
    if (gone) { this.typing = null; const {itemId} = this.views.get(gone.host)?.session || {}; if (!world.querySelector(`[data-widget="${CSS.escape(itemId || "")}"]`)) { finishField(gone.field); toast(`${gone.title} is no longer on this board.`); } }
    for (const [host, view] of this.views) if (!host.isConnected) { view.destroy(); this.views.delete(host); }
    const hosts = [...world.querySelectorAll("[data-widget]")]; if (!hosts.length) return;
    const {items, revision} = this.board.snapshot;
    for (const host of hosts) { const content = items[host.dataset.widget]?.content; if (content?.kind === "widget") receive(this.session(host.dataset.widget), content, revision); }
    const [{WidgetView}, {widgetSize, cardSize, clockOf, inTheWay}] = await (this.code ||= Promise.all([import("./widget.js"), import("./widget-data.js")])); this.fit = widgetSize; this.cardSize = cardSize; this.inTheWay = inTheWay;
    // The board as it was saved knows the day it was saved on: a card that reads the clock may want another size by now.
    for (const id of new Set(hosts.map(host => host.dataset.widget))) { const session = this.sessions.get(id); if (session?.spec && clockOf(session.spec)) this.follow(session); }
    const draw = host => { if (host.isConnected && !this.views.has(host) && this.session(host.dataset.widget).spec) this.views.set(host, new WidgetView(host, this.session(host.dataset.widget))); };
    // What is on screen is drawn at once; the rest follow a few at a time, so a board of many widgets answers straight away.
    const waiting = hosts.filter(host => !this.views.has(host)), seen = new Set();
    if (!waiting.length) return;
    for (const host of waiting) { const r = host.getBoundingClientRect(); if (this.board.hooks.viewOnly || r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth) seen.add(host); }
    seen.forEach(draw);
    const turn = this.turn = {}; let next = waiting.filter(host => !seen.has(host));
    while (next.length && this.turn === turn) {
      await new Promise(resolve => window.requestIdleCallback ? requestIdleCallback(resolve, {timeout: 200}) : setTimeout(resolve, 16));
      for (const until = performance.now() + 8; next.length && performance.now() < until;) draw(next.shift());
    }
  }

  // ---- Dialogs ----
  tool(name, input) { return post(this.board.config.workspaceId, "/api/tools/call", {name, arguments: input}); }
  async addDialog(point, opener) {
    const {widgets} = await this.tool("widget.library", {}).catch(error => { toast(error.message); return {widgets: []}; });
    const texts = new Map(), start = "# Checklist\nitems(name, done check)\n---\nprogress items\nlist items";
    const pills = [["", "New"], ...widgets.map(w => [w.name, w.title])].map(([value, title], i) => `<label><input type="radio" name="from" value="${esc(value)}"${i ? "" : " checked"}><span>${esc(title)}</span></label>`).join("");
    const d = makeDialog("Add a widget", `<fieldset class="workspace-choice-pills widget-saved"><legend>Start from</legend>${pills}</fieldset><label>Title<input name="title" maxlength="200" placeholder="The description's own title"></label><label>Description<textarea name="widget" class="widget-source" rows="12" spellcheck="false">${esc(start)}</textarea></label><p class="workspace-hint">docs/WIDGETS.md explains the lines. An agent can write one for you.</p><button type="submit">Add widget</button>`, async data => {
      const from = data.get("from"), text = data.get("widget"), same = from && texts.get(from) === text;
      const placed = point ? this.board.canvasPoint(point) : null;
      const made = await this.tool("widget.make", {boardId: this.board.snapshot.id, ...(same ? {from} : {widget: text}), ...(data.get("title").trim() ? {title: data.get("title").trim()} : {}), ...(placed ? {x: Math.round(placed.x), y: Math.round(placed.y)} : {})});
      await this.board.refresh({saveReview: false}); this.board.hooks.revealPlacements?.(this.board.snapshot.placements.filter(p => p.id === made.result.placementIds[0]));
    }, {opener, className: "widget-dialog"});
    d.querySelector(".widget-saved").addEventListener("change", async e => {
      const name = e.target.value, area = d.querySelector("textarea");
      if (name && !texts.has(name)) texts.set(name, (await this.tool("widget.library", {name})).text.trim());
      area.value = name ? texts.get(name) : start;
    });
  }
  editDialog(itemId, opener) {
    const {title} = this.board.snapshot.items[itemId], {widget, uses} = this.session(itemId).base, used = Object.keys(uses || {});
    makeDialog(`Edit ${title}`, `<label>Description<textarea name="widget" class="widget-source" rows="16" spellcheck="false" autofocus>${esc(widget)}</textarea></label>${used.length ? `<label class="widget-tick"><input type="checkbox" name="refresh"> Take ${esc(used.join(", "))} as the library has ${used.length > 1 ? "them" : "it"} now</label>` : ""}<p class="workspace-hint">The data stays. docs/WIDGETS.md explains the lines.</p><button type="submit">Save</button>`, async data => {
      const {undo, notes} = await this.tool("widget.edit", {itemId, widget: data.get("widget"), ...(data.get("refresh") ? {refresh: true} : {}), undo: true});
      this.remember(itemId, undo, "Edit widget");
      await this.board.refresh({saveReview: false});
      if (notes) toast(notes.join(" "));
    }, {opener, className: "widget-dialog"});
  }
  saveDialog(itemId, opener) {
    const title = this.board.snapshot.items[itemId].title;
    const d = makeDialog("Save to the widget library", `<label>Name<input name="name" required maxlength="64" value="${esc(title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))}" autofocus></label><label class="widget-tick"><input type="checkbox" name="rows"> Keep its rows as starting rows</label><label class="widget-tick" hidden><input type="checkbox" name="replace"> Replace the saved one</label><button type="submit">Save</button>`, async data => {
      try { const {saved} = await this.tool("widget.save", {itemId, name: data.get("name"), rows: !!data.get("rows"), replace: !!data.get("replace")}); toast(`Saved as ${saved}. Add ▸ Widget places a copy.`); }
      catch (error) { if (error.status === 409 && error.code !== "WORKSPACE_BUSY") { d.querySelector("[name=replace]").parentElement.hidden = false; throw new Error("That name is taken. Choose another, or tick Replace."); } throw error; }
    }, {opener, compact: true, className: "widget-dialog"});
  }
}

