// The widget language: the few lines of text that describe a widget (docs/WIDGETS.md).
//
//   # Weekly chores
//   chores(name, who Ana|Bo, due date, done check)
//   - Dishes | Ana | 2026-12-28
//   ---
//   progress chores where done
//   table chores sort due
//
// compile() turns the text into a tree and reports every mistake with its line and the valid choices. The server
// (validation, size, outline) and the page (rendering) both use this module, so they can never disagree.
// No DOM and no imports: the server loads it too. Nothing here ever runs text as code.

// ---- What exists. The guide's reference (widget.help) is generated from these tables. ----

export const TONES = ["good", "warn", "bad", "info"];

export const TYPES = {
  text: {what: "one line of text (when no type is given)", example: "name"},
  long: {what: "several lines of text", example: "notes long"},
  number: {what: "a number; add a range or a unit", example: "cost number $, effort number 0..10, weight number kg"},
  check: {what: "yes or no, as a checkbox", example: "done check"},
  date: {what: "a day, YYYY-MM-DD; also today, today+3", example: "due date"},
  time: {what: "a time of day, HH:MM on a 24-hour clock; 9.30pm is read too", example: "start time"},
  rating: {what: "1 to 5 stars; rating 3 for another top", example: "taste rating"},
  tags: {what: "several short words, comma separated", example: "labels tags"},
  link: {what: "a web or mail address, with words before it if you like: Docs https://example.com", example: "site link"},
  progress: {what: "0 to 100 with a small bar, set by hand; or worked out as progress x of y", example: "done progress, read_so_far progress read of pages"},
  choice: {what: "one of a few options, written with |; a tone after : colours one; list.column offers that column's values; several columns share options after a colon", example: "status todo|doing|done:good, who people.name, mon tue wed: off|half|full"},
};
const TYPE_WORDS = {string: "text", textarea: "long", notes: "long", num: "number", int: "number", integer: "number", money: "number", checkbox: "check",
  bool: "check", boolean: "check", day: "date", stars: "rating", labels: "tags", clock: "time", url: "link", email: "link", percent: "progress", phone: "text"};

const TONE_CLAUSES = ["good", "warn", "bad"], LIST_CLAUSES = ["where", "sort", "show", "fixed", ...TONE_CLAUSES], ROW_CLAUSES = ["by", "total", "search"];
export const PARTS = {
  table: {group: "Lists", form: "table L", what: "rows and columns, each cell its type's control, with adding, removing and reordering", clauses: [...LIST_CLAUSES, ...ROW_CLAUSES], example: "table costs by kind total planned, actual search"},
  list: {group: "Lists", form: "list L", what: "one compact line a row: its checkbox, its text, the other columns small at the end", clauses: [...LIST_CLAUSES, ...ROW_CLAUSES], example: "list items by bag"},
  board: {group: "Lists", form: "board L by column", what: "a column for each option of a choice column; rows are cards that move between them", clauses: ["by", ...LIST_CLAUSES], example: "board tasks by status"},
  calendar: {group: "Lists", form: "calendar L by column", what: "a month with the rows marked on their date; the chosen day's rows below it", clauses: ["by", "where", "show", "fixed", ...TONE_CLAUSES], example: "calendar events by day"},
  timeline: {group: "Lists", form: "timeline L by column", what: "rows in date order down a line, dated on the left", clauses: ["by", "where", "show", ...TONE_CLAUSES], example: "timeline milestones by when"},
  field: {group: "Values", form: "field name", what: "a value's own control with its label: a text field, number, checkbox, select, date, stars or tags", clauses: [], example: "field budget"},
  slider: {group: "Values", form: "slider name", what: "a number with a range, as a slider", clauses: [], example: "slider weight \"Price weight\""},
  counter: {group: "Values", form: "counter name", what: "a number between a − and a + key; Shift steps by 10", clauses: [], example: "counter glasses \"Glasses today\""},
  switch: {group: "Values", form: "switch name", what: "a check value, as a switch", clauses: [], example: "switch urgent"},
  segments: {group: "Values", form: "segments name", what: "a choice value, as a row of segments: a filter at the top of a list", clauses: [], example: "segments person"},
  progress: {group: "Readouts", form: "progress L where cond, or progress x of y", what: "a bar with its count", clauses: ["where", "of", ...TONE_CLAUSES], example: "progress sum(costs, actual) of budget bad when over"},
  stat: {group: "Readouts", form: "stat expr \"Label\"", what: "one large figure", clauses: TONE_CLAUSES, example: "stat budget - spent \"Left\" bad when spent > budget"},
  chart: {group: "Readouts", form: "chart sum(L where cond, expr) by column", what: "a bar for each value of the column, or a line when it is a date; count, avg, min and max work the same way", clauses: ["by"], example: "chart sum(costs, actual) by kind \"Spent\""},
  text: {group: "Readouts", form: "text \"Words with {expr}\"", what: "a line of words", clauses: TONE_CLAUSES, example: "text \"{count(tasks where late)} late\""},
  heading: {group: "Readouts", form: "heading \"Words\"", what: "a small heading", clauses: [], example: "heading \"This week\""},
  note: {group: "Readouts", form: "note \"Words\"", what: "quieter words", clauses: TONE_CLAUSES, example: "note \"Resets on Monday\""},
  row: {group: "Layout", form: "row", what: "its parts side by side", children: true, clauses: [], example: "row"},
  column: {group: "Layout", form: "column", what: "its parts stacked (inside a row)", children: true, clauses: [], example: "column"},
  tabs: {group: "Layout", form: "tabs", what: "one of its tab \"Name\" parts at a time", children: true, clauses: [], example: "tabs"},
  tab: {group: "Layout", form: "tab \"Name\"", what: "a page of tabs", children: true, clauses: [], example: "tab \"Done\""},
  fold: {group: "Layout", form: "fold \"Name\"", what: "parts that open and close under a heading; open to start open", children: true, clauses: ["open"], example: "fold \"Finished\""},
  divider: {group: "Layout", form: "divider", what: "a line between parts", clauses: [], example: "divider"},
  button: {group: "Actions", form: "button \"Label\" action; action", what: "does its actions when pressed. Actions: set x = expr; set L.column = expr where cond; add L a | {expr}; remove L where cond", clauses: [], example: "button \"Log it\" add log today | {weight}; set weight = 0"},
  use: {group: "Saved widgets", form: "use saved-name as short", what: "a saved widget as a part; its data is short.name", clauses: ["as"], example: "use checklist as before \"Before you go\""},
};
const PART_WORDS = {kanban: "board", columns: "row", checklist: "list", h: "heading", title: "heading", label: "note", metric: "stat", accordion: "fold", section: "fold",
  collapsible: "fold", separator: "divider", input: "field", select: "field", check: "field", checkbox: "field", toggle: "switch", segmented: "segments", radio: "segments",
  group: "column", grid: "row", meter: "progress", caption: "note", rating: "field", number: "field", date: "field", value: "stat", number_input: "field", stepper: "counter", graph: "chart", plot: "chart", bars: "chart"};

export const FUNCTIONS = {
  count: "count(L where cond): how many rows; count(mon, tue, wed) of values: how many are yes or filled in",
  sum: "sum(L where cond, expr): added up over the rows",
  avg: "avg(L where cond, expr): the average, blanks left out",
  min: "min(L where cond, expr): the smallest, or the soonest date; min(a, b) of values",
  max: "max(L where cond, expr): the largest, or the latest date; max(a, b) of values",
  first: "first(L where cond sort column, expr): from the first row in that order",
  if: "if(cond, a, b)",
  round: "round(x, digits)",
  days: "days(date): days from today, negative when past",
};
const CONVERSIONS = new Set([7, 24, 60, 1000, 1440, 3600]);
const LIST_FUNCTIONS = new Set(["count", "sum", "avg", "min", "max", "first"]);

// `steps`: how much one drawing may work out. A 400-row table that sums over 100 other rows takes about 150,000.
const LIMITS = {text: 20000, lines: 400, depth: 6, uses: 4, used: 24, lists: 30, columns: 24, tokens: 2000, brackets: 50, chain: 1000, actions: 24, steps: 3e6};

// ---- Small helpers ----

export const words = name => { const s = String(name).split(".").at(-1).replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim(); return s && s[0].toUpperCase() + s.slice(1).toLowerCase(); };
const loose = s => String(s).toLowerCase().replace(/[\s_-]+/g, "");
const isBlank = v => v === null || v === undefined || v === "" || Array.isArray(v) && !v.length;
function near(word, list) {
  const a = loose(word); let best = null, score = Infinity;
  for (const item of list) {
    const b = loose(item); if (a === b) return item;
    if (a.length > 60 || b.length > 60) continue;   // too long to be a slip of the hand, and slow to compare
    const d = Array.from({length: a.length + 1}, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : Infinity);
    if (d[a.length][b.length] < score) { score = d[a.length][b.length]; best = item; }
  }
  return score <= Math.max(1, Math.floor(a.length / 3)) ? best : null;
}
const oneOf = (word, list, {all = true} = {}) => { const hit = near(word, list); return `${hit ? ` Did you mean ${hit}?` : ""}${all && list.length ? ` Use one of: ${list.slice(0, 24).join(", ")}.` : ""}`; };

class Mistake extends Error {}
const fail = message => { throw new Mistake(message); };

// ---- Dates: local days as YYYY-MM-DD ----

const pad = n => String(n).padStart(2, "0");
export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoDay(new Date());
const dayNumber = iso => Math.round(Date.parse(iso) / 864e5);
const isDay = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
/** A day so many days on; null past the years that have four digits. */
const addDays = (iso, n) => { const day = dayNumber(iso) + n; return day >= -719162 && day <= 2932896 ? new Date(day * 864e5).toISOString().slice(0, 10) : null; };

// ---- Times and links: "09:30", and "https://…" with words before it ----

const isTime = v => typeof v === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
function readTime(input) {
  const s = String(input).toLowerCase().trim().replace(/\s+(?=[:.hapm])|(?<=[:.])\s+/g, ""), m = /^(\d{1,2})(?:[:.h ]?([0-5]\d))?(?::[0-5]\d)?h?(?:([ap])\.?m?\.?)?$/.exec({noon: "12:00", midnight: "0:00"}[s] || s);
  const hour = m && Number(m[1]);
  if (!m || (m[3] ? hour < 1 || hour > 12 : hour > 23)) fail(`"${input}" is not a time. Write HH:MM on a 24-hour clock, or 9:30pm.`);
  return `${pad(m[3] ? hour % 12 + (m[3] === "p" ? 12 : 0) : hour)}:${m[2] || "00"}`;
}
/** The address in one word, completed where people leave its start out; null when it is not one. */
function address(word) {
  const s = word.replace(/^<|>$/g, "");
  const url = /^(?:https?:\/\/|mailto:)/i.test(s) ? s : /^[^\s@:/]+@[^\s@:/]+\.[^\s@:/]+$/.test(s) ? `mailto:${s}` : /^(?:localhost|127\.0\.0\.1)(?::\d+)?(?:[/?#]|$)/.test(s) ? `http://${s}`
    : /^(?:[\p{L}\d-]+\.)+\p{L}{2,}(?::\d+)?(?:[/?#]|$)/u.test(s) ? `https://${s}` : null;
  if (!url) { if (/^[a-z][a-z\d+.-]*:\S/i.test(s)) fail(`${s.split(":")[0]}: links do not open here. Use http, https or mailto.`); return null; }
  try { const u = new URL(url); return u.host || u.protocol === "mailto:" && u.pathname ? url : null; } catch { return null; }
}
function readLink(input) {
  const s = String(input).replace(/\s+/g, " "), marked = /^\[([^\]]*)\]\((\S+)\)$/.exec(s), at = s.lastIndexOf(" "), cut = s.indexOf(" ");
  if (s.length > 2000) fail("That link is too long.");
  let words = marked ? marked[1] : s.slice(0, Math.max(0, at)), url = address(marked ? marked[2] : s.slice(at + 1));
  if (!url && !marked && cut > 0) { url = address(s.slice(0, cut)); words = s.slice(cut + 1); }
  if (!url) fail(`"${s.slice(0, 60)}" is not a link. Write https://…, with words before it if you like: Docs https://example.com.`);
  return `${words.trim()} ${url}`.trim();
}
/** A stored link's address and the words it shows: its own, or its host. */
export function linkOf(value) {
  if (isBlank(value)) return null;
  const s = String(value), at = s.lastIndexOf(" "), href = s.slice(at + 1), words = s.slice(0, Math.max(0, at));
  if (!/^(?:https?:\/\/|mailto:)/i.test(href)) return {href: null, words: s};   // never an address of another kind, however it got here
  if (words) return {href, words};
  if (/^mailto:/i.test(href)) return {href, words: href.slice(7).split("?")[0]};
  try { return {href, words: new URL(href).host.replace(/^www\./, "")}; } catch { return {href: null, words: s}; }
}

// ---- Values ----

const PREFIX_UNITS = /^[$€£¥₹₩]$/;

/** The options a choice offers now: its own, or the values of another list's column. */
export function optionsOf(type, scope) {
  if (!type?.from) return type?.options || [];
  const rows = scope?.root?.data[type.from.list];
  return [...new Set((rows || []).map(row => String(row[type.from.column] ?? "").trim()).filter(Boolean))].map(value => ({value}));
}
const optionOf = (type, value) => type.options?.find(o => o.value === value) || type.options?.find(o => loose(o.value) === loose(value));

const DIGITS = /^(?:(?:\d{1,3}(?:(?:,\d{2,3})*,\d{3}|(?:[ \u00a0\u202f']\d{3})+)|\d+)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
/** A number as written: a sign, a currency sign or the column's unit, separators between thousands, decimals. Null for anything
    else: a number is never picked out of other words. */
function readNumber(input, unit) {
  let s = String(input).trim(), sign = 1;
  const minus = () => { const m = /^[-+\u2212]\s*/.exec(s); if (m) { s = s.slice(m[0].length); if (m[0][0] !== "+") sign = -1; } return !!m; };
  const signed = minus(), own = String(unit ?? "").toLowerCase(), low = s.toLowerCase();
  if (own && low.endsWith(own)) s = s.slice(0, -own.length).trim(); else if (own && low.startsWith(own)) s = s.slice(own.length).trim();
  else s = s.replace(/^[$€£¥₹₩]\s*|\s*[$€£¥₹₩]$/, "");
  if (!signed) minus();
  return DIGITS.test(s) ? sign * Number(s.replace(/[,\s']/g, "")) : null;
}
const numberExample = ({t, unit, min, max}) => t === "rating" ? `a number from ${min} to ${max}` : unit && PREFIX_UNITS.test(unit) ? `1200 or ${unit}1,200.50` : unit ? `12 or 12 ${unit}` : "1200 or 3.5";
/** A value as stored for its type, from text (a row's cell) or JSON. Throws with what would be right. */
export function toValue(type, input) {
  let v = input;
  if (typeof v === "string") v = v.trim();
  if (type.t === "check") {
    if (typeof v === "boolean") return v;
    if (isBlank(v)) return false;
    const s = String(v).toLowerCase().replace(/\s+/g, "");
    if (["x", "yes", "y", "true", "1", "done", "✓", "[x]"].includes(s)) return true;
    if (["no", "n", "false", "0", "[]", "–", "-"].includes(s)) return false;
    fail(`"${v}" is not yes or no. Write x for yes, nothing for no.`);
  }
  if (isBlank(v)) return type.t === "tags" ? [] : type.t === "text" || type.t === "long" ? "" : null;
  switch (type.t) {
    case "number": case "rating": {
      const n = typeof v === "number" ? v : readNumber(v, type.unit);
      if (n === null || !Number.isFinite(n)) fail(`"${String(v).slice(0, 60)}" is not a number. Write ${numberExample(type)}.`);
      if (type.min !== undefined && n < type.min || type.max !== undefined && n > type.max) fail(`${n} is outside ${type.min}..${type.max}.`);
      return n;
    }
    case "date": {
      if (isDay(v)) return v;
      const s = String(v).toLowerCase().trim(), rel = /^(?:today)?\s*(?:([+-])\s*(\d+))?$/.exec(s);
      const day = addDays(today(), s === "tomorrow" ? 1 : s === "yesterday" ? -1 : rel ? Number(`${rel[1] || ""}${rel[2] || 0}`) : NaN);
      return day ?? fail(`"${String(v).slice(0, 60)}" is not a date. Write 2026-12-28, today or today+3.`);
    }
    case "time": return isTime(v) ? v : readTime(v);
    case "link": return readLink(v);
    case "tags": return (Array.isArray(v) ? v : String(v).split(",")).map(s => String(s).trim()).filter(Boolean).slice(0, 50);
    case "choice": {
      if (type.from) return String(v);
      const hit = optionOf(type, v);
      if (!hit) fail(`"${v}" is not one of its options: ${type.options.map(o => o.value).join(", ")}.`);
      return hit.value;
    }
    default: {
      const s = String(v);
      if (s.length > 20000) fail("That text is too long.");
      return type.t === "text" ? s.replace(/\s*\n\s*/g, " ") : s;
    }
  }
}
export function initialValue(def) {
  const {type} = def;
  if (def.value !== undefined) return type.t === "date" ? toValue(type, def.value) : structuredClone(def.value);   // "= today" is the day it is asked for
  if (type.t === "check") return false;
  if (type.t === "tags") return [];
  if (type.t === "text" || type.t === "long") return "";
  // A lone choice starts on its first option (a filter shows something). In a row a blank stays blank: a guest who has not
  // answered has not said yes. "status todo|doing = todo" gives new rows a start.
  if (type.t === "choice" && def.lone) return type.options?.[0]?.value ?? null;
  if (type.t === "number" && def.lone) return type.min ?? 0;
  return null;
}

const nf = new Map();
function plainNumber(n, digits = 2) {
  if (!nf.has(digits)) nf.set(digits, new Intl.NumberFormat("en-US", {maximumFractionDigits: digits}));
  return nf.get(digits).format(n);
}
/** A value as people read it. */
export function show(value, type) {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    const unit = type?.unit, money = PREFIX_UNITS.test(unit ?? ""), n = money && Math.round(Math.abs(value) * 100) % 100 ? Math.abs(value).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2}) : plainNumber(Math.abs(value), type?.bar ? 0 : 2), sign = value < 0 && n !== "0" ? "−" : "";
    return !unit ? sign + n : money ? sign + unit + n : unit === "%" ? `${sign}${n}%` : `${sign}${n} ${unit}`;
  }
  if (type?.t === "link") return linkOf(value).words;
  if (isDay(value)) return showDay(value);
  return String(value);
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function showDay(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${y === new Date().getFullYear() ? "" : ` ${y}`}`;
}
/** A value as an agent reads and writes it back (a row's cell). */
export function cell(value) {
  if (value === null || value === undefined || value === false) return "";
  if (value === true) return "x";
  if (Array.isArray(value)) return value.map(tag => cell(tag).replace(/,/g, "\\,")).join(", ");
  return String(value).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, "\\n");
}
/** What cell() wrote, read back: in one pass, so that "\\neq" is a backslash and "neq", not a new line. */
const plain = text => text.replace(/\\([\\|n])/g, (_, c) => c === "n" ? "\n" : c);
const BAR = /(?<=(?<!\\)(?:\\\\)*)\|/, COMMA = /(?<=(?<!\\)(?:\\\\)*),/;   // one with no backslash of its own before it
const marksBlank = column => !isBlank(column.value) && column.value !== false && !(column.type.options && optionOf(column.type, "blank"));
/** A row's cell as written: `blank` leaves empty a column that would start with something (`\blank` is the word). */
function readCell(column, text) {
  if (/^\\?blank$/.test(text) && marksBlank(column)) return text === "blank" ? null : "blank";
  return column.type.t === "tags" && text.includes("\\,") ? text.split(COMMA).map(tag => plain(tag.replace(/\\,/g, ","))) : plain(text);
}
/** A row as it is written in a description: parseRow reads exactly this row back. */
export const rowText = (def, row) => def.columns.filter(c => !c.expr).map((c, i) => {
  const value = row[c.name], text = cell(value);
  if (!text) return marksBlank(c) ? c.type.t === "check" ? "no" : "blank" : "";
  return marksBlank(c) && value === "blank" || !i && /^\[[ xX]?\]/.test(text) ? `\\${text}` : text;
}).join(" | ").replace(/(?: \| )+$/, "").trimEnd();

// ---- Tokens ----

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?![\d.]*:\d)|\.\d+)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(\p{L}[\p{L}\p{N}_]*(?:\.\p{L}[\p{L}\p{N}_]*)*|_[\p{L}\p{N}_]*)|(<=|>=|!=|<>|==|&&|\|\||[-+*\/=<>(),;%{}!])|(\d{1,2}:\d{2}))/uy;
function tokens(text) {
  const out = []; TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    if (/^\s*$/.test(text.slice(TOKEN.lastIndex))) break;
    const start = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) fail(`Cannot read ${JSON.stringify(text.slice(start).trim().slice(0, 24))}.`);
    const at = m.index + m[0].length - m[0].trimStart().length;
    if (m[1] !== undefined) out.push({k: "num", v: Number(m[1]), at});
    else if (m[2] !== undefined || m[3] !== undefined) out.push({k: "str", v: (m[2] ?? m[3]).replace(/\\n/g, "\n").replace(/\\(.)/g, "$1"), at});
    else if (m[4] !== undefined) out.push({k: "word", v: m[4], at});
    else if (m[6] !== undefined) out.push({k: "str", v: readTime(m[6]), at});
    else out.push({k: "op", v: {"==": "=", "<>": "!=", "&&": "and", "||": "or", "!": "not"}[m[5]] || m[5], at});
    out.at(-1).end = TOKEN.lastIndex;
  }
  return out;
}
class Reader {
  constructor(text, phrases) { this.text = text; this.list = tokens(text); this.i = this.inside = 0; this.phrases = phrases || new Set(); if (this.list.length > LIMITS.tokens) fail("This line is too long to read. Split it."); }
  peek(n = 0) { return this.list[this.i + n]; }
  next() { return this.list[this.i++]; }
  is(v, k = null) { const t = this.peek(); return !!t && t.k !== "str" && t.v === v && (!k || t.k === k); }
  take(v) { if (this.is(v)) { this.i++; return true; } return false; }
  need(v, where) { if (!this.take(v)) fail(`Expected ${JSON.stringify(v)} ${where}${this.peek() ? `, not ${JSON.stringify(String(this.peek().v))}` : ""}.`); }
  rest() { return this.peek() ? this.text.slice(this.peek().at) : ""; }
  get end() { return this.i >= this.list.length; }
}

// ---- Expressions: parsed to a tree, then checked against the data's names ----

function parseExpr(r) { if (++r.inside > LIMITS.brackets) fail("Too many brackets inside each other. Give part of it a name of its own."); const e = parseOr(r); r.inside--; return e; }
function parseOr(r) { let a = parseAnd(r); while (r.take("or")) a = {op: "or", a, b: parseAnd(r)}; return a; }
function parseAnd(r) { let a = parseNot(r); while (r.take("and")) a = {op: "and", a, b: parseNot(r)}; return a; }
function parseNot(r) { return r.take("not") ? {op: "not", a: parseNot(r)} : parseCompare(r); }
function parseCompare(r) {
  const a = parseSum(r);
  for (const op of ["=", "!=", "<=", ">=", "<", ">"]) if (r.is(op, "op")) { r.next(); return {op, a, b: parseSum(r)}; }
  if (r.is("is", "word")) { r.next(); return {op: r.take("not") ? "!=" : "=", a, b: parseSum(r)}; }
  return a;
}
function parseSum(r) { let a = parseTimes(r); while (r.is("+", "op") || r.is("-", "op")) a = {op: r.next().v, a, b: parseTimes(r)}; return a; }
function parseTimes(r) { let a = parseUnary(r); while (r.is("*", "op") || r.is("/", "op")) a = {op: r.next().v, a, b: parseUnary(r)}; return a; }
function parseUnary(r) { return r.take("-") ? {op: "neg", a: parseUnary(r)} : parseAtom(r); }
const WORD_VALUES = {yes: true, no: false, true: true, false: false, empty: null, none: null, null: null, blank: null};
function parseAtom(r) {
  const t = r.next();
  if (!t) fail("The expression stops too early.");
  if (t.k === "num") { if (r.is("%", "op")) { r.next(); return {lit: t.v / 100}; } return {lit: t.v}; }
  if (t.k === "str") return {lit: t.v};
  if (t.v === "(") { const e = parseExpr(r); r.need(")", "to close the bracket"); return e; }
  if (t.k !== "word") fail(`Expected a name, number or "text", not ${JSON.stringify(String(t.v))}.`);
  if (r.is("(", "op")) {
    if (!Object.hasOwn(FUNCTIONS, t.v)) fail(`No function ${t.v}().${oneOf(t.v, Object.keys(FUNCTIONS))}`);
    r.next();
    const call = {fn: t.v, args: []};
    while (!r.take(")")) {
      if (r.end) fail(`${t.v}( is not closed.`);
      call.args.push(parseExpr(r));
      if (call.args.length === 1) { if (r.take("where")) call.where = parseExpr(r); if (r.take("sort")) call.sort = parseSort(r); }
      if (!r.take(",") && !r.is(")")) fail(`Expected , or ) in ${t.v}(…)${r.peek() ? `, not ${JSON.stringify(String(r.peek().v))}` : ""}.`);
    }
    return call;
  }
  // Two words that are one option ("to do") read as that option.
  let name = t.v;
  for (let n = 3; n > 0; n--) {
    const more = Array.from({length: n}, (_, i) => r.peek(i));
    if (!more.every(x => x?.k === "word")) continue;
    const phrase = [t.v, ...more.map(x => x.v)].join(" ");
    if (r.phrases.has(phrase.toLowerCase())) { r.i += n; return {word: phrase, name: null}; }
  }
  if (Object.hasOwn(WORD_VALUES, name)) return {lit: WORD_VALUES[name], word: name};
  return {name, word: name};
}
function parseSort(r) {
  const down = r.take("-"), t = r.next();
  if (t?.k !== "word") fail("sort needs a column name.");
  const desc = down || r.take("desc"); if (!desc) r.take("asc");
  return {column: t.v, desc};
}

const NUM = {t: "number"}, TEXT = {t: "text"}, CHECK = {t: "check"}, DATE = {t: "date"}, TIME = {t: "time"}, ANY = {t: "any"};
// scope: {spec, lists: [def, …]} innermost list last. Resolves every name in place and returns the expression's type.
function checkExpr(e, scope, want = null) {
  if (Object.hasOwn(e, "lit")) {
    if (e.word && want?.t === "choice") { const hit = optionOf(want, e.word); if (hit) { e.lit = hit.value; return want; } }
    if (typeof e.lit === "string" && want?.t === "choice" && !want.from) {
      const hit = optionOf(want, e.lit); if (!hit) fail(`"${e.lit}" is not an option here.${oneOf(e.lit, want.options.map(o => o.value))}`);
      e.lit = hit.value; return want;
    }
    if (want?.t === "time" && !isBlank(e.lit) && typeof e.lit !== "boolean") e.lit = readTime(e.lit);   // at < 9 as well as at < 9:30
    return typeof e.lit === "number" ? NUM : typeof e.lit === "boolean" ? CHECK : e.lit === null ? ANY : isDay(e.lit) ? DATE : isTime(e.lit) ? TIME : TEXT;
  }
  if (e.fn) return checkCall(e, scope);
  if (e.op) {
    if (["=", "!="].includes(e.op)) {
      // A choice on one side makes a bare word on the other one of its options.
      const quiet = x => { try { return typeOfName(x, scope); } catch { return null; } };
      const ta = quiet(e.a), tb = quiet(e.b);
      if (ta?.t === "choice" || ta && tb?.t !== "choice") { const t = checkExpr(e.a, scope); checkExpr(e.b, scope, t); }
      else { const t = checkExpr(e.b, scope); checkExpr(e.a, scope, t); }
      return CHECK;
    }
    const a = checkExpr(e.a, scope), b = e.b && checkExpr(e.b, scope);
    if (["<", ">", "<=", ">="].includes(e.op)) { const other = a.t === "time" ? e.b : b.t === "time" ? e.a : null; if (other && Object.hasOwn(other, "lit")) checkExpr(other, scope, TIME); }   // only a literal turns into a time; checking a formula again at each level doubles the work each time
    if (["and", "or", "not"].includes(e.op) || ["<", ">", "<=", ">="].includes(e.op)) return CHECK;
    for (const t of [a, b]) if (t && ["choice", "tags"].includes(t.t)) fail(`${e.op === "neg" ? "-" : e.op} needs numbers; ${t.t === "tags" ? "tags are" : "a choice is"} not one.`);
    if (!(e.op === "+" && [a.t, b.t].includes("text"))) for (const t of [a, b]) if (t && ["time", "link"].includes(t.t)) fail(`${e.op === "neg" ? "-" : e.op} needs numbers; a ${t.t} is not one.`);
    if (e.op === "+" || e.op === "-") {
      if (a.t === "date" && b?.t === "date") return NUM;
      if (a.t === "date" || b?.t === "date") return DATE;
      if (e.op === "+" && (a.t === "text" || b.t === "text")) return TEXT;
    }
    const unit = a.unit || b?.unit, turns = ["*", "/"].includes(e.op) && !PREFIX_UNITS.test(unit ?? "") && [e.a, e.b].some(x => CONVERSIONS.has(x?.lit));   // minutes / 60 is no longer minutes
    return {t: "number", unit: turns || e.op === "/" && a.unit === b?.unit ? undefined : unit};
  }
  if (want?.t === "choice") {
    const hit = optionOf(want, e.word);
    if (hit) { e.lit = hit.value; return want; }
  }
  const type = typeOfName(e, scope);
  if (type) return type;
  if (e.word === "today") { e.today = true; return DATE; }
  // A bare word that is an option somewhere in reach.
  for (const def of [...[...scope.lists].reverse().flatMap(l => l.columns), ...scope.spec.data]) {
    const hit = def.type?.t === "choice" && optionOf(def.type, e.word); if (hit) { e.lit = hit.value; return TEXT; }
  }
  if (want?.t === "choice" && !want.from) fail(`${e.word} is not an option here.${oneOf(e.word, want.options.map(o => o.value))}`);
  const def = findDef(scope.spec, e.word);
  if (def?.kind === "list") fail(`${e.word} is a list; count it with count(${e.word}), or name a column inside sum, avg, min, max or first.`);
  const names = [...scope.lists.flatMap(l => l.columns.map(c => c.name)), ...scope.spec.data.filter(d => d.kind !== "list" && d.kind !== "widget").map(d => d.name)];
  fail(`Nothing is named ${e.word}.${oneOf(e.word, names)} Words need quotes: "${e.word}".`);
}
// The type of a plain name, resolving it on the node (e.at); null when it is not one.
function typeOfName(e, scope) {
  if (!e.name || Object.hasOwn(e, "lit")) return null;
  const dot = e.name.lastIndexOf(".");
  for (let i = scope.lists.length - 1; i >= 0; i--) {
    const list = scope.lists[i];
    const column = list.columns.find(c => c.name === e.name || dot > 0 && list.name === e.name.slice(0, dot) && c.name === e.name.slice(dot + 1));
    if (column) { e.at = {level: i, column: column.name, of: column}; return column.type; }
  }
  const def = findDef(scope.spec, e.name);
  if (def && (def.kind === "value" || def.kind === "formula")) { e.at = {path: e.name}; return def.type || ANY; }
  if (dot > 0) {
    const list = findDef(scope.spec, e.name.slice(0, dot));
    if (list?.kind === "list") fail(`${e.name} is a whole column. Write sum(${e.name.slice(0, dot)}, ${e.name.slice(dot + 1)}), or count, avg, min, max, first.`);
  }
  return null;
}
function checkCall(e, scope) {
  const [head] = e.args, need = n => { if (e.args.length < n) fail(`Write ${FUNCTIONS[e.fn]}.`); };
  const list = LIST_FUNCTIONS.has(e.fn) && head?.name && !scope.lists.some(l => l.columns.some(c => c.name === head.name)) ? findDef(scope.spec, head.name) : null;
  if (list?.kind === "list") {
    e.list = head.name; e.args.shift();
    const inner = {...scope, lists: [...scope.lists, list]};
    if (e.fn === "count") { if (e.args[0] && !e.where) e.where = e.args.shift(); }
    else {
      if (!e.args.length) {
        if (e.fn === "first") fail(`Write ${FUNCTIONS.first}.`);
        fail(`${e.fn}(${e.list}) needs a column: ${e.fn}(${e.list}, ${list.columns.find(c => c.type.t === "number")?.name || list.columns[0].name}).`);
      }
      if (e.args[1] && !e.where) e.where = e.args.splice(1, 1)[0];
    }
    if (e.where) checkExpr(e.where, inner);
    if (e.sort) { checkSort(e.sort, list); e.sort.of = list.columns.find(c => c.name === e.sort.column); }
    if (e.args.length > (e.fn === "count" ? 0 : 1)) fail(`Too many values in ${e.fn}(…). Write ${FUNCTIONS[e.fn]}.`);
    const t = e.args[0] ? checkExpr(e.args[0], inner) : NUM;
    e.closed = !partsOf(e).some(x => looksOut(x, scope.lists.length));
    if (["sum", "avg"].includes(e.fn) && !["number", "rating", "check", "any"].includes(t.t)) fail(`${e.fn} needs a number column; ${e.args[0].name || "that"} is ${t.t === "choice" ? "a choice" : t.t}.`);
    return e.fn === "count" ? NUM : e.fn === "sum" || e.fn === "avg" ? {t: "number", unit: t.unit} : t;
  }
  if (e.where || e.sort) fail(`${head?.word || "The first value"} is not a list.${oneOf(head?.word || "", listNames(scope.spec))}`);
  // count(mon, tue, wed): of values, as min and max take them. A word that names nothing is a list misspelt.
  const named = x => { try { return !x.name || !!typeOfName(x, scope); } catch { return true; } };
  if (e.fn === "count" && head && (e.args.length > 1 || named(head))) { e.args.forEach(a => checkExpr(a, scope)); return NUM; }
  if (["count", "sum", "avg", "first"].includes(e.fn)) fail(`${e.fn} starts with a list${head?.word ? `; ${head.word} is not one` : ""}.${oneOf(head?.word || "", listNames(scope.spec))}`);
  const types = e.args.map(a => checkExpr(a, scope));
  if (e.fn === "if") { need(3); const [, a, b] = types; return a.t === "any" ? b : a.t === "number" && b.t === "number" ? {t: "number", unit: a.unit || b.unit} : a; }
  need(1);
  if (e.fn === "days") { if (!["date", "any"].includes(types[0].t)) fail("days() needs a date."); return NUM; }
  return types[0].t === "rating" || types[0].t === "check" ? NUM : types[0];
}
const partsOf = e => [e.a, e.b, e.where, ...(e.args || [])].filter(Boolean);
/** Whether an expression names a column of a row outside `level`: then it differs from one of those rows to the next. */
const looksOut = (e, level) => e.at ? e.at.level < level : partsOf(e).some(x => looksOut(x, level));
/** A condition given on its own, checked as it would be on a part that shows the list. */
export function condition(spec, list, text) {
  const r = new Reader(text, spec.phrases), e = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))}.`);
  checkExpr(e, {spec, lists: [list]}); return e;
}
const listNames = spec => { const out = []; const walk = (s, prefix) => { for (const d of s.data) { if (d.kind === "list") out.push(prefix + d.name); if (d.kind === "widget") walk(d.spec, `${prefix}${d.name}.`); } }; walk(spec, ""); return out; };
function checkSort(sort, list) { if (!list.columns.some(c => c.name === sort.column)) fail(`${list.name} has no column ${sort.column}.${oneOf(sort.column, list.columns.map(c => c.name))}`); }

/** A data definition by its path: "tasks", or "before.items" inside a used widget. */
export function findDef(spec, path) {
  const [head, ...rest] = String(path).split("."), def = spec.data.find(d => d.name === head);
  if (!rest.length) return def || null;
  return def?.kind === "widget" ? findDef(def.spec, rest.join(".")) : null;
}

// ---- Running expressions ----

/**
 * A scope to run in, made anew for each drawing or change. `rows` are the rows in reach, innermost last. `pass` goes with
 * every scope made from it: what has been worked out already (`known`, by the data or row it is about), the used widget a row
 * belongs to when that is not the scope's own (`homes`), and how many steps are left.
 */
export const scopeOf = (spec, data) => { const scope = {spec, data, rows: [], pass: {known: new Map(), homes: new Map(), left: LIMITS.steps}}; scope.root = scope; return scope; };
/** Whether this scope's steps ran out. From then on everything is blank: half a sum would read as a whole one. */
export const spent = scope => scope.pass.left < 0;
export const SPENT = "Some values are blank: this widget has too much to work out at once.";
function remember({known}, about, what, work) {
  let at = known.get(about); if (!at) known.set(about, at = new Map());
  if (!at.has(what)) at.set(what, work());
  return at.get(what);
}
const withRow = (scope, row) => ({spec: scope.spec, data: scope.data, rows: [...scope.rows, {$row: row}], root: scope.root, pass: scope.pass});
function readPath(scope, path) {
  const parts = path.split("."); let {spec, data} = scope;
  for (let i = 0; i < parts.length - 1; i++) { spec = spec.data.find(d => d.name === parts[i])?.spec; data = data?.[parts[i]]; if (!spec) return null; }
  const def = spec.data.find(d => d.name === parts.at(-1));
  if (def?.kind !== "formula") return data?.[parts.at(-1)] ?? null;
  return remember(scope.pass, data, def, () => run(def.expr, {spec, data, rows: [], root: parts.length > 1 ? {spec, data} : scope.root, pass: scope.pass}));
}
const number = v => typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : v === null || v === "" ? 0 : Number.isFinite(Number(v)) ? Number(v) : 0;
const truth = v => !(v === null || v === false || v === "" || v === 0 || Array.isArray(v) && !v.length);
function same(a, b) {
  if (isBlank(a) || isBlank(b)) return isBlank(a) && isBlank(b) || a === false && isBlank(b) || b === false && isBlank(a);
  if (Array.isArray(a) || Array.isArray(b)) return (Array.isArray(a) ? a : b).some(x => same(x, Array.isArray(a) ? b : a));
  if (typeof a === "string" && typeof b === "string") return a.toLowerCase() === b.toLowerCase();
  return a === b || typeof a !== typeof b && number(a) === number(b);
}
export function order(a, b) {
  if (isBlank(a) || isBlank(b)) return isBlank(a) ? isBlank(b) ? 0 : 1 : -1;   // blanks last
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b, "en", {numeric: true, sensitivity: "base"});
  return number(a) - number(b);
}
export function run(e, scope) {
  if (Object.hasOwn(e, "lit")) return e.lit;
  if (--scope.pass.left < 0) return null;
  const value = work(e, scope);
  return scope.pass.left < 0 ? null : value;
}
function work(e, scope) {
  if (e.today) return today();
  if (e.at) { if (e.at.path) return readPath(scope, e.at.path); const row = scope.rows[e.at.level]; return row ? rowValue(null, e.at.of, row.$row, scope) : null; }
  if (e.fn) return runCall(e, scope);
  const a = run(e.a, scope);
  if (e.op === "not") return !truth(a);
  if (e.op === "neg") return -number(a);
  if (e.op === "and") return truth(a) && truth(run(e.b, scope));
  if (e.op === "or") return truth(a) || truth(run(e.b, scope));
  const b = run(e.b, scope);
  switch (e.op) {
    case "=": return same(a, b);
    case "!=": return !same(a, b);
    // A blank is neither before nor after anything: a task with no due date is not overdue.
    case "<": return !isBlank(a) && !isBlank(b) && order(a, b) < 0;
    case ">": return !isBlank(a) && !isBlank(b) && order(a, b) > 0;
    case "<=": return !isBlank(a) && !isBlank(b) && order(a, b) <= 0;
    case ">=": return !isBlank(a) && !isBlank(b) && order(a, b) >= 0;
    case "*": return number(a) * number(b);
    case "/": return number(b) ? number(a) / number(b) : null;
    case "+":
      if (isDay(a) || isDay(b)) return isDay(a) ? addDays(a, Math.round(number(b))) : addDays(b, Math.round(number(a)));
      return typeof a === "string" || typeof b === "string" ? show(a) + show(b) : number(a) + number(b);
    case "-":
      if (isDay(a) && isDay(b)) return dayNumber(a) - dayNumber(b);
      return isDay(a) ? addDays(a, -Math.round(number(b))) : isBlank(a) && typeof b === "string" ? null : number(a) - number(b);
  }
  return null;
}
/** The rows of a list that a part or function is about, in order: [{row, index}]. */
export function rowsOf(scope, path, {where, sort} = {}) {
  const def = findDef(scope.spec, path), keys = path.split("."), rows = keys.reduce((d, key) => d?.[key], scope.data);
  if (!def || !Array.isArray(rows)) return [];
  scope.pass.left -= rows.length;
  if (keys.length > 1 && rows.length && !scope.pass.homes.has(rows[0])) {
    let home = scope; for (const key of keys.slice(0, -1)) home = {spec: home.spec.data.find(d => d.name === key).spec, data: home.data[key]};
    for (const row of rows) scope.pass.homes.set(row, home);
  }
  let out = rows.map((row, index) => ({row, index}));
  if (where) { const all = out; out = out.filter(({row}) => truth(run(where, withRow(scope, row)))); if (spent(scope)) out = all; }   // no row may seem gone because the steps ran out
  if (sort) {
    const column = def.columns.find(c => c.name === sort.column);
    // Options sort in the order they are written, not by letter.
    const key = value => column.type.t === "link" ? show(value, column.type) : column.type.t === "choice" && column.type.options ? (i => i < 0 ? null : i)(column.type.options.findIndex(o => o.value === value)) : value;
    out = out.map(entry => ({...entry, key: key(rowValue(def, column, entry.row, scope))}));
    out.sort((a, b) => { const d = order(a.key, b.key); return (isBlank(a.key) || isBlank(b.key) ? d : sort.desc ? -d : d) || a.index - b.index; });
  }
  return out;
}
/** A column's value in a row, computed ones included: those know their own row and their own widget only, wherever they are asked for. */
export function rowValue(_def, column, row, scope) {
  if (!column.expr) return row[column.name] ?? null;
  return remember(scope.pass, row, column, () => { const {spec, data} = scope.pass.homes.get(row) || scope; return run(column.expr, {spec, data, rows: [{$row: row}], root: scope.root, pass: scope.pass}); });
}
/** A list function over these of its rows: all it is about, or a chart's one bar of them. */
export function overRows(e, rows, scope) {
  if (e.fn === "count") return rows.length;
  const value = ({row}) => run(e.args[0], withRow(scope, row));
  if (e.fn === "first") return rows.length ? value(rows[0]) : null;
  const values = rows.map(value).filter(v => !isBlank(v));
  if (e.fn === "sum") return values.reduce((n, v) => n + number(v), 0);
  if (!values.length) return null;
  if (e.fn === "avg") return values.reduce((n, v) => n + number(v), 0) / values.length;
  return values.reduce((m, v) => (e.fn === "min" ? order(v, m) < 0 : order(v, m) > 0) ? v : m);
}
function runCall(e, scope) {
  // One that names nothing of the rows around it is the same for each of them.
  if (e.list) { const all = () => overRows(e, rowsOf(scope, e.list, e), scope); return e.closed ? remember(scope.pass, scope.data, e, all) : all(); }
  if (e.fn === "if") return truth(run(e.args[0], scope)) ? run(e.args[1], scope) : run(e.args[2], scope);
  const values = e.args.map(a => run(a, scope));
  if (e.fn === "days") return isDay(values[0]) ? dayNumber(values[0]) - dayNumber(today()) : null;
  if (e.fn === "round") { if (isBlank(values[0])) return null; const p = 10 ** Math.max(0, Math.min(6, number(values[1] ?? 0))); return Math.round(number(values[0]) * p) / p; }
  const filled = values.filter(v => !isBlank(v));
  if (e.fn === "count") return filled.filter(v => v !== false).length;
  return filled.length ? filled.reduce((m, v) => (e.fn === "min" ? order(v, m) < 0 : order(v, m) > 0) ? v : m) : null;
}
export const holds = (e, scope) => truth(run(e, scope));

// ---- Words with {expr} in them ----

function parseWords(text, phrases) {
  const out = []; let last = 0;
  for (const m of text.matchAll(/\{([^{}]*)\}/g)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const r = new Reader(m[1], phrases); out.push(parseExpr(r)); if (!r.end) fail(`Cannot read {${m[1]}}.`);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
export const sayWords = (parts, scope) => (parts || []).map(p => typeof p === "string" ? p : show(run(p, scope), p.type)).join("");

// ---- Data lines ----

const NAME = /^[\p{L}_][\p{L}\p{N}_]*/u;
// Data is kept under these names in plain objects: "constructor" and "__proto__" are not free.
const unsafe = name => name in Object.prototype;
const usable = name => { if (unsafe(name)) fail(`${name} cannot be a name. Choose another.`); return name; };
function splitTop(text, separator) {
  const out = []; let depth = 0, quote = null, start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === "\\") i++; else if (c === quote) quote = null; }
    else if (c === '"' || c === "'" && (i === 0 || /[\s(,=]/.test(text[i - 1]))) quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === separator && !depth) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out.map(s => s.trim());
}
function parseType(text) {
  let s = text.trim();
  if (!s) return {t: "text"};
  if (/^-?[\d.]+\s*\.\./.test(s)) s = `number ${s}`;   // 0..10 alone is a number
  if (s.includes("|")) {
    const options = s.split("|").map(o => o.trim()).filter(Boolean).map(o => {
      const m = /^(.*?)\s*:\s*(good|warn|bad|info)$/.exec(o); return m ? {value: m[1].replace(/^"|"$/g, ""), tone: m[2]} : {value: o.replace(/^"|"$/g, "")};
    });
    if (options.length < 1) fail("A choice needs its options: todo|doing|done.");
    if (new Set(options.map(o => loose(o.value))).size !== options.length) fail("Two options of this choice are the same.");
    return {t: "choice", options};
  }
  const [first, ...rest] = s.split(/\s+/), word = TYPE_WORDS[first] || first, tail = rest.join(" ");
  if (/^[\p{L}_][\p{L}\p{N}_]*\.[\p{L}_][\p{L}\p{N}_]*$/u.test(first) && !tail) { const [list, column] = first.split("."); return {t: "choice", from: {list, column}}; }
  if (!Object.hasOwn(TYPES, word) || word === "choice") {
    if (word === "choice" || word === "select" || word === "enum") fail("Write a choice as its options: todo|doing|done.");
    fail(`No type ${first}.${oneOf(first, Object.keys(TYPES).filter(t => t !== "choice"))} Or options: todo|doing|done.`);
  }
  if (word === "number") {
    const m = /^(?:(-?[\d.]+)\s*\.\.\s*(-?[\d.]+))?\s*(\S{1,12})?$/.exec(tail);
    if (tail && !m || m?.[1] && !(Number(m[1]) < Number(m[2]))) fail(`Cannot read number ${tail}. Write number 0..10, number $ or number kg.`);
    const unit = m?.[3];
    return {t: "number", ...(m?.[1] ? {min: Number(m[1]), max: Number(m[2])} : {}), ...(unit ? {unit} : first === "money" ? {unit: "$"} : {})};
  }
  if (word === "rating") { const m = /^(?:\d+\s*\.\.\s*)?(\d+)?$/.exec(tail); if (!m) fail("Write rating, or rating 3 for three stars."); return {t: "rating", min: 0, max: Math.max(2, Math.min(10, Number(m[1] || 5)))}; }
  if (tail) fail(`${word} takes nothing after it, but found ${tail}.${word === "progress" ? " Write progress, or progress x of y." : ""}`);
  if (word === "progress") return {t: "number", min: 0, max: 100, unit: "%", bar: true};   // a number in every way but its looks
  return {t: word};
}
// "name type = default" (or "name = expr", worked out) with an optional "Label" at the end.
function parseField(text, {lone = false} = {}) {
  let s = text.trim(), label;
  const quoted = /^(.*\S)\s+"((?:[^"\\]|\\.)*)"$/.exec(s);
  if (quoted && !/[=+\-*/<>(,]\s*$/.test(quoted[1]) && !/=\s*$/.test(quoted[1])) { s = quoted[1]; label = quoted[2]; }
  const name = NAME.exec(s)?.[0];
  if (!name) fail(`Expected a name, not ${JSON.stringify(s.slice(0, 24))}. Names are one word: due_date.`);
  usable(name);
  if (Object.hasOwn(WORD_VALUES, name) || ["and", "or", "not", "where", "today", "id"].includes(name)) fail(`${name} cannot be a name; it already means something.`);
  let rest = s.slice(name.length);
  if (rest && !/^[\s=:]/.test(rest)) fail(`Cannot read ${JSON.stringify(rest.trim().slice(0, 24))} after ${name}.`);
  rest = rest.replace(/^\s*:(?!\S*\|)/, " ");
  const eq = /(^|\s)=(?!=)\s*/.exec(rest);
  const typeText = (eq ? rest.slice(0, eq.index) : rest).trim(), after = eq ? rest.slice(eq.index + eq[0].length).trim() : null;
  if (after !== null && !typeText) return {name, label: label ?? words(name), formula: after, lone, labelled: label !== undefined};
  // "done progress read of pages" is worked out, as the progress part's "x of y" is.
  const share = /^(?:progress|percent)\s+(.+?)\s+of\s+(.+)$/.exec(typeText);
  if (share) { if (after !== null) fail(`${name} is worked out; it takes no starting value.`); return {name, label: label ?? words(name), formula: `100 * (${share[1]}) / (${share[2]})`, type: parseType("progress"), lone, labelled: label !== undefined}; }
  let type;
  try { type = parseType(typeText); }
  catch (error) { const all = [name, ...typeText.split(/\s+/)]; if (error instanceof Mistake && all.length < 5 && all.every(w => NAME.exec(w)?.[0] === w) && !near(all.at(-1), Object.keys(TYPES))) error.message += ` If it belongs to the name, join it: ${all.join("_")}.`; throw error; }
  const def = {name, label: label ?? words(name), type, lone, labelled: label !== undefined};
  if (after === null) return def;
  // "hours number h = minutes / 60": not a value, so it is worked out, and shown as the type says. "= done" names a column.
  const given = after.replace(/^"(.*)"$/, "$1"), worked = () => ({name, label: def.label, formula: after, type, lone, labelled: def.labelled});
  if (type.t === "check" && after === "done") return worked();
  try { def.value = toValue(type, given); if (type.t === "date" && !isDay(given)) def.value = given; return def; }
  catch (error) { if (error instanceof Mistake && ["number", "rating", "check", "date", "time"].includes(type.t) && isFormula(after, type)) return worked(); throw error; }
}
// "12 kg", "5%" and "1.2.3" are values written wrong; what has a name, a bracket or a sum in it is worked out.
const isFormula = (text, {t}) => !/^[^\p{L}(]?[\d.,: ]*\d\s*[\p{L}%]*$/u.test(text) && !/^"[^"]*"$/.test(text) && (t === "date" || t === "time" ? /[\p{L}(]/u : /[\p{L}(*/+]|\d\s*-/u).test(text);
const isType = w => Object.hasOwn(TYPES, w) && w !== "choice" || Object.hasOwn(TYPE_WORDS, w);
// "mon tue wed check": names before one type share it. Options may hold spaces ("status to do|done"), so theirs need a
// colon: "mon tue wed: off|half|full". A misspelt type ("due dat") is still one column with a mistake, never two columns.
function parseFields(text, options) {
  const [head, ...rest] = text.trim().split(/(?=\s=(?!=))/), colon = /^((?:\S+\s+)+[^\s:|]+)\s*:\s+(?!(?:good|warn|bad|info)\b)(.+)$/.exec(head), tokens = (colon ? colon[1] : head).split(/\s+/);
  let at = colon && !isType(tokens[1]) ? tokens.length : head.includes("|") || tokens.length < 3 || Object.hasOwn(TYPES, tokens[1]) ? -1
    : tokens.findIndex((w, i) => i > 1 && (isType(w) || /^[\p{L}_][\p{L}\p{N}_]*\.[\p{L}_][\p{L}\p{N}_]*$/u.test(w) || /^-?[\d.]+\.\.-?[\d.]+$/.test(w) && !tokens.slice(1, i).some(n => near(n, [...Object.keys(TYPES), ...Object.keys(TYPE_WORDS)]))));
  const plain = list => list.every(n => NAME.exec(n)?.[0] === n);
  if (at < 0 && tokens.length > 2 && !head.includes("|") && !isType(tokens[1]) && plain(tokens)) { const hit = near(tokens.at(-1), Object.keys(TYPES)); if (hit) fail(`No type ${tokens.at(-1)}. Did you mean ${hit}?`); }
  if (at < 2 || !plain(tokens.slice(0, at))) return [parseField(text, options)];
  const type = [...(colon ? [colon[2]] : tokens.slice(at)), ...rest].join(" ");
  if (!rest.length && /"$/.test(type) && !type.includes("|")) fail(`A label is for one column; ${tokens.slice(0, at).join(", ")} share this line's type. Write them apart to label them.`);
  return tokens.slice(0, at).map(name => parseField(`${name} ${type}`, options));
}
/** A row from "a | b | c" (or an array, or an object by column name): the cells given, ready to store. */
export function parseRow(def, input, {phrases, scope} = {}) {
  const own = def.columns.filter(c => !c.expr), row = {};
  if (input && typeof input === "object" && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(input)) {
      if (key === "id") continue;
      const column = own.find(c => c.name === key);
      if (!column) fail(def.columns.some(c => c.name === key) ? `${key} is worked out; it cannot be set.` : `${def.name} has no column ${key}.${oneOf(key, own.map(c => c.name))}`);
      row[key] = cellValue(column, value);
    }
  } else {
    let cells = input, columns = own;
    if (!Array.isArray(cells)) {
      let text = String(input).trim();
      const tick = /^\[([ xX]?)\]\s*/.exec(text), box = tick && own.find(c => c.type.t === "check"), written = (raw, i) => i ? raw.trim() : raw.trim().replace(/^\\(?=\[[ xX]?\])/, "");
      if (box) { row[box.name] = /x/i.test(tick[1]); columns = own.filter(c => c !== box); text = text.slice(tick[0].length); }
      cells = text.split(BAR).map((raw, i) => isBlank(written(raw, i)) ? "" : columns[i] ? readCell(columns[i], written(raw, i)) : written(raw, i));
    }
    if (cells.length > columns.length && cells.slice(columns.length).some(c => !isBlank(c)))
      fail(`${cells.length} cells for ${columns.length} column${columns.length === 1 ? "" : "s"}: ${columns.map(c => c.name).join(" | ")}.${def.columns.length > own.length ? " Worked-out columns take no cell." : ""}`);
    cells.slice(0, columns.length).forEach((value, i) => {
      if (value === null && !Array.isArray(input)) row[columns[i].name] = cellValue(columns[i], null);   // written `blank`
      if (isBlank(value)) return;
      const inserted = phrases !== undefined && typeof value === "string" && /\{[^}]*\}/.test(value);
      const {name, type} = columns[i];
      row[name] = inserted ? {words: parseWords(value, phrases)} : cellValue(columns[i], value);
      if (phrases !== undefined && type.t === "date" && !isDay(value)) row[name] = inserted ? row[name] : value;   // a button's "today" is the day it is pressed
    });
  }
  return row;
}
function cellValue(column, value) { try { return toValue(column.type, value); } catch (error) { if (!(error instanceof Mistake)) throw error; fail(`${column.name}: ${error.message}`); } }
export const fullRow = (def, row) => Object.fromEntries(def.columns.filter(c => !c.expr).map(c => [c.name, Object.hasOwn(row, c.name) ? row[c.name] : initialValue(c)]));

// ---- Actions ----

function parseAction(text, spec, phrases, scope) {
  const verb = /^\p{L}+/u.exec(text)?.[0];
  if (verb === "add") {
    const m = /^add\s+([\p{L}\p{N}_.]+)\s*([\s\S]*)$/u.exec(text), def = m && findDef(spec, m[1]);
    if (def?.kind !== "list") fail(`add needs a list.${oneOf(m?.[1] || "", listNames(spec))}`);
    const row = parseRow(def, m[2], {phrases});
    for (const value of Object.values(row)) if (value?.words) for (const e of value.words) if (typeof e !== "string") e.type = checkExpr(e, scope);
    return {do: "add", list: m[1], row};
  }
  const r = new Reader(text, phrases); r.next();
  if (verb === "remove" || verb === "clear") {
    const name = r.next()?.v, def = findDef(spec, name || ""); if (def?.kind !== "list") fail(`remove needs a list.${oneOf(name || "", listNames(spec))}`);
    const action = {do: "remove", list: name};
    if (r.take("where")) { action.where = parseExpr(r); checkExpr(action.where, {...scope, lists: [...scope.lists, def]}); }
    if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))}. Write remove ${name} where cond.`);
    return action;
  }
  if (verb === "set" || verb === "toggle") {
    const name = r.next()?.v || ""; let def = findDef(spec, name), list = null, column = null;
    if (!def && name.includes(".")) { const cut = name.lastIndexOf("."); list = findDef(spec, name.slice(0, cut)); if (list?.kind === "list") column = list.columns.find(c => c.name === name.slice(cut + 1)); else list = null; if (list && !column) fail(`${list.name} has no column ${name.slice(cut + 1)}.${oneOf(name.slice(cut + 1), list.columns.map(c => c.name))}`); }
    const target = column || (def?.kind === "value" ? def : null);
    if (!target) fail(def?.kind === "formula" ? `${name} is worked out; it cannot be set.` : def?.kind === "list" ? `Name a column: set ${name}.${def.columns[0].name} = …` : `Nothing to set is named ${name || "that"}.${oneOf(name, spec.data.filter(d => d.kind === "value").map(d => d.name))}`);
    if (column?.expr) fail(`${name} is worked out; it cannot be set.`);
    const inner = list ? {...scope, lists: [...scope.lists, list]} : scope, action = {do: "set", ...(list ? {list: name.slice(0, name.lastIndexOf(".")), column: column.name} : {path: name}), type: target.type};
    if (verb === "toggle") { if (target.type.t !== "check") fail(`toggle needs a check; ${name} is ${target.type.t}.`); action.expr = {op: "not", a: {name: column ? column.name : name, word: name}}; }
    else { r.need("=", `after set ${name}`); action.expr = parseExpr(r); }
    checkExpr(action.expr, inner, target.type);
    if (r.take("where")) { if (!list) fail("where belongs to a list's column: set tasks.done = yes where …"); action.where = parseExpr(r); checkExpr(action.where, inner); }
    if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} after the action.`);
    return action;
  }
  fail(`No action ${verb || JSON.stringify(text.slice(0, 16))}. Use set, toggle, add or remove; separate two with ;.`);
}

// ---- View lines ----

function parsePart(text, spec, phrases, scope) {
  if (/^"/.test(text)) text = `text ${text}`;
  let kind = /^[\p{L}_]+/u.exec(text)?.[0] || "";
  if (!Object.hasOwn(PARTS, kind)) {
    if (Object.hasOwn(PART_WORDS, kind)) kind = PART_WORDS[kind], text = text.replace(/^[\p{L}_]+/u, kind);
    else {
      const def = findDef(spec, /^[\p{L}\p{N}_.]+/u.exec(text)?.[0] || "");
      if (def) fail(`Name a part first: ${def.kind === "list" ? "table" : def.kind === "formula" ? "stat" : "field"} ${text}.`);
      fail(`No part ${kind || JSON.stringify(text.slice(0, 16))}.${oneOf(kind, Object.keys(PARTS))}`);
    }
  }
  const node = {part: kind}, info = PARTS[kind];
  if (kind === "button") {
    const m = /^button\s+"((?:[^"\\]|\\.)*)"\s*:?\s*([\s\S]*)$/.exec(text);
    if (!m) fail(`Write button "Label" action; action.`);
    if (!m[2].trim()) fail(`The button does nothing. ${PARTS.button.what}.`);
    node.label = m[1].replace(/\\(.)/g, "$1");
    node.actions = splitTop(m[2], ";").filter(Boolean).map(a => parseAction(a, spec, phrases, scope));
    if (node.actions.length > LIMITS.actions) fail(`A button does at most ${LIMITS.actions} things.`);
    return node;
  }
  const r = new Reader(text, phrases); r.next();
  const word = what => { const t = r.next(); if (t?.k !== "word") fail(`${kind} needs ${what}: ${info.form}.`); return t.v; };
  if (["table", "list", "board", "calendar", "timeline"].includes(kind)) {
    const name = word("a list"), def = findDef(spec, name);
    if (def?.kind !== "list") fail(`${kind} needs a list; ${def ? `${name} is a single value` : `nothing is named ${name}`}.${oneOf(name, listNames(spec))}`);
    node.list = name;
    scope = {...scope, lists: [...scope.lists, def]};
    node.def = def;
  } else if (["field", "slider", "counter", "switch", "segments"].includes(kind)) {
    const name = word("a value"), def = findDef(spec, name);
    if (def?.kind !== "value") fail(def?.kind === "list" ? `${name} is a list; use table ${name} or list ${name}.` : def ? `${name} is worked out; show it with stat ${name}.` : `Nothing is named ${name}.${oneOf(name, spec.data.filter(d => d.kind === "value").map(d => d.name))}`);
    node.name = name; node.type = def.type; node.label = def.label;
    const {t} = def.type;
    if (kind === "slider" && (t !== "number" || def.type.min === undefined)) fail(`slider needs a number with a range: ${name} number 0..10.`);
    if (kind === "counter" && t !== "number") fail(`counter needs a number; ${name} is ${t === "choice" ? "a choice" : t}. Write ${name} number, or ${name} 0..10.`);
    if (kind === "switch" && t !== "check") fail(`switch needs a check; ${name} is ${t}.`);
    if (kind === "segments" && t !== "choice") fail(`segments needs a choice: ${name} todo|doing|done.`);
  } else if (kind === "use") {
    node.saved = r.peek()?.k === "str" ? r.next().v : word("a saved widget's name");
    while (r.is("-", "op") && r.peek(1)) { r.next(); node.saved += `-${r.next().v}`; }
  } else if (["text", "heading", "note"].includes(kind)) {
    const t = r.next(); if (t?.k !== "str") fail(`${kind} needs words in quotes: ${kind} "…".`);
    node.words = parseWords(t.v, phrases);
    for (const e of node.words) if (typeof e !== "string") e.type = checkExpr(e, scope);
  } else if (kind === "stat") {
    if (r.end) fail(`stat needs what to show: ${info.form}.`);
    node.expr = parseExpr(r); node.type = checkExpr(node.expr, scope);
  } else if (kind === "chart") {
    const start = r.peek(), named = start?.k === "word" && r.peek(1)?.v !== "(" && findDef(spec, start.v);
    if (named?.kind === "list") { const n = named.columns.find(c => ["number", "rating"].includes(c.type.t)); fail(`Say what to add up or count: chart ${n ? `sum(${start.v}, ${n.name})` : `count(${start.v})`} by column.`); }
    if (r.end) fail(`Write ${info.form}.`);
    node.expr = parseExpr(r); node.source = text.slice(start.at, r.peek()?.at).trim(); node.type = checkExpr(node.expr, scope);
    if (!node.expr.list || node.expr.fn === "first") fail(`chart draws one count, sum, avg, min or max over a list: ${info.form}.`);
    if (!["number", "rating", "check", "any"].includes(node.type.t)) fail(`chart needs numbers; ${node.source} gives a ${node.type.t}.`);
    node.list = node.expr.list; node.def = findDef(spec, node.list);
  } else if (kind === "progress") {
    if (r.end) fail(`Write ${info.form}.`);
    const name = r.peek().k === "word" && findDef(spec, r.peek().v);
    if (name?.kind === "list") { node.list = r.next().v; node.def = name; if (!r.is("where")) { const box = name.columns.find(c => c.type.t === "check"); if (!box) fail(`Say which rows count as done: progress ${node.list} where cond.`); node.where = {name: box.name, word: box.name}; checkExpr(node.where, {...scope, lists: [...scope.lists, name]}); } }
    else { node.expr = parseExpr(r); node.type = checkExpr(node.expr, scope); }
  } else if (kind === "tab" || kind === "fold") {
    const t = r.next(); if (t?.k !== "str") fail(`${kind} needs a name in quotes: ${kind} "Name".`);
    node.label = t.v;
  }
  const allowed = info.clauses;
  while (!r.end) {
    if (r.is("group", "word") && r.peek(1)?.v === "by" && allowed.includes("by")) r.next();   // "group by kind" is "by kind"
    const t = r.peek();
    if (t.k === "str") { r.next(); node.label = t.v; node.labelled = true; continue; }
    if (!allowed.includes(t.v)) {
      const known = [...LIST_CLAUSES, ...ROW_CLAUSES, "of", "as", "open"].includes(t.v);
      fail(`${known ? `${kind} does not take ${t.v}` : `Cannot read ${JSON.stringify(r.rest().slice(0, 28))}`}. Write ${info.form}${allowed.length ? `, then any of: ${allowed.map(c => TONE_CLAUSES.includes(c) ? `${c} when cond` : c).join(", ")}, "Label"` : ""}.`);
    }
    r.next();
    if (t.v === "where") { node.where = parseExpr(r); checkExpr(node.where, node.part === "progress" ? {...scope, lists: [...scope.lists, node.def || fail("where belongs to a list: progress tasks where done.")]} : scope); }
    else if (t.v === "sort") { node.sort = parseSort(r); checkSort(node.sort, node.def); }
    else if (t.v === "by") {
      const name = word("a column after by"), column = node.def.columns.find(c => c.name === name);
      if (!column) fail(`${node.list} has no column ${name}.${oneOf(name, node.def.columns.map(c => c.name))}`);
      const want = {board: "choice", calendar: "date", timeline: "date"}[kind];
      if (!want) { if (["tags", "long"].includes(column.type.t)) fail(`${name} is ${column.type.t === "tags" ? "tags, several in a row" : "long text"}; ${kind} goes by a column with one short value. Use one of: ${node.def.columns.filter(c => !["tags", "long"].includes(c.type.t)).map(c => c.name).join(", ")}.`); }
      else if (column.type.t !== want || column.expr) fail(`${kind} goes by a ${want} column; ${name} is ${column.expr ? "worked out" : column.type.t}.`);
      node.by = name;
    } else if (t.v === "show" || t.v === "total") {
      const names = node[t.v] = [];
      do {
        const name = word(`column names after ${t.v}`), column = node.def.columns.find(c => c.name === name), adds = c => ["number", "rating", "check", "any"].includes(c.type.t);
        if (!column) fail(`${node.list} has no column ${name}.${oneOf(name, node.def.columns.filter(c => t.v === "show" || adds(c)).map(c => c.name))}`);
        if (t.v === "total" && !adds(column)) fail(`total adds up numbers; ${name} is ${column.type.t === "choice" ? "a choice" : column.type.t}. Use one of: ${node.def.columns.filter(adds).map(c => c.name).join(", ") || "none here"}.`);
        names.push(name);
      } while (r.take(","));
    } else if (["fixed", "open", "search"].includes(t.v)) node[t.v] = true;
    else if (t.v === "of") { node.of = parseExpr(r); checkExpr(node.of, scope); }
    else if (t.v === "as") node.as = word("a short name after as");
    else { r.take("when"); (node.tones ||= []).push({tone: t.v, when: parseExpr(r)}); checkExpr(node.tones.at(-1).when, scope); }
  }
  if (["board", "calendar", "timeline"].includes(kind) && !node.by) {
    const want = kind === "board" ? "choice" : "date", fits = node.def.columns.filter(c => c.type.t === want && !c.expr);
    if (fits.length !== 1) fail(`Write ${kind} ${node.list} by column: ${fits.length ? fits.map(c => c.name).join(", ") : `it has no ${want} column`}.`);
    node.by = fits[0].name;
  }
  if (kind === "chart" && !node.by) fail(`Write chart ${node.source} by column: ${node.def.columns.filter(c => !["tags", "long"].includes(c.type.t)).map(c => c.name).join(", ")}.`);
  const unseen = node.total?.find(name => node.show && !node.show.includes(name));
  if (unseen) fail(`total ${unseen}: that column is not shown. Add it to show.`);
  if (kind === "progress" && node.expr && !node.of && !["number", "any"].includes(node.type.t)) fail(`Write ${info.form}.`);
  if (kind === "fold" || kind === "tab") node.labelled = true;
  return node;
}
/** The part a value or list shows as when the description names none. */
function defaultPart(def, path) {
  if (def.kind === "list") return {part: def.columns.filter(c => !["check"].includes(c.type.t)).length <= 1 ? "list" : "table", list: path, def};
  if (def.kind === "formula") return {part: "stat", expr: {name: path, word: path, at: {path}}, type: def.type, label: def.label};
  return {part: "field", name: path, type: def.type, label: def.label};
}

// ---- The whole description ----

/**
 * Refuses formulas that are worked out from each other, or build on each other further than can be followed, and leaves
 * those blank. `height` is how far one reaches down, used widgets included: they have their own from being compiled.
 */
function checkLoops(spec, formulas, attempt) {
  const names = new Map(formulas.map(({def, list}) => [def, list ? `${list.name}.${def.name}` : def.name])), open = []; let down = 0;
  const under = e => {
    if (Object.hasOwn(e, "lit")) return 1;
    if (++down > LIMITS.chain) tooFar(open.at(-1));
    const to = e.at?.of || e.at?.path && findDef(spec, e.at.path);
    const height = 1 + Math.max(to?.expr ? heightOf(to) : 0, e.sort?.of?.expr ? heightOf(e.sort.of) : 0, ...partsOf(e).map(under));
    down--; return height;
  };
  const blank = (defs, message) => { for (const d of defs) Object.assign(d, {expr: {lit: null}, height: 1}); open.length = down = 0; fail(message); };
  const tooFar = def => blank([def], `${names.get(def)} builds on too many other formulas.`);
  const heightOf = def => {
    if (def.height !== undefined) return def.height;
    if (open.includes(def)) {
      const loop = open.slice(open.indexOf(def)), said = loop.map(d => names.get(d));
      blank(loop, loop.length === 1 ? `${said[0]} is worked out from itself.` : `${said.join(", ")} are worked out from each other: ${[...said, said[0]].join(" → ")}. One of them needs a value of its own.`);
    }
    open.push(def); const height = under(def.expr); open.pop();
    if (height > LIMITS.chain) tooFar(def);
    return def.height = height;
  };
  for (const {def, index} of formulas) if (def.expr) attempt(index, () => heightOf(def));
}
/**
 * compile(text, {uses}) → {title, data, view, seeds, errors}. `uses` maps a saved widget's name to its text.
 * data: [{kind: "value" | "list" | "formula" | "widget", name, …}]; seeds: the starting rows and values, by path.
 */
export function compile(text, {uses = {}, depth = 0, read = new Map()} = {}) {
  // `read` holds the saved widgets compiled so far, each once; `used` and `deep` count those inside this one.
  const spec = {title: "", data: [], view: [], seeds: {}, errors: [], text: "", used: 0, deep: 0};
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").replace(/\t/g, "  ").split("\n");
  const mistake = (index, error) => { if (!(error instanceof Mistake)) throw error; if (spec.errors.length < 12) spec.errors.push({line: index + 1, text: (error.part || lines[index] || "").trim().slice(0, 80), message: error.message}); };
  const attempt = (index, action) => { try { return action(); } catch (error) { mistake(index, error); return undefined; } };
  if (String(text).length > LIMITS.text || lines.length > LIMITS.lines) { spec.errors.push({line: 1, text: "", message: "The description is too long. Put many rows in with widget.data after making it."}); return spec; }
  let split = lines.findIndex(l => /^\s*-{3,}\s*$/.test(l));
  const head = split < 0 ? lines : lines.slice(0, split), tail = split < 0 ? [] : lines.slice(split + 1);
  const kept = [];   // the description without its starting rows
  // Used widgets first: their names are part of the data.
  tail.forEach((line, i) => {
    const m = /^\s*use\s+(?:"([^"]+)"|([\p{L}\p{N}_-]+))(?:\s+as\s+([\p{L}_][\p{L}\p{N}_]*))?/u.exec(line); if (!m) return;
    attempt(split + 1 + i, () => {
      const saved = m[1] || m[2], name = usable(m[3] || saved.replace(/[^\p{L}\p{N}_]+/gu, "_"));
      if (depth >= LIMITS.uses) fail("Saved widgets are used too deep inside each other.");
      if (!Object.hasOwn(uses, saved)) fail(`No saved widget is named ${saved}.${oneOf(saved, Object.keys(uses))} widget.library lists them.`);
      if (spec.data.some(d => d.name === name)) fail(`${name} is used twice. Give this one another name: use ${saved} as ${name}2.`);
      if (!read.has(saved)) { read.set(saved, null); read.set(saved, compile(uses[saved], {uses, depth: depth + 1, read})); }
      const inner = read.get(saved);
      if (!inner) fail(`${saved} uses itself.`);
      if (inner.errors.length) fail(`The saved widget ${saved} does not read: line ${inner.errors[0].line}: ${inner.errors[0].message}`);
      if (depth + 1 + inner.deep > LIMITS.uses) fail("Saved widgets are used too deep inside each other.");
      if (spec.used + 1 + inner.used > LIMITS.used) fail(`At most ${LIMITS.used} saved widgets in one, counting those inside them.`);
      spec.used += 1 + inner.used; spec.deep = Math.max(spec.deep, 1 + inner.deep);
      spec.data.push({kind: "widget", name, saved, spec: inner, label: inner.title || words(name)});
    });
  });
  // Data
  let list = null; const formulas = [], rows = [];
  head.forEach((line, i) => {
    const s = line.trim();
    if (!s) return;
    attempt(i, () => {
      if (/^#\s*/.test(s) && !spec.title) { spec.title = s.replace(/^#+\s*/, "").slice(0, 200); return; }
      if (/^[-*•](\s|$)/.test(s)) {
        if (!list) fail("A row needs its list above it: tasks(name, done check).");
        rows.push({index: i, list, text: s.slice(1).trim()}); return;
      }
      kept.push(s);
      // "budget = 1200" below its own line, or "before.items" with rows below, gives a starting value (how a saved widget keeps its data).
      const seed = /^([\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*)\s*(?:=\s*(.*))?$/u.exec(s);
      if (seed && (seed[1].includes(".") || spec.data.some(d => d.name === seed[1]))) {
        const def = findDef(spec, seed[1]);
        if (!def || def.kind === "formula" || def.kind === "widget") fail(`Nothing here is named ${seed[1]}.`);
        kept.pop();
        if (def.kind === "list") { list = {def, path: seed[1]}; spec.seeds[seed[1]] ||= []; }
        else spec.seeds[seed[1]] = toValue(def.type, readCell({...def, value: null}, seed[2] ?? ""));
        return;
      }
      const m = /^([\p{L}_][\p{L}\p{N}_]*)\s*\((.*)\)\s*(?:"((?:[^"\\]|\\.)*)")?$/u.exec(s);
      if (!m && /^[\p{L}_][\p{L}\p{N}_]*\s*\(/u.test(s)) fail("The list's bracket is not closed.");
      const name = m ? m[1] : NAME.exec(s)?.[0];
      if (Object.hasOwn(PARTS, name) && split < 0 && !m) fail(`Parts go after a line of ---.`);
      if (spec.data.some(d => d.name === name)) fail(`${name} is already used.`);
      if (!m) {
        const fields = parseFields(s, {lone: true}); list = null;
        for (const field of fields) {
          if (spec.data.some(d => d.name === field.name)) fail(`${field.name} is already used.`);
          if (field.formula !== undefined) { const def = {kind: "formula", ...field, type: field.type || ANY}; spec.data.push(def); formulas.push({def, index: i, list: null, declared: field.type}); }
          else spec.data.push({kind: "value", ...field});
        }
        return;
      }
      if (["id"].includes(name) || Object.hasOwn(WORD_VALUES, usable(name))) fail(`${name} cannot be a name.`);
      const def = {kind: "list", name, label: m[3] ?? words(name), columns: []};
      spec.data.push(def); list = {def, path: name};
      for (const part of splitTop(m[2], ",").filter(Boolean)) {
        // A column that does not read still holds its place, so its rows and uses are not reported as well.
        for (const field of attempt(i, () => { try { return parseFields(part); } catch (error) { error.part = part; throw error; } }) || [{name: NAME.exec(part)?.[0] || `column${def.columns.length + 1}`, label: "", type: {t: "any"}}]) {
          if (def.columns.some(c => c.name === field.name)) fail(`Two columns are named ${field.name}.`);
          if (field.formula !== undefined) { formulas.push({def: field, index: i, list: def, declared: field.type}); field.type ||= ANY; }
          def.columns.push(field);
        }
      }
      if (!def.columns.some(c => c.formula === undefined)) fail(`${name} needs at least one column: ${name}(name, done check).`);
      if (def.columns.length > LIMITS.columns) fail(`At most ${LIMITS.columns} columns.`);
    });
  });
  if (spec.data.length > LIMITS.lists) spec.errors.push({line: 1, text: "", message: `At most ${LIMITS.lists} lists and values.`});
  const phrases = spec.phrases = new Set();
  const eachType = f => { for (const d of spec.data) { if (d.type) f(d.type, d); for (const c of d.columns || []) f(c.type, c); } };
  eachType(type => { for (const o of type.options || []) if (/\s/.test(o.value)) phrases.add(o.value.toLowerCase()); });
  // Choices taken from another list's column.
  head.forEach((line, i) => { for (const d of spec.data) for (const f of [d, ...(d.columns || [])]) if (f.type?.from && !f.type.checked && line.includes(`${f.type.from.list}.${f.type.from.column}`)) attempt(i, () => {
    f.type.checked = true; const from = findDef(spec, f.type.from.list);
    if (from?.kind !== "list") fail(`${f.type.from.list} is not a list.${oneOf(f.type.from.list, listNames(spec))}`);
    if (!from.columns.some(c => c.name === f.type.from.column && !c.formula)) fail(`${from.name} has no column ${f.type.from.column}.${oneOf(f.type.from.column, from.columns.map(c => c.name))}`);
  }); });
  // Worked-out values may name each other in any order: two passes settle their types. One that does not read is blank.
  const start = def => def.type?.t === "any" ? `a type: ${def.name} text = ${def.formula}` : { date: "2026-12-28 or today+3", time: "9:30", check: "yes or no"}[def.type?.t] || numberExample(def.type);
  for (const {def, index} of formulas) attempt(index, () => { const r = new Reader(def.formula, phrases); def.expr = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} in ${def.name}. For a starting value write ${start(def)}.`); });
  for (const pass of [0, 1]) for (const {def, index, list: owner, declared} of formulas) if (def.expr) {
    const check = () => {
      def.expr = parseExpr(new Reader(def.formula, phrases));   // checking resolves names in place, so each pass starts fresh
      try { const type = checkExpr(def.expr, {spec, lists: owner ? [owner] : []}); def.type = declared || type; }
      catch (error) { if (error instanceof Mistake && def.expr.name) error.message += ` For a starting value write ${start(def)}.`; throw error; }
    };
    if (pass) { if (!attempt(index, () => { check(); return true; })) def.expr = {lit: null}; } else try { check(); } catch (error) { if (!(error instanceof Mistake)) throw error; }
  }
  for (const {def} of formulas) def.expr ||= {lit: null};
  checkLoops(spec, formulas, attempt);
  for (const {index, list: target, text: row} of rows) attempt(index, () => { (spec.seeds[target.path] ||= []).push(parseRow(target.def, row)); });
  // View
  const scope = {spec, lists: []}, stack = [{indent: -1, children: spec.view, node: {part: "column"}}];
  tail.forEach((line, i) => {
    if (!line.trim()) return;
    const index = split + 1 + i, indent = /^ */.exec(line)[0].length;
    kept.push(null);
    while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
    attempt(index, () => {
      const node = attemptPart(line.trim()), parent = stack.at(-1).node;
      if (node.part === "tab" && parent.part !== "tabs") fail(`tab goes inside tabs, two spaces in.`);
      if (parent.part === "tabs" && node.part !== "tab") fail(`tabs holds only tab "Name" lines.`);
      if (parent.leaf) fail(`${parent.part} holds no parts. Only row, column, tab and fold do.`);
      if (stack.length > LIMITS.depth) fail("Parts are nested too deep.");
      if (node.part === "use") { const name = node.as || node.saved.replace(/[^\p{L}\p{N}_]+/gu, "_"), def = spec.data.find(d => d.name === name && d.kind === "widget"); if (!def) return; node.name = name; node.def = def; node.label ??= def.label; }
      stack.at(-1).children.push(node);
      if (PARTS[node.part].children) node.children = [];
      stack.push({indent, children: node.children, node: node.children ? node : {part: node.part, leaf: true}});
    });
    function attemptPart(s) {
      try { return parsePart(s, spec, phrases, scope); }
      catch (error) { stack.push({indent, children: [], node: {part: "column"}}); throw error; }   // keep reading its children for their own mistakes
    }
  });
  if (!spec.view.length && !spec.errors.length) spec.view = spec.data.map(def => defaultPart(def, def.name));
  if (!spec.data.length && !spec.view.length && !spec.errors.length) spec.errors.push({line: 1, text: (lines[0] || "").slice(0, 80), message: "Nothing to show. Name a list or a value: items(name, done check)."});
  spec.text = [spec.title ? `# ${spec.title}` : "", ...kept.filter(Boolean), ...(split < 0 ? [] : ["---", ...tail.filter(l => l.trim()).map(l => l.trimEnd())])].filter(Boolean).join("\n");
  return spec;
}
/** The mistakes as one message an agent can act on. */
export const mistakes = errors => errors.map(e => `line ${e.line}${e.text ? ` (${e.text})` : ""}: ${e.message}`).join("\n");
export {Mistake};
