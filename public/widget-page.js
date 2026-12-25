// A widget opened on its own (item.html, in the reader's frame or a tab): the same view at reading size, saving the same way.
import {WidgetSession} from "./widget-session.js";
import {WidgetView} from "./widget.js";
import {widgetSize, widgetOf} from "./widget-data.js";
import {post, sender} from "./board-widgets.js";
import {toast} from "./workspace.js";

export async function showWidget(host, item) {
  const {workspaceId, revision} = await fetch("/api/workspace?view=header", {cache: "no-store"}).then(r => r.json()).then(d => ({workspaceId: d.metadata?.id || d.workspaceId || d.id, revision: d.metadata?.revision ?? d.revision ?? 0}));
  const channel = new BroadcastChannel(`fribblr-widgets-${workspaceId}`), top = window.parent !== window ? window.parent : null, stack = [];
  const session = new WidgetSession(item.id, {send: sender(workspaceId), failed: toast, saved: done => {
    channel.postMessage({itemId: item.id, content: session.base, revision: session.revision});
    if (done.inverse?.changes?.length) top ? top.postMessage({type: "widget-saved", itemId: item.id, inverse: done.inverse, heights: done.heights, label: done.label}, location.origin) : stack.push(done.inverse);
  }});
  session.receive(item.content, revision);
  channel.onmessage = ({data}) => { if (data.itemId === item.id) session.receive(data.content, data.revision); };
  const face = document.createElement("div"); document.body.classList.add("widget-page"); host.removeAttribute("aria-live");
  const {spec, data} = widgetOf(item.content); face.style.setProperty("--widget-width", `${Math.max(560, Math.min(1100, widgetSize(spec, data).width))}px`);
  host.replaceChildren(face); new WidgetView(face, session);
  window.addEventListener("keydown", e => {
    if (!(e.metaKey || e.ctrlKey) || e.altKey || e.key.toLowerCase() !== "z" || e.target.closest("input,textarea")) return;
    e.preventDefault();
    if (top) top.postMessage({type: "widget-undo", redo: e.shiftKey}, location.origin);
    else if (!e.shiftKey && stack.length) { const {changes} = stack.pop(); void post(workspaceId, "/api/operations", {type: "updateWidget", itemId: item.id, changes, lenient: true}).then(again); }
  });
  // Alone in a tab nothing else tells it of others' changes: it looks again when it is come back to.
  const again = () => fetch(`/api/items/${encodeURIComponent(item.id)}`, {cache: "no-store"}).then(r => r.ok ? r.json() : null).then(fresh => { if (fresh?.content && !session.busy) session.receive(fresh.content, fresh.revision ?? Infinity); }).catch(() => {});
  document.addEventListener("visibilitychange", () => { if (!document.hidden) again(); }); window.addEventListener("focus", again);
}
