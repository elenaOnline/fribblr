// Draws a widget from its description and data, and turns what a person does into changes (widget-session.js).
// The language is widget-language.js; heights here follow SIZE in widget-data.js, so a card is made the right size at once.
//
// Controls are UI SDK's where one exists (checkbox, switch, slider, rating, segmented control, tabs, collapsible, progress,
// calendar). A choice and a date share one menu and one calendar popover for the page, so a table of a hundred rows holds
// two popups, not two hundred. Every control carries data-w: on the board that marks it as not the card (workspace-board.js).
import "./vendor/ui-sdk/web/checkbox.js";
import "./vendor/ui-sdk/web/switch.js";
import "./vendor/ui-sdk/web/slider.js";
import "./vendor/ui-sdk/web/rating.js";
import "./vendor/ui-sdk/web/tabs.js";
import "./vendor/ui-sdk/web/collapsible.js";
import "./vendor/ui-sdk/web/progress.js";
import "./vendor/ui-sdk/web/calendar.js";
import {Mistake, holds, linkOf, now, optionsOf, rowValue, run, sayLabel, sayWords, scopeOf, show, showDay, spent, SPENT, today, toValue, findDef, words} from "./widget-language.js";
import {SIZE, actionChanges, buttonRoom, cardLines, chartOf, clockOf, figureOf, figureWide, foldKey, foldOpen, hasTitle, inner, keyOf, leadOf, leastOf, lineLeast, matching, momentRoom, namedWidth, partGroups, progressOf, readAt, rowTone, shown, shownColumns, shownRows, tableWidths, titleOf, toneColumn, totalOf, wantedBy, widthIn, widthOf} from "./widget-data.js";
import {menuRadioGroup, menuSeparator, menuItem, openMenu, openOnChecked, sharedMenu, sharedPopover} from "./popups.js";
import {onSegmented, segmentedHTML, setSegmented} from "./ui-segmented.js";

const svg = path => `<svg viewBox="0 0 16 16" aria-hidden="true">${path}</svg>`;
const ICON = {check: svg('<path d="m3.5 8.5 3 3 6-7"/>'), remove: svg('<path d="m4.5 4.5 7 7m0-7-7 7"/>'), grip: svg('<path d="M6 4h.01M6 8h.01M6 12h.01M10 4h.01M10 8h.01M10 12h.01"/>'),
  fold: svg('<path d="m6 4 4 4-4 4"/>'), left: svg('<path d="m10 4-4 4 4 4"/>'), right: svg('<path d="m6 4 4 4-4 4"/>'), up: svg('<path d="m4.5 9.5 3.5-4 3.5 4"/>'), down: svg('<path d="m4.5 6.5 3.5 4 3.5-4"/>'),
  find: svg('<circle cx="7" cy="7" r="4"/><path d="m10 10 3.5 3.5"/>'), edit: svg('<path d="m3 13 .6-2.8 7-7 2.2 2.2-7 7z"/>'), less: svg('<path d="M4 8h8"/>'), more: svg('<path d="M4 8h8M8 4v8"/>'),
  star: svg('<path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>')};
function h(tag, className = "", attributes = {}, ...children) {
  const el = document.createElement(tag); if (className) el.className = className;
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined && value !== null && value !== false) el.setAttribute(name, value === true ? "" : value);
  el.append(...children.filter(c => c !== null && c !== undefined)); return el;
}
// Not an h3: the page sizes those for documents.
const heading = className => h("div", className, {role: "heading", "aria-level": "3"});
const iconButton = (className, icon, label, extra = {}) => { const b = h("button", className, {type: "button", "data-w": true, "aria-label": label, ...extra}); b.innerHTML = icon; return b; };
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const flag = (el, name, on) => { if (el.hasAttribute(name) !== !!on) el.toggleAttribute(name, !!on); };
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// ---- The shared choice menu and calendar ----

let choiceMenu, datePopover;
function openChoice(anchor, event, {options, value, clear, pick}) {
  if (!choiceMenu) {
    choiceMenu = openOnChecked(sharedMenu({id: "widget-choice-menu", label: "Choose", className: "w-choice-menu"}).root);
    choiceMenu.content = choiceMenu.querySelector("ui-menu-content"); choiceMenu.content.setAttribute("align", "start"); choiceMenu.content.setAttribute("side-offset", "4"); choiceMenu.content.setAttribute("collision-padding", "8");
    choiceMenu.addEventListener("valuechange", e => { const i = Number(e.detail.value); if (Number.isInteger(i) && choiceMenu.offer?.options[i]) choiceMenu.offer.pick(choiceMenu.offer.options[i].value); }, true);
    choiceMenu.addEventListener("action", e => { if (e.detail.value === "clear") choiceMenu.offer?.pick(null); }, true);
  }
  choiceMenu.offer = {options, pick};
  choiceMenu.content.innerHTML = (options.length ? menuRadioGroup("choice", "", options.map((o, i) => [String(i), o.value]), String(options.findIndex(o => o.value === value)), {closeOnSelect: true})
    : `<div class="w-menu-none">Nothing to choose from yet</div>`) + (clear && value ? menuSeparator + menuItem("clear", "Clear") : "");
  openMenu(choiceMenu, {anchor, event});
}
const calendarHTML = `<div class="w-cal-head"><ui-calendar-previous><button type="button" class="w-cal-turn" aria-label="Previous month">${ICON.left}</button></ui-calendar-previous><ui-calendar-heading></ui-calendar-heading><ui-calendar-next><button type="button" class="w-cal-turn" aria-label="Next month">${ICON.right}</button></ui-calendar-next></div>
  <ui-calendar-grid><ui-calendar-weekdays><template><ui-calendar-weekday></ui-calendar-weekday></template></ui-calendar-weekdays><ui-calendar-weeks><template><ui-calendar-day></ui-calendar-day></template></ui-calendar-weeks></ui-calendar-grid>`;
const newCalendar = value => { const el = h("ui-calendar", "w-cal", {"fixed-weeks": true, "show-outside-days": true, "weekday-format": "narrow", ...(value ? {"default-value": value} : {})}); el.innerHTML = calendarHTML; return el; };
function openDate(anchor, event, {value, pick}) {
  if (!datePopover) {
    datePopover = sharedPopover({id: "widget-date-popover", label: "Choose a date", className: "w-date-popover"});
    for (const [name, v] of [["side", "bottom"], ["align", "start"], ["side-offset", "4"], ["collision-padding", "8"]]) datePopover.content.setAttribute(name, v);
    datePopover.content.addEventListener("click", e => { const set = e.target.closest("[data-date-set]"); if (set) { datePopover.pick(set.dataset.dateSet === "today" ? today() : null); datePopover.root.api.close(); } });
  }
  const calendar = newCalendar(value);
  datePopover.pick = pick; datePopover.content.tabTrigger = () => anchor;
  datePopover.content.replaceChildren(calendar, h("div", "w-date-foot", {}, h("button", "w-key", {type: "button", "data-height": "raised", "data-date-set": "today"}, "Today"), value ? h("button", "w-key", {type: "button", "data-height": "raised", "data-date-set": "none"}, "Clear") : null));
  calendar.addEventListener("valuechange", e => { if (e.detail.value) { pick(e.detail.value); datePopover.root.api.close(); } });
  datePopover.root.api.open({anchor, event});
}

// ---- Controls: each is {el, update(value, scope)}, and calls commit(value) when a person changes it ----

function textControl({type, label, commit, placeholder = "", compact, onEnter}) {
  const el = h("textarea", "w-text", {rows: type.t === "long" && !compact ? 3 : 1, "data-w": true, "aria-label": label, placeholder, spellcheck: "false"});
  let value = "";
  const save = () => { if (el.value !== value) { value = el.value; commit(value); } };
  let idle; el.addEventListener("input", () => { clearTimeout(idle); idle = setTimeout(save, 1500); });
  el.addEventListener("change", save); el.addEventListener("blur", () => { clearTimeout(idle); save(); });
  el.addEventListener("keydown", e => {
    if (e.isComposing) return;
    if (e.key === "Enter" && (type.t !== "long" || e.metaKey || e.ctrlKey || compact && !e.shiftKey)) { e.preventDefault(); save(); onEnter ? onEnter() : el.blur(); }
    if (e.key === "Escape") el.value = value;
  });
  return {el, save, update(next) { const text = String(next ?? ""); if (document.activeElement === el && el.value !== value) return; value = text; if (el.value !== text) el.value = text; }};
}
const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3)), clock = n => [n / 60 | 0, n % 60].map(x => String(x).padStart(2, "0")).join(":");
// A number or a time: typed, or stepped with ↑ and ↓ (by 1, or 5 minutes; Shift by 10, or an hour).
function numberControl({type, label, commit}) {
  const moment = type.t === "datetime", time = moment || type.t === "time", raw = v => String(v ?? "").replace("T", " "), el = h("input", time ? "w-number w-time" : "w-number", {type: "text", "data-w": true, "aria-label": label, autocomplete: "off", placeholder: time ? "–" : undefined,
    ...(time ? {} : {inputmode: "decimal", role: "spinbutton", "aria-valuemin": type.min, "aria-valuemax": type.max})});
  let value = null;
  const paint = () => { el.value = document.activeElement === el ? raw(value) : show(value, type); if (time) return; if (value === null) el.removeAttribute("aria-valuenow"); else { el.setAttribute("aria-valuenow", value); el.setAttribute("aria-valuetext", show(value, type)); } };
  const say = message => { flag(el, "aria-invalid", !!message); el.title = message || ""; };
  const save = () => {
    if (el.value.trim() === raw(value)) return say("");
    try { const next = toValue(type, el.value); say(""); if (!same(next, value)) { value = next; commit(next); } }
    catch (error) { if (!(error instanceof Mistake)) throw error; say(error.message); return error.message; }
  };
  el.addEventListener("focus", () => { paint(); el.select(); });
  el.addEventListener("blur", () => { save(); say(""); paint(); });
  el.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); if (!save()) el.blur(); }
    if (e.key === "Escape") { el.value = raw(value); say(""); }
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.altKey) {
      e.preventDefault(); const up = e.key === "ArrowUp" ? 1 : -1;
      if (moment) { let at = value; try { at = toValue(type, el.value.trim() || "now"); } catch {} const d = new Date(at); d.setMinutes(d.getMinutes() + (value || el.value.trim() ? (e.shiftKey ? 60 : 5) * up : 0)); const next = toValue(type, `${d.getFullYear()}-${[d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-")} ${clock(d.getHours() * 60 + d.getMinutes())}`); value = next; el.value = raw(next); say(""); commit(next); return; }
      if (time) { let now = value; try { now = toValue(type, el.value); } catch {} const next = clock((minutes(now ?? "09:00") + (now ? (e.shiftKey ? 60 : 5) * up : 0) + 1440) % 1440); value = next; el.value = next; say(""); commit(next); return; }
      const now = Number(el.value) || 0, step = (e.shiftKey ? 10 : 1) * up, next = Math.min(type.max ?? Infinity, Math.max(type.min ?? -Infinity, Math.round((now + step) * 1e6) / 1e6));
      value = next; el.value = next; commit(next); paint();
    }
  });
  return {el, update(next) { if (document.activeElement === el && el.value !== raw(value)) { return; } value = next ?? null; paint(); }};
}
// A number between a − and a + key. At the end of its range a key stays where it is, and says it does nothing.
function counterControl({type, label, commit}) {
  const field = numberControl({type, label, commit: next => { value = next; keys(); commit(next); }}); let value = null;
  const step = by => { const next = Math.min(type.max ?? Infinity, Math.max(type.min ?? -Infinity, Math.round(((value ?? 0) + by) * 1e6) / 1e6)); if (next === value) return; field.update(next); value = next; keys(); commit(next); };
  const [less, more] = [["less", "Decrease", -1], ["more", "Increase", 1]].map(([icon, word, by]) => { const key = iconButton("w-key w-step", ICON[icon], `${word} ${label.toLowerCase()}`, {"data-height": "raised"}); key.addEventListener("click", e => step(e.shiftKey ? by * 10 : by)); return key; });
  const keys = () => { less.setAttribute("aria-disabled", String(type.min !== undefined && (value ?? 0) <= type.min)); more.setAttribute("aria-disabled", String(type.max !== undefined && (value ?? 0) >= type.max)); };
  field.el.dataset.height = "sunken";
  return {el: h("div", "w-counter", {role: "group", "aria-label": label}, less, field.el, more), update(next) { value = next ?? null; field.update(next); keys(); }};
}
// A number from 0 to 100 with its share drawn: the figure is the control, the bar only shows it.
function shareControl(options) {
  const figure = options.worked ? outputControl(options) : numberControl(options), fill = h("span"), el = h("span", "w-share", {}, h("span", "w-share-bar", {"aria-hidden": "true"}, fill), figure.el);
  return {el, update(next) { figure.update(next); const w = `${Math.max(0, Math.min(100, Number(next) || 0))}%`; if (fill.style.width !== w) fill.style.width = w; }};
}
// A link opens with a click or Enter. Its text is edited with the key beside it, or F2; a blank one is a field at once.
function linkControl({label, commit}) {
  const link = h("a", "w-link", {"data-w": true, target: "_blank", rel: "noopener noreferrer", draggable: "false", "aria-keyshortcuts": "F2"}), edit = iconButton("w-link-edit", ICON.edit, `Edit ${label.toLowerCase()}`);
  const input = h("input", "w-link-input", {type: "text", inputmode: "url", "data-w": true, "aria-label": label, placeholder: "–", autocomplete: "off", spellcheck: "false"}), el = h("span", "w-link-cell", {}, link, edit, input);
  let value = null, editing = false;
  const say = message => { flag(input, "aria-invalid", !!message); input.title = message || ""; };
  const paint = () => {
    const on = linkOf(value), field = editing || !on?.href;
    link.hidden = edit.hidden = field; input.hidden = !field;
    if (on?.href) { put(link, on.words); link.href = on.href; link.title = on.href; }
    if (document.activeElement !== input) input.value = value ?? "";
  };
  const save = () => { try { const next = toValue({t: "link"}, input.value); say(""); if (!same(next, value)) { value = next; commit(next); } } catch (error) { if (!(error instanceof Mistake)) throw error; say(error.message); return true; } };
  const close = focus => { editing = false; if (focus) { input.value = value ?? ""; link.hidden = !value; link.focus({preventScroll: true}); } paint(); };
  const start = () => { editing = true; paint(); input.focus({preventScroll: true}); input.select(); };
  edit.addEventListener("click", start);
  link.addEventListener("keydown", e => { if (e.key === "F2") { e.preventDefault(); start(); } });
  input.addEventListener("blur", () => { save(); say(""); close(); });
  input.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!save()) value ? close(true) : input.blur(); }
    if (e.key === "Escape") { input.value = value ?? ""; say(""); if (value) { e.preventDefault(); close(true); } }
  });
  return {el, update(next) { if (document.activeElement === input && input.value !== (value ?? "")) return; value = next ?? null; paint(); }};
}
// The element's own property once it runs: the attribute alone does not take back what a click showed.
const setChecked = (el, value) => { if (el.api) el.checked = value; else el.setAttribute("checked", String(value)); };
function checkControl({label, commit}) {
  const el = h("ui-checkbox", "w-check", {"data-w": true, "aria-label": label, checked: "false"});
  el.innerHTML = `<ui-checkbox-indicator keep-mounted>${ICON.check}</ui-checkbox-indicator>`;
  let value = false;
  el.addEventListener("checkedchange", e => { if (e.detail.value !== value) { value = !!e.detail.value; commit(value); } });
  return {el, update(next) { if (!!next === value) return; value = !!next; setChecked(el, value); }};
}
function switchControl({label, commit}) {
  const el = h("ui-switch", "w-switch", {"data-w": true, "aria-label": label, checked: "false"}, h("ui-switch-thumb"));
  let value = false;
  el.addEventListener("checkedchange", e => { if (e.detail.value !== value) { value = !!e.detail.value; commit(value); } });
  return {el, update(next) { if (!!next === value) return; value = !!next; setChecked(el, value); }};
}
function choiceControl({type, label, commit}) {
  const word = h("span", "w-choice-word"), el = h("button", "w-choice", {type: "button", "data-w": true, "aria-haspopup": "menu"}, h("span", "w-dot", {"aria-hidden": "true"}), word);
  let value = null, options = [];
  el.addEventListener("click", e => openChoice(el, e, {options, value, clear: true, pick: next => { if (next !== value) commit(next); }}));
  return {el, update(next, scope) {
    value = next ?? null; options = optionsOf(type, scope);
    const tone = options.find(o => o.value === value)?.tone;
    put(word, value ?? "–"); flag(el, "data-blank", !value); tone ? el.dataset.tone = tone : delete el.dataset.tone;
    const name = `${label}: ${value ?? "none"}`; if (el.getAttribute("aria-label") !== name) el.setAttribute("aria-label", name);
  }};
}
function dateControl({label, commit}) {
  const el = h("button", "w-choice w-date", {type: "button", "data-w": true, "aria-haspopup": "dialog"});
  let value = null;
  el.addEventListener("click", e => openDate(el, e, {value, pick: next => { if (next !== value) commit(next); el.focus({preventScroll: true}); }}));
  return {el, update(next) {
    if ((next ?? null) === value && el.firstChild) return;
    value = next ?? null; put(el, value ? showDay(value) : "–"); flag(el, "data-blank", !value); el.setAttribute("aria-label", `${label}: ${value ? showDay(value) : "none"}`);
  }};
}
function ratingControl({type, label, commit}) {
  const el = h("ui-rating", "w-rating", {"data-w": true, "aria-label": label, max: String(type.max), deselectable: true});
  el.innerHTML = `<template><ui-rating-item>${ICON.star}</ui-rating-item></template>`;
  let value = null;
  el.addEventListener("valuechange", e => { const next = e.detail.value ?? null; if (next !== value) { value = next; commit(next); } });
  return {el, update(next) { if ((next ?? null) === value) return; value = next ?? null; if (el.api) el.value = value; else if (value) el.setAttribute("default-value", value); }};
}
function tagsControl({label, commit}) {
  const chips = h("span", "w-chips", {"aria-hidden": "true"}), input = h("input", "w-tags-input", {type: "text", "data-w": true, "aria-label": `${label}, separated by commas`, autocomplete: "off"}), el = h("span", "w-tags", {"data-w": true}, chips, input);
  let value = [];
  const save = () => { const next = toValue({t: "tags"}, input.value); if (!same(next, value)) { value = next; commit(next); } };
  input.addEventListener("blur", save);
  input.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); input.blur(); } if (e.key === "Escape") input.value = value.join(", "); });
  return {el, update(next) {
    if (document.activeElement === input && input.value !== value.join(", ")) return;
    value = next || []; input.value = value.join(", "); chips.replaceChildren(...value.map(v => h("span", "w-chip", {}, v)));
  }};
}
function outputControl({type}) { const el = h("span", "w-out"); return {el, update(value) { put(el, show(typeof value === "number" ? Math.round(value * 100) / 100 : value, type) || "–"); }}; }
function controlFor(options) {
  if (options.type.bar) return shareControl(options);
  if (options.worked) return outputControl(options);
  return ({number: numberControl, time: numberControl, datetime: numberControl, link: linkControl, check: checkControl, choice: choiceControl, date: dateControl, rating: ratingControl, tags: tagsControl}[options.type.t] || textControl)(options);
}

// ---- Parts: each is {el, update(scope)} ----

// What a press on a row or a card may land on. The rest of it is its paper.
const CONTROLS = "textarea,input,button,a,ui-checkbox,ui-rating";
/** Goes into a text as a click does: the caret where it was pressed; a number is picked whole. */
function pressText(field, {clientX, clientY}) {
  const at = document.caretPositionFromPoint(clientX, clientY); field.focus({preventScroll: true});
  if (at?.offsetNode === field && !field.matches(".w-number")) field.setSelectionRange(at.offset, at.offset);
}
/** Narrower than this a list or a timeline scrolls sideways in its place (.w-wide), as a table does. */
const atLeast = (el, px) => { const least = `${Math.ceil(px)}px`; if (el.style.getPropertyValue("--least") !== least) el.style.setProperty("--least", least); };
const ROW_KEYS = {ArrowUp: -1, ArrowDown: 1};

/**
 * What reads the clock shows the minute or the day it is: one timer a page, on the minute, redraws the widgets that read
 * `now`, and those that read `today` once the day has turned. A page nobody sees waits until it is seen. Nothing is
 * animated, and a widget that reads neither is left alone.
 */
const clocked = new Set(); let beat = 0;
function onMinute() {
  clearTimeout(beat); beat = 0; if (!clocked.size) return;
  if (!document.hidden) {
    const at = now(), turned = [...clocked].filter(view => view.drawn !== (view.clock === "day" ? at.slice(0, 10) : at));
    for (const view of turned) view.update();
    for (const session of new Set(turned.map(view => view.session))) session.changed();
  }
  beat = setTimeout(onMinute, 60050 - Date.now() % 60000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden) onMinute(); });

export class WidgetView {
  constructor(host, session, {onOpen} = {}) {
    Object.assign(this, {host, session, onOpen, sorts: new Map(), searches: new Map(), tabs: new Map(), months: new Map()});
    host.classList.add("widget"); host.dataset.liveSafe = "";
    // A control's keys are its own: no board shortcut sees them. Escape hands focus back to the card; ⌘ and ⌃ chords go on (⌘Z undoes).
    host.addEventListener("keydown", e => {
      if (!e.target.closest("[data-w]")) return;
      if (e.key === "Escape" && !e.defaultPrevented) { const card = host.closest(".workspace-card"); if (card) { e.preventDefault(); e.stopPropagation(); card.focus({preventScroll: true}); } }
    });
    // What goes on past an edge is measured once all is drawn, after anything that may have changed it.
    for (const type of ["scroll", "click", "input"]) host.addEventListener(type, () => this.seeEdges(), {capture: true, passive: true});
    this.resized = new ResizeObserver(() => this.seeEdges()); this.resized.observe(host);
    session.views.add(this); this.update();
  }
  seeEdges() {
    this.edges ||= requestAnimationFrame(() => {
      this.edges = 0;
      const found = [this.host, ...this.host.querySelectorAll(".w-wide,.w-day-rows")].filter(el => el.clientWidth).map(el => {
        const [at, room, all] = el.matches(".w-wide") ? [el.scrollLeft, el.clientWidth, el.scrollWidth] : [el.scrollTop, el.clientHeight, el.scrollHeight];
        return [el, all <= room + 1 ? "" : [at > 1 && "before", at + room < all - 1 && "after"].filter(Boolean).join(" ")];
      });
      for (const [el, more] of found) if ((el.dataset.beyond || "") !== more) more ? el.dataset.beyond = more : delete el.dataset.beyond;
    });
  }
  destroy() { clocked.delete(this); this.resized.disconnect(); this.session.views.delete(this); }
  change(changes, label) { try { return this.session.change(changes, label); } catch (error) { if (!(error instanceof Mistake)) throw error; this.session.failed(error.message); this.update(); return []; } }
  update() {
    const {spec, data} = this.session; if (!spec) return;
    if (spec !== this.spec) {
      this.spec = spec; this.clock = spec.errors.length ? null : clockOf(spec);
      if (this.clock) { clocked.add(this); beat ||= setTimeout(onMinute, 60050 - Date.now() % 60000); } else clocked.delete(this);
      if (spec.errors.length) { this.parts = []; this.host.replaceChildren(h("div", "w-broken", {}, h("strong", "", {}, "This widget's description does not read."), h("pre", "", {}, spec.errors.map(e => `Line ${e.line}: ${e.message}`).join("\n")))); return; }
      this.at = scopeOf(spec, data); this.parts = spec.view.map((node, i) => this.part(node, spec, "", `${i}`));
      this.host.replaceChildren(...this.parts.map(p => p.el));
    }
    const scope = scopeOf(spec, data); for (const part of this.parts) part.update(scope);
    this.seeEdges();
    if (this.clock) this.drawn = this.clock === "day" ? now().slice(0, 10) : now();
    if (spent(scope)) this.host.prepend(this.spent ||= h("p", "w-note", {}, SPENT)); else this.spent?.remove();
  }
  // `prefix` is where the part's data lives ("before." inside a used widget); `key` names the part in this view.
  part(node, spec, prefix, key) {
    const make = {table: () => this.table(node, prefix, key), list: () => this.list(node, prefix, key), board: () => this.board(node, prefix, key), calendar: () => this.calendar(node, prefix, key), timeline: () => this.timeline(node, prefix, key),
      field: () => this.field(node, prefix), slider: () => this.field(node, prefix, "slider"), counter: () => this.field(node, prefix, "counter"), switch: () => this.field(node, prefix, "switch"), segments: () => this.field(node, prefix, "segments"),
      progress: () => this.progress(node), chart: () => this.chart(node), stat: () => this.stat(node), text: () => this.words(node), heading: () => this.words(node), note: () => this.words(node),
      row: () => this.row(node, spec, prefix, key), column: () => this.group(node, spec, prefix, key), tabs: () => this.tabbed(node, spec, prefix, key), fold: () => this.fold(node, spec, prefix, key),
      divider: () => ({el: h("hr", "w-divider"), update() {}}), button: () => this.button(node, prefix), use: () => this.used(node, prefix, key)}[node.part];
    let {el, update} = make();
    if (hasTitle(node)) { const title = heading("w-heading w-title"), body = el, drawn = update; el = h("section", "w-titled", {}, title, body); update = scope => { put(title, titleOf(node, scope)); drawn(scope); }; }
    if (!node.when) return {el, update};
    return {el, update: scope => { const on = shown(node, scope); flag(el, "data-off", !on); if (on) update(scope); }};
  }
  children(node, spec, prefix, key) { return node.children.map((child, i) => this.part(node.part === "row" ? {...child, inRow: true} : child, spec, prefix, `${key}.${i}`)); }
  group(node, spec, prefix, key) { const parts = this.children(node, spec, prefix, key); return {el: h("div", "w-column", {}, ...parts.map(p => p.el)), update: scope => parts.forEach(p => p.update(scope))}; }
  row(node, spec, prefix, key) {
    const parts = this.children(node, spec, prefix, key), el = h("div", "w-row", {}, ...parts.map(p => p.el));
    // Shares and lines as acrossOf works them out for the card's height: a part with less than its least room goes on the next line.
    return {el, update(scope) { parts.forEach((p, i) => { const w = widthOf(node.children[i], spec, scope), flex = `${w} ${w} 0px`, least = `min(100%, ${leastOf({...node.children[i], inRow: true}, spec, scope)}px)`; if (p.flex !== flex) p.el.style.flex = p.flex = flex; if (p.least !== least) p.el.style.minWidth = p.least = least; p.update(scope); }); }};
  }
  used(node, prefix, key) {
    const {spec} = node.def, parts = spec.view.map((child, i) => this.part(child, spec, `${prefix}${node.name}.`, `${key}.${i}`));
    const el = h("section", "w-used", {"aria-label": node.label || node.saved}, h("div", "w-column", {}, ...parts.map(p => p.el)));
    return {el, update: scope => { const s = inner(scope, node); parts.forEach(p => p.update(s)); }};
  }
  tabbed(node, spec, prefix, key) {
    const id = `w${Math.random().toString(36).slice(2, 8)}`, chosen = this.tabs.get(key) || "0", el = h("ui-tabs", "w-tabs", {"default-value": chosen});
    const list = h("ui-tabs-list", "w-tab-list tk-seg", {"data-w": true, "aria-label": node.label || "Pages"}), pages = node.children.map((tab, i) => ({tab, parts: this.children(tab, spec, prefix, `${key}.${i}`)}));
    node.children.forEach((tab, i) => list.append(h("ui-tabs-tab", "", {value: String(i)}, h("button", "w-tab", {type: "button", "data-w": true}, tab.label))));
    el.append(list, ...pages.map(({parts}, i) => h("ui-tabs-panel", "w-column", {value: String(i), id: `${id}-${i}`}, ...parts.map(p => p.el))));
    el.addEventListener("valuechange", e => { this.tabs.set(key, e.detail.value); this.update(); });
    return {el, update: scope => { node.children.forEach((tab, i) => tab.labelWords && put(list.children[i].firstChild, sayLabel(tab, scope))); pages[Number(this.tabs.get(key) || 0)]?.parts.forEach(p => p.update(scope)); }};
  }
  fold(node, spec, prefix, key) {
    const parts = this.children(node, spec, prefix, key), open = foldOpen(node, readAt(this.session.data, prefix.slice(0, -1) || "") || this.session.data);
    const button = h("button", "w-fold-head", {type: "button", "data-w": true}); button.innerHTML = ICON.fold; button.append(h("span", "", {}, node.label));
    const el = h("ui-collapsible", "w-fold", {open: String(open)}, h("ui-collapsible-trigger", "", {}, button), h("ui-collapsible-panel", "", {}, h("div", "w-fold-body w-column", {}, ...parts.map(p => p.el))));
    let now = open;
    el.addEventListener("openchange", e => { if (e.target !== el || e.detail.value === now) return; now = !!e.detail.value; if (prefix) this.update(); else this.change([{set: `$open.${foldKey(node)}`, value: now}], "Open section"); });
    return {el, update: scope => { if (node.labelWords) put(button.lastChild, sayLabel(node, scope)); const want = prefix ? now : foldOpen(node, scope.data); if (want !== now) { now = want; el.setAttribute("open", String(want)); } if (now) parts.forEach(p => p.update(scope)); }};
  }

  // Values
  field(node, prefix, kind = "field") {
    const path = prefix + node.name, {type} = node, label = node.labelWords ? words(node.name) : node.label, commit = value => this.change([{set: path, value}], `Change ${label.toLowerCase()}`);
    const wrap = (control, className = "") => {
      const stacked = (node.inRow || type.t === "long") && type.t !== "check", check = type.t === "check" && kind === "field";
      if (["text", "long", "number", "tags", "time", "datetime", "link"].includes(type.t) && kind === "field") control.el.dataset.height = "sunken";
      if (["choice", "date"].includes(type.t) && kind === "field") control.el.dataset.height = "raised";
      const el = h(check ? "label" : "div", `w-field ${stacked ? "w-stacked" : ""} ${check ? "w-field-check" : ""} ${className}`, check ? {"data-w": true} : {});
      const name = h("span", "w-label", {}, label); check ? el.append(control.el, name) : el.append(name, control.el);
      return {el, update: scope => { if (node.labelWords) put(name, sayLabel(node, scope)); control.update(scope.data?.[node.name] ?? null, scope); }};
    };
    if (kind === "counter") return wrap(counterControl({type, label, commit}), "w-field-counter");
    if (kind === "switch") return wrap(switchControl({label, commit}), "w-field-switch");
    if (kind === "segments") {
      let value, key = "", el; const hold = h("div", "w-segments");
      const control = {el: hold, update(next, scope) {
        const options = optionsOf(type, scope), k = JSON.stringify(options);
        if (k !== key || !el) { key = k; value = next; hold.innerHTML = segmentedHTML({label, items: options.map(o => ({value: o.value, label: o.value})), value: next}); el = hold.firstElementChild; el.setAttribute("data-w", ""); onSegmented(el, v => { if (v !== value) { value = v; commit(v); } }); }
        else if (next !== value) { value = next; setSegmented(el, next); }
      }};
      if (!node.labelled) return {el: hold, update: scope => control.update(scope.data?.[node.name] ?? null, scope)};
      return wrap(control);
    }
    if (kind === "slider") {
      const el = h("ui-slider", "w-slider", {"data-w": true, min: String(type.min), max: String(type.max), step: String((type.max - type.min) <= 2 ? .05 : 1), "default-value": String(readAt(this.session.data, path) ?? type.min)});
      el.innerHTML = `<ui-slider-control><ui-slider-track><ui-slider-indicator></ui-slider-indicator><ui-slider-thumb aria-label="${label.replace(/["&<]/g, "")}"></ui-slider-thumb></ui-slider-track></ui-slider-control>`;
      const out = h("output", "w-slider-value"); let value = null;
      const read = e => Array.isArray(e.detail.value) ? e.detail.value[0] : e.detail.value;
      el.addEventListener("valuechange", e => { this.sliding = true; put(out, show(read(e), type)); });
      el.addEventListener("valuecommit", e => { this.sliding = false; const next = read(e); if (next !== value) { value = next; commit(next); } });
      return wrap({el: h("div", "w-slider-line", {}, el, out), update: next => { if (this.sliding) return; if (next !== value) { value = next; if (el.api) el.value = next ?? type.min; } put(out, show(next, type)); }}, "w-field-slider");
    }
    return wrap(controlFor({type, label, commit, placeholder: ""}));
  }

  // Readouts
  tone(el, node, scope) { const tone = node.tones?.find(t => holds(t.when, scope))?.tone; tone ? el.dataset.tone = tone : delete el.dataset.tone; }
  words(node) { const el = node.part === "heading" ? heading("w-heading") : h("p", `w-${node.part}`); return {el, update: scope => { put(el, sayWords(node.words, scope)); this.tone(el, node, scope); }}; }
  stat(node) {
    const value = h("span", "w-stat-value"), label = h("span", "w-label"), el = h("div", "w-stat", {}, label, value);
    return {el, update: scope => { const text = figureOf(node, scope); put(label, sayLabel(node, scope) || ""); if (value.textContent !== text) { put(value, text); value.style.setProperty("--wide", (figureWide(text) / SIZE.figure).toFixed(2)); } this.tone(el, node, scope); }};
  }
  progress(node) {
    const label = node.labelled && !node.labelWords ? node.label : "Progress", name = h("span", "w-label"), text = h("span", "w-progress-text"), bar = h("ui-progress", "w-progress-bar", {"aria-label": label, value: "0", max: "100"}, h("ui-progress-track", "", {}, h("ui-progress-indicator")));
    const el = h("div", "w-progress", {}, h("div", "w-progress-line", {}, name, text), bar);
    return {el, update: scope => { const p = progressOf(node, scope), share = p.max > 0 ? Math.max(0, Math.min(100, p.value / p.max * 100)) : 0; put(text, p.text); put(name, node.labelled ? sayLabel(node, scope) : ""); const v = String(Math.round(share * 10) / 10); if (bar.getAttribute("value") !== v) bar.setAttribute("value", v); this.tone(el, node, scope); }};
  }
  /** Bars are words and lengths in a list; a line is a drawing whose points are read out as its label. */
  chart(node) {
    const label = h("span", "w-label"), read = h("span", "w-chart-read"), head = h("div", "w-chart-head", {}, label, read), body = h("div", "w-chart-body"), el = h("div", "w-chart", {}, head, body); let drawn = "";
    return {el, update: scope => {
      const chart = chartOf(node, scope), {line, points, more, low, high, name, say} = chart, key = JSON.stringify(chart); if (key === drawn) return; drawn = key;
      put(label, name); head.hidden = !name; put(read, "");
      if (!points.length) return body.replaceChildren(h("p", "w-none", {}, "Nothing to show yet"));
      const span = high - low || 1, at = v => ((v ?? 0) - low) / span * 100, spoken = name || node.source;
      if (!line) {
        const bars = points.map(p => { const fill = h("span"); fill.style.left = `${Math.min(at(0), at(p.value))}%`; fill.style.width = `${Math.abs(at(p.value) - at(0))}%`; return h("div", "w-bar", {role: "listitem", "data-tone": p.tone}, h("span", "w-bar-name", {title: p.name}, p.name), h("span", "w-bar-track", {"aria-hidden": "true"}, fill), h("span", "w-bar-value", {}, say(p.value))); });
        return body.replaceChildren(h("div", "w-bars", {role: "list", "aria-label": spoken}, ...bars), ...(more ? [h("p", "w-chart-more", {}, `${more} more`)] : []));
      }
      const day = iso => Date.parse(iso) / 864e5, first = day(points[0].at), days = day(points.at(-1).at) - first, x = p => days ? (day(p.at) - first) / days * 100 : 50, y = p => high === low ? 50 : 100 - at(p.value);
      const plot = h("div", "w-plot-area", {}, ...points.map((p, i) => { const dot = h("span", "w-point"); dot.style.left = `${x(p)}%`; dot.style.top = `${y(p)}%`; dot.hidden = points.length > 40 && i > 0 && i < points.length - 1; return dot; }));
      plot.insertAdjacentHTML("afterbegin", `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${points.map(p => `${x(p)},${y(p)}`).join(" ")}"/></svg>`);
      // The value under the pointer is written beside the chart's name; nothing pops up over the line.
      plot.addEventListener("pointermove", e => { const r = plot.getBoundingClientRect(), want = (e.clientX - r.left) / r.width * 100; let i = 0; points.forEach((p, n) => { if (Math.abs(x(p) - want) < Math.abs(x(points[i]) - want)) i = n; }); put(read, `${points[i].name}: ${say(points[i].value)}`); [...plot.querySelectorAll(".w-point")].forEach((dot, n) => flag(dot, "data-on", n === i)); });
      plot.addEventListener("pointerleave", () => { put(read, ""); plot.querySelector("[data-on]")?.removeAttribute("data-on"); });
      body.replaceChildren(h("div", "w-plot", {role: "img", "aria-label": `${spoken}. ${points.slice(-60).map(p => `${p.name}: ${say(p.value)}`).join("; ")}`},
        h("div", "w-plot-scale", {}, h("span", "", {}, say(high)), high === low ? null : h("span", "", {}, say(low))), plot, h("div", "w-plot-days", {}, h("span", "", {}, points[0].name), days ? h("span", "", {}, points.at(-1).name) : null)));
    }};
  }
  button(node, prefix) {
    const el = h("button", "w-key w-button", {type: "button", "data-w": true, "data-height": "raised"}, node.label);
    let scope; el.addEventListener("click", () => this.press(node, prefix, scope));
    return {el, update: s => { scope = s; }};
  }
  press(node, prefix, scope, row) {
    const held = document.activeElement, near = held?.matches?.(".w-key") && this.host.contains(held) ? held.closest(".w-row-keys") : null;
    try { const {changes} = actionChanges(scope.spec, scope.data, node.actions, prefix, row); if (changes.length) this.change(changes, node.label); else this.session.failed(`${node.label}: nothing to change.`); }
    catch (error) { if (!(error instanceof Mistake)) throw error; this.session.failed(error.message); }
    // A button that leaves with its own press ("Start") hands the focus to the one beside it or after it, not to the page.
    const gone = el => !el.isConnected || el.closest("[data-off]"); if (!held?.matches?.(".w-key") || !gone(held)) return;
    const keys = [...this.host.querySelectorAll(".w-key")], next = [...(near?.children || []), ...keys.slice(keys.indexOf(held) + 1), ...keys].find(el => el !== held && !gone(el) && el.offsetParent);
    (next || this.host.closest(".workspace-card"))?.focus({preventScroll: true});
  }
  /** The buttons at the end of a row: those that apply to it. */
  // `wide` more than the buttons take: a line or a timeline's row keeps their place where none is shown, so the cells before them line up.
  rowKeys(node, prefix, wide) {
    if (!node.buttons) return null;
    let row, scope; const keys = node.buttons.map(b => { const el = h("button", "w-key w-row-key", {type: "button", "data-w": true, "data-height": "raised"}, b.label); el.addEventListener("click", () => this.press(b, prefix, scope, row)); return {b, el}; });
    return {el: h("span", "w-row-keys", {}, ...keys.map(k => k.el)), update: (r, s) => { row = r; scope = s; if (wide !== undefined) { const holder = keys[0].el.parentElement, room = `${buttonRoom(node, s) + wide}px`; if (holder.style.minWidth !== room) holder.style.minWidth = room; } for (const {b, el} of keys) flag(el, "data-off", !shown(b, {...s, rows: [{$row: r}]})); const name = show(r[leadOf(node).lead.name]); for (const {b, el} of keys) { const say = name ? `${b.label}: ${name}` : b.label; if (el.getAttribute("aria-label") !== say) el.setAttribute("aria-label", say); } }};
  }

  // Lists. rows() keeps one element a row, by id: a change to a cell touches that cell. `lay` puts headings and add lines
  // between the rows of a grouped list: it takes the rows and returns the run [{id, row} | {id, make, value}].
  rows(node, prefix, key, {holder, build, order = scope => shownRows(node, scope), lay}) {
    const made = new Map(); let held = null, groups = new Map(), stored = [];
    holder.addEventListener("focusout", () => setTimeout(() => { if (held && !holder.contains(document.activeElement)) { held = null; this.update(); } }, 0));
    return {made, update: scope => {
      this.at = scope; let rows = order(scope);
      // The order holds while you are in the list: the row you are editing does not jump away under you.
      // Not when a row itself was moved (an undo, another window), nor from a row's grip: there the move is the point.
      const ids = (readAt(scope.data, node.list) || []).map(r => r.id), was = new Set(stored), is = new Set(ids), moved = !same(ids.filter(id => was.has(id)), stored.filter(id => is.has(id))); stored = ids;
      const active = document.activeElement, hold = holder.contains(active) && !active.closest(".w-grip") && held && !moved && this.keepOrder !== false;
      if (hold) { const at = new Map(held.map((id, i) => [id, i])); rows = rows.map((r, i) => ({r, k: at.get(r.row.id) ?? held.length + i})).sort((a, b) => a.k - b.k).map(x => x.r); }
      held = rows.map(({row}) => row.id);
      const run = lay ? lay(rows, scope, hold ? groups : undefined) : rows.map(({row}) => ({id: row.id, row})), want = new Set(run.map(x => x.id));
      groups = new Map(run.filter(x => x.row).map(x => [x.id, x.in]));
      for (const [id, inst] of made) if (!want.has(id)) { inst.el.remove(); made.delete(id); }
      let cursor = holder.firstElementChild;
      for (const {id, row, make, value} of run) {
        let inst = made.get(id);
        if (!inst) { inst = make ? make() : build(id); made.set(id, inst); }
        if (inst.el !== cursor) { if (inst.el.parentNode === holder && holder.moveBefore) holder.moveBefore(inst.el, cursor); else holder.insertBefore(inst.el, cursor); } else cursor = cursor.nextElementSibling;
        inst.update(row || value, scope);
      }
    }};
  }
  /** What a table or list lays between its rows when it goes by a column, and how a row moves from one group to another. */
  grouped(node, prefix, {heading, holder, sorted, find}) {
    const by = node.def.columns.find(c => c.name === node.by), list = prefix + node.list, now = new Map(), movable = !node.fixed && !by.expr, onAdd = () => find?.clear();
    const adder = to => {   // a line of its list, so it has a row's role there
      const add = this.adder(node, prefix, {...(to ? {preset: () => ({[by.name]: to.value}), to: to.name} : {}), onAdd}), table = node.part === "table";
      add.el.setAttribute("role", table ? "row" : "listitem"); if (table) add.el.append(h("div", "w-as-is", {role: "cell"}, ...add.el.childNodes)); return add;
    };
    const lay = (rows, scope, kept) => {
      const groups = partGroups(node, scope, rows, {kept, ...(find?.typed().trim() ? {all: false} : {})}); now.clear();
      const run = groups.flatMap(g => { now.set(`group:${g.key}`, g); return [{id: `group:${g.key}`, make: () => { const head = heading(g); head.el.dataset.group = `group:${g.key}`; return head; }, value: g}, ...g.rows.map(({row}) => ({id: row.id, row, in: g.value})),
        ...(movable ? [{id: `add:${g.key}`, make: () => adder(g), value: scope}] : [])]; });
      if (!node.fixed && !(movable && (groups.length || find?.typed().trim()))) run.push({id: "add:", make: () => adder(), value: scope});
      return run;
    };
    if (!movable) return {lay};
    // Where a row lands: in the group whose heading is above the place, before the next row there. A sorted list keeps its order, so only the group counts.
    const kids = el => [...holder.children].filter(c => c !== el && (c.dataset.row || c.dataset.group || c.classList.contains("w-add")));
    const place = (all, i) => {
      i = Math.max(1, i); while (all[i - 1].classList.contains("w-add")) i--;
      const head = all.slice(0, i).findLast(c => c.dataset.group); if (sorted()) { i = all.indexOf(head) + 1; while (all[i]?.dataset.row) i++; }
      return {group: head.dataset.group, next: all[i] || null, before: all[i]?.dataset.row ?? null};
    };
    const drop = (id, to) => { const {value} = now.get(to.group), row = [...now.values()].flatMap(g => g.rows).find(r => r.row.id === id)?.row; this.freeOrder(() => this.change([...(keyOf(row?.[by.name]) === keyOf(value) ? [] : [{set: `${list}.${id}.${by.name}`, value}]), ...(sorted() ? [] : [{move: `${list}.${id}`, before: to.before}])], "Move row")); };
    const step = (id, el, way) => {
      const all = kids(el), i = [...holder.children].filter(c => all.includes(c) || c === el).indexOf(el);   // all[i] is what follows the row, all[i - 1] what is above it
      const heads = all.map((c, n) => c.dataset.group ? n : -1).filter(n => n >= 0), here = heads.findLast(n => n < i);
      if (!sorted() && all[way < 0 ? i - 1 : i]?.dataset.row) return drop(id, place(all, i + way));
      const to = heads[heads.indexOf(here) + way]; if (to === undefined) return;
      drop(id, place(all, way > 0 ? to + 1 : here));
    };
    return {lay, move: {step, drop, at: (y, el) => { const all = kids(el), i = all.findIndex(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; }); return place(all, i < 0 ? all.length : i); }}};
  }
  // A line of sums: each under the column it adds up. `name` fills the space before the first of them.
  sums(node, columns, className, name) {
    const table = node.part === "table", total = c => node.total?.includes(c.name), {box, lead, rest} = table ? {} : leadOf(node), cells = [];
    const sum = column => { const el = h("span", "w-out"); cells.push({column, el}); return el; }, gutter = side => node.fixed ? null : h("span", `w-gutter-${side}`, {"aria-hidden": "true"});
    const slot = (column, el) => { const s = h("span", `${table ? "w-td" : "w-slot"} w-col-${column.type.t}`, table ? {role: "cell"} : {}, el); if (!table) cells.push({column, slot: s}); return s; };
    const keys = h("span", "w-slot");
    if (!table) return {cells, keys, el: h("div", `w-sums w-sums-line ${className}`, {role: "listitem"}, ...(className === "w-group" ? [] : [gutter("left"), box ? slot(box, total(box) ? sum(box) : null) : null]), h("span", "w-slot w-lead", {}, name, total(lead) ? sum(lead) : null), ...(node.total ? rest.map(c => slot(c, total(c) ? sum(c) : null)) : []), node.total && node.buttons ? keys : null, node.total ? gutter("right") : null)};
    let from = node.total ? columns.findIndex(total) : -1; if (from === 0 && className === "w-group") from = columns.findIndex((c, i) => i && total(c));
    const head = h("span", "w-sum-name", {role: from < 0 ? "cell" : "rowheader"}, name), edge = node.fixed ? 0 : 1;
    head.style.gridColumn = from < 0 ? "1 / -1" : `1 / span ${from + edge}`;
    return {cells, el: h("div", `w-sums w-sums-row ${className}`, {role: "row"}, ...(from === 0 ? [gutter("left")] : [head]), ...(from < 0 ? [] : columns.slice(from).map(c => slot(c, total(c) ? sum(c) : null))))};
  }
  sumUp({cells, keys}, node, rows, scope) { if (keys) keys.style.width = `${buttonRoom(node, scope)}px`; for (const {column, el, slot} of cells) { if (el) put(el, totalOf(node, column, rows, scope).text); if (slot && column.type.t !== "check") { const w = `${widthIn(node, column, scope).width}px`; if (slot.style.width !== w) slot.style.width = w; } } }
  heading(node, columns) {
    return g => {
      const word = h("span", "w-group-word"), count = h("span", "w-count"), line = this.sums(node, columns, "w-group", h("span", "w-group-name", {"data-tone": g.tone}, h("span", "w-dot", {"aria-hidden": "true"}), word, count));
      return {el: line.el, update: (group, scope) => { put(word, group.name); put(count, String(group.rows.length)); this.sumUp(line, node, group.rows, scope); }};
    };
  }
  /** The find field over a table or list. What is typed stays in this view and changes nothing. */
  finder(node, key) {
    if (!node.search) return null;
    const input = h("input", "w-find-field", {type: "text", role: "searchbox", "data-w": true, "aria-label": `Find in ${node.def.label.toLowerCase()}`, placeholder: "Find", autocomplete: "off", spellcheck: "false"}), count = h("span", "w-find-count", {role: "status"}), icon = h("span", "w-find-icon"); icon.innerHTML = ICON.find;
    const el = h("label", "w-find", {"data-w": true, "data-height": "sunken"}, icon, input, count), typed = () => this.searches.get(key) || ""; input.value = typed();
    const set = text => { this.searches.set(key, text); if (input.value !== text) input.value = text; this.freeOrder(() => this.update()); };
    input.addEventListener("input", () => set(input.value));
    input.addEventListener("keydown", e => { if (e.key === "Escape" && input.value) { e.preventDefault(); set(""); } });   // a second Escape goes back to the card
    return {el, typed, clear: () => { if (typed()) set(""); }, filter: (rows, scope) => { const found = matching(node, scope, rows, typed()); put(count, typed().trim() ? `${found.length} of ${rows.length}` : ""); return found; }};
  }
  freeOrder(action) { this.keepOrder = false; try { return action(); } finally { this.keepOrder = undefined; } }
  removeRow(path, el) {
    const next = el.nextElementSibling || el.previousElementSibling, focus = next?.querySelector(".w-remove, .w-add-field, .w-add-button") || el.parentElement?.parentElement?.querySelector(".w-add textarea, .w-add button");
    this.change([{remove: path}], "Remove row"); focus?.focus({preventScroll: true});
  }
  // Moves a row among the rows shown: `before` is the id it lands before, null for the end.
  moveRow(list, id, before) { this.freeOrder(() => this.change([{move: `${list}.${id}`, before}], "Move row")); }
  rowTools(node, prefix, id, el, holder, groups) {
    const list = prefix + node.list, grip = iconButton("w-grip", ICON.grip, "Move row", {"aria-keyshortcuts": "ArrowUp ArrowDown"}), remove = iconButton("w-remove", ICON.remove, "Remove row");
    remove.addEventListener("click", () => this.removeRow(`${list}.${id}`, el));
    const step = by => { if (groups) { const from = document.activeElement; groups.step(id, el, by); return from?.isConnected && from.focus({preventScroll: true}); } const ids = [...holder.children].map(c => c.dataset.row), i = ids.indexOf(id), to = i + by; if (to < 0 || to >= ids.length) return; const from = document.activeElement; this.moveRow(list, id, by < 0 ? ids[to] : ids[to + 1] ?? null); from?.isConnected && from.focus({preventScroll: true}); };
    el.addEventListener("keydown", e => { const by = ROW_KEYS[e.key]; if (!by || !(e.altKey || e.target === grip) || !groups && el.closest("[data-sorted]")) return; e.preventDefault(); e.stopPropagation(); step(by); });
    grip.addEventListener("pointerdown", e => this.dragRow(e, {list, id, el, holder, groups}));
    return {grip, remove};
  }
  /**
   * A press that travels 4 px carries the row, wherever on it the press began; one let go before that is a click: the caret goes
   * where a text was pressed, a key does what it does. A field already being edited keeps the press (it selects text), a rating
   * its own sweep, and a finger on a control its scrolling.
   */
  dragRow(event, {list, id, el, holder, across, groups}) {
    if (event.button !== 0 || event.defaultPrevented || !groups && el.closest("[data-sorted]")) return;
    const target = event.currentTarget, control = event.target.closest(CONTROLS), field = control?.matches("textarea,input") ? control : null;
    if (field && field === document.activeElement || control?.matches("ui-rating") || control && control !== target && event.pointerType === "touch") return;
    const {pointerId} = event, start = {x: event.clientX, y: event.clientY}, mark = h("div", "w-drop-line"); let active = false, place = null;
    // A text takes the caret when the press ends, not when it starts. Where a browser cannot say which letter was pressed, at the start as usual.
    const late = field && !!document.caretPositionFromPoint, still = e => { if (late || !control) e.preventDefault(); };
    if (late || !control || control === target) event.preventDefault();   // and so a line leaves its grip's press alone
    window.addEventListener("mousedown", still, {capture: true, once: true});
    const quiet = e => { e.preventDefault(); e.stopPropagation(); };   // the click that ends a drag presses nothing
    const move = e => {
      if (e.pointerId !== pointerId || !active && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      if (!active) {
        active = true; el.setAttribute("data-dragging", ""); target.setPointerCapture(pointerId); window.addEventListener("click", quiet, true);
        if (document.activeElement?.matches("textarea,input") && this.host.contains(document.activeElement)) document.activeElement.blur();   // what was being typed elsewhere is saved first
      }
      if (groups) { place = groups.at(e.clientY, el); holder.insertBefore(mark, place.next); return; }
      const into = across ? across(e) : holder; if (!into) return;
      const rows = [...into.children].filter(c => c.dataset.row && c !== el), next = rows.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      place = {holder: into, before: next?.dataset.row ?? null}; into.insertBefore(mark, next || null);
    };
    const end = e => {
      if (e.pointerId !== pointerId) return;
      window.removeEventListener("pointermove", move, true); for (const type of ["pointerup", "pointercancel"]) window.removeEventListener(type, end, true); window.removeEventListener("keydown", escape, true); window.removeEventListener("mousedown", still, true);
      const loud = () => setTimeout(() => window.removeEventListener("click", quiet, true), 0); if (e.type === "cancel") window.addEventListener("pointerup", loud, {capture: true, once: true}); else loud();
      if (!active && late && e.type === "pointerup") return pressText(field, e);
      mark.remove(); el.removeAttribute("data-dragging"); if (active && place && e.type === "pointerup") groups ? groups.drop(id, place) : across ? across.drop(place) : this.moveRow(list, id, place.before);
    };
    const escape = e => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end({type: "cancel", pointerId}); } };
    window.addEventListener("pointermove", move, true); for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, end, true); window.addEventListener("keydown", escape, true);
  }
  // The line under a list that adds a row: type its first text and press Enter. Several pasted lines become several rows.
  adder(node, prefix, {preset = () => ({}), to, onAdd} = {}) {
    const list = prefix + node.list, lead = node.def.columns.find(c => ["text", "long"].includes(c.type.t) && !c.expr && c.name !== node.by), name = `Add to ${node.def.label.toLowerCase()}${to ? `, ${to}` : ""}`; let scope;
    const given = () => ({...wantedBy(node.where, scope), ...preset()}), change = changes => { this.change(changes, "Add row"); onAdd?.(); };
    if (!lead) { const el = h("div", "w-add", {}, h("button", "w-add-button", {type: "button", "data-w": true, "aria-label": to && name}, "Add row")); el.firstChild.addEventListener("click", () => change([{add: list, row: given()}])); return {el, update: s => { scope = s; }}; }
    const field = h("textarea", "w-text w-add-field", {rows: 1, "data-w": true, placeholder: "Add", "aria-label": name, spellcheck: "false"}), el = h("div", "w-add", {}, field);
    const add = () => { const lines = field.value.split("\n").map(s => s.trim()).filter(Boolean); if (!lines.length) return; field.value = ""; change(lines.map(line => ({add: list, row: {...given(), [lead.name]: line}}))); };
    field.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing && !e.shiftKey) { e.preventDefault(); add(); } if (e.key === "Escape") field.value = ""; });
    field.addEventListener("blur", add);
    return {el, update: s => { scope = s; }};
  }
  cell(node, prefix, column, id, {compact = true} = {}) {
    const path = `${prefix}${node.list}.${id}.${column.name}`, label = sayLabel(column, this.at);
    const control = controlFor({type: column.type, worked: !!column.expr, label, compact, commit: value => this.change([{set: path, value}], `Change ${label.toLowerCase()}`)});
    return {el: control.el, update: (row, scope) => control.update(rowValue(node.def, column, row, scope), scope)};
  }
  table(node, prefix, key) {
    const columns = shownColumns(node), head = h("div", "w-head", {role: "row"}), body = h("div", "w-body", {role: "rowgroup"}), el = h("div", "w-table w-wide", {role: "table", "aria-label": node.label || node.def.label});
    const grid = h("div", "w-grid", {}, h("div", "", {role: "rowgroup"}, head), body); el.append(grid);
    if (!node.fixed) head.append(h("span", "", {role: "presentation"}));
    const headers = columns.map(column => {
      const button = h("button", "w-th", {type: "button", "data-w": true}, h("span", "", {}, sayLabel(column, this.at))), cell = h("span", `w-col-${column.type.t}`, {role: "columnheader"}, button);
      // A press on a heading sorts this view by it: up, down, then the widget's own order.
      button.addEventListener("click", () => { const now = this.sorts.get(key); this.sorts.set(key, now?.column !== column.name ? {column: column.name, desc: false} : now.desc ? null : {column: column.name, desc: true}); this.freeOrder(() => this.update()); });
      head.append(cell); return {column, cell, button};
    });
    if (node.buttons) head.append(h("span", "", {role: "presentation"}));
    if (!node.fixed) head.append(h("span", "", {role: "presentation"}));
    const lead = toneColumn(columns), sortOf = () => this.sorts.get(key) || node.sort, find = this.finder(node, key), onAdd = () => find?.clear();
    const groups = node.by ? this.grouped({...node, get sort() { return sortOf(); }}, prefix, {heading: this.heading(node, columns), holder: body, sorted: () => !!sortOf(), find}) : null; let shown = [];
    const rows = this.rows(node, prefix, key, {holder: body, lay: groups?.lay, order: scope => { shown = shownRows({...node, sort: sortOf()}, scope); return shown = find ? find.filter(shown, scope) : shown; }, build: id => {
      const row = h("div", "w-tr", {role: "row", "data-row": id}), cells = columns.map(column => this.cell(node, prefix, column, id)), tools = node.fixed ? null : this.rowTools(node, prefix, id, row, body, groups?.move), keys = this.rowKeys(node, prefix);
      row.append(...(tools ? [tools.grip] : []), ...cells.map((c, i) => h("span", `w-td w-col-${columns[i].type.t}${columns[i] === lead ? " w-toned" : ""}`, {role: "cell"}, c.el)), ...(keys ? [h("span", "w-td w-td-keys", {role: "cell"}, keys.el)] : []), ...(tools ? [tools.remove] : []));
      return {el: row, update: (r, scope) => { cells.forEach(c => c.update(r, scope)); keys?.update(r, scope); this.rowTone(row, node, r, scope); }};
    }});
    const add = node.fixed || node.by ? null : this.adder(node, prefix, {onAdd}), foot = node.total ? this.sums(node, columns, "w-foot", "Total") : null, none = h("p", "w-none", {});
    if (groups?.move) el.dataset.grouped = ""; if (add) grid.append(add.el); if (foot) grid.append(h("div", "", {role: "rowgroup"}, foot.el));
    return {el: find ? h("div", "w-found", {}, find.el, el) : el, update: scope => {
      const {columns: widths, need} = tableWidths(node, scope), grow = widths.reduce((n, c) => n + c.grow, 0), spare = `max(0px, 100cqi - ${need}px)`;
      const template = [node.fixed ? "" : "18px", ...widths.map(c => `calc(${c.width}px + ${spare} * ${grow ? c.grow / grow : 1 / widths.length})`), node.buttons ? `${buttonRoom(node, scope)}px` : "", node.fixed ? "" : "26px"].join(" ");
      if (grid.style.getPropertyValue("--cols") !== template) { grid.style.setProperty("--cols", template); grid.style.minWidth = `${need}px`; }
      const sort = sortOf(); flag(el, "data-sorted", !!sort);
      for (const {column, cell, button} of headers) { if (column.labelWords) put(button.firstChild, sayLabel(column, scope)); const on = sort?.column === column.name; on ? cell.setAttribute("aria-sort", sort.desc ? "descending" : "ascending") : cell.removeAttribute("aria-sort"); const want = on ? sort.desc ? "down" : "up" : ""; if ((button.dataset.sort || "") !== want) { button.dataset.sort = want; button.querySelector("svg")?.remove(); if (want) button.insertAdjacentHTML("beforeend", ICON[want]); } }
      rows.update(scope); add?.update(scope); if (foot) this.sumUp(foot, node, shown, scope);
      this.none(none, body, node, shown, find);
    }};
  }
  // Says so when there is nothing: no rows in a list nobody adds to, or none that match what was typed.
  none(el, body, node, rows, find) { const typed = find?.typed().trim(); if (!rows.length && (typed || node.fixed)) { put(el, typed ? "No matches" : "No rows"); if (el.previousElementSibling !== body) body.after(el); } else el.remove(); }
  rowTone(el, node, row, scope) { const tone = rowTone(node, row, scope); if (el.dataset.tone !== tone) tone ? el.dataset.tone = tone : delete el.dataset.tone; }
  // One compact line: checkbox, text, the other columns at the end. Also a calendar's day and a timeline.
  line(node, prefix, id, holder, groups) {
    const {lead, box, rest} = leadOf(node), el = h("div", "w-line", {role: "listitem", "data-row": id}), all = [box, lead, ...rest].filter(Boolean).map(column => ({column, ...this.cell(node, prefix, column, id)}));
    const tools = node.fixed ? null : this.rowTools(node, prefix, id, el, holder, groups);
    if (tools) el.append(tools.grip);
    for (const c of all) { const slot = h("span", `w-slot w-col-${c.column.type.t}${c.column === lead ? " w-lead" : ""}`, {}, c.el); c.slot = slot; el.append(slot); }
    const keys = this.rowKeys(node, prefix, 0); if (keys) el.append(keys.el);
    if (tools) el.append(tools.remove);
    // A line is picked up anywhere on it; where the list keeps an order of its own there is nothing to pick up, and it is the card's paper.
    if (tools && (groups || !node.sort)) { el.dataset.w = ""; el.addEventListener("pointerdown", e => this.dragRow(e, {list: prefix + node.list, id, el, holder, groups})); }
    return {el, update: (row, scope) => { for (const c of all) { if (c.column !== lead && c.column !== box) { const w = `${widthIn(node, c.column, scope).width}px`; if (c.slot.style.width !== w) c.slot.style.width = w; } c.update(row, scope); } keys?.update(row, scope); if (box) flag(el, "data-done", row[box.name]); this.rowTone(el, node, row, scope); }};
  }
  list(node, prefix, key) {
    const body = h("div", "w-lines", {role: "list", "aria-label": node.label || node.def.label}), el = h("div", "w-list w-wide", {}, body), find = this.finder(node, key), onAdd = () => find?.clear(); let shown = [];
    const groups = node.by ? this.grouped(node, prefix, {heading: this.heading(node), holder: body, sorted: () => !!node.sort, find}) : null;
    const rows = this.rows(node, prefix, key, {holder: body, lay: groups?.lay, order: scope => { shown = shownRows(node, scope); return shown = find ? find.filter(shown, scope) : shown; }, build: id => this.line(node, prefix, id, body, groups?.move)});
    if (node.sort) el.dataset.sorted = ""; if (groups?.move) el.dataset.grouped = "";
    const add = node.fixed || node.by ? null : this.adder(node, prefix, {onAdd}), foot = node.total ? this.sums(node, null, "w-foot", "Total") : null, none = h("p", "w-none", {}); if (add) el.append(add.el); if (foot) { foot.el.removeAttribute("role"); el.append(foot.el); }
    return {el: find ? h("div", "w-found", {}, find.el, el) : el, update: scope => { atLeast(el, lineLeast(node, scope)); rows.update(scope); add?.update(scope); if (foot) this.sumUp(foot, node, shown, scope); this.none(none, body, node, shown, find); }};
  }
  timeline(node, prefix, key) {
    const by = node.def.columns.find(c => c.name === node.by), {lead, box, rest} = leadOf(node), body = h("ol", "w-timeline", {"aria-label": node.label || node.def.label});
    const rows = this.rows(node, prefix, key, {holder: body, build: id => {
      const all = [by, lead, ...rest.filter(c => c !== by), ...(box ? [box] : [])].map(column => ({column, ...this.cell(node, prefix, column, id)})), el = h("li", "w-moment", {"data-row": id}, ...all.map((c, i) => h("span", i === 0 ? "w-when" : i === 1 ? "w-lead" : "w-slot", {}, this.beside.get(c.column.name)?.named ? h("span", "w-card-name", {"aria-hidden": "true"}, sayLabel(c.column, this.at)) : null, c.el))), keys = this.rowKeys(node, prefix, 6); if (keys) el.append(keys.el);
      return {el, update: (row, scope) => { all.forEach((c, i) => { c.update(row, scope); const w = this.beside.get(c.column.name)?.width; if (i > 1 && el.children[i].style.width !== w) el.children[i].style.width = w; }); keys?.update(row, scope); flag(el, "data-past", row[node.by] && row[node.by] < today()); this.rowTone(el, node, row, scope); }};
    }});
    const none = h("p", "w-none", {}, "No rows"), el = h("div", "w-wide", {}, body);
    return {el, update: scope => { atLeast(el, lineLeast(node, scope)); this.beside = new Map(momentRoom(node, scope).cells.map(({column, width, named}) => [column.name, {named, width: `${width}px`}])); rows.update(scope); if (!body.childElementCount) el.append(none); else none.remove(); }};
  }
  board(node, prefix, key) {
    const el = h("div", "w-board w-wide", {role: "group", "aria-label": node.label || node.def.label}), by = node.def.columns.find(c => c.name === node.by), list = prefix + node.list, columns = new Map(); let options = [];
    const {lead, rest, box} = leadOf(node), drop = (id, {holder, before}) => { const value = holder.dataset.option === "" ? null : holder.dataset.option; this.freeOrder(() => this.change([{set: `${list}.${id}.${node.by}`, value}, {move: `${list}.${id}`, before}], "Move card")); };
    const card = (id, holder) => {
      const face = this.cell(node, prefix, lead, id), more = rest.map(column => ({column, ...this.cell(node, prefix, column, id)})), check = box && this.cell(node, prefix, box, id);
      const {lines, short, named} = cardLines(rest), of = list => more.filter(c => list.includes(c.column)).map(c => c.el), small = h("div", "w-card-more", {}, ...of(short)), item = h("div", "w-card", {role: "group", tabindex: "0", "data-height": "raised", "data-w": true, "data-row": id, "aria-keyshortcuts": "ArrowLeft ArrowRight"}, h("div", "w-card-top", {}, check?.el, face.el), lines.length ? h("div", "w-card-lines", {}, ...of(lines)) : null, short.length ? small : null,
        named.length ? h("div", "w-card-named", {}, ...more.filter(c => named.includes(c.column)).map(c => { if (c.el.matches("input")) c.el.placeholder = "–"; return h("div", c.column.type.bar ? "w-card-bar" : "", {}, h("span", "w-card-name", {"aria-hidden": "true"}, sayLabel(c.column, this.at)), c.el); })) : null);
      if (!node.fixed) { const remove = iconButton("w-remove", ICON.remove, "Remove row"); remove.addEventListener("click", () => this.removeRow(`${list}.${id}`, item)); item.firstChild.append(remove); }
      const keys = this.rowKeys(node, prefix); if (keys) item.append(keys.el);
      item.addEventListener("pointerdown", e => {
        const across = at => document.elementsFromPoint(at.clientX, at.clientY).map(x => x.closest?.(".w-board-column")).find(x => x && el.contains(x))?.querySelector(".w-cards") || null; across.drop = place => drop(id, place);
        this.dragRow(e, {list, id, el: item, holder: item.parentElement, across});
      });
      item.addEventListener("keydown", e => {
        if (e.target !== item) return; const all = [...columns.values()], i = all.findIndex(c => c.cards.contains(item));
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const to = all[i + (e.key === "ArrowLeft" ? -1 : 1)]; e.preventDefault(); if (to) { drop(id, {holder: to.cards, before: null}); this.host.querySelector(`.w-card[data-row="${id}"]`)?.focus({preventScroll: true}); } }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const next = e.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling; if (e.altKey) { const before = e.key === "ArrowUp" ? next?.dataset.row : next?.nextElementSibling?.dataset.row ?? null; if (next) { drop(id, {holder: item.parentElement, before}); item.focus({preventScroll: true}); } } else next?.focus({preventScroll: true}); }
        if (e.key === "Enter") { e.preventDefault(); item.querySelector("textarea")?.focus(); }
      });
      return {el: item, update: (row, scope) => { item.setAttribute("aria-label", show(row[lead.name]) || "Empty card"); face.update(row, scope); keys?.update(row, scope); check?.update(row, scope); let any = false; for (const c of more) { const has = named.includes(c.column) || !!show(rowValue(node.def, c.column, row, scope)); any ||= has && short.includes(c.column); c.el.hidden = !has; if (has) c.update(row, scope); } small.hidden = !any; if (box) flag(item, "data-done", row[box.name]); this.rowTone(item, node, row, scope); }};
    };
    return {el, update: scope => {
      const rows = shownRows(node, scope), blank = rows.some(({row}) => !row[node.by]); options = [...optionsOf(by.type, scope), ...(blank ? [{value: ""}] : [])];
      for (const [value, c] of columns) if (!options.some(o => o.value === value)) { c.el.remove(); columns.delete(value); }
      const room = `${namedWidth(node, scope)}px`; if (el.style.getPropertyValue("--named") !== room) el.style.setProperty("--named", room);
      options.forEach((o, i) => {
        let c = columns.get(o.value);
        if (!c) {
          const count = h("span", "w-count"), cards = h("div", "w-cards", {"data-option": o.value}), head = h("div", "w-board-head", {}, h("span", "w-dot", {"aria-hidden": "true"}), h("span", "", {}, o.value || "None"), count), add = node.fixed || !o.value ? null : this.adder(node, prefix, {preset: () => ({[node.by]: o.value}), to: o.value});
          if (o.tone) head.dataset.tone = o.tone;
          c = {el: h("section", "w-board-column", {"data-height": "sunken", "aria-label": o.value || "None"}, head, cards, add?.el), cards, count, add};
          c.rows = this.rows(node, prefix, `${key}/${o.value}`, {holder: cards, order: s => shownRows(node, s).filter(({row}) => (row[node.by] || "") === o.value), build: id => card(id, cards)}); columns.set(o.value, c);
        }
        if (el.children[i] !== c.el) el.insertBefore(c.el, el.children[i] || null);
        c.rows.update(scope); c.add?.update(scope); put(c.count, String(c.cards.children.length));
      });
    }};
  }
  calendar(node, prefix, key) {
    const calendar = newCalendar(this.months.get(key) || today()), body = h("div", "w-lines w-day-rows", {role: "list"}), title = h("span", "w-day"), el = h("div", "w-calendar", {role: "group", "aria-label": node.label || node.def.label}); calendar.setAttribute("data-w", "");
    const by = node.def.columns.find(c => c.name === node.by), dated = (row, s) => rowValue(node.def, by, row, s), day = () => this.months.get(key) || today(), shown = node.show ? node : {...node, show: node.def.columns.filter(c => c.name !== node.by).map(c => c.name)};
    const rows = this.rows(shown, prefix, key, {holder: body, order: s => shownRows(shown, s).filter(({row}) => dated(row, s) === day()), build: id => this.line(shown, prefix, id, body)});
    const add = node.fixed || by.expr ? null : this.adder(node, prefix, {preset: () => ({[node.by]: day()})}); let scope;
    el.append(calendar, title, body, ...(add ? [add.el] : []));
    const mark = () => { if (!scope) return; const dates = new Map(); for (const {row} of shownRows(node, scope)) { const on = dated(row, scope); if (on) dates.set(on, (dates.get(on) || 0) + 1); } for (const d of calendar.querySelectorAll("ui-calendar-day")) { const n = dates.get(d.getAttribute("value")) || 0; if ((d.dataset.count || "") !== (n ? String(Math.min(n, 3)) : "")) n ? d.dataset.count = Math.min(n, 3) : delete d.dataset.count; } };
    calendar.addEventListener("valuechange", e => { if (e.detail.value) { this.months.set(key, e.detail.value); this.update(); } });
    calendar.addEventListener("monthchange", () => requestAnimationFrame(mark));
    new MutationObserver(mark).observe(calendar, {childList: true, subtree: true});
    return {el, update: s => { scope = s; for (const [name, at] of [["today", today()], ["value", day()]]) if (calendar.getAttribute(name) !== at) calendar.setAttribute(name, at); put(title, showDay(day())); rows.update(s); add?.update(s); mark(); }};
  }
}
export {SIZE, findDef};
