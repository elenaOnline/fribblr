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
import {Mistake, holds, optionsOf, rowValue, run, sayWords, scopeOf, show, showDay, today, toValue, findDef} from "./widget-language.js";
import {SIZE, actionChanges, columnWidth, foldKey, foldOpen, inner, leadOf, progressOf, readAt, shownColumns, shownRows, tableWidths, widthOf} from "./widget-data.js";
import {menuRadioGroup, menuSeparator, menuItem, openMenu, openOnChecked, sharedMenu, sharedPopover} from "./popups.js";
import {onSegmented, segmentedHTML, setSegmented} from "./ui-segmented.js";

const svg = path => `<svg viewBox="0 0 16 16" aria-hidden="true">${path}</svg>`;
const ICON = {check: svg('<path d="m3.5 8.5 3 3 6-7"/>'), remove: svg('<path d="m4.5 4.5 7 7m0-7-7 7"/>'), grip: svg('<path d="M6 4h.01M6 8h.01M6 12h.01M10 4h.01M10 8h.01M10 12h.01"/>'),
  fold: svg('<path d="m6 4 4 4-4 4"/>'), left: svg('<path d="m10 4-4 4 4 4"/>'), right: svg('<path d="m6 4 4 4-4 4"/>'), up: svg('<path d="m4.5 9.5 3.5-4 3.5 4"/>'), down: svg('<path d="m4.5 6.5 3.5 4 3.5-4"/>'),
  star: svg('<path d="m8 1.8 1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z"/>')};
function h(tag, className = "", attributes = {}, ...children) {
  const el = document.createElement(tag); if (className) el.className = className;
  for (const [name, value] of Object.entries(attributes)) if (value !== undefined && value !== null && value !== false) el.setAttribute(name, value === true ? "" : value);
  el.append(...children.filter(c => c !== null && c !== undefined)); return el;
}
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
function numberControl({type, label, commit}) {
  const el = h("input", "w-number", {type: "text", inputmode: "decimal", role: "spinbutton", "data-w": true, "aria-label": label, "aria-valuemin": type.min, "aria-valuemax": type.max, autocomplete: "off"});
  let value = null;
  const paint = () => { el.value = document.activeElement === el ? value ?? "" : show(value, type); if (value === null) el.removeAttribute("aria-valuenow"); else el.setAttribute("aria-valuenow", value); };
  const say = message => { flag(el, "aria-invalid", !!message); el.title = message || ""; };
  const save = () => {
    if (el.value.trim() === String(value ?? "")) return say("");
    try { const next = toValue(type, el.value); say(""); if (!same(next, value)) { value = next; commit(next); } }
    catch (error) { if (!(error instanceof Mistake)) throw error; say(error.message); return error.message; }
  };
  el.addEventListener("focus", () => { paint(); el.select(); });
  el.addEventListener("blur", () => { save(); say(""); paint(); });
  el.addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); if (!save()) el.blur(); }
    if (e.key === "Escape") { el.value = value ?? ""; say(""); }
    if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.altKey) {
      e.preventDefault(); const now = Number(el.value) || 0, step = (e.shiftKey ? 10 : 1) * (e.key === "ArrowUp" ? 1 : -1), next = Math.min(type.max ?? Infinity, Math.max(type.min ?? -Infinity, Math.round((now + step) * 1e6) / 1e6));
      value = next; el.value = next; commit(next); paint();
    }
  });
  return {el, update(next) { if (document.activeElement === el && el.value !== String(value ?? "")) { return; } value = next ?? null; paint(); }};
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
  return {el, update(next) { value = next ?? null; put(el, value ? showDay(value) : "–"); flag(el, "data-blank", !value); el.setAttribute("aria-label", `${label}: ${value ? showDay(value) : "none"}`); }};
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
  if (options.worked) return outputControl(options);
  return ({number: numberControl, check: checkControl, choice: choiceControl, date: dateControl, rating: ratingControl, tags: tagsControl}[options.type.t] || textControl)(options);
}

// ---- Parts: each is {el, update(scope)} ----

const ROW_KEYS = {ArrowUp: -1, ArrowDown: 1};
/** What a new row needs so that the part it is added in shows it: "status = todo and who = person" gives both. */
function wantedBy(where, scope) {
  const out = {}, walk = e => {
    if (!e) return;
    if (e.op === "and") { walk(e.a); walk(e.b); return; }
    const column = x => x?.at?.column !== undefined && x.at.level === 0 ? x.at.column : null;
    if (e.op === "=") { const name = column(e.a) || column(e.b), other = column(e.a) ? e.b : e.a; if (name && !column(other)) try { out[name] = run(other, scope); } catch {} }
    else if (column(e)) out[column(e)] = true;
  };
  walk(where); return out;
}

export class WidgetView {
  constructor(host, session, {onOpen} = {}) {
    Object.assign(this, {host, session, onOpen, sorts: new Map(), tabs: new Map(), months: new Map()});
    host.classList.add("widget"); host.dataset.liveSafe = "";
    // A control's keys are its own: no board shortcut sees them. Escape hands focus back to the card; ⌘ and ⌃ chords go on (⌘Z undoes).
    host.addEventListener("keydown", e => {
      if (!e.target.closest("[data-w]")) return;
      if (e.key === "Escape" && !e.defaultPrevented) { const card = host.closest(".workspace-card"); if (card) { e.preventDefault(); e.stopPropagation(); card.focus({preventScroll: true}); } }
    });
    session.views.add(this); this.update();
  }
  destroy() { this.session.views.delete(this); }
  change(changes, label) { try { return this.session.change(changes, label); } catch (error) { if (!(error instanceof Mistake)) throw error; this.session.failed(error.message); this.update(); return []; } }
  update() {
    const {spec, data} = this.session; if (!spec) return;
    if (spec !== this.spec) {
      this.spec = spec;
      if (spec.errors.length) { this.parts = []; this.host.replaceChildren(h("div", "w-broken", {}, h("strong", "", {}, "This widget's description does not read."), h("pre", "", {}, spec.errors.map(e => `Line ${e.line}: ${e.message}`).join("\n")))); return; }
      this.parts = spec.view.map((node, i) => this.part(node, spec, "", `${i}`));
      this.host.replaceChildren(...this.parts.map(p => p.el));
    }
    const scope = scopeOf(spec, data); for (const part of this.parts) part.update(scope);
  }
  // `prefix` is where the part's data lives ("before." inside a used widget); `key` names the part in this view.
  part(node, spec, prefix, key) {
    const make = {table: () => this.table(node, prefix, key), list: () => this.list(node, prefix, key), board: () => this.board(node, prefix, key), calendar: () => this.calendar(node, prefix, key), timeline: () => this.timeline(node, prefix, key),
      field: () => this.field(node, prefix), slider: () => this.field(node, prefix, "slider"), switch: () => this.field(node, prefix, "switch"), segments: () => this.field(node, prefix, "segments"),
      progress: () => this.progress(node), stat: () => this.stat(node), text: () => this.words(node), heading: () => this.words(node), note: () => this.words(node),
      row: () => this.row(node, spec, prefix, key), column: () => this.group(node, spec, prefix, key), tabs: () => this.tabbed(node, spec, prefix, key), fold: () => this.fold(node, spec, prefix, key),
      divider: () => ({el: h("hr", "w-divider"), update() {}}), button: () => this.button(node, prefix), use: () => this.used(node, prefix, key)}[node.part];
    return make();
  }
  children(node, spec, prefix, key) { return node.children.map((child, i) => this.part(node.part === "row" ? {...child, inRow: true} : child, spec, prefix, `${key}.${i}`)); }
  group(node, spec, prefix, key) { const parts = this.children(node, spec, prefix, key); return {el: h("div", "w-column", {}, ...parts.map(p => p.el)), update: scope => parts.forEach(p => p.update(scope))}; }
  row(node, spec, prefix, key) {
    const parts = this.children(node, spec, prefix, key), el = h("div", "w-row", {}, ...parts.map(p => p.el));
    return {el, update(scope) { parts.forEach((p, i) => { const w = widthOf(node.children[i], spec, scope), flex = `${w} ${w} 0px`; if (p.flex !== flex) p.el.style.flex = p.flex = flex; p.update(scope); }); }};
  }
  used(node, prefix, key) {
    const {spec} = node.def, parts = spec.view.map((child, i) => this.part(child, spec, `${prefix}${node.name}.`, `${key}.${i}`));
    const el = h("section", "w-used", {"aria-label": node.label || node.saved}, node.label ? h("h3", "w-heading", {}, node.label) : null, h("div", "w-column", {}, ...parts.map(p => p.el)));
    return {el, update: scope => { const s = inner(scope, node); parts.forEach(p => p.update(s)); }};
  }
  tabbed(node, spec, prefix, key) {
    const id = `w${Math.random().toString(36).slice(2, 8)}`, chosen = this.tabs.get(key) || "0", el = h("ui-tabs", "w-tabs", {"default-value": chosen});
    const list = h("ui-tabs-list", "w-tab-list tk-seg", {"data-w": true, "aria-label": node.label || "Pages"}), pages = node.children.map((tab, i) => ({tab, parts: this.children(tab, spec, prefix, `${key}.${i}`)}));
    node.children.forEach((tab, i) => list.append(h("ui-tabs-tab", "", {value: String(i)}, h("button", "w-tab", {type: "button", "data-w": true}, tab.label))));
    el.append(list, ...pages.map(({parts}, i) => h("ui-tabs-panel", "w-column", {value: String(i), id: `${id}-${i}`}, ...parts.map(p => p.el))));
    el.addEventListener("valuechange", e => { this.tabs.set(key, e.detail.value); this.update(); });
    return {el, update: scope => pages[Number(this.tabs.get(key) || 0)]?.parts.forEach(p => p.update(scope))};
  }
  fold(node, spec, prefix, key) {
    const parts = this.children(node, spec, prefix, key), open = foldOpen(node, readAt(this.session.data, prefix.slice(0, -1) || "") || this.session.data);
    const button = h("button", "w-fold-head", {type: "button", "data-w": true}); button.innerHTML = ICON.fold; button.append(h("span", "", {}, node.label));
    const el = h("ui-collapsible", "w-fold", {open: String(open)}, h("ui-collapsible-trigger", "", {}, button), h("ui-collapsible-panel", "", {}, h("div", "w-fold-body w-column", {}, ...parts.map(p => p.el))));
    let now = open;
    el.addEventListener("openchange", e => { if (e.target !== el || e.detail.value === now) return; now = !!e.detail.value; if (prefix) this.update(); else this.change([{set: `$open.${foldKey(node)}`, value: now}], "Open section"); });
    return {el, update: scope => { const want = prefix ? now : foldOpen(node, scope.data); if (want !== now) { now = want; el.setAttribute("open", String(want)); } if (now) parts.forEach(p => p.update(scope)); }};
  }

  // Values
  field(node, prefix, kind = "field") {
    const path = prefix + node.name, {type, label} = node, commit = value => this.change([{set: path, value}], `Change ${label.toLowerCase()}`);
    const wrap = (control, className = "") => {
      const stacked = (node.inRow || type.t === "long") && type.t !== "check", check = type.t === "check" && kind === "field";
      if (["text", "long", "number", "tags"].includes(type.t) && kind === "field") control.el.dataset.height = "sunken";
      if (["choice", "date"].includes(type.t) && kind === "field") control.el.dataset.height = "raised";
      const el = h(check ? "label" : "div", `w-field ${stacked ? "w-stacked" : ""} ${check ? "w-field-check" : ""} ${className}`, check ? {"data-w": true} : {});
      const name = h("span", "w-label", {}, label); check ? el.append(control.el, name) : el.append(name, control.el);
      return {el, update: scope => control.update(scope.data?.[node.name] ?? null, scope)};
    };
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
  words(node) { const el = h(node.part === "heading" ? "h3" : "p", `w-${node.part}`); return {el, update: scope => { put(el, sayWords(node.words, scope)); this.tone(el, node, scope); }}; }
  stat(node) { const value = h("span", "w-stat-value"), el = h("div", "w-stat", {}, h("span", "w-label", {}, node.label || ""), value); return {el, update: scope => { const v = run(node.expr, scope); put(value, show(typeof v === "number" ? Math.round(v * 100) / 100 : v, node.type) || "–"); this.tone(el, node, scope); }}; }
  progress(node) {
    const label = node.labelled ? node.label : "Progress", text = h("span", "w-progress-text"), bar = h("ui-progress", "w-progress-bar", {"aria-label": label, value: "0", max: "100"}, h("ui-progress-track", "", {}, h("ui-progress-indicator")));
    const el = h("div", "w-progress", {}, h("div", "w-progress-line", {}, h("span", "w-label", {}, node.labelled ? node.label : ""), text), bar);
    return {el, update: scope => { const p = progressOf(node, scope), share = p.max > 0 ? Math.max(0, Math.min(100, p.value / p.max * 100)) : 0; put(text, p.text); const v = String(Math.round(share * 10) / 10); if (bar.getAttribute("value") !== v) bar.setAttribute("value", v); this.tone(el, node, scope); }};
  }
  button(node, prefix) {
    const el = h("button", "w-key w-button", {type: "button", "data-w": true, "data-height": "raised"}, node.label);
    const at = path => prefix + path;
    let scope; el.addEventListener("click", () => {
      const changes = actionChanges(scope.spec, scope.data, node.actions).map(c => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, ["set", "add", "remove"].includes(k) ? at(v) : v])));
      if (changes.length) this.change(changes, node.label);
    });
    return {el, update: s => { scope = s; }};
  }

  // Lists. rows() keeps one element a row, by id: a change to a cell touches that cell.
  rows(node, prefix, key, {holder, build, order = scope => shownRows(node, scope)}) {
    const made = new Map(); let held = null;
    holder.addEventListener("focusout", () => setTimeout(() => { if (held && !holder.contains(document.activeElement)) { held = null; this.update(); } }, 0));
    return {made, update: scope => {
      let rows = order(scope);
      // The order holds while you are in the list: the row you are editing does not jump away under you.
      if (holder.contains(document.activeElement) && held && this.keepOrder !== false) { const at = new Map(held.map((id, i) => [id, i])); rows = rows.map((r, i) => ({r, k: at.get(r.row.id) ?? held.length + i})).sort((a, b) => a.k - b.k).map(x => x.r); }
      held = rows.map(({row}) => row.id);
      const want = new Set(held);
      for (const [id, inst] of made) if (!want.has(id)) { inst.el.remove(); made.delete(id); }
      let cursor = holder.firstElementChild;
      for (const {row} of rows) {
        let inst = made.get(row.id);
        if (!inst) { inst = build(row.id); made.set(row.id, inst); }
        if (inst.el !== cursor) { if (inst.el.parentNode === holder && holder.moveBefore) holder.moveBefore(inst.el, cursor); else holder.insertBefore(inst.el, cursor); } else cursor = cursor.nextElementSibling;
        inst.update(row, scope);
      }
    }};
  }
  freeOrder(action) { this.keepOrder = false; try { return action(); } finally { this.keepOrder = undefined; } }
  removeRow(path, el) {
    const next = el.nextElementSibling || el.previousElementSibling, focus = next?.querySelector(".w-remove") || el.parentElement?.parentElement?.querySelector(".w-add textarea, .w-add button");
    this.change([{remove: path}], "Remove row"); focus?.focus({preventScroll: true});
  }
  // Moves a row among the rows shown: `before` is the id it lands before, null for the end.
  moveRow(list, id, before) { this.freeOrder(() => this.change([{move: `${list}.${id}`, before}], "Move row")); }
  rowTools(node, prefix, id, el, holder) {
    const list = prefix + node.list, grip = iconButton("w-grip", ICON.grip, "Move row", {"aria-keyshortcuts": "ArrowUp ArrowDown"}), remove = iconButton("w-remove", ICON.remove, "Remove row");
    remove.addEventListener("click", () => this.removeRow(`${list}.${id}`, el));
    const step = by => { const ids = [...holder.children].map(c => c.dataset.row), i = ids.indexOf(id), to = i + by; if (to < 0 || to >= ids.length) return; const from = document.activeElement; this.moveRow(list, id, by < 0 ? ids[to] : ids[to + 1] ?? null); from?.isConnected && from.focus({preventScroll: true}); };
    el.addEventListener("keydown", e => { const by = ROW_KEYS[e.key]; if (!by || !(e.altKey || e.target === grip) || el.closest("[data-sorted]")) return; e.preventDefault(); e.stopPropagation(); step(by); });
    grip.addEventListener("pointerdown", e => this.dragRow(e, {list, id, el, holder}));
    return {grip, remove};
  }
  dragRow(event, {list, id, el, holder, across}) {
    if (event.button !== 0 || el.closest("[data-sorted]")) return;
    event.preventDefault(); const target = event.currentTarget, start = {x: event.clientX, y: event.clientY}, mark = h("div", "w-drop-line"); let active = false, place = null;
    target.setPointerCapture(event.pointerId);
    const move = e => {
      if (!active && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) return;
      if (!active) { active = true; el.setAttribute("data-dragging", ""); }
      const into = across ? across(e) : holder; if (!into) return;
      const rows = [...into.children].filter(c => c.dataset.row && c !== el), next = rows.find(c => { const r = c.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
      place = {holder: into, before: next?.dataset.row ?? null}; into.insertBefore(mark, next || null);
    };
    const end = e => {
      target.removeEventListener("pointermove", move); for (const type of ["pointerup", "pointercancel"]) target.removeEventListener(type, end); window.removeEventListener("keydown", escape, true);
      mark.remove(); el.removeAttribute("data-dragging"); if (active && place && e.type === "pointerup") across ? across.drop(place) : this.moveRow(list, id, place.before);
    };
    const escape = e => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end({type: "cancel"}); } };
    target.addEventListener("pointermove", move); for (const type of ["pointerup", "pointercancel"]) target.addEventListener(type, end); window.addEventListener("keydown", escape, true);
  }
  // The line under a list that adds a row: type its first text and press Enter. Several pasted lines become several rows.
  adder(node, prefix, preset = () => ({})) {
    const list = prefix + node.list, lead = node.def.columns.find(c => ["text", "long"].includes(c.type.t) && !c.expr); let scope;
    const given = () => ({...wantedBy(node.where, scope), ...preset()});
    if (!lead) { const el = h("div", "w-add", {}, h("button", "w-add-button", {type: "button", "data-w": true}, "Add row")); el.firstChild.addEventListener("click", () => this.change([{add: list, row: given()}], "Add row")); return {el, update: s => { scope = s; }}; }
    const field = h("textarea", "w-text w-add-field", {rows: 1, "data-w": true, placeholder: "Add", "aria-label": `Add to ${node.def.label.toLowerCase()}`, spellcheck: "false"}), el = h("div", "w-add", {}, field);
    const add = () => { const lines = field.value.split("\n").map(s => s.trim()).filter(Boolean); if (!lines.length) return; field.value = ""; this.change(lines.map(line => ({add: list, row: {...given(), [lead.name]: line}})), "Add row"); };
    field.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing && !e.shiftKey) { e.preventDefault(); add(); } if (e.key === "Escape") field.value = ""; });
    field.addEventListener("blur", add);
    return {el, update: s => { scope = s; }};
  }
  cell(node, prefix, column, id, {compact = true} = {}) {
    const path = `${prefix}${node.list}.${id}.${column.name}`;
    const control = controlFor({type: column.type, worked: !!column.expr, label: column.label, compact, commit: value => this.change([{set: path, value}], `Change ${column.label.toLowerCase()}`)});
    return {el: control.el, update: (row, scope) => control.update(rowValue(node.def, column, row, scope), scope)};
  }
  table(node, prefix, key) {
    const columns = shownColumns(node), head = h("div", "w-head", {role: "row"}), body = h("div", "w-body", {role: "rowgroup"}), el = h("div", "w-table", {role: "table", "aria-label": node.label || node.def.label});
    const grid = h("div", "w-grid", {}, h("div", "", {role: "rowgroup"}, head), body); el.append(grid);
    if (!node.fixed) head.append(h("span", "", {role: "presentation"}));
    const headers = columns.map(column => {
      const button = h("button", "w-th", {type: "button", "data-w": true}, h("span", "", {}, column.label)), cell = h("span", `w-col-${column.type.t}`, {role: "columnheader"}, button);
      // A press on a heading sorts this view by it: up, down, then the widget's own order.
      button.addEventListener("click", () => { const now = this.sorts.get(key); this.sorts.set(key, now?.column !== column.name ? {column: column.name, desc: false} : now.desc ? null : {column: column.name, desc: true}); this.freeOrder(() => this.update()); });
      head.append(cell); return {column, cell, button};
    });
    if (!node.fixed) head.append(h("span", "", {role: "presentation"}));
    const sortOf = () => this.sorts.get(key) || node.sort;
    const rows = this.rows(node, prefix, key, {holder: body, order: scope => shownRows({...node, sort: sortOf()}, scope), build: id => {
      const row = h("div", "w-tr", {role: "row", "data-row": id}), cells = columns.map(column => this.cell(node, prefix, column, id)), tools = node.fixed ? null : this.rowTools(node, prefix, id, row, body);
      row.append(...(tools ? [tools.grip] : []), ...cells.map((c, i) => h("span", `w-td w-col-${columns[i].type.t}`, {role: "cell"}, c.el)), ...(tools ? [tools.remove] : []));
      return {el: row, update: (r, scope) => cells.forEach(c => c.update(r, scope))};
    }});
    const add = node.fixed ? null : this.adder(node, prefix); if (add) el.append(add.el);
    const none = h("p", "w-none", {}, "No rows");
    return {el, update: scope => {
      const {columns: widths, need} = tableWidths(node, scope), grow = widths.reduce((n, c) => n + c.grow, 0), spare = `max(0px, 100cqi - ${need}px)`;
      const template = [node.fixed ? "" : "18px", ...widths.map(c => `calc(${c.width}px + ${spare} * ${grow ? c.grow / grow : 1 / widths.length})`), node.fixed ? "" : "26px"].join(" ");
      if (grid.style.getPropertyValue("--cols") !== template) { grid.style.setProperty("--cols", template); grid.style.minWidth = `${need}px`; }
      const sort = sortOf(); flag(el, "data-sorted", !!sort);
      for (const {column, cell, button} of headers) { const on = sort?.column === column.name; on ? cell.setAttribute("aria-sort", sort.desc ? "descending" : "ascending") : cell.removeAttribute("aria-sort"); const want = on ? sort.desc ? "down" : "up" : ""; if ((button.dataset.sort || "") !== want) { button.dataset.sort = want; button.querySelector("svg")?.remove(); if (want) button.insertAdjacentHTML("beforeend", ICON[want]); } }
      rows.update(scope); add?.update(scope);
      if (node.fixed && !body.childElementCount) el.append(none); else none.remove();
    }};
  }
  // One compact line: checkbox, text, the other columns at the end. Also a calendar's day and a timeline.
  line(node, prefix, id, holder) {
    const {lead, box, rest} = leadOf(node), el = h("div", "w-line", {role: "listitem", "data-row": id}), all = [box, lead, ...rest].filter(Boolean).map(column => ({column, ...this.cell(node, prefix, column, id)}));
    const tools = node.fixed ? null : this.rowTools(node, prefix, id, el, holder);
    if (tools) el.append(tools.grip);
    for (const c of all) { const slot = h("span", `w-slot w-col-${c.column.type.t}${c.column === lead ? " w-lead" : ""}`, {}, c.el); c.slot = slot; el.append(slot); }
    if (tools) el.append(tools.remove);
    return {el, update: (row, scope) => { for (const c of all) { if (c.column !== lead && c.column !== box) { const w = `${columnWidth(c.column, scope).width}px`; if (c.slot.style.width !== w) c.slot.style.width = w; } c.update(row, scope); } if (box) flag(el, "data-done", row[box.name]); }};
  }
  list(node, prefix, key) {
    const body = h("div", "w-lines", {role: "list", "aria-label": node.label || node.def.label}), el = h("div", "w-list", {}, body), rows = this.rows(node, prefix, key, {holder: body, build: id => this.line(node, prefix, id, body)});
    if (node.sort) el.dataset.sorted = "";
    const add = node.fixed ? null : this.adder(node, prefix), none = h("p", "w-none", {}, "No rows"); if (add) el.append(add.el);
    return {el, update: scope => { rows.update(scope); add?.update(scope); if (node.fixed && !body.childElementCount) el.append(none); else none.remove(); }};
  }
  timeline(node, prefix, key) {
    const by = node.def.columns.find(c => c.name === node.by), {lead, rest} = leadOf(node), body = h("ol", "w-timeline", {"aria-label": node.def.label});
    const rows = this.rows(node, prefix, key, {holder: body, build: id => {
      const all = [by, lead, ...rest.filter(c => c !== by)].map(column => ({column, ...this.cell(node, prefix, column, id)})), el = h("li", "w-moment", {"data-row": id}, ...all.map((c, i) => h("span", i === 0 ? "w-when" : i === 1 ? "w-lead" : "w-slot", {}, c.el)));
      return {el, update: (row, scope) => { all.forEach(c => c.update(row, scope)); flag(el, "data-past", row[node.by] && row[node.by] < today()); }};
    }});
    const none = h("p", "w-none", {}, "No rows"), el = h("div", "", {}, body);
    return {el, update: scope => { rows.update(scope); if (!body.childElementCount) el.append(none); else none.remove(); }};
  }
  board(node, prefix, key) {
    const el = h("div", "w-board", {role: "group", "aria-label": node.label || node.def.label}), by = node.def.columns.find(c => c.name === node.by), list = prefix + node.list, columns = new Map(); let options = [];
    const {lead, rest, box} = leadOf(node), drop = (id, {holder, before}) => { const value = holder.dataset.option === "" ? null : holder.dataset.option; this.freeOrder(() => this.change([{set: `${list}.${id}.${node.by}`, value}, {move: `${list}.${id}`, before}], "Move card")); };
    const card = (id, holder) => {
      const face = this.cell(node, prefix, lead, id), more = rest.map(column => ({column, ...this.cell(node, prefix, column, id)})), check = box && this.cell(node, prefix, box, id);
      const small = h("div", "w-card-more", {}, ...more.map(c => c.el)), item = h("div", "w-card", {role: "group", tabindex: "0", "data-height": "raised", "data-w": true, "data-row": id, "aria-keyshortcuts": "ArrowLeft ArrowRight"}, h("div", "w-card-top", {}, check?.el, face.el), more.length ? small : null);
      if (!node.fixed) { const remove = iconButton("w-remove", ICON.remove, "Remove row"); remove.addEventListener("click", () => this.removeRow(`${list}.${id}`, item)); item.firstChild.append(remove); }
      item.addEventListener("pointerdown", e => {
        if (e.target.closest("textarea,button,input,ui-checkbox,ui-rating")) return;
        const across = at => document.elementsFromPoint(at.clientX, at.clientY).map(x => x.closest?.(".w-board-column")).find(x => x && el.contains(x))?.querySelector(".w-cards") || null; across.drop = place => drop(id, place);
        this.dragRow(e, {list, id, el: item, holder: item.parentElement, across});
      });
      item.addEventListener("keydown", e => {
        if (e.target !== item) return; const all = [...columns.values()], i = all.findIndex(c => c.cards.contains(item));
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const to = all[i + (e.key === "ArrowLeft" ? -1 : 1)]; e.preventDefault(); if (to) { drop(id, {holder: to.cards, before: null}); this.host.querySelector(`.w-card[data-row="${id}"]`)?.focus({preventScroll: true}); } }
        if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); const next = e.key === "ArrowUp" ? item.previousElementSibling : item.nextElementSibling; if (e.altKey) { const before = e.key === "ArrowUp" ? next?.dataset.row : next?.nextElementSibling?.dataset.row ?? null; if (next) { drop(id, {holder: item.parentElement, before}); item.focus({preventScroll: true}); } } else next?.focus({preventScroll: true}); }
        if (e.key === "Enter") { e.preventDefault(); item.querySelector("textarea")?.focus(); }
      });
      return {el: item, update: (row, scope) => { item.setAttribute("aria-label", show(row[lead.name]) || "Empty card"); face.update(row, scope); check?.update(row, scope); let any = false; for (const c of more) { const has = !!show(rowValue(node.def, c.column, row, scope)); any ||= has; c.el.hidden = !has; if (has) c.update(row, scope); } small.hidden = !any; if (box) flag(item, "data-done", row[box.name]); }};
    };
    return {el, update: scope => {
      const rows = shownRows(node, scope), blank = rows.some(({row}) => !row[node.by]); options = [...optionsOf(by.type, scope), ...(blank ? [{value: ""}] : [])];
      for (const [value, c] of columns) if (!options.some(o => o.value === value)) { c.el.remove(); columns.delete(value); }
      options.forEach((o, i) => {
        let c = columns.get(o.value);
        if (!c) {
          const count = h("span", "w-count"), cards = h("div", "w-cards", {"data-option": o.value}), head = h("div", "w-board-head", {}, h("span", "w-dot", {"aria-hidden": "true"}), h("span", "", {}, o.value || "None"), count), add = node.fixed || !o.value ? null : this.adder(node, prefix, () => ({[node.by]: o.value}));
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
    const day = () => this.months.get(key) || today(), shown = node.show ? node : {...node, show: node.def.columns.filter(c => c.name !== node.by).map(c => c.name)};
    const rows = this.rows(shown, prefix, key, {holder: body, order: s => shownRows(shown, s).filter(({row}) => row[node.by] === day()), build: id => this.line(shown, prefix, id, body)});
    const add = node.fixed ? null : this.adder(node, prefix, () => ({[node.by]: day()})); let scope;
    el.append(calendar, title, body, ...(add ? [add.el] : []));
    const mark = () => { if (!scope) return; const dates = new Map(); for (const {row} of shownRows(node, scope)) if (row[node.by]) dates.set(row[node.by], (dates.get(row[node.by]) || 0) + 1); for (const d of calendar.querySelectorAll("ui-calendar-day")) { const n = dates.get(d.getAttribute("value")) || 0; if ((d.dataset.count || "") !== (n ? String(Math.min(n, 3)) : "")) n ? d.dataset.count = Math.min(n, 3) : delete d.dataset.count; } };
    calendar.addEventListener("valuechange", e => { if (e.detail.value) { this.months.set(key, e.detail.value); this.update(); } });
    calendar.addEventListener("monthchange", () => requestAnimationFrame(mark));
    new MutationObserver(mark).observe(calendar, {childList: true, subtree: true});
    return {el, update: s => { scope = s; put(title, showDay(day())); rows.update(s); add?.update(s); mark(); }};
  }
}
export {SIZE, findDef};
