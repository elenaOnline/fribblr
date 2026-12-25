// Widgets on a board: one session a widget (however many cards show it), a view in every card, undo with the board's own,
// and the dialogs a person makes, edits and saves widgets with. The page only loads widget.js once a board has a widget.
import {WidgetSession} from "./widget-session.js";
import {eachDef, readAt, widgetOf} from "./widget-data.js";
import {swapFetch} from "./update-hold.js";
import {escape as esc, makeDialog, toast} from "./workspace.js";

export const widgetHost = (itemId, title) => `<div class="widget-host" data-widget="${esc(itemId)}" role="group" aria-label="${esc(title)}"></div>`;

/** Posts to this workspace; a refusal carries its status, an unreachable server does not. */
export async function post(workspaceId, url, body) {
  const response = await swapFetch(url, {method: "POST", headers: {"Content-Type": "application/json", "x-tinka-workspace": workspaceId}, body: JSON.stringify(body)}, {workspaceId});
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || `Request failed (${response.status})`), {status: response.status});
  return data;
}
export const sender = workspaceId => (itemId, body) => post(workspaceId, "/api/operations", {type: "updateWidget", itemId, ...body, operationId: crypto.randomUUID()});

export class BoardWidgets {
  constructor(board) {
    this.board = board; this.sessions = new Map(); this.views = new Map();
    this.send = sender(board.config.workspaceId);
    // The opened view and this board show the same widget: each tells the other what it saved (widget-page.js).
    this.channel = new BroadcastChannel(`fribblr-widgets-${board.config.workspaceId}`);
    this.channel.onmessage = ({data}) => this.sessions.get(data.itemId)?.receive(data.content, data.revision);
    window.addEventListener("message", e => { if (e.origin === location.origin && e.data?.type === "widget-saved") { this.remember(e.data.itemId, e.data.inverse, e.data.label); this.resize(e.data.heights); } else if (e.origin === location.origin && e.data?.type === "widget-undo") this.board.replayMovement(e.data.redo ? "redo" : "undo", {inReader: true}); });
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
    if (!session) this.sessions.set(itemId, session = new WidgetSession(itemId, {send: this.send, failed: toast, saved: done => {
      const {client} = this.board;
      if (done.revision === client.revision + 1) client.revision = done.revision;   // nobody else wrote in between
      this.remember(itemId, done.inverse, done.label); this.resize(done.heights); this.tell(session);
    }}));
    return session;
  }
  tell(session) { this.channel.postMessage({itemId: session.itemId, content: session.base, revision: session.revision}); }
  tellAll() { for (const session of this.sessions.values()) this.tell(session); }
  remember(itemId, inverse, label) { if (inverse?.changes?.length || inverse?.widget !== undefined) this.board.history?.add({widget: {itemId, ...inverse}}, label); }
  /** The server grew or shrank the cards with their rows: shown now, not at the next refresh. */
  resize(heights) {
    let any = false;
    for (const [id, height] of Object.entries(heights || {})) {
      const p = this.board.snapshot.placements.find(p => p.id === id), card = document.querySelector(`#world .workspace-card[data-placement="${CSS.escape(id)}"]`);
      if (!p || p.height === height) continue; p.height = height; any = true; if (card && this.board.mode === "canvas") card.style.height = `${height}px`;
    }
    if (any) this.board.syncGeometry();
  }
  /** After every render of the board: views for new cards, fresh content for the rest. */
  async mount(world) {
    for (const [host, view] of this.views) if (!host.isConnected) { view.destroy(); this.views.delete(host); }
    const hosts = [...world.querySelectorAll("[data-widget]")]; if (!hosts.length) return;
    const {items, revision} = this.board.snapshot;
    for (const host of hosts) { const content = items[host.dataset.widget]?.content; if (content?.kind === "widget") this.session(host.dataset.widget).receive(content, revision); }
    const {WidgetView} = await (this.code ||= import("./widget.js"));
    for (const host of hosts) if (host.isConnected && !this.views.has(host) && this.session(host.dataset.widget).spec) this.views.set(host, new WidgetView(host, this.session(host.dataset.widget)));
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
    const session = this.session(itemId), old = structuredClone(session.base), title = this.board.snapshot.items[itemId].title;
    makeDialog(`Edit ${title}`, `<label>Description<textarea name="widget" class="widget-source" rows="16" spellcheck="false" autofocus>${esc(old.widget)}</textarea></label><p class="workspace-hint">The data stays. docs/WIDGETS.md explains the lines.</p><button type="submit">Save</button>`, async data => {
      const done = await this.tool("widget.edit", {itemId, widget: data.get("widget")});
      await this.board.refresh({saveReview: false});
      const now = session.base, prior = widgetOf(old), changed = eachDef(prior.spec).filter(({def, path}) => def.kind !== "formula" && JSON.stringify(readAt(prior.data, path)) !== JSON.stringify(readAt(now.data, path)));
      this.board.history?.add({widget: {itemId, widget: old.widget, uses: old.uses || {}, title, changes: changed.map(({def, path}) => def.kind === "list" ? {set: path, rows: readAt(prior.data, path)} : {set: path, value: readAt(prior.data, path)})}}, "Edit widget");
      if (done.notes) toast(done.notes.join(" "));
    }, {opener, className: "widget-dialog"});
  }
  saveDialog(itemId, opener) {
    const title = this.board.snapshot.items[itemId].title;
    const d = makeDialog("Save to the widget library", `<label>Name<input name="name" required maxlength="64" value="${esc(title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, ""))}" autofocus></label><label class="widget-tick"><input type="checkbox" name="rows"> Keep its rows as starting rows</label><label class="widget-tick" hidden><input type="checkbox" name="replace"> Replace the saved one</label><button type="submit">Save</button>`, async data => {
      try { const {saved} = await this.tool("widget.save", {itemId, name: data.get("name"), rows: !!data.get("rows"), replace: !!data.get("replace")}); toast(`Saved as ${saved}. Add ▸ Widget places a copy.`); }
      catch (error) { if (error.status === 409) { d.querySelector("[name=replace]").parentElement.hidden = false; throw new Error("That name is taken. Choose another, or tick Replace."); } throw error; }
    }, {opener, compact: true, className: "widget-dialog"});
  }
}

