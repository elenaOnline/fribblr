// One widget's data in a page, shared by every card and view that shows it.
//
// A change shows at once and is sent as named cells ({set: "tasks.r2.status", value}), one batch at a time. What comes
// back from the server (this page's own save, another window, an agent) becomes the base, and changes still on their way
// are applied over it again, so nobody's change to another cell is lost and nothing typed here flickers back.
//
// A batch holds its changes with the rows named as this page names them now, and `sent`, the same as it first went out. A
// row added here has an id at once; when somebody else's took it meanwhile, all that is still on its way follows (refresh).
import {applyChanges, idNumber, namesGiven, renameRows, topId, widgetOf} from "./widget-data.js";

const clone = value => structuredClone(value), RETRY = 3000, TRIES = 4;
export class WidgetSession {
  // send(itemId, body) → the operation's response. saved({inverse, heights, revision, label}) and failed(message) tell the page.
  constructor(itemId, {send, saved = () => {}, failed = () => {}, changed = () => {}}) {
    Object.assign(this, {itemId, send, saved, failed, changed, revision: -1, base: null, sending: null, queue: [], views: new Set()});
  }
  /** What the server holds, as of a workspace revision. An older snapshot than one already seen is ignored. `told`: by another window, whose copy may lack a change this page made just before. */
  receive(content, revision = Infinity, {told = false} = {}) {
    if (revision < this.revision) return;
    if (Number.isFinite(revision)) this.revision = revision;
    this.told = told;
    const key = JSON.stringify([content.widget, content.uses || null, content.data || null]);
    if (key === this.key) return;
    this.key = key; this.base = {...content, data: widgetOf(content).data}; this.refresh();
  }
  /** Lays what is still on its way over the base. `names`: rows the server has just named, by the names they had here. */
  refresh(names = new Map()) {
    const {spec} = widgetOf(this.base), batches = [this.sending, ...this.queue].filter(Boolean), top = {};
    for (const {add: list, id} of batches.flatMap(b => b.changes)) if (list !== undefined) {
      top[list] ??= topId(this.base.data, list);
      const n = Math.max(top[list] + 1, Number(id.slice(1))); top[list] = n;
      if (id !== `r${n}`) names.set(`${list}.${id}`, `${list}.r${n}`);
    }
    // One map, one pass: r3 → r4 and r4 → r5 at once, never r3 → r4 → r5.
    if (names.size) for (const batch of batches) batch.changes = batch.changes.map(c => renameRows(c, names));
    this.spec = spec;
    this.data = batches.length ? applyChanges(spec, this.base.data, batches.flatMap(b => b.changes), {lenient: true}).data : this.base.data;
    for (const view of this.views) view.update();
  }
  /** Applies changes now and sends them. A mistake in one (a word where a number goes) throws before anything changes. */
  change(changes, label = "Change widget") {
    const done = applyChanges(this.spec, this.data, changes);
    if (!done.inverse.length && !changes.some(c => String(c.set || "").startsWith("$"))) return [];
    // The rows it added keep their ids when it is sent.
    let next = 0; const names = namesGiven(changes, done.added), named = changes.map(c => ({...renameRows(c, names), ...(c.add === undefined ? {} : {id: done.added[next++].split(".").at(-1)})}));
    this.data = done.data; this.queue.push({changes: named, label});
    for (const view of this.views) view.update();
    this.changed(); if (!this.retry) void this.flush();
    return done.added;
  }
  /** Once the change on its way has been answered, either way. */
  settled() { return this.onWay?.then(() => {}, () => {}); }
  get busy() { return !!this.sending || this.queue.length > 0; }
  async flush() {
    this.retry = clearTimeout(this.retry);
    if (this.sending || !this.queue.length) return;
    // Several quick changes with one label (a slider's steps) travel and undo together.
    // One already sent goes again as it was, under its own operation id: the server may have saved it before it went away.
    const batch = this.queue.shift(), {label} = batch;
    if (!batch.operationId) {
      while (this.queue[0]?.label === label && !this.queue[0].operationId && batch.changes.length + this.queue[0].changes.length <= 2000) batch.changes = [...batch.changes, ...this.queue.shift().changes];
      batch.sent = batch.changes; batch.operationId = crypto.randomUUID();
    }
    this.sending = batch;
    let response;
    try { response = await (this.onWay = this.send(this.itemId, {changes: batch.sent, lenient: true, operationId: batch.operationId})); }
    catch (error) {
      this.sending = null;
      // A server in trouble (5xx), one busy with another write, or one that is there but never gets this request (`reached`,
      // board-widgets.js) is asked again a few times; one that says no (4xx) is not; one that is away, for as long as it takes.
      const trouble = error.status >= 500 || error.code === "WORKSPACE_BUSY" || !error.status && error.reached;
      if (trouble ? (batch.tries = (batch.tries || 0) + 1) > TRIES : error.status) {   // refused: what the server holds stands, and rows it added are nobody's
        this.offline = false; this.failed(error.status ? error.message : "That change could not be sent, so it was not saved.");
        this.refresh(namesGiven(batch.changes, batch.changes.map(() => null))); this.changed(); return this.flush();
      }
      this.queue.unshift(batch);
      if (!this.offline) { this.offline = true; this.failed("Not saved yet. Trying again."); }
      this.retry = setTimeout(() => void this.flush(), RETRY);
      return;
    }
    this.offline = false; this.sending = null;
    const {result, revision} = response, given = result.added || [];
    // A base this new holds the batch already (its first answer was lost, or a snapshot came first): it is not applied twice.
    if (revision > this.revision || this.told) {
      // An add the server skipped, or whose row is here already, is not laid down.
      const names = namesGiven(batch.sent, given), mine = batch.sent.map(c => renameRows(c, names)).filter(c => c.add === undefined || idNumber(c.id) > topId(this.base.data, c.add));
      this.base = {...this.base, data: applyChanges(widgetOf(this.base).spec, this.base.data, mine, {lenient: true}).data};
      this.key = JSON.stringify([this.base.widget, this.base.uses || null, this.base.data]);
      this.revision = Math.max(this.revision, revision);
    }
    this.refresh(namesGiven(batch.changes, given));
    this.saved({...result, revision, label});
    return this.flush();
  }
  content() { return {...clone(this.base), data: clone(this.data)}; }
}
