// Widgets as items on the canvas, at 1000 by 610: pressing, scrolling, sizing and undoing a widget's card, and an agent,
// another window or a server away while someone is working in one.
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import {pathToFileURL} from "node:url";
import {main} from "../cli.mjs"; import {loadConfig} from "../lib/config.mjs"; import {applyOperation, getBoardSnapshot, getItemSnapshot} from "../lib/workspace.mjs"; import {callTool} from "../lib/tools.mjs"; import {listen, closeAppServer} from "../server.mjs";
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const root = await mkdtemp(path.join(os.tmpdir(), "fribblr-widgets-canvas-")); let server, browser;
const step = name => process.env.VERBOSE && console.log(`· ${name}`);
const CHORES = `# Weekly chores
chores(name, who Ana|Bo, due date, done check)
- Dishes | Ana | 2026-12-25
- Bins | Bo | 2026-12-24
- Plants | Ana | | x
---
progress chores where done
table chores`;
const TRIP = `# Trip
costs(item, planned number $)
- Train | 180
- Flat | 420
---
table costs`;
try {
  const file = path.join(root, "config.json"); await main(["init", "--config", file, "--boards", path.join(root, "boards"), "--label", "Widgets"]);
  const config = await loadConfig(file), op = (type, fields) => applyOperation(config, {type, operationId: crypto.randomUUID(), ...fields}), tool = (name, input) => callTool(config, name, input);
  await op("createBoard", {id: "b", title: "Board"});
  await tool("widget.make", {boardId: "b", widget: CHORES, x: 0, y: 0}); await tool("widget.make", {boardId: "b", widget: TRIP, x: 500, y: 0});
  await op("createItem", {boardId: "b", item: {id: "below", title: "Below", content: {kind: "note", text: "A note"}}, placement: {x: 0, y: 320, width: 360, height: 200}});
  server = await listen(config, {port: 0}); const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, args: ["--mute-audio"], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 610}}), errors = []; context.setDefaultTimeout(6000);
  const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message)); await page.goto(`${base}/boards/b/`); await page.locator(".widget .w-tr").first().waitFor();
  const w = id => page.locator(`#world [data-widget="${id}"]`), card = id => page.locator(`#world .workspace-card:has([data-widget="${id}"])`), chores = w("weekly-chores"), trip = w("trip");
  const place = async id => { const p = (await getBoardSnapshot(config, "b")).placements.find(p => p.itemId === id); return {x: p.x, y: p.y, width: p.width, height: p.height}; };
  const until = async (read, want, what) => { let got; for (let i = 0; i < 160; i++) { got = await read(); try { assert.deepEqual(got, want); return; } catch {} await page.waitForTimeout(50); } assert.deepEqual(got, want, what); };
  const names = async (id = "weekly-chores", list = "chores", column = "name") => (await getItemSnapshot(config, id)).content.data[list].map(r => r[column]);
  const selected = () => page.locator("#world .workspace-card.selected").count(), press = async (locator, x, y, options) => { const b = await locator.boundingBox(); await page.mouse.click(b.x + x, b.y + y, options); };
  const add = async (...rows) => { await chores.locator(".w-add-field").click(); for (const row of rows) { await page.keyboard.type(row); await page.keyboard.press("Enter"); } };
  const drag = async (dx, dy, during) => { const b = await card("weekly-chores").boundingBox(); await page.mouse.move(b.x + 200, b.y + 14); await page.mouse.down(); await page.mouse.move(b.x + 215, b.y + 24, {steps: 3}); await during?.(); await page.mouse.move(b.x + 200 + dx, b.y + 14 + dy, {steps: 3}); await page.mouse.up(); };

  step("empty paper: one press selects, two open");
  await press(chores, 200, 38); await until(selected, 1, "A press on empty paper selects the card"); await page.keyboard.press("Escape"); await until(selected, 0);
  await chores.locator("ui-checkbox").first().click(); assert.equal(await selected(), 0, "A control does not");
  await page.waitForTimeout(500); const b0 = await chores.boundingBox(); await page.mouse.dblclick(b0.x + 200, b0.y + 38); await page.locator("#reader-dialog").waitFor({state: "visible"}); await page.keyboard.press("Escape"); await page.locator("#reader-dialog").waitFor({state: "hidden"}); await page.keyboard.press("Escape");

  step("rows added above a neighbour: the card stops short, and the line being typed in stays in sight");
  let gets = 0; page.on("request", r => { if (/\/api\/boards\/b$/.test(r.url())) gets++; }); await page.waitForTimeout(1200); gets = 0;
  await add("One", "Two", "Three", "Four"); await until(async () => (await names()).length, 7);
  await until(async () => (await place("weekly-chores")).height, 300, "It keeps the height it has and grows no nearer to the note below");
  await until(() => chores.evaluate(el => { const f = el.querySelector(".w-add-field").getBoundingClientRect(), v = el.getBoundingClientRect(); return f.bottom <= v.bottom + 1 && el.scrollTop > 0; }), true, "The add line is in sight");
  await page.waitForTimeout(2200); assert.equal(gets, 0, "This page's own saves do not read the board again");

  step("wheel: a widget scrolls when the scroll starts on it; a scroll moving the board goes on over it");
  await page.keyboard.press("Escape"); await chores.evaluate(el => { el.scrollTop = 0; }); const middle = await chores.boundingBox();
  await page.mouse.move(470, 480); await page.mouse.wheel(0, -10); await page.mouse.move(middle.x + 60, middle.y + 80); for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 20);
  assert.equal(await chores.evaluate(el => el.scrollTop), 0, "The board's scroll is not caught by the widget"); await page.waitForTimeout(500);
  await page.mouse.wheel(0, 40); await until(() => chores.evaluate(el => el.scrollTop > 0), true, "A new scroll on it scrolls it");

  step("the neighbour goes, the next row grows the card; an agent's row does not refuse a drag or its undo");
  const note = (await getBoardSnapshot(config, "b")).placements.find(p => p.itemId === "below"); await op("updatePlacement", {boardId: "b", placementId: note.id, patch: {x: -900}});
  await tool("widget.data", {itemId: "weekly-chores", add: {chores: ["Five"]}}); await until(async () => (await place("weekly-chores")).height, 436); await until(() => chores.locator(".w-tr").count(), 8);
  const from = await place("weekly-chores"); await page.waitForTimeout(600);
  await drag(40, 30, async () => { await tool("widget.data", {itemId: "weekly-chores", add: {chores: ["Six"]}}); await page.waitForTimeout(900); });
  await until(async () => { const p = await place("weekly-chores"); return [p.x !== from.x, p.height]; }, [true, 470], "The drop lands though a row came meanwhile"); await until(() => chores.locator(".w-tr").count(), 9);
  await tool("widget.data", {itemId: "weekly-chores", add: {chores: ["Seven"]}}); await until(() => chores.locator(".w-tr").count(), 10); await page.waitForTimeout(300);
  await page.locator("#viewport").focus(); await page.keyboard.press("Meta+z"); await until(() => place("weekly-chores"), {...from, height: 504}, "Undo puts the card back and keeps the height its rows need");

  step("the description changes while someone types: the field, the words and the place in them stay");
  const line = trip.locator(".w-tr textarea").first(); await line.click(); await page.evaluate(() => document.activeElement.setSelectionRange(1e6, 1e6)); await page.keyboard.type(" to P");
  await tool("widget.edit", {itemId: "trip", replace: [["table costs", 'note "By rail"\ntable costs']]}); await trip.getByText("By rail").waitFor(); await page.keyboard.type("aris"); await page.keyboard.press("Enter");
  await until(() => names("trip", "costs", "item"), ["Train to Paris", "Flat"], "Nothing typed is lost"); assert.equal(await page.locator("#world .workspace-card").count(), 3, "No letter reached the board");

  step("a server in trouble: the change is kept and goes again, once");
  await page.route("**/api/operations", r => r.fulfill({status: 503, contentType: "application/json", body: '{"error":"Restarting."}'}), {times: 1});
  await trip.locator(".w-add-field").click(); await page.keyboard.type("Food"); await page.keyboard.press("Enter"); await page.getByText("Not saved yet. Trying again.").first().waitFor();
  await until(() => names("trip", "costs", "item"), ["Train to Paris", "Flat", "Food"], "It is saved when the server answers"); assert.equal(await trip.locator(".w-tr").count(), 3);
  // Saved, but the answer never came: the same change sent again is not a second row.
  await page.route("**/api/operations", async r => { await r.fetch(); await r.abort(); }, {times: 1});
  await trip.locator(".w-add-field").click(); await page.keyboard.type("Museum"); await page.keyboard.press("Enter"); await page.waitForTimeout(4200);
  assert.deepEqual(await names("trip", "costs", "item"), ["Train to Paris", "Flat", "Food", "Museum"]);

  step("found by the words in its rows");
  const found = await (await fetch(`${base}/api/search?view=list&query=museum`)).json(); assert.deepEqual(found.results.map(r => [r.id, r.match.in]), [["trip", "rows"]]);

  step("removed from another window while someone types");
  await line.click(); await page.evaluate(() => document.activeElement.setSelectionRange(1e6, 1e6)); await page.keyboard.type(" by 9"); await op("remove", {boardId: "b", placementIds: [(await getBoardSnapshot(config, "b")).placements.find(p => p.itemId === "trip").id]});
  await page.getByText("Trip is no longer on this board.").first().waitFor(); await until(async () => (await names("trip", "costs", "item"))[0], "Train to Paris by 9", "What was typed is kept with it");

  step("zoomed far out a press takes hold of the card, not of a control");
  await op("updatePlacement", {boardId: "b", placementId: note.id, patch: {x: 3000, y: 900}}); await page.waitForTimeout(2500);   // a board wide enough to be seen from far
  await page.mouse.move(700, 500); for (let i = 0; i < 40 && await page.evaluate(() => document.getElementById("viewport").dataset.zoomBucket !== "25"); i++) { await page.keyboard.down("Control"); await page.mouse.wheel(0, 40); await page.keyboard.up("Control"); await page.waitForTimeout(30); }
  await page.waitForTimeout(400); const was = await getItemSnapshot(config, "weekly-chores"), box = await chores.locator("ui-checkbox").nth(1).boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await until(selected, 1);
  assert.deepEqual((await getItemSnapshot(config, "weekly-chores")).content.data, was.content.data);

  step("typed and left at once"); await page.reload(); await page.locator(".widget .w-tr").first().waitFor();
  const first = chores.locator(".w-tr textarea").first(); await first.evaluate(el => el.focus()); await page.evaluate(() => document.activeElement.setSelectionRange(1e6, 1e6)); await page.keyboard.type(" now"); await page.goto(`${base}/`);
  await until(async () => (await names())[0], "Dishes now", "Leaving the page saves what was typed");
  assert.deepEqual(errors, []); console.log("Widgets hold as canvas items: presses, scrolling, sizes, undo, agents, windows and a server away.");
} finally { await browser?.close(); if (server) await closeAppServer(server); await rm(root, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); }
