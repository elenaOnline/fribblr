// One widget's data in a page, shared by every card and view that shows it.
//
// A change shows at once and is sent as named cells ({set: "tasks.r2.status", value}), one batch at a time. What comes
// back from the server (this page's own save, another window, an agent) becomes the base, and changes still on their way
// are applied over it again, so nobody's change to another cell is lost and nothing typed here flickers back.
import {applyChanges, widgetOf} from "./widget-data.js";

const clone = value => structuredClone(value), RETRY = 3000;
export class WidgetSession {
  // send(itemId, body) → the operation's response. saved({inverse, heights, revision, label}) and failed(message) tell the page.
  constructor(itemId, {send, saved = () => {}, failed = () => {}, changed = () => {}}) {
    Object.assign(this, {itemId, send, saved, failed, changed, revision: -1, base: null, sending: null, queue: [], views: new Set()});
  }
  /** What the server holds, as of a workspace revision. An older snapshot than one already seen is ignored. */
  receive(content, revision = Infinity) {
    if (revision < this.revision) return;
    if (Number.isFinite(revision)) this.revision = revision;
    const key = JSON.stringify([content.widget, content.uses || null, content.data || null]);
    if (key === this.key) return;
    this.key = key; this.base = {...content, data: widgetOf(content).data}; this.refresh();
  }
  refresh() {
    const {spec} = widgetOf(this.base), waiting = [...(this.sending?.changes || []), ...this.queue.flatMap(q => q.changes)];
    this.spec = spec;
    this.data = waiting.length ? applyChanges(spec, this.base.data, waiting, {lenient: true}).data : this.base.data;
    for (const view of this.views) view.update();
  }
  /** Applies changes now and sends them. A mistake in one (a word where a number goes) throws before anything changes. */
  change(changes, label = "Change widget") {
    const done = applyChanges(this.spec, this.data, changes);
    if (!done.inverse.length && !changes.some(c => String(c.set || "").startsWith("$"))) return [];
    // The rows it added keep their ids when it is sent.
    let next = 0; const named = changes.map(c => c.add === undefined ? c : {...c, id: done.added[next++].split(".").at(-1)});
    this.data = done.data; this.queue.push({changes: named, label});
    for (const view of this.views) view.update();
    this.changed(); void this.flush();
    return done.added;
  }
  /** Once the change on its way has been answered, either way. */
  settled() { return this.onWay?.then(() => {}, () => {}); }
  get busy() { return !!this.sending || this.queue.length > 0; }
  async flush() {
    if (this.sending || !this.queue.length) return;
    // Several quick changes with one label (a slider's steps) travel and undo together.
    // One already sent goes again as it was, under its own operation id: the server may have saved it before it went away.
    const batch = this.queue.shift(), {label} = batch;
    if (!batch.operationId) { while (this.queue[0]?.label === label && !this.queue[0].operationId) batch.changes.push(...this.queue.shift().changes); batch.operationId = crypto.randomUUID(); }
    this.sending = batch;
    let response;
    try { response = await (this.onWay = this.send(this.itemId, {changes: batch.changes, lenient: true, operationId: batch.operationId})); }
    catch (error) {
      this.sending = null;
      // A server in trouble (5xx) is asked again a few times; one that says no (4xx) is not.
      if (error.status && (error.status < 500 || (this.tries = (this.tries || 0) + 1) > 4)) { this.tries = 0; this.failed(error.message); this.refresh(); this.changed(); return this.flush(); }   // refused: what the server holds stands
      this.queue.unshift(batch);                                       // not reached: keep it and try again
      if (!this.offline) { this.offline = true; this.failed("Not saved yet. Trying again."); }
      clearTimeout(this.retry); this.retry = setTimeout(() => void this.flush(), RETRY);
      return;
    }
    this.offline = false; this.tries = 0; this.sending = null;
    const {result, revision} = response;
    // Another window may have taken the row id meanwhile: later changes follow the id the server gave.
    const asked = batch.changes.filter(c => c.add !== undefined).map(c => `${c.add}.${c.id}`);
    (result.added || []).forEach((given, i) => { if (asked[i] && asked[i] !== given) this.rename(asked[i], given); });
    const mine = batch.changes.map(c => ({...c})); let n = 0;
    for (const c of mine) if (c.add !== undefined) c.id = result.added?.[n++]?.split(".").at(-1) ?? c.id;
    this.base = {...this.base, data: applyChanges(this.spec, this.base.data, mine, {lenient: true}).data};
    this.key = JSON.stringify([this.base.widget, this.base.uses || null, this.base.data]);
    this.revision = Math.max(this.revision, revision);
    this.refresh();
    this.saved({...result, revision, label});
    return this.flush();
  }
  rename(from, to) {
    const swap = path => typeof path === "string" && (path === from || path.startsWith(`${from}.`)) ? to + path.slice(from.length) : path;
    for (const batch of this.queue) for (const c of batch.changes) for (const key of ["set", "remove", "move"]) if (c[key] !== undefined) c[key] = swap(c[key]);
  }
  content() { return {...clone(this.base), data: clone(this.data)}; }
}
