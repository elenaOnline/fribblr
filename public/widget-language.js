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
  datetime: {what: "a day and a time, YYYY-MM-DD HH:MM; also now, or a time alone for today", example: "started datetime"},
  rating: {what: "1 to 5 stars; rating 3 for another top", example: "taste rating"},
  tags: {what: "several short words, comma separated", example: "labels tags"},
  link: {what: "a web or mail address, with words before it if you like: Docs https://example.com", example: "site link"},
  progress: {what: "0 to 100 with a small bar, set by hand; or worked out as progress x of y", example: "done progress, read_so_far progress read of pages"},
  choice: {what: "one of a few options, written with |; a tone after : colours one; list.column offers that column's values; several columns share options after a colon", example: "status todo|doing|done:good, who people.name, mon tue wed: off|half|full"},
};
const TYPE_WORDS = {string: "text", textarea: "long", notes: "long", num: "number", int: "number", integer: "number", money: "number", checkbox: "check",
  bool: "check", boolean: "check", day: "date", stars: "rating", labels: "tags", clock: "time", timestamp: "datetime", moment: "datetime", duration: "number", url: "link", email: "link", percent: "progress", phone: "text"};

const TONE_CLAUSES = ["good", "warn", "bad"], LIST_CLAUSES = ["where", "sort", "show", "fixed", ...TONE_CLAUSES], ROW_CLAUSES = ["by", "total", "search"];
// Other words for a clause that can mean nothing else there.
const CLAUSE_WORDS = {columns: "show", cols: "show", filter: "where", order: "sort", totals: "total", readonly: "fixed", find: "search"};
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
  button: {group: "Actions", form: "button \"Label\" action; action", what: "does its actions when pressed. Actions: set x = expr; set L.column = expr where cond; add L a | {expr}; remove L where cond. Indented under a table, list or board it is on every row, where set column = expr and remove are about that row", clauses: [], example: "button \"Log it\" add log today | {weight}; set weight = 0"},
  use: {group: "Saved widgets", form: "use saved-name as short", what: "a saved widget as a part; its data is short.name, and rows for it can be written in this description: short.items, then - lines", clauses: ["as"], example: "use checklist as before \"Before you go\""},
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
  weekday: "weekday(date): its day, as Mon, Tue, …",
  week: "week(date): the Monday its week starts on; this week: week(day) = week(today)",
  month: "month(date): the first of its month; this month: month(day) = month(today)",
  ceil: "ceil(x): up to a whole number",
  floor: "floor(x): down to a whole number",
  choose: "choose(n, a, b, c): the n-th of them; choose(level, 1, 3, 7, 14)",
};
const FUNCTION_WORDS = {average: "avg", mean: "avg", total: "sum", length: "count", len: "count", minimum: "min", maximum: "max", roundup: "ceil", ceiling: "ceil", rounddown: "floor", switch: "choose", pick: "choose", dayname: "weekday", startofweek: "week", startofmonth: "month"};
/** Every part can also be shown only at times. */
const ANY_CLAUSES = ["when"];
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

const isMoment = v => typeof v === "string" && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(v) && isDay(v.slice(0, 10));
/** This minute, as a datetime is stored. */
export const now = () => { const d = new Date(); return `${isoDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isTime = v => typeof v === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v);
function readTime(input) {
  const s = String(input).toLowerCase().trim().replace(/\s+(?=[:.hapm])|(?<=[:.])\s+/g, ""), m = /^(\d{1,2})(?:[:.h ]?([0-5]\d))?(?::[0-5]\d)?h?(?:([ap])\.?m?\.?)?$/.exec({noon: "12:00", midnight: "0:00"}[s] || s);
  const hour = m && Number(m[1]);
  if (!m || (m[3] ? hour < 1 || hour > 12 : hour > 23)) fail(`"${input}" is not a time. Write HH:MM on a 24-hour clock, or 9:30pm.`);
  return `${pad(m[3] ? hour % 12 + (m[3] === "p" ? 12 : 0) : hour)}:${m[2] || "00"}`;
}
const minuteOf = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const clockAt = n => { const m = ((Math.round(n) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/** A datetime so many minutes on; null past the calendar. */
const addMinutes = (moment, n) => { const all = minuteOf(moment.slice(11)) + Math.round(n), day = addDays(moment.slice(0, 10), Math.floor(all / 1440)); return day && `${day}T${clockAt(all)}`; };
const addMonths = (iso, n) => { const [y, m, d] = iso.split("-").map(Number), at = y * 12 + m - 1 + Math.round(n), year = Math.floor(at / 12), month = at - year * 12; if (year < 1 || year > 9999) return null; return `${String(year).padStart(4, "0")}-${pad(month + 1)}-${pad(Math.min(d, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()))}`; };
function readMoment(input) {
  const s = String(input).trim(); if (/^now$/i.test(s)) return now(); if (isMoment(s)) return s;
  const m = /^(.*?)(?:\s+(?:at\s+)?|T(?=\d)|^)(\d{1,2}(?:[:.h]\d{2}(?::\d{2})?)?\s*(?:[ap]\.?m\.?)?)$/i.exec(s);
  try { return `${toValue({t: "date"}, m[1].replace(/,$/, "") || "today")}T${readTime(m[2])}`; } catch { fail(`"${s.slice(0, 60)}" is not a date and time. Write 2026-12-28 14:30, a time alone for today, or now.`); }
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
      if (isMoment(v)) return v.slice(0, 10);
      const s = String(v).toLowerCase().trim(), rel = /^(?:today)?\s*(?:([+-])\s*(\d+))?$/.exec(s);
      const day = addDays(today(), s === "tomorrow" ? 1 : s === "yesterday" ? -1 : rel ? Number(`${rel[1] || ""}${rel[2] || 0}`) : NaN);
      return day ?? fail(`"${String(v).slice(0, 60)}" is not a date. Write 2026-12-28, today or today+3.`);
    }
    case "time": return isTime(v) ? v : /^now$/i.test(v) ? now().slice(11) : isMoment(v) ? v.slice(11) : readTime(v);
    case "datetime": return readMoment(v);
    case "link": return readLink(v);
    case "tags": return (Array.isArray(v) ? v : String(v).split(",")).map(s => String(s).trim()).filter(Boolean).slice(0, 50);
    case "choice": {
      if (type.from) return String(v);
      const hit = optionOf(type, v) || optionOf(type, String(v).replace(/^"(.*)"$/, "$1"));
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
const CLOCKED = ["date", "time", "datetime"];   // "today" and "now" are kept as words until they are asked for
export function initialValue(def) {
  const {type} = def;
  if (def.value !== undefined) return CLOCKED.includes(type.t) ? toValue(type, def.value) : structuredClone(def.value);   // "= today" is the day it is asked for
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
  if (isMoment(value)) return `${showDay(value.slice(0, 10))} ${value.slice(11)}`;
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

const TOKEN = /\s*(?:(?<day>\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2})?(?![\d-]))|(\d+(?:\.\d+)?(?![\d.]*:\d)|\.\d+)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|(\p{L}[\p{L}\p{N}_]*(?:\.\p{L}[\p{L}\p{N}_]*)*|_[\p{L}\p{N}_]*)|(<=|>=|!=|<>|==|&&|\|\||[-+*\/=<>(),;%{}!])|(\d{1,2}:\d{2}))/uy;
function tokens(text) {
  const out = []; TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.length) {
    if (/^\s*$/.test(text.slice(TOKEN.lastIndex))) break;
    const start = TOKEN.lastIndex, m = TOKEN.exec(text);
    if (!m) fail(`Cannot read ${JSON.stringify(text.slice(start).trim().slice(0, 24))}.`);
    const at = m.index + m[0].length - m[0].trimStart().length;
    if (m[1] !== undefined) { if (!isDay(m[1]) && !isMoment(m[1])) fail(`${m[1]} is not a date.`); out.push({k: "str", v: m[1], at}); }
    else if (m[2] !== undefined) out.push({k: "num", v: Number(m[2]), at});
    else if (m[3] !== undefined || m[4] !== undefined) out.push({k: "str", v: (m[3] ?? m[4]).replace(/\\n/g, "\n").replace(/\\(.)/g, "$1"), at});
    else if (m[5] !== undefined) out.push({k: "word", v: m[5], at});
    else if (m[7] !== undefined) out.push({k: "str", v: readTime(m[7]), at});
    else out.push({k: "op", v: {"==": "=", "<>": "!=", "&&": "and", "||": "or", "!": "not"}[m[6]] || m[6], at});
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
const SPANS = /^(?:minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)$/;
const WORD_VALUES = {yes: true, no: false, true: true, false: false, empty: null, none: null, null: null, blank: null};
function parseAtom(r) {
  const t = r.next();
  if (!t) fail("The expression stops too early.");
  if (t.k === "num") {
    if (r.is("%", "op")) { r.next(); return {lit: t.v / 100}; }
    const unit = r.peek(); if (unit?.k === "word" && SPANS.test(unit.v) && !(r.peek(1)?.v === "(" && r.peek(1).k === "op")) { r.next(); return {lit: t.v, count: t.v, said: unit.v}; }   // 1 month, 2 weeks, 30 minutes
    return {lit: t.v};
  }
  if (t.k === "str") return {lit: t.v};
  if (t.v === "(") { const e = parseExpr(r); r.need(")", "to close the bracket"); return e; }
  if (t.k !== "word") fail(`Expected a name, number or "text", not ${JSON.stringify(String(t.v))}.`);
  if (r.is("(", "op")) {
    if (["today", "now"].includes(t.v) && r.peek(1)?.v === ")") { r.next(); r.next(); return {name: t.v, word: t.v}; }
    const fn = Object.hasOwn(FUNCTION_WORDS, t.v) ? FUNCTION_WORDS[t.v] : t.v;
    if (!Object.hasOwn(FUNCTIONS, fn)) fail(`No function ${t.v}().${oneOf(t.v, Object.keys(FUNCTIONS))}`);
    r.next();
    const call = {fn, args: []};
    while (!r.take(")")) {
      if (r.end) fail(`${t.v}( is not closed.`);
      call.args.push(parseExpr(r));
      if (!call.where && r.take("where")) call.where = parseExpr(r); if (!call.sort && r.take("sort")) call.sort = parseSort(r);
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
/** "due", "-stars", "stars desc". Several with `many`, each deciding between rows the ones before leave level: {column, desc, more: [{column, desc}]}. */
function parseSort(r, {many = false} = {}) {
  const one = () => {
    const down = r.take("-"), t = r.next();
    if (t?.k !== "word") fail("sort needs a column name.");
    const desc = down || r.take("desc") || r.take("descending"); if (!desc) r.take("asc") || r.take("ascending");
    return {column: t.v, desc};
  };
  if (r.is("by", "word") && r.peek(1) && r.peek(1).k !== "str") r.next();
  const sort = one(); while (many && r.take(",")) (sort.more ||= []).push(one());
  return sort;
}

const NUM = {t: "number"}, TEXT = {t: "text"}, CHECK = {t: "check"}, DATE = {t: "date"}, TIME = {t: "time"}, MOMENT = {t: "datetime"}, ANY = {t: "any"};
// What a unit is worth: minutes for a time, days (or months) for a date. A number without one is minutes or days.
const MINUTES = {min: 1, mins: 1, minute: 1, minutes: 1, m: 1, h: 60, hr: 60, hrs: 60, hour: 60, hours: 60, s: 1 / 60, sec: 1 / 60, d: 1440, day: 1440, days: 1440};
const DAYS = {d: 1, day: 1, days: 1, w: 7, wk: 7, week: 7, weeks: 7}, MONTHS_IN = {mo: 1, month: 1, months: 1, y: 12, yr: 12, year: 12, years: 12};
const worth = (table, unit) => Object.hasOwn(table, String(unit ?? "").toLowerCase()) ? table[String(unit).toLowerCase()] : undefined;
const isWhen = type => ["date", "time", "datetime"].includes(type?.t);
/** Minutes given where hours are asked for (and the like) are turned into them; anything else stays as it is. */
function inUnit(e, from, to) {
  // "day date = start": a datetime put where a day or a time goes is that part of it.
  if (["datetime", "any"].includes(from?.t) && ["date", "time"].includes(to?.t)) return {part: to.t, a: e};
  const a = from?.t === "number" && worth(MINUTES, from.unit), b = to?.t === "number" && worth(MINUTES, to.unit);
  return a && b && a !== b ? {op: "*", a: e, b: {lit: a / b}} : e;
}
/** Two of date, time and datetime side by side: a datetime gives the part the other one is. */
function alongside(e, a, b) {
  for (const [side, type, other] of [["a", a, b], ["b", b, a]]) if (type?.t === "datetime" && ["date", "time"].includes(other?.t)) e[side] = {part: other.t, a: e[side]};
}
// scope: {spec, lists: [def, …]} innermost list last. Resolves every name in place and returns the expression's type.
/** "2 hours" beside a number of minutes, or of hours: told in the other side's unit. Beside a bare number nobody can say which it is. */
function fitSpan(e, a, b) {
  for (const [node, other, side] of [[e.a, b, e.b], [e.b, a, e.a]]) {
    if (!node?.said || other?.t !== "number" || side.said || Object.hasOwn(MONTHS_IN, node.said)) continue;
    const per = worth(MINUTES, other.unit) || worth(DAYS, other.unit) * 1440, mine = worth(MINUTES, node.said) || worth(DAYS, node.said) * 1440;
    if (per) node.lit = node.count * mine / per;
    else if (mine < 1440) fail(`${side.word || "That number"} has no unit, so ${node.count} ${node.said} cannot go beside it. Write the number alone, or give it one: ${side.name || "length"} number min.`);
  }
}
/** What of the clock a widget shows: "minute" where it reads `now`, "day" where it reads `today`. A button's own reading does not count: that is done when it is pressed. */
const readsClock = (scope, turn) => { if (!scope.action && scope.spec.clock !== "minute") scope.spec.clock = turn; };
function checkExpr(e, scope, want = null) {
  if (e.said) {
    const months = worth(MONTHS_IN, e.said), days = worth(DAYS, e.said);
    e.lit = e.count * (months || days || worth(MINUTES, e.said)); return {t: "number", unit: months ? "months" : days ? "days" : "min"};
  }
  if (Object.hasOwn(e, "lit")) {
    if (e.word && want?.t === "choice") { const hit = optionOf(want, e.word); if (hit) { e.lit = hit.value; return want; } }
    if (typeof e.lit === "string" && want?.t === "choice" && !want.from) {
      const hit = optionOf(want, e.lit); if (!hit) fail(`"${e.lit}" is not an option here.${oneOf(e.lit, want.options.map(o => o.value))}`);
      e.lit = hit.value; return want;
    }
    if (want?.t === "time" && !isBlank(e.lit) && typeof e.lit !== "boolean") e.lit = readTime(e.lit);   // at < 9 as well as at < 9:30
    return typeof e.lit === "number" ? NUM : typeof e.lit === "boolean" ? CHECK : e.lit === null ? ANY : isDay(e.lit) ? DATE : isMoment(e.lit) ? MOMENT : isTime(e.lit) ? TIME : TEXT;
  }
  if (e.fn) return checkCall(e, scope);
  if (e.op) {
    if (["=", "!="].includes(e.op)) {
      // A choice on one side makes a bare word on the other one of its options.
      const quiet = x => { try { return typeOfName(x, scope); } catch { return null; } };
      const ta = quiet(e.a), tb = quiet(e.b);
      let a, b;
      for (const [node, other] of [[e.a, e.b], [e.b, e.a]]) if (node?.fn === "weekday" && other.name && !quiet(other) && /^(?:mon|tue|wed|thu|fri|sat|sun)(?:day|sday|nesday|rsday|urday)?$/i.test(other.name)) { other.lit = other.name; other.name = null; }
      if (ta?.t === "choice" || ta && tb?.t !== "choice") { a = checkExpr(e.a, scope); b = checkExpr(e.b, scope, a); }
      else { b = checkExpr(e.b, scope); a = checkExpr(e.a, scope, b); }
      namedDay(e, a, b); fitSpan(e, a, b); alongside(e, a, b); return CHECK;
    }
    const a = checkExpr(e.a, scope), b = e.b && checkExpr(e.b, scope);
    if (["<", ">", "<=", ">="].includes(e.op)) { const other = a.t === "time" ? e.b : b.t === "time" ? e.a : null; if (other && Object.hasOwn(other, "lit")) checkExpr(other, scope, TIME); fitSpan(e, a, b); alongside(e, a, b); }   // only a literal turns into a time; checking a formula again at each level doubles the work each time
    if (["and", "or", "not"].includes(e.op) || ["<", ">", "<=", ">="].includes(e.op)) return CHECK;
    for (const t of [a, b]) if (t && ["choice", "tags"].includes(t.t)) fail(`${e.op === "neg" ? "-" : e.op} needs numbers; ${t.t === "tags" ? "tags are" : "a choice is"} not one.`);
    const texts = e.op === "+" && [a.t, b.t].includes("text");
    if (["+", "-"].includes(e.op) && !texts && [a, b].some(t => t.t === "time" || t.t === "datetime")) return checkClock(e, a, b);
    if (!texts) for (const t of [a, b]) if (t && ["time", "datetime", "link"].includes(t.t)) fail(`${e.op === "neg" ? "-" : e.op} needs numbers; a ${t.t} is not one.${t.t === "link" ? "" : " A time can take + or - minutes, and one time minus another gives minutes."}`);
    if (e.op === "+" || e.op === "-") {
      const step = a.t === "date" ? b : b?.t === "date" ? a : null, months = step?.t === "number" && worth(MONTHS_IN, step.unit), weeks = step?.t === "number" && worth(DAYS, step.unit);
      if (months) e.months = months; else if (weeks > 1) e.scale = weeks;
      if (a.t === "date" && b?.t === "date") return NUM;
      if (a.t === "date" || b?.t === "date") return DATE;
      if (e.op === "+" && (a.t === "text" || b.t === "text")) return TEXT;
      fitSpan(e, a, b);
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
  if (e.word === "today") { e.today = true; readsClock(scope, "day"); return DATE; }
  if (e.word === "now") { e.now = true; readsClock(scope, "minute"); return MOMENT; }
  if (/^this\./.test(e.word)) fail(scope.lists.length ? `${scope.lists[0].name} has no column ${e.word.slice(5)}.${oneOf(e.word.slice(5), scope.lists[0].columns.map(c => c.name))}` : `${e.word}: "this" is the row a column or a row's button belongs to; there is none here.`);
  // A bare word that is an option somewhere in reach.
  for (const def of [...[...scope.lists].reverse().flatMap(l => l.columns), ...scope.spec.data]) {
    const hit = def.type?.t === "choice" && optionOf(def.type, e.word); if (hit) { e.lit = hit.value; return TEXT; }
  }
  if (want?.t === "choice" && !want.from) fail(`${e.word} is not an option here.${oneOf(e.word, want.options.map(o => o.value))}`);
  const def = findDef(scope.spec, e.word);
  if (def?.kind === "list") fail(`${e.word} is a list; count it with count(${e.word}), or name a column inside sum, avg, min, max or first.`);
  const names = [...scope.lists.flatMap(l => l.columns.map(c => c.name)), ...scope.spec.data.filter(d => d.kind !== "list" && d.kind !== "widget").map(d => d.name)];
  // who = Ana: beside a text, a word with a capital that is near no name is that word.
  if ((["text", "long"].includes(want?.t) || want?.from) && /^\p{Lu}[^.]*$/u.test(e.word) && !near(e.word, names)) { e.lit = e.word; return TEXT; }
  fail(`Nothing is named ${e.word}.${oneOf(e.word, names)} Words need quotes: "${e.word}".`);
}
/** + and − with a time or a datetime in them: minutes moved, or the minutes between two. */
function checkClock(e, a, b) {
  const clock = t => t.t === "time" || t.t === "datetime", sign = e.op;
  if (clock(a) && clock(b) || sign === "-" && isWhen(a) && isWhen(b)) {
    if (sign === "+") fail("Two times cannot be added. A time takes + or - minutes; one time minus another gives minutes.");
    if ([a.t, b.t].includes("date") && [a.t, b.t].includes("time")) fail("A date and a time have nothing between them. Use two times, or two datetimes.");
    alongside(e, a, b); e.span = [a.t, b.t].includes("date") ? "days" : "minutes";
    return e.span === "days" ? NUM : {t: "number", unit: "min"};
  }
  if (a.t === "date" || b.t === "date") { e.join = true; return MOMENT; }   // a day + a time
  const [at, step] = clock(a) ? [a, b] : [b, a];
  if (sign === "-" && !clock(a)) fail("A number minus a time means nothing. Write time - minutes.");
  if (!["number", "any", "rating", "check"].includes(step.t)) fail(`${sign} on a ${at.t} takes minutes, not ${step.t === "text" ? "text" : `a ${step.t}`}.`);
  const scale = step.unit ? worth(MINUTES, step.unit) : 1;
  if (!scale) fail(`${sign} on a ${at.t} takes minutes or hours; ${step.unit} is neither.`);
  e.clock = at.t; e.scale = scale; return at.t === "time" ? TIME : MOMENT;
}
// The type of a plain name, resolving it on the node (e.at); null when it is not one.
function typeOfName(e, scope) {
  if (!e.name || Object.hasOwn(e, "lit")) return null;
  const dot = e.name.lastIndexOf(".");
  // "this.start" inside a sum over the same list: the row the column (or the row's button) belongs to.
  if (e.name.startsWith("this.") && scope.lists.length) { const column = scope.lists[0].columns.find(c => c.name === e.name.slice(5)); if (column) { e.at = {level: 0, column: column.name, of: column}; return column.type; } }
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
  if (LIST_FUNCTIONS.has(e.fn) && e.args.length === 1 && e.args[0].name?.includes(".")) {   // sum(costs.actual) is sum(costs, actual)
    const {name} = e.args[0], cut = name.lastIndexOf("."), of = findDef(scope.spec, name.slice(0, cut)), column = of?.kind === "list" && !scope.lists.some(l => l.name === of.name) && of.columns.find(c => c.name === name.slice(cut + 1)), ref = column && {name: column.name, word: column.name};
    if (column && e.fn !== "count") e.args = [{name: name.slice(0, cut), word: name.slice(0, cut)}, ref];
    else if (column && !e.where) { e.args = [{name: name.slice(0, cut), word: name.slice(0, cut)}]; e.where = column.type.t === "check" ? ref : {op: "!=", a: ref, b: {lit: null}}; }
  }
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
  if (["days", "weekday", "week", "month"].includes(e.fn)) { if (!["date", "datetime", "any"].includes(types[0].t)) fail(`${e.fn}() needs a date.`); if (e.fn === "days") readsClock(scope, "day"); return e.fn === "days" ? NUM : e.fn === "weekday" ? TEXT : DATE; }
  if (["ceil", "floor"].includes(e.fn)) { if (!["number", "rating", "any"].includes(types[0].t)) fail(`${e.fn}() needs a number.`); return {t: "number", unit: types[0].unit}; }
  if (e.fn === "choose") { need(2); return types.slice(1).find(t => t.t !== "any") || types[1]; }
  return types[0].t === "rating" || types[0].t === "check" ? NUM : types[0];
}
/** weekday(day) = Monday: the day is said in full where the other side says it so. */
function namedDay(e, a, b) { for (const [node, other, side] of [[e.a, b, e.b], [e.b, a, e.a]]) if (node?.fn === "weekday" && (/^\p{L}+day$/iu.test(String(side.lit ?? side.word ?? "")) || other?.options?.some(o => /day$/i.test(o.value)))) node.full = true; }
const partsOf = e => [e.a, e.b, e.where, ...(e.args || [])].filter(Boolean);
/** Whether an expression names a column of a row outside `level`: then it differs from one of those rows to the next. */
const looksOut = (e, level) => e.at ? e.at.level < level : partsOf(e).some(x => looksOut(x, level));
/** A condition given on its own, checked as it would be on a part that shows the list. */
export function condition(spec, list, text) {
  const r = new Reader(text, spec.phrases), e = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))}.`);
  checkExpr(e, {spec, lists: [list]}); return e;
}
const listNames = spec => { const out = []; const walk = (s, prefix) => { for (const d of s.data) { if (d.kind === "list") out.push(prefix + d.name); if (d.kind === "widget") walk(d.spec, `${prefix}${d.name}.`); } }; walk(spec, ""); return out; };
function checkSort(sort, list) { for (const each of sort.more || []) checkSort(each, list); if (!list.columns.some(c => c.name === sort.column)) fail(`${list.name} has no column ${sort.column}.${oneOf(sort.column, list.columns.map(c => c.name))}`); }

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
  if (e.now) return scope.pass.now ||= now();   // one minute for the whole drawing
  if (e.part) { const v = run(e.a, scope); return !isMoment(v) ? v : e.part === "time" ? v.slice(11) : v.slice(0, 10); }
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
    case "+": case "-":
      if (e.span) return isBlank(a) || isBlank(b) ? null : e.span === "days" ? dayNumber(a) - dayNumber(b) : between(a, b);
      if (e.join) { const [day, time] = isDay(a) ? [a, b] : [b, a]; return isDay(day) && isTime(time) ? `${day}T${time}` : null; }
      if (e.clock) { const [at, step] = isTime(a) || isMoment(a) ? [a, b] : [b, a], by = number(step) * e.scale * (e.op === "-" ? -1 : 1); return isBlank(at) ? null : isMoment(at) ? addMinutes(at, by) : isTime(at) ? clockAt(minuteOf(at) + by) : null; }
      if (e.months && (isDay(a) || isDay(b))) return isDay(a) ? addMonths(a, number(b) * e.months * (e.op === "-" ? -1 : 1)) : addMonths(b, number(a) * e.months);
      if (e.scale && (isDay(a) || isDay(b))) return isDay(a) ? addDays(a, Math.round(number(b) * e.scale) * (e.op === "-" ? -1 : 1)) : addDays(b, Math.round(number(a) * e.scale));
      if (e.op === "-") {
        if (isDay(a) && isDay(b)) return dayNumber(a) - dayNumber(b);
        return isDay(a) ? addDays(a, -Math.round(number(b))) : isBlank(a) && typeof b === "string" ? null : number(a) - number(b);
      }
      if (isDay(a) || isDay(b)) return isDay(a) ? addDays(a, Math.round(number(b))) : addDays(b, Math.round(number(a)));
      return typeof a === "string" || typeof b === "string" ? show(a) + show(b) : number(a) + number(b);
  }
  return null;
}
/** Minutes from b to a: two times of one day (negative when a is the earlier), or two datetimes. */
const between = (a, b) => isMoment(a) && isMoment(b) ? (dayNumber(a.slice(0, 10)) - dayNumber(b.slice(0, 10))) * 1440 + minuteOf(a.slice(11)) - minuteOf(b.slice(11)) : isTime(a) && isTime(b) ? minuteOf(a) - minuteOf(b) : null;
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
    // Options sort in the order they are written, not by letter.
    const by = [sort, ...(sort.more || [])].map(({column: name, desc}) => ({desc, column: def.columns.find(c => c.name === name)}));
    const key = (column, value) => column.type.t === "link" ? show(value, column.type) : column.type.t === "choice" && column.type.options ? (i => i < 0 ? null : i)(column.type.options.findIndex(o => o.value === value)) : value;
    out = out.map(entry => ({...entry, keys: by.map(({column}) => key(column, rowValue(def, column, entry.row, scope)))}));
    out.sort((a, b) => { for (const [i, {desc}] of by.entries()) { const x = a.keys[i], y = b.keys[i], d = order(x, y); if (d) return desc && !isBlank(x) && !isBlank(y) ? -d : d; } return a.index - b.index; });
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
  if (["days", "weekday", "week", "month"].includes(e.fn)) {
    const day = isMoment(values[0]) ? values[0].slice(0, 10) : values[0]; if (!isDay(day)) return null;
    const n = (dayNumber(day) + 3) % 7, at = (n + 7) % 7;   // 0 is Monday; 1 January 1970 was a Thursday
    return e.fn === "days" ? dayNumber(day) - dayNumber(today()) : e.fn === "week" ? addDays(day, -at) : e.fn === "month" ? `${day.slice(0, 8)}01` : (name => e.full ? name : name.slice(0, 3))(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][at]);
  }
  if (e.fn === "ceil" || e.fn === "floor") return isBlank(values[0]) ? null : Math[e.fn](Math.round(number(values[0]) * 1e9) / 1e9);
  if (e.fn === "choose") return isBlank(values[0]) ? null : values[Math.round(number(values[0]))] ?? null;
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
/** A label's {expr} parts, read and checked: {words}, or nothing when it is plain. */
function labelWords(label, phrases, scope) {
  if (typeof label !== "string" || !/\{[^{}]+\}/.test(label)) return null;
  const parts = parseWords(label, phrases); for (const e of parts) if (typeof e !== "string") e.type = checkExpr(e, scope);
  return parts;
}
/** What a column, a value or a part is called now: its label, with any {expr} in it worked out. */
export const sayLabel = (x, scope) => x.labelWords ? sayWords(x.labelWords, scope.rows?.length ? {...scope, rows: []} : scope).trim() || words(x.name || "") || "–" : x.label;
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
/** "{if(late, "Late", "Fine")}": the quotes inside braces are marked as the words' own, so that they do not end them. */
const BRACED = /"(?:[^"\\{]|\\.|\{(?:[^{}"\\]|\\.|"[^"{}\\]*")*\}|\{)*"/g, wordsWithin = line => line.replace(BRACED, all => all.replace(/\{[^{}]*\}/g, inside => inside.replace(/(?<!\\)"/g, '\\"')));
const LABEL = '"((?:[^"\\\\]|\\\\.)*)"', LABEL_LAST = new RegExp(`^(.*\\S)\\s+${LABEL}$`), LABEL_EARLY = new RegExp(`^((?:"(?:[^"\\\\]|\\\\.)*"|[^"=])*?(?<![\\s|:]))\\s+${LABEL}(?=\\s*=|\\s+[^\\s|:])\\s*(.*)$`);
/** Takes the "Label" off a line: at its end, or before the type or the starting value. */
function takeLabel(text) {
  let s = text, label;
  const last = LABEL_LAST.exec(s); if (last && !/[=+\-*/<>(,|:]\s*$/.test(last[1])) { s = last[1]; label = last[2]; }
  const early = LABEL_EARLY.exec(s); if (early) { if (label !== undefined) fail(`Two labels, "${early[2]}" and "${label}". Keep one.`); s = `${early[1]} ${early[3]}`; label = early[2]; }
  return [s, label];
}
/** A lone value written without its type, when what is written can only be one thing: {type, value}. */
function plainValue(text) {
  const quoted = /^"((?:[^"\\]|\\.)*)"$/.exec(text); if (quoted) return {type: {t: "text"}, value: quoted[1].replace(/\\(.)/g, "$1")};
  if (isDay(text)) return {type: {t: "date"}, value: text};
  if (/^\d{1,2}:\d{2}$/.test(text)) return {type: {t: "time"}, value: readTime(text)};
  if (/^(?:yes|no|true|false)$/i.test(text)) return {type: {t: "check"}, value: /^(?:yes|true)$/i.test(text)};
  const m = /^(-?)([$€£¥₹₩]?)([\d.,]*\d)\s*(%|\p{L}{1,10})?$/u.exec(text), n = m && readNumber(m[1] + m[3]);
  return m && n !== null && !(m[2] && m[4]) ? {type: {t: "number", ...(m[2] || m[4] ? {unit: m[2] || m[4]} : {})}, value: n} : null;
}
function parseField(text, {lone = false} = {}) {
  let [s, label] = takeLabel(text.trim()), kept = false;
  const name = NAME.exec(s)?.[0];
  if (!name) fail(`Expected a name, not ${JSON.stringify(s.slice(0, 24))}. Names are one word: due_date.`);
  usable(name);
  if (Object.hasOwn(WORD_VALUES, name) || ["and", "or", "not", "where", "today", "id"].includes(name)) fail(`${name} cannot be a name; it already means something.`);
  let rest = s.slice(name.length);
  if (name === "kept" && !rest.trim()) fail("kept goes after what it keeps: day kept for a column, days(…) kept for a whole list.");
  if (rest && !/^[\s=:]/.test(rest)) fail(`Cannot read ${JSON.stringify(rest.trim().slice(0, 24))} after ${name}.`);
  rest = rest.replace(/^\s*:(?!\S*\|)/, " ");
  const eq = /(^|\s)=(?!=)\s*/.exec(rest);
  let typeText = (eq ? rest.slice(0, eq.index) : rest).trim(); const after = eq ? rest.slice(eq.index + eq[0].length).trim() : null;
  // "day kept": it belongs to the form, and a saved copy keeps it.
  if (/(?:^|\s)kept$/.test(typeText)) { kept = true; typeText = typeText.slice(0, -4).trim(); } else if (/^kept\s/.test(typeText)) { kept = true; typeText = typeText.slice(4).trim(); }
  const keep = kept ? {kept} : {};
  if (after !== null && !typeText) { const given = plainValue(after) || (!lone && /^(?:today(?:\s*[-+]\s*\d+)?|now)$/i.test(after) ? {type: {t: /^now$/i.test(after) ? "datetime" : "date"}, value: after.toLowerCase().replace(/\s+/g, "")} : null); return {name, label: label ?? words(name), ...(given || {formula: after}), lone, labelled: label !== undefined, ...keep}; }
  // "done progress read of pages" is worked out, as the progress part's "x of y" is.
  const share = /^(?:progress|percent)\s+(.+?)\s+of\s+(.+)$/.exec(typeText);
  if (share) { if (after !== null) fail(`${name} is worked out; it takes no starting value.`); return {name, label: label ?? words(name), formula: `100 * (${share[1]}) / (${share[2]})`, type: parseType("progress"), lone, labelled: label !== undefined}; }
  let type;
  try { type = parseType(typeText); }
  catch (error) { const all = [name, ...typeText.split(/\s+/)]; if (error instanceof Mistake && all.length < 5 && all.every(w => NAME.exec(w)?.[0] === w) && !near(all.at(-1), Object.keys(TYPES))) error.message += ` If it belongs to the name, join it: ${all.join("_")}.`; throw error; }
  const def = {name, label: label ?? words(name), type, lone, labelled: label !== undefined, ...keep};
  if (after === null) return def;
  // "hours number h = minutes / 60": not a value, so it is worked out, and shown as the type says. "= done" names a column.
  const given = after.replace(/^"(.*)"$/, "$1"), worked = () => ({name, label: def.label, formula: after, type, lone, labelled: def.labelled});
  if (type.t === "check" && after === "done" || ["text", "choice"].includes(type.t) && new RegExp(`^(?:${Object.keys(FUNCTIONS).join("|")})\\(.*\\)$`).test(after)) return worked();
  if (type.t === "datetime" && /^now\b.*[-+]/.test(after)) return worked();
  try { def.value = toValue(type, given); if (type.t === "date" && !isDay(given) || /^now$/i.test(given) && ["time", "datetime"].includes(type.t)) def.value = given.toLowerCase(); return def; }
  catch (error) { if (error instanceof Mistake && ["number", "rating", "check", "date", "time", "datetime"].includes(type.t) && isFormula(after, type)) return worked(); throw error; }
}
// "12 kg", "5%" and "1.2.3" are values written wrong; what has a name, a bracket or a sum in it is worked out.
const isFormula = (text, {t}) => !/^[^\p{L}(]?[\d.,: ]*\d\s*[\p{L}%]*$/u.test(text) && !/^"[^"]*"$/.test(text) && (t === "date" || t === "time" || t === "datetime" ? /[\p{L}(]|^(?:\d{4}-\d\d-\d\d|\d{1,2}:\d\d)\s*[-+]/u : /[\p{L}(*/+]|\d\s*-/u).test(text);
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
const cellsOf = (def, text) => { const tick = /^\[([ xX]?)\]\s*/.exec(text); return (tick && def.columns.some(c => c.type.t === "check" && !c.expr) ? text.slice(tick[0].length) : text).split(BAR); };
/** Whether a row leaves a blank cell for each worked-out column, as a table on paper would: "a | 2 | | x". Then its other rows do too. */
function leavesGaps(def, text) {
  if (!def.columns.some(c => c.formula !== undefined) || /^\[[ xX]?\]/.test(text)) return false;
  const cells = cellsOf(def, text), own = def.columns.filter(c => c.formula === undefined).length;
  return cells.length > own && cells.length <= def.columns.length && def.columns.every((c, i) => c.formula === undefined || i >= cells.length || isBlank(cells[i].trim())) && def.columns.some((c, i) => c.formula !== undefined && i < cells.length);
}
/** The same with no cell too many to show it: "9:00 | | Write | 90" for start, end = …, activity, minutes and a check left off. */
const mayLeaveGaps = (def, text) => { const cells = cellsOf(def, text); return def.columns.some((c, i) => c.formula !== undefined && i < cells.length) && def.columns.every((c, i) => c.formula === undefined || i >= cells.length || isBlank(cells[i].trim())); };
const reads = (def, text, gaps) => { try { parseRow(def, text, {gaps}); return true; } catch (error) { if (error instanceof Mistake) return false; throw error; } };
/** How a list's written rows are read: with a blank cell for each worked-out column when one shows it, or when more of them read so. `unsure`: both ways read, and no row settles it. */
function rowsLeaveGaps(def, texts) {
  if (!def.columns.some(c => c.formula !== undefined)) return {gaps: false};
  if (texts.some(text => leavesGaps(def, text))) return {gaps: true};
  if (!texts.some(text => mayLeaveGaps(def, text))) return {gaps: false};
  const plain = texts.filter(text => reads(def, text, false)).length, spaced = texts.filter(text => reads(def, text, true)).length;
  return {gaps: spaced > plain, unsure: spaced === plain && spaced === texts.length};
}
/** Which cell was taken for which column, where a worked-out column could have shifted them. */
const readAs = (def, columns, cells) => { const worked = def.columns.filter(c => c.formula !== undefined).map(c => c.name); return worked.length ? ` ${worked.join(" and ")} ${worked.length > 1 ? "are" : "is"} worked out and ${worked.length > 1 ? "take" : "takes"} no cell, so the row was read as ${columns.slice(0, cells.length).map((c, i) => `${c.name}: ${isBlank(String(cells[i] ?? "").trim()) ? "blank" : String(cells[i]).trim()}`).join(" | ")}.` : ""; };
export function parseRow(def, input, {phrases, scope, gaps} = {}) {
  // One row on its own: as it reads, and if it does not, with its blank cells taken for the worked-out columns.
  if (gaps === undefined && typeof input === "string") {
    gaps = leavesGaps(def, input);
    if (!gaps && mayLeaveGaps(def, input)) try { return parseRow(def, input, {phrases, scope, gaps}); } catch (error) { if (!(error instanceof Mistake)) throw error; try { return parseRow(def, input, {phrases, scope, gaps: true}); } catch { throw error; } }
  }
  const own = def.columns.filter(c => !c.expr), row = {};
  if (input && typeof input === "object" && !Array.isArray(input)) {
    for (const [key, value] of Object.entries(input)) {
      if (key === "id") continue;
      const column = own.find(c => c.name === key);
      if (!column) fail(def.columns.some(c => c.name === key) ? `${key} is worked out; it cannot be set.` : `${def.name} has no column ${key}.${oneOf(key, own.map(c => c.name))}`);
      row[key] = cellValue(column, value);
    }
  } else {
    let cells = input, columns = own, said = input; const all = () => def.columns.filter(c => c.formula !== undefined || columns.includes(c));
    if (!Array.isArray(cells)) {
      let text = String(input).trim();
      const tick = /^\[([ xX]?)\]\s*/.exec(text), box = tick && own.find(c => c.type.t === "check"), written = (raw, i) => i ? raw.trim() : raw.trim().replace(/^\\(?=\[[ xX]?\])/, "");
      if (box) { row[box.name] = /x/i.test(tick[1]); columns = own.filter(c => c !== box); text = text.slice(tick[0].length); }
      let written_cells = text.split(BAR);
      if (gaps) { const full = written_cells.findIndex((c, i) => all()[i]?.formula !== undefined && !isBlank(c.trim())); if (full >= 0) fail(`${all()[full].name} is worked out, so it takes no cell: ${own.map(c => c.name).join(" | ")}.`); written_cells = written_cells.filter((_, i) => all()[i]?.formula === undefined); }
      said = written_cells;
      cells = written_cells.map((raw, i) => isBlank(written(raw, i)) ? "" : columns[i] ? readCell(columns[i], written(raw, i)) : written(raw, i));
    }
    if (cells.length > columns.length && cells.slice(columns.length).some(c => !isBlank(c)))
      fail(`${cells.length} cells for ${columns.length} column${columns.length === 1 ? "" : "s"}: ${columns.map(c => c.name).join(" | ")}.${def.columns.length > own.length ? " Worked-out columns take no cell." : ""}`);
    try { cells.slice(0, columns.length).forEach((value, i) => {
      if (value === null && !Array.isArray(input)) row[columns[i].name] = cellValue(columns[i], null);   // written `blank`
      if (isBlank(value)) return;
      const inserted = phrases !== undefined && typeof value === "string" && /\{[^}]*\}/.test(value);
      const {name, type} = columns[i];
      row[name] = inserted ? {words: parseWords(value, phrases)} : cellValue(columns[i], value, phrases !== undefined);
      if (phrases !== undefined && (type.t === "date" && !isDay(value) || /^now$/i.test(value) && CLOCKED.includes(type.t))) row[name] = inserted ? row[name] : value;   // a button's "today" is the day it is pressed
    }); } catch (error) { if (error instanceof Mistake) error.message += readAs(def, columns, said); throw error; }
  }
  return row;
}
/** `button`: the row a button adds, which may work a cell out. */
function cellValue(column, value, button) {
  try { return toValue(column.type, value); } catch (error) {
    if (!(error instanceof Mistake)) throw error;
    // "week(today)", "start + 30": worked out. A button's row does that in braces, a row written down not at all.
    const worked = typeof value === "string" && (button ? /^[\p{L}_(]/u : /[\p{L}_][\p{L}\p{N}_.]*\s*\(/u).test(value);
    fail(`${column.name}: ${error.message}${!worked ? "" : button ? ` To work it out when the button is pressed, write it in braces: {${value}}.` : " A row holds values as they are; only a button's row works one out, in braces."}`);
  }
}
export const fullRow = (def, row) => Object.fromEntries(def.columns.filter(c => !c.expr).map(c => [c.name, Object.hasOwn(row, c.name) ? row[c.name] : initialValue(c)]));

// ---- Actions ----

// `scope.row` is the list a row's button is in: there a bare column is that row's, and a bare remove takes the row away.
function parseAction(text, spec, phrases, scope) {
  scope = {...scope, action: true};
  const verb = /^\p{L}+/u.exec(text)?.[0], own = scope.row, action = more => ({...more, text: text.length > 60 ? `${text.slice(0, 58)}…` : text});
  if (verb === "add") {
    const m = /^add\s+(?:to\s+)?([\p{L}\p{N}_.]+)\s*([\s\S]*)$/u.exec(text), def = m && findDef(spec, m[1]);
    if (def?.kind !== "list") fail(`add needs a list.${oneOf(m?.[1] || "", listNames(spec))}`);
    // "add past {today} | {habits.name}": a column of another list, so one row for each of its rows.
    const other = text => { const hit = [...text.matchAll(/(?<![\p{L}\p{N}_."(])([\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*)\.[\p{L}_][\p{L}\p{N}_]*/gu)].map(x => x[1]).find(name => findDef(spec, name)?.kind === "list" && !scope.lists.some(l => l.name === name)); return hit; };
    const braces = (m[2].match(/\{[^{}]*\}/g) || []).filter(b => !/\(/.test(b)), from = braces.map(other).find(Boolean), some = from && /^([\s\S]*?)\s+where\s+([\s\S]+)$/.exec(m[2].replace(/\{[^{}]*\}/g, b => b.replace(/\bwhere\b/g, "\0"))), source = from && findDef(spec, from);
    const row = parseRow(def, some ? some[1].replace(/\0/g, "where") : m[2], {phrases}), inner = from ? {...scope, lists: [...scope.lists, source]} : scope, out = {do: "add", list: m[1], cells: row};
    for (const value of Object.values(row)) if (value?.words) for (const e of value.words) if (typeof e !== "string") e.type = checkExpr(e, inner);
    if (from) out.from = from;
    if (some) { const r = new Reader(some[2].replace(/\0/g, "where"), phrases); out.where = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} after where.`); checkExpr(out.where, inner); }
    return action(out);
  }
  const r = new Reader(text, phrases); r.next();
  if (verb === "remove" || verb === "clear") {
    if (own && (r.end || r.is("this") && !r.peek(1))) return action({do: "remove", list: own.path, row: true});
    const name = r.next()?.v, def = findDef(spec, name || ""); if (def?.kind !== "list") fail(`remove needs a list.${oneOf(name || "", listNames(spec))}`);
    const out = {do: "remove", list: name};
    if (r.take("where")) { out.where = parseExpr(r); checkExpr(out.where, {...scope, lists: [...scope.lists, def]}); }
    if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))}. Write remove ${name} where cond.`);
    return action(out);
  }
  if (verb === "set" || verb === "toggle") {
    const name = r.next()?.v || "", mine = own && own.def.columns.find(c => c.name === name || `this.${c.name}` === name);
    let def = mine ? null : findDef(spec, name), list = null, column = mine || null;
    if (!mine && !def && name.includes(".")) { const cut = name.lastIndexOf("."); list = findDef(spec, name.slice(0, cut)); if (list?.kind === "list") column = list.columns.find(c => c.name === name.slice(cut + 1)); else list = null; if (list && !column) fail(`${list.name} has no column ${name.slice(cut + 1)}.${oneOf(name.slice(cut + 1), list.columns.map(c => c.name))}`); }
    const target = column || (def?.kind === "value" ? def : null);
    if (!target) fail(def?.kind === "formula" ? `${name} is worked out; it cannot be set.` : def?.kind === "list" ? `Name a column: set ${name}.${def.columns[0].name} = …` : `Nothing to set is named ${name || "that"}.${oneOf(name, [...(own ? own.def.columns.filter(c => c.formula === undefined).map(c => c.name) : []), ...spec.data.filter(d => d.kind === "value").map(d => d.name)])}`);
    if (column && column.formula !== undefined) fail(`${name} is worked out; it cannot be set.`);
    const inner = list ? {...scope, lists: [...scope.lists, list]} : scope, out = {do: "set", ...(mine ? {list: own.path, column: mine.name, row: true} : list ? {list: name.slice(0, name.lastIndexOf(".")), column: column.name} : {path: name}), type: target.type};
    if (verb === "toggle") { if (!["check", "any"].includes(target.type.t)) fail(`toggle needs a check; ${name} is ${target.type.t}.`); out.expr = {op: "not", a: {name: column ? column.name : name, word: name}}; }
    else { r.need("=", `after set ${name}`); out.expr = parseExpr(r); }
    out.expr = inUnit(out.expr, checkExpr(out.expr, inner, target.type), target.type);
    if (r.take("where")) { if (!list) fail("where belongs to a list's column: set tasks.done = yes where …"); out.where = parseExpr(r); checkExpr(out.where, inner); }
    if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} after the action.`);
    return action(out);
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
      if (def && !def.broken) fail(`Name a part first: ${def.kind === "list" ? "table" : def.kind === "formula" ? "stat" : "field"} ${text}.`);
      fail(`No part ${kind || JSON.stringify(text.slice(0, 16))}.${oneOf(kind, Object.keys(PARTS))}`);
    }
  }
  const node = {part: kind}, info = PARTS[kind];
  if (kind === "button") {
    const m = /^button\s+"((?:[^"\\]|\\.)*)"\s*(?::|->|=>)?\s*([\s\S]*)$/.exec(text);
    if (!m) fail(`Write button "Label" action; action.`);
    node.label = m[1].replace(/\\(.)/g, "$1");
    if (/\{[^{}]+\}/.test(node.label)) fail("A button's label is plain words: it is what press names it by.");
    // "when cond" before the actions: shown only then.
    const when = /^when\s+((?:"(?:[^"\\]|\\.)*"|[^"])*?)\s*:?\s+(?=(?:set|toggle|add|remove|clear)\b)/.exec(m[2]);
    if (when) { const r = new Reader(when[1], phrases); node.when = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} after when.`); checkExpr(node.when, scope); m[2] = m[2].slice(when[0].length); }
    if (!m[2].trim()) fail(`The button does nothing. ${PARTS.button.what}.`);
    node.actions = splitTop(m[2], ";").filter(Boolean).map(a => parseAction(a, spec, phrases, scope));
    if (node.actions.length > LIMITS.actions) fail(`A button does at most ${LIMITS.actions} things.`);
    return node;
  }
  const r = new Reader(text, phrases), outer = scope; r.next();
  // stat "Open" count(tasks): the label before what it names.
  const early = !["text", "heading", "note", "tab", "fold", "use"].includes(kind) && r.peek()?.k === "str" && r.peek(1) && (r.peek(1).k !== "op" || r.peek(1).v === "(") ? r.next().v : null;
  if (early !== null) { node.label = early; node.labelled = true; }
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
    node.name = name; node.type = def.type; if (early === null) { node.label = def.label; node.labelWords = def.labelWords; }
    const {t} = def.type;
    if (t === "any") node.type = {t: "text"};
    if (t !== "any" && kind === "slider" && (t !== "number" || def.type.min === undefined)) fail(`slider needs a number with a range: ${name} number 0..10.`);
    if (t !== "any" && kind === "counter" && t !== "number") fail(`counter needs a number; ${name} is ${t === "choice" ? "a choice" : t}. Write ${name} number, or ${name} 0..10.`);
    if (t !== "any" && kind === "switch" && t !== "check") fail(`switch needs a check; ${name} is ${t}.`);
    if (t !== "any" && kind === "segments" && t !== "choice") fail(`segments needs a choice: ${name} todo|doing|done.`);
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
    // A figure that has a name of its own shows it, as a field does.
    const of = node.expr.at?.path && findDef(spec, node.expr.at.path); if (of && early === null) { node.label = of.label; node.labelWords = of.labelWords; }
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
  const allowed = [...info.clauses, ...ANY_CLAUSES];
  while (!r.end) {
    if (r.is("group", "word") && r.peek(1)?.v === "by" && allowed.includes("by")) r.next();   // "group by kind" is "by kind"
    const t = r.peek();
    if (t.k === "str") {
      if (["text", "heading", "note"].includes(kind)) fail(`${kind} takes one text in quotes. For words above it write a heading line.`);
      if (kind === "divider") fail(`divider takes no words. Write heading "${t.v}".`);
      if (node.labelled && early !== null) fail(`Two labels, "${early}" and "${t.v}". Keep one.`);
      r.next(); node.label = t.v; node.labelled = true; continue;
    }
    if (t.k === "word" && !allowed.includes(t.v) && allowed.includes(CLAUSE_WORDS[t.v])) t.v = CLAUSE_WORDS[t.v];
    if (!allowed.includes(t.v)) {
      const known = [...LIST_CLAUSES, ...ROW_CLAUSES, "of", "as", "open"].includes(t.v);
      fail(`${known ? `${kind} does not take ${t.v}` : `Cannot read ${JSON.stringify(r.rest().slice(0, 28))}`}. Write ${info.form}${info.clauses.length ? `, then any of: ${info.clauses.map(c => TONE_CLAUSES.includes(c) ? `${c} when cond` : c).join(", ")}, "Label"` : ""}.`);
    }
    r.next();
    if (t.v === "where") { node.where = parseExpr(r); checkExpr(node.where, node.part === "progress" ? {...scope, lists: [...scope.lists, node.def || fail("where belongs to a list: progress tasks where done.")]} : scope); }
    else if (t.v === "when") { node.when = parseExpr(r); checkExpr(node.when, outer); }
    else if (t.v === "sort") { node.sort = parseSort(r, {many: true}); checkSort(node.sort, node.def); }
    else if (t.v === "by") {
      const name = word("a column after by"), column = node.def.columns.find(c => c.name === name);
      if (!column) fail(`${node.list} has no column ${name}.${oneOf(name, node.def.columns.map(c => c.name))}`);
      const want = {board: "choice", calendar: "date", timeline: "date"}[kind];
      if (!want) { if (["tags", "long"].includes(column.type.t)) fail(`${name} is ${column.type.t === "tags" ? "tags, several in a row" : "long text"}; ${kind} goes by a column with one short value. Use one of: ${node.def.columns.filter(c => !["tags", "long"].includes(c.type.t)).map(c => c.name).join(", ")}.`); }
      else if (column.type.t !== want || column.expr && kind === "board") fail(`${kind} goes by a ${want} column; ${name} is ${column.expr ? "worked out" : column.type.t}.`);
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
  if (["calendar", "timeline"].includes(kind)) readsClock(outer, "day");   // they mark today, and what is past
  if (kind === "chart" && !node.by) fail(`Write chart ${node.source} by column: ${node.def.columns.filter(c => !["tags", "long"].includes(c.type.t)).map(c => c.name).join(", ")}.`);
  const unseen = node.total?.find(name => node.show && !node.show.includes(name));
  if (unseen) fail(`total ${unseen}: that column is not shown. Add it to show.`);
  if (kind === "progress" && node.expr && !node.of && !["number", "any"].includes(node.type.t)) fail(`Write ${info.form}.`);
  if (kind === "fold" || kind === "tab") node.labelled = true;
  if (node.label && !node.labelWords) { const parts = labelWords(node.label, phrases, {...outer, lists: []}); if (parts) node.labelWords = parts; }
  return node;
}
/** The part a value or list shows as when the description names none. */
function defaultPart(def, path) {
  if (def.kind === "list") return {part: def.columns.filter(c => !["check"].includes(c.type.t)).length <= 1 ? "list" : "table", list: path, def};
  if (def.kind === "formula") return {part: "stat", expr: {name: path, word: path, at: {path}}, type: def.type, label: def.label, labelWords: def.labelWords};
  return {part: "field", name: path, type: def.type, label: def.label, labelWords: def.labelWords};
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
  const mistake = (index, error) => { if (!(error instanceof Mistake)) throw error; if (spec.errors.length < 60) spec.errors.push({line: index + 1, text: (error.part || lines[index] || "").trim().slice(0, 80), message: error.message}); };
  // What did not read, by name: whatever only follows from that is not a mistake of its own (rootsOf).
  const broken = [];
  const attempt = (index, action) => { try { return action(); } catch (error) { mistake(index, error); return undefined; } };
  if (String(text).length > LIMITS.text || lines.length > LIMITS.lines) { spec.errors.push({line: 1, text: "", message: "The description is too long. Put many rows in with widget.data after making it."}); return spec; }
  let split = lines.findIndex(l => /^\s*-{3,}\s*$/.test(l));
  const own = lines.map(l => /^\s*[-*•](\s|$)/.test(l) ? l : wordsWithin(l)), head = split < 0 ? own : own.slice(0, split), tail = split < 0 ? [] : own.slice(split + 1);
  const kept = [];   // the description without its starting rows
  // Used widgets first: their names are part of the data.
  tail.forEach((line, i) => {
    const m = /^\s*use\s+(?:"([^"]+)"|([\p{L}\p{N}_-]+))(?:\s+as\s+([\p{L}_][\p{L}\p{N}_]*))?/u.exec(line); if (!m) return;
    const read_ = attempt(split + 1 + i, () => {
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
      spec.data.push({kind: "widget", name, saved, spec: inner, label: inner.title || words(name)}); return true;
    });
    if (!read_) broken.push({line: split + 2 + i, name: m[3] || (m[1] || m[2]).replace(/[^\p{L}\p{N}_]+/gu, "_"), whole: true});
  });
  // Data
  let list = null; const formulas = [], rows = [];
  head.forEach((line, i) => {
    const s = line.trim();
    if (!s) return;
    if (attempt(i, () => { dataLine(s, i); return true; }) || /^[-*•#]/.test(s)) return;
    // It still takes its name, so that its uses are read too.
    const name = NAME.exec(s)?.[0], isList = /^[\p{L}\p{N}_]+\s*\(/u.test(s); list = null;
    if (!name || unsafe(name) || spec.data.some(d => d.name === name)) return;
    const def = isList ? {kind: "list", name, label: words(name), columns: [{name, label: words(name), type: ANY}], broken: true} : {kind: "value", name, label: words(name), type: ANY, broken: true};
    spec.data.push(def); broken.push({line: i + 1, name, whole: isList}); list = {def, path: name};
  });
  function dataLine(s, i) {
      if (/^#\s*/.test(s) && !spec.title) { spec.title = s.replace(/^#+\s*/, "").slice(0, 200); return; }
      if (/^[-*•](\s|$)/.test(s)) {
        if (!list) fail("A row needs its list above it: tasks(name, done check).");
        const text = s.slice(1).trim();
        if (list.def.kind === "value") {   // what is in it now, not part of the form
          const {def, path} = list, had = spec.seeds[path]; if (def.broken) return; if (had !== undefined && def.type.t !== "long") fail(`${path} holds one value.`);
          const value = toValue(def.type, readCell({...def, value: null}, text)); spec.seeds[path] = had === undefined ? value : `${had}\n${value}`; return;
        }
        rows.push({index: i, list, text}); return;
      }
      kept.push(lines[i].trim());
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
      const m = /^([\p{L}_][\p{L}\p{N}_]*)\s*(?:"((?:[^"\\]|\\.)*)"\s*)?\((.*)\)\s*(kept\b)?\s*(?:"((?:[^"\\]|\\.)*)")?\s*(kept)?$/u.exec(s);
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
        if (fields.length === 1 && fields[0].formula === undefined) list = {def: spec.data.at(-1), path: fields[0].name};
        return;
      }
      if (["id"].includes(name) || Object.hasOwn(WORD_VALUES, usable(name))) fail(`${name} cannot be a name.`);
      const def = {kind: "list", name, label: m[5] ?? m[2] ?? words(name), labelled: (m[5] ?? m[2]) !== undefined, columns: []}, keeps = m[4] || m[6] ? {kept: true} : {};   // "days(…) kept": every column of it
      spec.data.push(def); list = {def, path: name};
      for (const part of splitTop(m[3], ",").filter(Boolean)) {
        // A column that does not read still holds its place, so its rows and uses are not reported as well.
        const read = attempt(i, () => { try { return parseFields(part); } catch (error) { error.part = part; throw error; } }), named = NAME.exec(part)?.[0] || `column${def.columns.length + 1}`;
        if (!read) broken.push({line: i + 1, name: named, of: name});
        for (const field of read || [{name: named, label: words(named), type: ANY, broken: true}]) {
          if (def.columns.some(c => c.name === field.name)) fail(`Two columns are named ${field.name}.`);
          if (field.formula !== undefined) { formulas.push({def: field, index: i, list: def, declared: field.type}); field.type ||= ANY; }
          def.columns.push(field.formula === undefined ? Object.assign(field, keeps) : field);
        }
      }
      if (!def.columns.some(c => c.formula === undefined)) fail(`${name} needs at least one column: ${name}(name, done check).`);
      if (def.columns.length > LIMITS.columns) fail(`At most ${LIMITS.columns} columns.`);
  }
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
  // "lead = Priya", "city = New York": words that name nothing here are the value itself. Near a name, or one small word, they may be a slip.
  for (const f of [...formulas]) if (!f.declared && f.def.formula !== undefined) {
    const said = f.def.formula, each = said.split(/\s+/), known = [...spec.data, ...(f.list?.columns || [])].map(d => d.name).filter(n => n !== f.def.name);
    if (!/^\p{L}[\p{L}\p{N}'’,.& -]*$/u.test(said) || /[.,&-](?=\S)|\s-\s/.test(said) || !(each.length > 1 || /^\p{Lu}/u.test(said)) || each.some(w => ["and", "or", "not", "is", "where", "today", "now"].includes(w.toLowerCase()) || known.some(n => n.length > 2 && near(w, [n]))) || phrases.has(said.toLowerCase())) continue;
    if ([...spec.data, ...spec.data.flatMap(d => d.columns || [])].some(d => d.type?.t === "choice" && d.type.options && optionOf(d.type, said))) continue;
    delete f.def.formula; Object.assign(f.def, {type: TEXT, value: said}, f.def.kind === "formula" ? {kind: "value"} : {}); formulas.splice(formulas.indexOf(f), 1);
  }
  // Worked-out values may name each other in any order: two passes settle their types. One that does not read is blank.
  const start = def => def.type?.t === "any" ? `a type: ${def.name} text = ${def.formula}` : { date: "2026-12-28 or today+3", time: "9:30", datetime: "2026-12-28 14:30 or now", check: "yes or no"}[def.type?.t] || numberExample(def.type);
  for (const {def, index} of formulas) attempt(index, () => { const r = new Reader(def.formula, phrases); def.expr = parseExpr(r); if (!r.end) fail(`Cannot read ${JSON.stringify(r.rest().slice(0, 24))} in ${def.name}. For a starting value write ${start(def)}.`); });
  for (const pass of [0, 1]) for (const {def, index, list: owner, declared} of formulas) if (def.expr) {
    const check = () => {
      def.expr = parseExpr(new Reader(def.formula, phrases));   // checking resolves names in place, so each pass starts fresh
      try { const type = checkExpr(def.expr, {spec, lists: owner ? [owner] : []}); def.expr = inUnit(def.expr, type, declared); def.type = declared || type; }
      catch (error) { if (error instanceof Mistake && def.expr.name) error.message += ` For a starting value write ${start(def)}.`; throw error; }
    };
    if (pass) { if (!attempt(index, () => { check(); return true; })) { def.expr = {lit: null}; broken.push({line: index + 1, name: def.name, of: owner?.name}); } } else try { check(); } catch (error) { if (!(error instanceof Mistake)) throw error; }
  }
  for (const {def} of formulas) def.expr ||= {lit: null};
  checkLoops(spec, formulas, attempt);
  const gaps = new Map(); for (const {list: target} of rows) if (!target.def.broken && !gaps.has(target.def)) { const how = rowsLeaveGaps(target.def, rows.filter(r => r.list.def === target.def).map(r => r.text)); gaps.set(target.def, how); if (how.unsure) (spec.unsure ||= []).push(target.path); }
  for (const {index, list: target, text: row} of rows) if (!target.def.broken) attempt(index, () => { (spec.seeds[target.path] ||= []).push(parseRow(target.def, row, {gaps: gaps.get(target.def).gaps})); });
  // Labels that hold an {expr}: the values are known by now.
  head.forEach((line, i) => { for (const d of spec.data) for (const f of [d, ...(d.columns || [])]) if (f.label?.includes("{") && !f.labelWords && line.includes(`"${f.label}"`)) attempt(i, () => { f.labelWords = labelWords(f.label, phrases, {spec, lists: []}); }); });
  // View
  const scope = {spec, lists: []}, stack = [{indent: -1, children: spec.view, node: {part: "column"}}];
  tail.forEach((line, i) => {
    if (!line.trim()) return;
    const index = split + 1 + i, indent = /^ */.exec(line)[0].length;
    kept.push(null);
    while (stack.length > 1 && indent <= stack.at(-1).indent) stack.pop();
    attempt(index, () => {
      const parent = stack.at(-1).node, node = attemptPart(line.trim(), parent);
      if (parent.def?.kind === "list") {   // a button on every row
        if (node.part !== "button") fail(`Only button lines go inside ${parent.part}: they are on every row.`);
        (parent.buttons ||= []).push(node); stack.push({indent, children: [], node: {part: "button", leaf: true}}); return;
      }
      if (node.part === "tab" && parent.part !== "tabs") fail(`tab goes inside tabs, two spaces in.`);
      if (parent.part === "tabs" && node.part !== "tab") fail(`tabs holds only tab "Name" lines.`);
      if (parent.leaf) fail(`${parent.part} holds no parts. Only row, column, tab and fold do.`);
      if (stack.length > LIMITS.depth) fail("Parts are nested too deep.");
      if (node.part === "use") { const name = node.as || node.saved.replace(/[^\p{L}\p{N}_]+/gu, "_"), def = spec.data.find(d => d.name === name && d.kind === "widget"); if (!def) return; node.name = name; node.def = def; node.label ??= def.label; }
      stack.at(-1).children.push(node);
      if (PARTS[node.part].children) node.children = [];
      stack.push({indent, children: node.children, node: node.children || ["table", "list", "board", "calendar", "timeline"].includes(node.part) ? node : {part: node.part, leaf: true}});
    });
    function attemptPart(s, parent) {
      try { return parsePart(s, spec, phrases, parent.def?.kind === "list" && /^button\b/.test(s) ? {...scope, lists: [parent.def], row: {def: parent.def, path: parent.list}} : scope); }
      catch (error) { stack.push({indent, children: [], node: {part: "column"}}); throw error; }   // keep reading its children for their own mistakes
    }
  });
  // A used widget that is all there is under a name does not say its own as well.
  const under = (nodes, named) => { for (const n of nodes) { if (n.part === "use" && named && nodes.length === 1 && !n.labelled) n.label = ""; if (n.children) under(n.children, !!n.label); } };
  under(spec.view, false);
  spec.errors = rootsOf(spec.errors, broken, lines);
  if (!spec.view.length && !spec.errors.length) spec.view = spec.data.map(def => defaultPart(def, def.name));
  if (!spec.data.length && !spec.view.length && !spec.errors.length) spec.errors.push({line: 1, text: (lines[0] || "").slice(0, 80), message: "Nothing to show. Name a list or a value: items(name, done check)."});
  spec.text = [spec.title ? `# ${spec.title}` : "", ...kept.filter(Boolean), ...(split < 0 ? [] : ["---", ...lines.slice(split + 1).filter(l => l.trim()).map(l => l.trimEnd())])].filter(Boolean).join("\n");
  return spec;
}
/** The mistakes that have a cause of their own: not the ones that only follow from a name that did not read, and each message once. */
function rootsOf(errors, broken, lines) {
  const says = (text, name) => new RegExp(`(?<![\\p{L}\\p{N}_])${name}(?![\\p{L}\\p{N}_])`, "u").test(text);
  const said = e => e.message.split(/ (?:Use one of|Did you mean)/)[0];
  const own = errors.filter(e => !broken.some(b => b.line !== e.line && (b.whole ? says(lines[e.line - 1] || "", b.name) : says(said(e), b.name) || b.of && says(said(e), b.of) && !/has no column/.test(e.message)))), out = [];
  for (const e of own.length ? own : errors) { const seen = out.find(o => o.message === e.message && o.line !== e.line); if (seen) { if (!(seen.also ||= []).includes(e.line)) seen.also.push(e.line); } else out.push(e); }
  return out.slice(0, 12);
}
/** The mistakes as one message an agent can act on. */
export const mistakes = errors => errors.map(e => `line ${e.line}${e.text ? ` (${e.text})` : ""}: ${e.message}${e.also ? ` The same on line${e.also.length > 1 ? "s" : ""} ${e.also.slice(0, 12).join(", ")}.` : ""}`).join("\n");
export {Mistake};
