// A widget's card follows what is in it until a hand sizes it, what does not fit says so at its edge, and what reads the
// clock shows the minute and the day it is. At 1000 by 610.
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import {pathToFileURL} from "node:url";
import {main} from "../cli.mjs"; import {loadConfig} from "../lib/config.mjs"; import {applyOperation, getBoardSnapshot} from "../lib/workspace.mjs"; import {callTool} from "../lib/tools.mjs"; import {listen, closeAppServer} from "../server.mjs";
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const root = await mkdtemp(path.join(os.tmpdir(), "fribblr-widgets-size-")); let server, browser;
const step = name => process.env.VERBOSE && console.log(`· ${name}`);
const TASKS = `# Tasks
tasks(name, amount number $, done check)
---
table tasks
  button "Tomorrow" when not done set done = yes
  button "Next week" when amount > 100 set done = yes`;
const DAY = `# Day
blocks(what, start time, end time)
- Write | 10:00 | 10:30
- Call | 10:30 | 11:00
---
stat count(blocks where start <= now and end > now) "Going on"
table blocks good when start <= now and end > now`;
const DUE = `# Due
bills(name, due date)
- Rent | 2026-12-25
- Water | 2026-12-29
---
stat count(bills where due < today) "Overdue"
list "Late" bills where due < today
table bills bad when due < today
calendar bills by due`;
const STILL = `# Still
people(name, visits number)
- Ana | 3
---
table people`;
const WEEK = `# Week
items(item, day Mon|Tue|Wed|Thu|Fri|Sat, hours number h = 1, done check)
- Interview two people | Tue | 2
- Write up the visit | Thu | 2
limit number h = 6
---
row
  stat sum(items where day = Mon, hours) "Hours"
  stat sum(items where day = Tue, hours) "Hours"
  stat sum(items where day = Wed, hours) "Hours"
board items by day show item, hours, done
row
  field limit
  progress items where done "Done"
button "Start a new week" remove items where done`;
try {
  const file = path.join(root, "config.json"); await main(["init", "--config", file, "--boards", path.join(root, "boards"), "--label", "Widgets"]);
  const config = await loadConfig(file), op = (type, fields) => applyOperation(config, {type, operationId: crypto.randomUUID(), ...fields}), make = async (boardId, widget, at) => (await callTool(config, "widget.make", {boardId, widget, ...at})).itemId;
  for (const id of ["clock", "size", "above"]) await op("createBoard", {id, title: id});
  await make("clock", DAY, {x: 0, y: 0}); await make("clock", DUE, {x: 460, y: 0}); await make("clock", STILL, {x: 0, y: 400});
  // One taken off the board stands in nobody's way.
  const gone = await make("clock", "# Gone\n---\nnote \"x\"", {x: 460, y: 300}); await op("remove", {boardId: "clock", placementIds: [(await getBoardSnapshot(config, "clock")).placements.find(p => p.itemId === gone).id]});
  await make("size", TASKS, {x: 0, y: 0}); await make("size", WEEK, {x: 0, y: 420});
  // Above and left of the board's zero, over another card; and one close under the first, with a third beside them.
  const LONG = `# Long\ndue(name, day date)\n${Array.from({length: 9}, (_, i) => `- Row ${i} | today+${i}`).join("\n")}\n---\nstat count(due where day <= today) "Due"\ntable due search`;
  await make("above", LONG, {x: -900, y: -1500}); await make("above", "# Under\n---\nnote \"x\"", {x: -900, y: -900}); await make("above", "# Zero\n---\nnote \"x\"", {x: -900, y: 0});
  server = await listen(config, {port: 0}); const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, args: ["--mute-audio"], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 610}}), errors = []; context.setDefaultTimeout(6000);
  const until = async (read, want, what) => { let got; for (let i = 0; i < 80; i++) { got = await read(); try { assert.deepEqual(got, want); return; } catch {} await new Promise(r => setTimeout(r, 50)); } assert.deepEqual(got, want, what); };
  const place = async (board, id) => (await getBoardSnapshot(config, board)).placements.find(p => p.itemId === id);
  const fits = l => l.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1);

  // ---- The clock ----
  const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message)); await page.clock.install({time: new Date("2026-12-25T10:28:30")}); await page.goto(`${base}/boards/clock/`);
  const w = id => page.locator(`#world [data-widget="${id}"]`), day = w("day"), due = w("due"); await due.locator(".w-tr").first().waitFor(); await day.locator(".w-tr").first().waitFor();
  const marked = l => l.locator(".w-table .w-tr[data-tone]").evaluateAll(rows => rows.map(r => r.querySelector("textarea").value));
  step("the block going on now is the one of this minute"); assert.deepEqual(await marked(day), ["Write"]);
  await page.evaluate(() => { window.touched = {}; for (const id of ["day", "due", "still"]) { window.touched[id] = 0; new MutationObserver(list => { window.touched[id] += list.length; }).observe(document.querySelector(`#world [data-widget="${id}"]`), {subtree: true, childList: true, attributes: true, characterData: true}); } });
  await page.clock.runFor(60000); assert.deepEqual(await marked(day), ["Write"]); assert.deepEqual(await page.evaluate(() => window.touched), {day: 0, due: 0, still: 0}, "A minute that changes nothing draws nothing");
  await page.clock.runFor(60000); assert.deepEqual(await marked(day), ["Call"], "Half past: the next one"); assert.equal(await page.evaluate(() => window.touched.due + window.touched.still), 0, "Nothing else is drawn again");
  step("a board left open past midnight has the right day"); assert.deepEqual(await marked(due), []); assert.match(await due.locator(".w-stat").innerText(), /0/); const was = await due.evaluate(el => el.clientHeight);
  await page.clock.fastForward("14:00:00"); await page.clock.runFor(61000); assert.deepEqual(await marked(due), ["Rent"]); assert.match(await due.locator(".w-stat").innerText(), /1/); assert.equal(await due.locator(".w-list .w-line").count(), 1);
  assert.equal(await due.locator("ui-calendar-day[data-today]").getAttribute("value"), "2026-12-26"); assert.equal(await due.locator("ui-calendar-day[data-selected]").getAttribute("value"), "2026-12-26"); assert.equal(await page.evaluate(() => window.touched.still), 0);
  assert.ok(await due.evaluate(el => el.clientHeight) > was, "The card has room for the row that came"); assert.equal(await fits(due), true);
  await page.close();

  // ---- The size of a card ----
  const board = await context.newPage(); board.on("pageerror", e => errors.push(e.message)); await board.goto(`${base}/boards/size/`);
  const s = id => board.locator(`#world [data-widget="${id}"]`), tasks = s("tasks"), week = s("week"), card = id => board.locator(`#world .workspace-card:has([data-widget="${id}"])`), wide = id => card(id).evaluate(el => parseFloat(el.style.width));
  await tasks.locator(".w-add-field").waitFor(); step("the first row's button has its place");
  const add = tasks.locator(".w-add-field"); await add.fill("Rent"); await add.press("Enter"); await tasks.locator(".w-tr").first().waitFor(); const first = await wide("tasks"); assert.equal(first, (await place("size", "tasks")).width);
  const shows = async l => l.evaluate(el => { const box = el.getBoundingClientRect(), face = el.closest(".w-wide").getBoundingClientRect(); return box.right <= face.right + 1; }); assert.equal(await shows(tasks.getByRole("button", {name: /^Tomorrow/})), true);
  step("a row that brings another button widens the card at once"); const sum = tasks.locator(".w-tr .w-number").first(); await sum.fill("500"); await sum.press("Enter"); await tasks.getByRole("button", {name: /^Next week/}).waitFor();
  await until(async () => await wide("tasks") > first, true); assert.equal(await shows(tasks.getByRole("button", {name: /^Next week/})), true); await until(async () => (await place("size", "tasks")).width, await wide("tasks"), "The server has the same"); assert.equal(await fits(tasks), true);
  const edge = l => l.evaluate(el => getComputedStyle(el).maskImage !== "none"); assert.equal(await edge(tasks.locator(".w-table")), false, "No sign where all is shown");

  step("narrowed by hand, all of it is there and the board says it goes on"); const p = await place("size", "week"); await card("week").scrollIntoViewIfNeeded();
  await op("updatePlacement", {boardId: "size", placementId: p.id, patch: {width: 480}}); await until(() => wide("week"), 480); await until(() => fits(week), true, "Nothing is cut off");
  const key = week.getByRole("button", {name: "Start a new week"}); assert.equal(await key.evaluate(el => el.getBoundingClientRect().bottom <= el.closest(".widget").getBoundingClientRect().bottom), true);
  const columns = week.locator(".w-board"); assert.equal(await columns.evaluate(el => el.scrollWidth > el.clientWidth), true); assert.equal(await edge(columns), true, "A faded edge");
  const more = () => columns.getAttribute("data-beyond"); assert.equal(await more(), "after"); await columns.evaluate(el => { el.scrollLeft = el.scrollWidth; }); await until(more, "before", "At the end only the other edge says so");
  await callTool(config, "widget.data", {itemId: "week", add: {items: ["Plan | Mon | 3"]}}); assert.equal((await place("size", "week")).width, 480, "Rows leave a width set by hand alone");
  step("the card's menu fits it to its content again"); await card("week").click({button: "right", position: {x: 60, y: 12}}); await board.locator("[data-tile-menu=widget-fit]").click();
  await until(async () => { const now = await place("size", "week"); return now.width > 900 && now.fittedWidth === now.width && now.fitted === now.height; }, true); await until(() => fits(week), true); await until(() => edge(columns), false, "No sign once all is shown");
  await board.close();

  // ---- Above the board's zero line ----
  const above = await context.newPage(); above.on("pageerror", e => errors.push(e.message));
  const long = above.locator(`#world .workspace-card:has([data-widget="long"])`), high = () => long.evaluate(el => parseFloat(el.style.height)), saved = async () => (await place("above", "long")).height, whole = await saved();
  for (const time of ["opened", "opened again"]) { step(`above zero, ${time}: the whole card`); await above.goto(`${base}/boards/above/`); await long.locator(".w-tr").nth(8).waitFor(); await above.waitForTimeout(300); assert.equal(await high(), whole); assert.equal(await fits(long.locator("[data-widget]")), true); }
  const lp = (await place("above", "long")).id; await op("updatePlacement", {boardId: "above", placementId: lp, patch: {width: 700}}); await until(() => long.evaluate(el => parseFloat(el.style.width)), 700); assert.equal(await saved(), await high()); assert.ok(await saved() >= whole - 1, "A width set by hand keeps the height");
  step("fitted from the menu it stops at the card below, and Undo gives the size back"); await op("updatePlacement", {boardId: "above", placementId: (await place("above", "under")).id, patch: {y: -1200}}); await op("updatePlacement", {boardId: "above", placementId: lp, patch: {width: 700, height: 200}}); await until(high, 200);
  await above.reload(); await long.locator(".w-tr").first().waitFor(); await long.click({button: "right", position: {x: 60, y: 12}}); await above.locator("[data-tile-menu=widget-fit]").click(); await until(saved, 272); await until(high, 272);
  await above.keyboard.press("Escape"); await above.keyboard.press("ControlOrMeta+z"); await until(high, 200); assert.equal((await place("above", "long")).width, 700);
  assert.deepEqual(errors, []); console.log("Cards follow what is in them until a hand sizes them, edges say what goes on, and the clock is right by the minute and past midnight.");
} finally { await browser?.close(); if (server) await closeAppServer(server); await rm(root, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); }
