// Buttons on rows, a timer somebody starts, and what a card shows of its description, at 1000 by 610.
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import {pathToFileURL} from "node:url";
import {main} from "../cli.mjs"; import {loadConfig} from "../lib/config.mjs"; import {applyOperation, getBoardSnapshot, getItemSnapshot} from "../lib/workspace.mjs"; import {callTool} from "../lib/tools.mjs"; import {listen, closeAppServer} from "../server.mjs";
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const root = await mkdtemp(path.join(os.tmpdir(), "fribblr-widgets-actions-")); let server, browser;
const step = name => process.env.VERBOSE && console.log(`· ${name}`);
const PEOPLE = `# People
people(kind Friend|Family, name, times number, last date, stage new|known)
- Friend | Ana | 3 | 2026-01-05 | new
- Family | Bo | 0 | 2026-01-06 | known
log(name, times number)
---
table "Everyone" people show kind, name, times bad when times > 2
  button "Contacted" set times = times + 1; set last = today; add log {name} | {times}
  button "Reset" when times > 2 set times = 0
board people by stage show name
  button "Known" when stage = new set stage = known`;
const TIMER = `# Timer
started datetime
log(start datetime, minutes number min)
---
heading "This week"
stat now - started "So far" when started
button "Start" when not started set started = now
button "Stop" when started add log {started} | {now - started}; set started = blank
note "A line of words that wraps when the card is made narrow, and then needs more room below it than it had before."
table log`;
try {
  const file = path.join(root, "config.json"); await main(["init", "--config", file, "--boards", path.join(root, "boards"), "--label", "Widgets"]);
  const config = await loadConfig(file), op = (type, fields) => applyOperation(config, {type, operationId: crypto.randomUUID(), ...fields}), tool = (name, input) => callTool(config, name, input);
  await op("createBoard", {id: "b", title: "Board"}); await tool("widget.make", {boardId: "b", widget: PEOPLE, x: 0, y: 0}); await tool("widget.make", {boardId: "b", widget: TIMER, x: 620, y: 0, width: 340});
  server = await listen(config, {port: 0}); const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, args: ["--mute-audio"], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 610}}), errors = []; context.setDefaultTimeout(6000);
  const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message)); await page.clock.install(); await page.goto(`${base}/boards/b/`); await page.locator(".widget .w-tr").first().waitFor();
  const w = id => page.locator(`#world [data-widget="${id}"]`), people = w("people"), timer = w("timer"), data = async id => (await getItemSnapshot(config, id)).content.data, times = async () => (await data("people")).people.map(r => r.times);
  const place = async id => (await getBoardSnapshot(config, "b")).placements.find(p => p.itemId === id), spots = async () => (await getBoardSnapshot(config, "b")).placements.map(p => [p.itemId, p.x, p.y]);
  const until = async (read, want, what) => { let got; for (let i = 0; i < 80; i++) { got = await read(); try { assert.deepEqual(got, want); return; } catch {} await new Promise(r => setTimeout(r, 50)); } assert.deepEqual(got, want, what); };
  const fits = id => w(id).evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1), start = await spots(), row = n => people.locator(".w-table .w-tr").nth(n);

  step("titles are under the card's own, and drawn"); const type = l => l.evaluate(el => { const s = getComputedStyle(el); return [parseFloat(s.fontSize), +s.fontWeight]; });
  assert.ok(await people.getByText("Everyone", {exact: true}).isVisible(), "A list's label is on the card"); const [size, weight] = await type(timer.getByText("This week", {exact: true})), [top, bold] = await type(page.locator("#world .workspace-card:has([data-widget=timer])").getByText("Timer", {exact: true}).first());
  assert.ok(size < top && weight < bold, `A heading (${size}, ${weight}) stays under the card's title (${top}, ${bold})`);
  step("a row's colour shows when its first column is a choice"); const ink = n => row(n).locator("textarea").first().evaluate(el => getComputedStyle(el).color); assert.notEqual(await ink(0), await ink(1));

  step("a button on a row, by mouse and by keys; undo");
  assert.equal(await row(1).getByRole("button", {name: /^Reset/}).count(), 0, "Not where its condition fails"); await row(1).getByRole("button", {name: /^Contacted/}).click();
  await until(times, [3, 1]); assert.deepEqual((await data("people")).log.map(r => [r.name, r.times]), [["Bo", 0]], "The log has the number as it was"); assert.deepEqual(await spots(), start); assert.equal(await page.locator("#world .workspace-card.selected").count(), 0);
  await row(0).getByRole("button", {name: /^Reset/}).focus(); await page.keyboard.press("Enter"); await until(times, [0, 1]); await until(() => row(0).getByRole("button", {name: /^Reset/}).count(), 0, "It goes when there is nothing to reset");
  await page.keyboard.press("Meta+z"); await until(times, [3, 1], "Undo"); await page.keyboard.press("Meta+z"); await until(times, [3, 0]); assert.equal((await data("people")).log.length, 0, "One press is one undo");
  step("on a board's card"); const known = people.locator(".w-card").getByRole("button", {name: /^Known/}); assert.equal(await known.count(), 1); await known.click(); await until(async () => (await data("people")).people.map(r => r.stage), ["known", "known"]); assert.equal(await known.count(), 0);
  assert.equal(await fits("people"), true);

  step("a timer counts once somebody starts it"); assert.equal(await timer.locator(":visible", {hasText: "So far"}).count(), 0);
  await timer.locator(".w-button:visible", {hasText: "Start"}).focus(); await page.keyboard.press("Enter"); await timer.getByText("So far").first().waitFor(); assert.equal(await timer.locator(".w-button:visible", {hasText: "Start"}).count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Stop", "The focus goes on to the button that took its place"); const far = () => timer.innerText(); assert.match(await far(), /So far\s+0/); await page.clock.runFor(185000); await until(async () => /So far\s+3/.test(await far()), true, "Three minutes on"); assert.equal(await fits("timer"), true);
  await timer.locator(".w-button:visible", {hasText: "Stop"}).click(); await until(async () => (await data("timer")).log.map(r => r.minutes), [3]); assert.equal(await timer.locator(":visible", {hasText: "So far"}).count(), 0);

  step("renaming a person by hand renames them where they were chosen; one undo");
  await tool("widget.make", {boardId: "b", x: 0, y: 700, widget: "# Hours\nprojects(name)\n- Thesis\n- Garden\nlog(project projects.name, on date = 2026-01-05, hours number, next date = on + 1 week)\n- Thesis | 2026-01-05 | 3\n- Garden | 2026-01-06 | 1\n---\ntable projects\ntable log\nlist log total hours\n  button \"Double\" when hours < 3 set hours = hours * 2\ncalendar log by next"});
  const hours = w("hours"), chosen = async () => (await data("hours")).log.map(r => r.project); await hours.locator(".w-tr").first().waitFor({state: "attached"}); await hours.scrollIntoViewIfNeeded();
  const first = hours.locator(".w-table").first().locator("textarea").first(); await first.focus(); await first.fill("Dissertation"); await page.keyboard.press("Enter"); await until(chosen, ["Dissertation", "Garden"]);
  assert.match(await hours.locator(".w-table").nth(1).innerText(), /Dissertation/); assert.match(await hours.locator(".w-list .w-foot").innerText(), /4/); assert.equal(await hours.getByRole("button", {name: /^Double/}).count(), 1); await page.keyboard.press("Escape"); await page.keyboard.press("Meta+z"); await until(chosen, ["Thesis", "Garden"]); assert.equal((await data("hours")).projects[0].name, "Thesis");

  step("a new width refits the height, by hand and undone"); await until(() => fits("timer"), true); const wide = await place("timer");
  await op("updatePlacement", {boardId: "b", placementId: wide.id, patch: {width: 260}}); const narrow = await place("timer"); assert.ok(narrow.height > wide.height, `${wide.height} → ${narrow.height}`); await page.clock.runFor(4000); await until(async () => Math.round((await timer.boundingBox()).width) < 300, true); await until(() => fits("timer"), true, "Nothing is cut off");
  step("Edit takes the library's newer version of a used widget"); const PART = "# Shop\nitems(name, done check)\n---\nlist items"; await op("createBoard", {id: "c", title: "Used"});
  await tool("widget.save", {widget: PART, name: "shop"}); const using = (await tool("widget.make", {boardId: "c", x: 0, y: 0, widget: "# Party\nshop.items\n- Bread\n---\nuse shop"})).itemId; await tool("widget.save", {widget: `${PART}\nnote "Take a bag"`, name: "shop", replace: true});
  await page.goto(`${base}/boards/c/`); await w(using).locator(".w-line").first().waitFor(); assert.equal(await w(using).getByText("Take a bag").count(), 0);
  await page.locator(`#world .workspace-card:has([data-widget="${using}"])`).click({button: "right", position: {x: 60, y: 12}}); await page.locator("[data-tile-menu=widget-edit]").click(); await page.getByLabel("Take shop as the library has it now").check(); await page.locator(".widget-dialog").getByRole("button", {name: "Save"}).click();
  await w(using).getByText("Take a bag").waitFor(); assert.deepEqual((await data(using)).shop.items.map(r => r.name), ["Bread"], "The data stays");
  assert.deepEqual(errors, []); console.log("Widget rows have their own buttons, timers count once started, titles keep their order, and cards refit.");
} finally { await browser?.close(); if (server) await closeAppServer(server); await rm(root, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); }
