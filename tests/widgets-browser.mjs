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
const DAY = `# Day sheet
glasses number 0..12 = 5
steps(what, place hall|garden|foyer, at time, site link, cost number $, ready check)
- Doors | hall | 9:15 | Plan https://example.com/plan | 20
- Lunch | garden | 13:00 | | 60.5
- Setup | hall | 8.30 | | 10
---
counter glasses
table steps by place total cost search
list steps by place sort at total cost
chart sum(steps, cost) by place
chart count(steps) by ready "Ready"`;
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
  {
    // A press on a card's own field: moved, it carries the card; let go, it edits; in a field being edited, it selects.
    const held = plan.locator('.w-board-column').nth(2).locator(".w-card"), title = held.locator("textarea").first(), there = await title.boundingBox(), first = await plan.locator(".w-board-column").nth(0).boundingBox(), name = (await rows("plan")).tasks.find(t => t.status === "done").id, status = async () => (await rows("plan")).tasks.find(t => t.id === name).status;
    const sweep = async (x, y) => { await page.mouse.move(there.x + 3, there.y + 9); await page.mouse.down(); await page.mouse.move(there.x + 12, there.y + 11, {steps: 3}); await page.mouse.move(x, y, {steps: 6}); await page.mouse.up(); }, field = () => page.evaluate(() => { const a = document.activeElement; return a.matches(".w-card textarea") && [a.selectionStart, a.selectionEnd]; });
    await title.click({position: {x: 3, y: 9}}); assert.deepEqual(await field(), [0, 0], "A click puts the caret where it was pressed");
    await sweep(there.x + 40, there.y + 9); const [from, to] = await field(); assert.ok(to > from, "In a field being edited a drag selects"); assert.equal(await status(), "done");
    await page.keyboard.press("Enter"); await sweep(first.x + 40, first.y + 50); await until(status, "todo", "A drag from the title carries the card"); assert.equal(await field(), false, "and edits nothing"); assert.deepEqual(await placed(), start, "and the widget stays");
  }
  await plan.getByRole("button", {name: "Restart"}).click(); await until(async () => (await rows("plan")).tasks.map(t => t.status), ["todo", "todo"], "A button acts on every row");
  await plan.getByRole("button", {name: "As a list"}).click(); await plan.locator(".w-list").waitFor({state: "visible"}); await page.waitForTimeout(300); assert.equal(await plan.evaluate(el => el.scrollHeight <= el.clientHeight + 1), true, "The card makes room for an opened section");

  step("an agent's change shows in the open page, beside what is being typed");
  await row(page, 0).locator("textarea").click(); await page.evaluate(() => document.activeElement.setSelectionRange(1e6, 1e6)); await page.keyboard.type(" tonight");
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

  step("undo of a changed description keeps the row an agent added after it");
  const stored = async () => (await getBoardSnapshot(config, "home-board")).items["weekly-chores"].content, had = await stored();
  await face.hover(); await face.locator("[data-item-controls]").click(); await page.getByRole("menuitem", {name: /Edit description/}).click();
  await page.locator(".widget-source").fill("# Weekly chores\nchores(name)\n---\ntable chores"); await page.locator(".widget-dialog [type=submit]").click(); await page.locator(".widget-dialog").waitFor({state: "hidden"});
  await page.getByText(/Cleared, .* Undo brings it back\./).first().waitFor(); await tool("widget.data", {itemId: "weekly-chores", add: {chores: ["Late"]}}); await face.locator(".w-tr").nth(had.data.chores.length).waitFor();
  await page.locator("#viewport").focus(); await page.keyboard.press("Meta+z"); for (let i = 0; i < 60 && (await stored()).widget !== had.widget; i++) await page.waitForTimeout(50);
  const back = await stored(); assert.deepEqual(back.data.chores.slice(0, -1), had.data.chores); assert.equal(back.data.chores.at(-1).name, "Late"); await tool("widget.data", {itemId: "weekly-chores", remove: [`chores.${back.data.chores.at(-1).id}`]});

  step("save to the library and place a copy on another board, by hand");
  await face.hover(); await face.locator("[data-item-controls]").click(); await page.getByRole("menuitem", {name: /Save to library/}).click();
  await page.locator(".widget-dialog [name=name]").fill("chores"); await page.locator(".widget-dialog [type=submit]").click(); await page.locator(".widget-dialog").waitFor({state: "hidden"});
  await page.goto(`${base}/boards/other/`); await page.locator("#add, [aria-label='Add'], button:has-text('Add')").first().click(); await page.getByRole("menuitem", {name: /^Widget/}).click();
  await page.locator(".widget-dialog label", {hasText: "Weekly chores"}).click(); await page.waitForFunction(() => document.querySelector(".widget-source").value.includes("chores(")); await page.locator(".widget-dialog [type=submit]").click();
  await page.locator("#world .widget .w-table").waitFor(); assert.equal(await page.locator("#world .w-tr").count(), 0, "A saved widget is placed with data of its own");

  await op("createBoard", {id: "day-board", title: "Day board"}); await tool("widget.make", {boardId: "day-board", widget: DAY, x: 0, y: 0});
  await page.goto(`${base}/boards/day-board/`); await page.locator("#world .w-table .w-tr").first().waitFor();
  const day = w(page, "day-sheet"), table = day.locator(".w-table"), read = async () => (await getBoardSnapshot(config, "day-board")).items["day-sheet"].content.data, step1 = name => table.locator(".w-tr", {has: page.locator(`textarea[aria-label="What"]`)}).nth(name);
  const run = () => table.locator(".w-body").evaluate(el => [...el.children].map(c => c.dataset.group ? c.querySelector(".w-group-word").textContent.toUpperCase() : c.dataset.row ? c.querySelector("textarea").value : "+").join(" "));
  const place = what => async () => (await read()).steps.find(r => r.what === what).place;
  const fits = () => day.evaluate(el => [el.scrollHeight <= el.clientHeight, el.lastElementChild.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom + 1, el.scrollWidth <= el.clientWidth]);

  step("counter: − and +, Shift for ten, and its range"); assert.deepEqual(await fits(), [true, true, true], "The card is made the right size");
  const more = day.getByRole("button", {name: "Increase glasses"}); await more.click(); await until(async () => (await read()).glasses, 6); await more.click({modifiers: ["Shift"]}); await until(async () => (await read()).glasses, 12, "It stops at the end of its range");
  assert.equal(await more.getAttribute("aria-disabled"), "true"); await day.getByRole("button", {name: "Decrease glasses"}).click(); await until(async () => (await read()).glasses, 11);

  step("groups: every option, adding inside one, moving between them by drag and by keys");
  assert.equal(await run(), "HALL Doors Setup + GARDEN Lunch + FOYER +");
  await table.getByRole("textbox", {name: "Add to steps, foyer"}).click(); await page.keyboard.type("Coats"); await page.keyboard.press("Enter"); await until(async () => (await read()).steps.at(-1).place, "foyer", "A row added in a group is of that group");
  await until(run, "HALL Doors Setup + GARDEN Lunch + FOYER Coats +"); await page.waitForTimeout(250); assert.deepEqual(await fits(), [true, true, true]);
  await step1(1).hover(); const held = await step1(1).locator(".w-grip").boundingBox(), over = await step1(2).boundingBox(); await page.mouse.move(held.x + 8, held.y + 14); await page.mouse.down(); await page.mouse.move(held.x + 10, held.y + 40, {steps: 4}); await page.mouse.move(over.x + 10, over.y + 4, {steps: 6}); await page.mouse.up();
  await until(run, "HALL Doors + GARDEN Setup Lunch + FOYER Coats +", "A row drags into another group"); await until(place("Setup"), "garden");
  await step1(1).locator(".w-grip").focus(); await page.keyboard.press("ArrowDown"); await until(run, "HALL Doors + GARDEN Lunch Setup + FOYER Coats +"); await page.keyboard.press("ArrowDown"); await until(run, "HALL Doors + GARDEN Lunch + FOYER Setup Coats +", "Arrows go on into the next group");
  assert.equal(await page.evaluate(() => document.activeElement.className), "w-grip", "and keep the row in hand"); await until(place("Setup"), "foyer"); await page.keyboard.press("ArrowUp"); await until(run, "HALL Doors + GARDEN Lunch Setup + FOYER Coats +"); await until(place("Setup"), "garden");
  await page.keyboard.press("Meta+z"); await until(run, "HALL Doors + GARDEN Lunch + FOYER Setup Coats +", "One undo puts back the place and the group");
  const quiet = day.locator(".w-list"); await quiet.locator(".w-line .w-grip").first().focus(); await page.keyboard.press("ArrowDown"); await until(place("Doors"), "garden", "A sorted list still moves rows between groups"); await page.keyboard.press("Meta+z"); await until(place("Doors"), "hall"); await until(run, "HALL Doors + GARDEN Lunch + FOYER Setup Coats +");

  step("totals and charts follow"); assert.equal(await table.locator(".w-foot .w-out").textContent(), "$90.50");
  const cost = step1(0).locator('input[aria-label="Cost"]'); await cost.click(); await cost.fill("30"); await page.keyboard.press("Enter"); await until(() => table.locator(".w-foot .w-out").textContent(), "$100.50"); await until(() => table.locator(".w-group .w-out").first().textContent(), "$30");
  assert.deepEqual(await day.locator(".w-chart").first().locator(".w-bar").evaluateAll(all => all.map(b => b.textContent)), ["hall$30", "garden$60.50", "foyer$10"]);

  step("time and link by hand");
  const at = step1(0).locator('input[aria-label="At"]'); await at.click(); await at.fill("9.30pm"); await page.keyboard.press("Enter"); await until(async () => (await read()).steps[0].at, "21:30", "A time typed as people write it");
  await at.click(); await at.fill("25:00"); await page.keyboard.press("Enter"); assert.equal(await at.getAttribute("aria-invalid"), ""); await page.keyboard.press("Escape");
  await context.route("https://example.com/**", route => route.fulfill({body: "ok"})); const site = step1(0).locator("a.w-link"), [opened] = await Promise.all([context.waitForEvent("page"), site.click()]); assert.equal(opened.url(), "https://example.com/plan", "A click opens the link in a new tab"); await opened.close();
  await site.focus(); await page.keyboard.press("F2"); await page.keyboard.type("Map example.com/map"); await page.keyboard.press("Enter"); await until(async () => (await read()).steps[0].site, "Map https://example.com/map", "F2 edits it"); assert.equal(await site.textContent(), "Map"); assert.equal(await page.evaluate(() => document.activeElement.className), "w-link");
  await step1(0).hover(); await step1(0).locator(".w-link-edit").click(); await page.keyboard.type("javascript:alert(1)"); await page.keyboard.press("Enter"); assert.equal(await step1(0).locator(".w-link-input").getAttribute("aria-invalid"), ""); await page.keyboard.press("Escape"); assert.equal((await read()).steps[0].site, "Map https://example.com/map", "Only web and mail addresses");

  step("find: this view only, cleared with Escape"); const field = day.getByRole("searchbox"), saved = JSON.stringify(await read()); await field.click(); await page.keyboard.type("gard");
  await until(run, "GARDEN Lunch +"); assert.equal(await day.locator(".w-find-count").textContent(), "1 of 4"); assert.equal(await table.locator(".w-foot .w-out").textContent(), "$60.50"); await page.keyboard.press("Escape"); await until(run, "HALL Doors + GARDEN Lunch + FOYER Setup Coats +"); assert.equal(await field.inputValue(), ""); assert.equal(JSON.stringify(await read()), saved, "Finding changes nothing");
  await page.waitForTimeout(250); assert.deepEqual(await fits(), [true, true, true]);
  assert.deepEqual(errors, []); console.log("Widgets work by hand: controls, rows, undo, agents, windows, reader and library; groups, totals, find, charts, counter, time and links.");
} finally { await browser?.close(); if (server) await closeAppServer(server); await rm(root, {recursive: true, force: true, maxRetries: 3, retryDelay: 100}); }
