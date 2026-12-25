// Widgets by hand, at 1000 by 610: every control changes data and never the card; changes save, survive a reload, undo with
// the board's own Undo, and meet an agent's and another window's changes to other cells without losing any.
import assert from "node:assert/strict";
import {mkdtemp, rm} from "node:fs/promises"; import os from "node:os"; import path from "node:path"; import {pathToFileURL} from "node:url";
import {main} from "../cli.mjs"; import {loadConfig} from "../lib/config.mjs"; import {applyOperation, getBoardSnapshot} from "../lib/workspace.mjs"; import {callTool} from "../lib/tools.mjs"; import {listen, closeAppServer} from "../server.mjs";
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : "playwright");
const root = await mkdtemp(path.join(os.tmpdir(), "fribblr-widgets-")); let server, browser;
const step = name => process.env.VERBOSE && console.log(`· ${name}`);
const CHORES = `# Weekly chores
chores(name, who Ana|Bo, due date, done check)
- Dishes | Ana | 2026-12-25
- Bins | Bo | 2026-12-24
- Plants | Ana | | x
---
progress chores where done
table chores`;
const PLAN = `# Plan
tasks(task, status todo|doing|done:good, effort 1..8)
- Guide | doing | 3
- Demo | todo | 5
energy 1..5 = 3
loud check = no
---
slider energy
switch loud
board tasks by status
button "Restart": set tasks.status = todo
fold "As a list"
  list tasks`;
try {
  const file = path.join(root, "config.json"); await main(["init", "--config", file, "--boards", path.join(root, "boards"), "--label", "Widgets"]);
  const config = await loadConfig(file), op = (type, fields) => applyOperation(config, {type, operationId: crypto.randomUUID(), ...fields});
  await op("createBoard", {id: "home-board", title: "Home board"}); await op("createBoard", {id: "other", title: "Other board"});
  const tool = (name, input) => callTool(config, name, input), rows = async id => (await getBoardSnapshot(config, "home-board")).items[id].content.data;
  await tool("widget.make", {boardId: "home-board", widget: CHORES, x: 0, y: 0}); await tool("widget.make", {boardId: "home-board", widget: PLAN, x: 520, y: 0});
  server = await listen(config, {port: 0}); const base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({headless: true, args: ["--mute-audio"], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 610}, deviceScaleFactor: 2}), errors = [];
  context.setDefaultTimeout(6000);
  const open = async (at = "/boards/home-board/") => { const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message)); await page.goto(base + at); await page.locator(".widget > *").first().waitFor(); return page; };
  const page = await open(), w = (p, id) => p.locator(`#world [data-widget="${id}"]`), row = (p, name) => w(p, "weekly-chores").locator(".w-tr").filter({has: p.locator(`textarea[aria-label="Name"]`)}).nth(name);
  const until = async (read, want, what) => { let got; for (let i = 0; i < 60; i++) { got = await read(); try { assert.deepEqual(got, want); return; } catch {} await page.waitForTimeout(50); } assert.deepEqual(got, want, what); };
  const placed = async () => (await getBoardSnapshot(config, "home-board")).placements.map(p => [p.itemId, p.x, p.y]);
  const start = await placed(), chores = w(page, "weekly-chores"), plan = w(page, "plan");
  const names = async () => (await rows("weekly-chores")).chores.map(r => r.name);

  step("check: data changes, the card is neither dragged nor selected, progress follows");
  await row(page, 0).locator("ui-checkbox").click();
  await until(async () => (await rows("weekly-chores")).chores[0].done, true, "A check saves");
  assert.equal(await chores.locator(".w-progress-text").textContent(), "2 of 3");
  assert.equal(await page.locator(".workspace-card.selected, .workspace-card[aria-selected=true]").count(), 0, "A check does not select the card");

  step("typing: letters are text, not board shortcuts");
  const name = row(page, 1).locator("textarea"); await name.click(); await name.fill(""); await page.keyboard.type("fancy ? bins n"); await page.keyboard.press("Enter");
  await until(async () => (await rows("weekly-chores")).chores[1].name, "fancy ? bins n", "Typing saves on Enter"); assert.equal(await page.locator("dialog[open]").count(), 0, "No shortcut opened anything");
  assert.equal(await page.locator("#world .workspace-card").count(), 2, "No shortcut created anything");

  step("choice and date menus");
  await row(page, 0).locator(".w-choice").first().click(); await page.getByRole("menuitemradio", {name: "Bo"}).click(); await until(async () => (await rows("weekly-chores")).chores[0].who, "Bo", "A choice saves");
  await row(page, 0).locator(".w-date").click(); await page.locator(`.w-date-popover ui-calendar-day[value="2026-12-30"]`).click(); await until(async () => (await rows("weekly-chores")).chores[0].due, "2026-12-30", "A date saves");

  step("add, several at once; the card grows");
  const before = (await page.locator('#world .workspace-card').first().boundingBox()).height, add = chores.locator(".w-add-field");
  await add.click(); await page.keyboard.type("Sweep"); await page.keyboard.press("Enter"); await page.keyboard.type("Post"); await page.keyboard.press("Enter");
  await until(names, ["Dishes", "fancy ? bins n", "Plants", "Sweep", "Post"], "Enter adds a row and stays ready for the next");
  await page.waitForTimeout(200); const after = (await page.locator('#world .workspace-card').first().boundingBox()).height; assert.ok(after > before + 40, `The card follows its rows: ${before} → ${after}`);
  assert.equal(await chores.evaluate(el => el.scrollHeight <= el.clientHeight), true, "Nothing is cut off");

  step("reorder by drag and by keys, remove");
  const grip = row(page, 4).locator(".w-grip"), to = await row(page, 0).boundingBox(); await row(page, 4).hover(); const from = await grip.boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2); await page.mouse.down(); await page.mouse.move(from.x + 8, from.y - 30, {steps: 4}); await page.mouse.move(to.x + 8, to.y + 3, {steps: 6}); await page.mouse.up();
  await until(names, ["Post", "Dishes", "fancy ? bins n", "Plants", "Sweep"], "A row drags by its grip"); assert.deepEqual(await placed(), start, "Dragging a row leaves the card where it is");
  await row(page, 0).locator(".w-grip").focus(); await page.keyboard.press("ArrowDown"); await until(names, ["Dishes", "Post", "fancy ? bins n", "Plants", "Sweep"], "Arrows on the grip move a row");
  await row(page, 1).hover(); await row(page, 1).locator(".w-remove").click(); await until(names, ["Dishes", "fancy ? bins n", "Plants", "Sweep"], "Remove");

  step("undo and redo with the board's own keys, from inside and out");
  await page.keyboard.press("Meta+z"); await until(names, ["Dishes", "Post", "fancy ? bins n", "Plants", "Sweep"], "⌘Z puts the row back where it was");
  await page.keyboard.press("Meta+Shift+z"); await until(names, ["Dishes", "fancy ? bins n", "Plants", "Sweep"], "⇧⌘Z removes it again");
  await page.locator("#undo, [data-undo], button[aria-label^='Undo']").first().click(); await until(names, ["Dishes", "Post", "fancy ? bins n", "Plants", "Sweep"], "The Undo button too");

  step("slider, switch, board card, button, fold");
  await plan.locator("ui-slider input").focus(); await page.keyboard.press("ArrowRight"); await until(async () => (await rows("plan")).energy, 4, "Slider");
  await plan.locator("ui-switch").click(); await until(async () => (await rows("plan")).loud, true, "Switch");
  const card = plan.locator(".w-card").filter({has: page.locator("textarea")}).first(), column = await plan.locator(".w-board-column").nth(2).boundingBox(), box = await card.boundingBox();
  await page.mouse.move(box.x + box.width - 14, box.y + box.height - 8); await page.mouse.down(); await page.mouse.move(box.x + box.width + 30, box.y + box.height, {steps: 4}); await page.mouse.move(column.x + 40, column.y + 60, {steps: 6}); await page.mouse.up();
  await until(async () => (await rows("plan")).tasks.map(t => t.status).sort(), ["doing", "done"], "A card drags to another column"); assert.deepEqual(await placed(), start, "and the widget stays");
  await plan.getByRole("button", {name: "Restart"}).click(); await until(async () => (await rows("plan")).tasks.map(t => t.status), ["todo", "todo"], "A button acts on every row");
  await plan.getByRole("button", {name: "As a list"}).click(); await plan.locator(".w-list").waitFor({state: "visible"}); await page.waitForTimeout(300); assert.equal(await plan.evaluate(el => el.scrollHeight <= el.clientHeight + 1), true, "The card makes room for an opened section");

  step("an agent's change shows in the open page, beside what is being typed");
  await row(page, 0).locator("textarea").click(); await page.keyboard.press("End"); await page.keyboard.type(" tonight");
  await tool("widget.data", {itemId: "weekly-chores", set: {"chores.r2.done": true}});
  await page.waitForFunction(() => document.querySelectorAll('[data-widget="weekly-chores"] ui-checkbox[data-checked]').length === 3, null, {timeout: 9000});
  assert.equal(await row(page, 0).locator("textarea").inputValue(), "Dishes tonight", "What is being typed stays"); await page.keyboard.press("Enter");
  await until(async () => (await rows("weekly-chores")).chores.map(r => [r.name, r.done ?? false]).slice(0, 1), [["Dishes tonight", true]], "Both changes are kept");

  step("two windows, two cells at once");
  const second = await open(); await Promise.all([row(page, 3).locator("ui-checkbox").click(), row(second, 4).locator("ui-checkbox").click()]);
  await until(async () => (await rows("weekly-chores")).chores.slice(3).map(r => r.done ?? false), [false, true], "Neither window's change is lost");
  await page.waitForFunction(() => document.querySelector('[data-widget="weekly-chores"] .w-progress-text').textContent === "3 of 5"); await second.close();

  step("reload"); await page.reload(); await page.locator(".widget .w-tr").first().waitFor(); assert.equal(await row(page, 0).locator("textarea").inputValue(), "Dishes tonight");

  step("the edge drags the card; the opened view is the same widget");
  const face = page.locator("#world .workspace-card").first(), head = await face.boundingBox(); await page.mouse.move(head.x + 200, head.y + 12); await page.mouse.down(); await page.mouse.move(head.x + 220, head.y + 60, {steps: 5}); await page.mouse.up();
  await until(async () => { const [, x, y] = (await placed())[0]; return x !== start[0][1] || y !== start[0][2]; }, true, "The header drags the card");
  await face.locator(".workspace-panel-title").click(); const frame = page.frameLocator("#reader-dialog iframe"); await frame.locator(".widget .w-tr").first().waitFor();
  await frame.locator(".w-tr").nth(0).locator("ui-checkbox").click(); await until(async () => (await rows("weekly-chores")).chores[0].done ?? false, false, "A check in the opened view saves");
  await page.waitForFunction(() => document.querySelector('#world [data-widget="weekly-chores"] .w-progress-text').textContent === "2 of 5"); await page.keyboard.press("Escape"); await page.locator("#reader-dialog").waitFor({state: "hidden"});

  step("save to the library and place a copy on another board, by hand");
  await face.hover(); await face.locator("[data-item-controls]").click(); await page.getByRole("menuitem", {name: /Save to library/}).click();
  await page.locator(".widget-dialog [name=name]").fill("chores"); await page.locator(".widget-dialog [type=submit]").click(); await page.locator(".widget-dialog").waitFor({state: "hidden"});
  await page.goto(`${base}/boards/other/`); await page.locator("#add, [aria-label='Add'], button:has-text('Add')").first().click(); await page.getByRole("menuitem", {name: /^Widget/}).click();
  await page.locator(".widget-dialog label", {hasText: "Weekly chores"}).click(); await page.waitForFunction(() => document.querySelector(".widget-source").value.includes("chores(")); await page.locator(".widget-dialog [type=submit]").click();
  await page.locator("#world .widget .w-table").waitFor(); assert.equal(await page.locator("#world .w-tr").count(), 0, "A saved widget is placed with data of its own");
  assert.deepEqual(errors, []); console.log("Widgets work by hand: controls, rows, undo, agents, windows, reader and library.");
} finally { await browser?.close(); if (server) await closeAppServer(server); await rm(root, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); }
