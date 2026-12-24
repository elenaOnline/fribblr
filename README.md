# fribblr

fribblr is a **project-local workspace for ideas, resources and experiments made with your AI agent**. Your agent lays out its work on boards (to fribble it), and you review it there: title-only ideas, notes, HTML, images, videos, documents, external links and live applications, side by side. The same item can sit on several boards, open into its content or its own board, and collect comments, without its files moving.

fribblr is a fork of [Tinka](https://github.com/bladnman/tinka) by bladnman, under the same MIT License. It adds its own theme, keyboard and focus behaviour on every control (UI SDK), zoom-out navigation between items and boards, a pointing mode for showing your agent exactly what you mean, and a whiteboard proof of concept.

Each project gets its own instance. You can run `fribblr / Atlas` and `fribblr / Orchard` at the same time, with separate boards, notes, configuration, processes and saved URLs. There is no master service or shared port allocator.

![A fribblr board whose cards are boards: each card is a miniature of the board it opens.](docs/images/board.png)

## Add fribblr to a project

fribblr needs **Node.js 22 or newer** on macOS or Linux. It has no npm dependencies and no build step. There are no releases yet; install from a checkout:

```sh
git clone https://github.com/elenaOnline/fribblr.git ~/fribblr
node ~/fribblr/scripts/install.mjs --project /absolute/path/to/project
```

This installs the app into `PROJECT/fribblr/app/`, writes `FRIBBLR.md` and a fribblr section in the project's `AGENTS.md`, creates the boards folder (`design/boards`), and starts the project's instance. The last line it prints is the project's URL. Add `--port 47900` for a fixed port; otherwise fribblr picks a free one from 45080 up. `--label "Atlas"` names the instance; the default is the project folder's name. A second project is the same command with its own path.

To update, run `git -C ~/fribblr pull`, then the same install command. A project that already has upstream Tinka keeps it as it is: fribblr uses its own folder, guide, `AGENTS.md` section, port and boards. Every step, including the headless browser fribblr uses for pictures and the whiteboard, is in [docs/INSTALL.md](docs/INSTALL.md).

A project then has:

```text
AGENTS.md                 fribblr section: visual work also goes on boards, share direct links; see FRIBBLR.md
FRIBBLR.md                where the boards are, how to start and update fribblr, add work and read comments
fribblr/
  project.json            project label, relative boards path, where the app came from; no app version
  setup.mjs               install and update helper to commit with the project
  .gitignore              ignores only the replaceable app and this computer's state
  app/                    the replaceable app; ignored
  local/                  this computer's config, process record, log and board pictures (fribblr-pictures/); ignored
design/boards/            commit boards, assets, handoffs and .state/notes.json
```

fribblr keeps its managed sections current in the project-root `AGENTS.md` (read by Codex, Claude Code and other agents, created if needed) and in `FRIBBLR.md`. Each section sits between `<!-- fribblr:start … -->` and `<!-- fribblr:end -->` markers; install and each start of the project replace what is between them, refresh `fribblr/setup.mjs`, and never change your own text outside. The stock sections of an older `FRIBBLR.md` become the managed one. No other instruction file is written.

Commit `FRIBBLR.md`, `AGENTS.md`, `fribblr/project.json`, `fribblr/setup.mjs`, `fribblr/.gitignore` and the complete boards. `fribblr/project.json` holds `{"schemaVersion": 1, "projectLabel": "...", "boards": "...", "repo": "elenaOnline/fribblr", "source": "checkout"}` and no version: what is installed on this computer is recorded in the ignored `fribblr/app/INSTALLATION.json`. When `fribblr/app/` is present without `fribblr/local/` (a project copied from a template with the app in it), the first command with `--config fribblr/local/config.json` creates the config and the boards folder. Boards and experiment handoffs stay readable without the app. A hidden folder is not automatically excluded by Git: what travels is what you commit, so check ignore rules, especially for `.state/notes.json`.

Start and stop it from the project root:

```sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
node fribblr/app/cli.mjs stop --config fribblr/local/config.json
```

**Open the URL printed by `start`, each time you return.** A new automatic instance tries 45080, 45180, 45280 and so on, at most 20 candidates. It binds the real socket before choosing a port, saves the actual port in this instance's config, and tries that saved port first on restart. If it is occupied, start waits up to 2 seconds for it, then the same bounded sequence continues from there; the listener that has it is left alone, and start reports the new port. An old bookmark can point to another project after its server stops. A numeric `--port` means **fixed**: a collision fails clearly without changing any other process.

fribblr binds only to `127.0.0.1`. It answers only requests addressed to `127.0.0.1` or `localhost` at its own port, so a web page cannot reach it through a DNS name that resolves to this computer, and board links open only on this computer. Managed start and stop are for macOS and Linux; they use `ps` where the system allows it. Inside an agent's sandbox they say what the sandbox refused and give one command to run outside it.

For work on fribblr itself, run `node cli.mjs` in the checkout directly; keep config and boards outside it. `node cli.mjs init --config /absolute/config.json --boards /absolute/boards --label Atlas` makes a manual layout.

![An HTML experiment opened from its board in fribblr, with the board's frame, stepper and zoom controls around it.](docs/images/item.png)

Create a board that agents fill with the workspace tools (`item.create` and the
others in the [agent guide](docs/AGENT.md#showing-visual-work)):

```sh
node /absolute/project/fribblr/app/cli.mjs tools call board.create \
  --config /absolute/project/fribblr/local/config.json \
  --json '{"id":"first-ideas","title":"A better first step"}'
```

In a new project this also starts the workspace. The older
`board create SLUG --title TEXT` command makes the same kind of board once the
workspace exists; before that it makes a legacy board folder, which the workspace
tools cannot use until `workspace migrate --dry-run`, then `--apply`.

Or copy [`examples/first-steps`](examples/first-steps) into the external boards root for two small, runnable experiments. **+ New board** asks for a name and creates an empty board. On legacy Home, it prepares a prompt for your agent from the board name and optional idea.

New workspaces and boards start empty. Reference boards and starter experiments are optional. Legacy boards retain their copyable removal prompts. In schema 2 workspaces, removal changes metadata and keeps resource files.

Each board can have its own cover image instead of the default paper artwork. On a workspace board, the cover is its owner item's preview: give the `ownerItemId` from `board.get` a preview with `item.update` (see the [quick reference](docs/QUICKREF.md)). On a legacy board, use **Change cover…** for an agent prompt, or set `"cover": "assets/cover.svg"` in that board's `board.json`. A **1200 × 600** image is recommended; see [cover images](docs/PROTOCOL.md#board-cover-image) for the file and design guidance.

On a schema-2 nested board, select representative items and choose **Show on
parent…** to place the same work beside its round on a parent board. The source
items, notes and stars remain shared; the original placements stay in place.
Position and resize the parent placements independently, and open their source
link to return to the round. fribblr starts in Light when this browser has no
saved appearance. The System / Light / Dark choice changes fribblr's surfaces
and named drawing colors. Embedded previews keep their own appearance.
The installed [agent guide](docs/AGENT.md#make-the-work-visible) explains how to
build boards that show their work at a useful scale.

### One image of a board

To send a whole board as one picture, for a phone or a chat that cannot open a
board link, save an overview while the project's fribblr is running:

```sh
node /absolute/project/fribblr/app/cli.mjs board overview looks \
  --config /absolute/project/fribblr/local/config.json --out /absolute/project/design/looks-overview.png
```

It shows the board as it looks at its saved geometry, with only its title above
it, fitted to one PNG at most 2400 pixels wide (`--width` from 400 to 8000; a
small board is not enlarged past 125%) and as tall as the board's shape needs. It
is light by default; use `--appearance dark` for the dark look. It drives an
installed Chrome, Chromium, Edge or Brave in headless mode with a throwaway
profile (set `CHROMIUM_EXECUTABLE` to choose one) and never overwrites an existing
file. It usually takes about ten seconds, during which other fribblr commands for
this app wait; it gives up after 45 seconds, and saves nothing if the board page
fails to load. Without a browser, open `URL/boards/BOARD_ID/?overview` and take a
screenshot; that view changes nothing in the browser or the project.

### One image of an item, and its link

To show one item itself, larger than its tile, save a shot of it:

```sh
node /absolute/project/fribblr/app/cli.mjs item shot ITEM_OR_PLACEMENT_ID \
  --config /absolute/project/fribblr/local/config.json --out /absolute/shot.png --width 390
```

An HTML item renders as a page at `--width` CSS pixels (default 1280, 320–2560; 390
is a phone) at twice the pixels (`--scale 1` for plain), down to 4000 CSS pixels of
its height (`--height` to choose); an image keeps its own size (at most 4000 pixels
a side); a document shows as fribblr's reader shows it, without its controls; a note
or idea as a card. It prints the item's fribblr link first (`--board` chooses which board's),
uses the same headless browser and limits as an overview, and never overwrites a
file. Remote web pages are not loaded; a local app item is, when it is answering.

When this project's running server is verified, every tool call that changes a
board also returns `link`, the direct fribblr link to what it added or changed (`URL/boards/BOARD/#items/PLACEMENT` opens that item;
several changed items also get `links`). Searches carry `link` too, and `cli.mjs link
FILE_OR_TITLE --config PATH` finds it again. Agents give the user that link, and
when the user is away from this computer, a picture with it. If its remembered
port cannot be verified, the saved change instead returns `linkPath` and
`startCommand`: run that command, then use the actual URL it prints plus the
relative path. Do not repeat the mutation just to obtain a link.

Stop only this instance with `node /absolute/project/fribblr/app/cli.mjs stop --config /absolute/project/fribblr/local/config.json`. Use `serve` for a foreground process and Ctrl-C to stop it. PID and log files live beside the config. Managed stop checks the recorded PID, CLI path, config path, and unique process token before signaling anything. Where `ps` cannot run, as in some agent sandboxes, the server proves its own identity instead; without proof nothing is stopped.

## Initialize the flexible workspace

Version 0.5.0 adds a schema 2 workspace while preserving legacy board folders.
Initialization and migration are explicit; an app upgrade alone changes no project data.

```sh
node /absolute/app/cli.mjs workspace migrate --config /absolute/config.json --dry-run
node /absolute/app/cli.mjs workspace migrate --config /absolute/config.json --apply
node /absolute/app/cli.mjs workspace show --config /absolute/config.json
```

With no legacy boards, `workspace init --apply` initializes an empty workspace.
Metadata lives in `boardsRoot/.tinka` unless the external config specifies an
absolute `workspaceRoot`. Keep this durable directory, original board folders,
and named resource folders in project version control or an explicit backup.
App replacement never includes them. Default metadata under boardsRoot travels with committed boards; a custom absolute workspaceRoot needs deliberate backup and restoration on another machine. A copied workspace retains stable graph IDs;
this machine's config identity remains separate.

An item may have content, a child board, both, or only a title. Collection boards
automatically show up to four of their current items as an uncropped cover grid,
using saved previews, local images or local HTML. Existing covers take priority;
no cover image or extra agent task is required. References share
notes, stars and status. Each placement has its own position and size. Grid and
Canvas show the same board; moving or removing a placement does not move or delete
files. An external URL can open in a separate tab. A stopped local app retains its
preview and start instructions, with retry when its independently managed server
returns. fribblr does not run commands from item metadata.

Numbers carry through: when a tile shows a number (for example 07 from the board's manifest or an item's `number`), the opened item, browser title and a child board's top bar show it too, and it follows stepping. Leaving an item or child board by any route lands back on its tile with a short pan and a green pulse (no movement with reduced motion).

Version 0.7.0 uses one calm visual language: a single green (the fribblr mark's)
means on, selected or primary; neutrals are warm, dark mode is a softer warm
graphite, and tiles sit on the canvas with real elevation. The top bar has
**where** on the left — Navigator, Home, a parent return when applicable and the
current title — and **what** on the right: Find (⌘K), Undo/Redo, the Inspector and
the single primary **+ Add** (Text, Colored region, Arrow, shapes, items and
boards). The Inspector opens on demand at the right edge: with nothing chosen it
starts with the board itself (its name, counts and description), then View
(Layout, canvas pattern, board color and background image), Filter, Edit
(including comparison order), Feedback (Comments, Export
notes), Appearance (Mode: System/Light/Dark; Background: Blue/White, light only), Help (how to use this board, Keyboard shortcuts) and fribblr; a tile's ⋯ menu groups Open experiment, Handoff when available, Notes and
Remove from board; Details… (or ⌘/Ctrl-I with one tile selected) shows that item's notes, feedback, appearance and paper, created/edited
dates and actions. Click-away or Escape closes any temporary panel or menu. Zoom
lives in one floating pill at the lower right: −, the zoom percentage (a menu with
50/100/125%, a precise slider, Fit board, Fit selection while something is
selected, and Dots / Grid / Plain), +, the board map and Fit. The background starts Plain; Dots or Grid is a per-board view preference kept in this
browser; it never changes board data.

An opened item is one level down and keeps the board's frame: the same header
(Navigator, Home, **‹ its board**, the item's title, Find and the Inspector) and the
same pill at the lower right (−, the % menu, +, Back after a fit, and Fit). Its
content sits on a canvas of its own: ⌘/Ctrl-scroll or pinch zooms it about the
pointer, also over fribblr's own local content, and the page never zooms. A local page that
handles the pinch itself, such as a map or a canvas, keeps it and the opened page stays
put; pinch over the header, or use the pill, to zoom the whole of it. Drag the
background, or hold Space and drag, to pan. Scrolling pans over the background, and
over content with nothing to scroll, such as an image zoomed in to fill the view;
documents and pages that scroll keep scrolling themselves. HTML opens filling the
window below the header at 100%, so the page lays out at the window's real size and
scrolls itself, as Open standalone shows it; it follows window, Notes and Inspector
changes, and every item and file version opens this way. Zoom on a filled page is the
browser's ⌘+ / ⌘− (25%–500%): the page lays out at the window divided by the zoom and
reflows, still filling the window and scrolling itself to every edge; ⇧0 returns it to
100%. Fit (F) leaves Fill for the saved preview viewport (1000 × 720 when
unspecified), and Back returns to the filled zoom; **Fill** beside Fit in the pill, or
Fill the window in the % menu, returns at 100%. Opening an item never magnifies small
media past 100%, while **Fit width** (⇧1) and **Fit page** (⇧2) scale to fill the
stage width or window (including past 100%; ⇧0 returns to 100%). Pages and
documents open at **Fit width**, their full width in view from the top, with the rest a
scroll or pan away. Images open width first: at Fit width, unless **Fit page** (all of it
in view) would show it at 75% or more of Fit width's scale, so little is lost by showing
it whole. An image no wider than the window fits whole unless it is page-like and tall
(at least 2.5 times as tall as wide, and Fit page under half Fit width's scale). So a
document saved as one long image, or a portrait photo, opens at its width from the top;
landscape photos, slides, wide diagrams, phone screenshots and icons show whole; PDFs and
video fill the window either way. The pill names the fit in use and switches to the other
one (F does the same); the % menu offers **Fit width** (⇧1) and **Fit page** (⇧2) with
their zoom, marking the one in use. − and + stop on either fit as they pass it. A scroll
gesture keeps to its main direction, so reading down never drifts sideways; Shift-scroll
and dragging still pan sideways, and content much wider than the window scrolls freely.
Each item starts at its own opening fit. Back returns to the view before a fit.
Images use their natural dimensions. The resource has no outer card, and pan stops at
its bounds. Zoom on the saved size or another fixed Window size magnifies; a magnified
window scrolls its page, then pans the canvas, so its edges stay within reach. Window
and Type size reflow. The % menu also holds what the old View
panel did: Window (Saved size, Compact, Standard, Wide or a custom size dragged from the
window's corner; a chosen size carries over while stepping) and Version, Light
(Paper/Night), Type size and Open standalone.
The Inspector (⌘/Ctrl-I) starts with **Where it lives**, with two separate ways out.
*In a browser tab* has **Open standalone** (the file served by fribblr, so fribblr must be
running) and Copy link. *The file itself* shows the full absolute path with **Copy
path**, which works with no server and is what an agent needs. A remote item shows
its own address instead. *On boards* lists every board and placement that uses the
same file, including other items that point at it; choose one to go there. Below are
Feedback with Comments and Vote, Version, and Organize actions for editing details,
opening or adding a child board, moving, adding references and featuring on a parent.
Copy for an agent sits beside the local path. Reload and Keyboard shortcuts are
under Help. Favorite (☆) and Notes are in the header. Its
content belongs to the agent that made it, so adding, dragging, resizing and
backgrounds stay on boards; the editable place for an item is its own board, one
level down.

A project HTML file opened straight from fribblr's address (Open standalone, or a
`/resources/…` link) shows a small fribblr mark at the bottom left. Hover it for
**Back to fribblr · ‹item› · ‹board›**; a click returns to that opened item (the one
last opened in this browser, or the only place that shows the file). Its ⋯ menu
lists the other boards that show the file, Copy path, fribblr home and Hide (for the
rest of the tab). fribblr adds one script tag to the page only when a browser opens it
as the page itself; fribblr's own previews, curl and agents get the file's exact bytes.
Turn it off for a page with `<meta name="fribblr-return" content="off">`, or for one
visit with `?fribblr=off` (upstream's `tinka-return` and `?tinka=off` work too). Images, PDFs, video and Markdown open raw, without a mark.

Hover the title (after a moment), click it or tap it for **where you are**: Home →
the boards above → this board → this item → its own board, then a numbered list of
what sits beside it on this board, and any other boards that also show it. An
item placed on several boards uses the board you came from. Choose a row to go
there; a click outside the panel or Escape closes it. **‹ n / N ›**, which holds still at
the right end of the title row whatever the title, goes to the next item you see on the
board: area by area (regions, containers and groups), top to bottom and left to right,
and row by row inside each. An order set on purpose (Inspector → **Comparison order**,
or an agent's `reviewOrder`) is followed instead, with items added later at its end.
In Grid, stepping follows the Grid's Board order, also while you sort it by Name or
Last changed.
Reserved, building and board-only items are skipped; the count opens the same list,
and **↓ Board · N** goes down into the item's own board. Keys: ⌥← / ⌥→ on a Mac or
Ctrl+← / Ctrl+→ on Windows and Linux step, also while fribblr's own local content has
focus but never inside a text field; [ and ] and K and J step too, and plain ← / → step while
fribblr rather than the content has focus (opening an item leaves focus there, and
content that grabs focus as it loads hands it back until you click into it or press Tab).
⌥↑ / Ctrl+↑ or Escape goes up to the board, and ⌥↓ / Ctrl+↓ goes down. Stepping
replaces the address instead of adding to the browser history, so Back returns to
where you opened the item from; opening, going up and going down are one entry
each. An independent web page in its own frame keeps its keys and scroll; use the
header buttons, or click fribblr's canvas first.

Tiles rest quietly, showing state badges (favorite, notes, your vote) and one ⋯ menu. On
hover, keyboard focus or a single selection a small floating toolbar over the preview offers Open,
Comments, Vote (only once the item has a vote; Details… always offers it), Favorite and ⋯ Actions, and a selection circle appears at the
top-left corner. Board-tiles are places: stacked sheets, a recessed window onto
their contents, a serif name, "Board · N items" and an **Open board**
cue on hover. Dates everywhere use one readable format — "just now", "5 min ago",
"2 hours ago", "Yesterday, 3:40 PM", "Sat, 9:12 AM", "Oct 21", "Oct 28, 2025" —
with the exact time on hover.

Rest the pointer on the **Navigator** button at the far left of the top bar to see
what changed last; move away and it closes. Click it, or press ⌘/Ctrl-K or /, to
keep it open and search; click again, press Escape or click elsewhere to close it.
Hovering never takes the cursor out of what you are typing; with nothing else to type
into, just start typing to search. The pin docks it and the
board makes room (remembered in this browser; wide windows only).

- **Recent** lists boards by their newest change, with a picture, what happened and
  when. Changes close together are one run: "Added 13 items" opens the list in
  place, and choosing the row goes to the board, frames everything that changed and
  rings it for a moment.
- **This board** lists its items and boards, newest first. Pointing at a row
  outlines its card; cards selected on the board light their rows.
- **All boards** is the board tree by name, open to the board you are on. Shared
  boards keep their separate parent references.

Search finds names, descriptions, places and text drawn on boards. Every word must
appear, in any order; names come first, then mentions, newest first. **All**,
**Boards**, **items** and **This board** narrow it. This board dims the cards that
do not match and never hides or moves one. Choosing a result opens its board and puts
the focus on the card. Legacy boards can be found by board name; legacy experiment
contents are not searched.

**Dates on cards.** Cards on a board and on Home carry the date they last changed on
their top edge, and the newest are marked in green. Point at a date for the exact
times; "No later than" means the record could be a move rather than an edit. When
there is little room the time goes first, then the date; the newest keeps a mark.
When every card would read the same, the status line says it once instead. Moving,
resizing, starring and commenting do not count as changes.

New visual items use Full preview automatically, with a 720 × 560 placement;
title-only ideas use Compact card. Agents and the Add form use the same defaults.
Compact cards keep clear titles above uncropped images and readable build status.
Saved layouts and explicit appearance choices stay as authored; use an item's
Inspector → Appearance → Full when you want to change an existing placement.

New graph boards open in Canvas unless you have already chosen Grid. Scroll with
a mouse or trackpad to pan; Shift-scroll moves sideways. On a touch screen, swipe
the background. Pinch or Control/⌘-scroll zooms, from 2% to 1000%, around the
pointer, including over an item or the floating controls; previews never zoom
themselves. On Home and in Grid, a pinch is the browser's own zoom.
Fit board and Fit selection never magnify past 125%.
Fit follows the selection: with items selected it reads **Fit selection** with a
count and frames them; pressed again, or with nothing selected, it fits the whole
board. **F** does the same when you let it go, and ⌥/Alt-click on Fit always fits the board.
While drawing a selection box, hold **F** to fit what the box selects when you let go
(nothing selected, nothing moves) or **Z** to zoom to the box itself. The box selects as
usual, and Back returns. After any
fit a **Back** button returns to exactly where you were; it goes away once used or
when you pan or zoom yourself. The map button (**M**) shows the whole board as
outlines with your view as a frame and the selection in green: click or tap to
move there, drag the frame to pan at the same zoom, scroll over it to zoom, or
focus it and use the arrow keys and + / −. Its header fits the selection or the
board. It opens by itself at desktop widths on boards with two or more things
(cards and drawings, not arrows or stickers) that need under 75% to fit, and this
browser remembers your open/closed choice per board; on a phone it starts closed.
An open map rests faint (22%) and lets clicks through to the board; it turns solid
as the pointer comes near, shows at 70% while you pan or zoom, and fades back when
you move away. Its pin (**Keep solid**) keeps it opaque. On touch screens and
phones an open map stays solid. Fits leave room for an open map. Drag a card’s body to move it;
a click opens its preview, while notes, links and buttons keep their normal
behavior. Drag onto the interior of a board card to move the item inside it;
the destination outline and “Move into…” hint confirm the target. Its automatic
cover updates after the move. Escape cancels a drag. Drag an edge or corner of a
selected tile to resize it. With the tile’s resize grip focused, arrow keys resize
it and Shift changes the increment to ten board units. To choose a destination
without dragging, use **Move…** in the selection toolbar.
To bring an item back out, drag it onto the Parent link in the header; the hint
names that destination. A parent is available when the entry path or a unique
containing board identifies it. On a collection cover, hold a visible child tile
briefly to lift that child, then drag it onto the current canvas or another board.
Moving immediately still drags the entire collection. Releasing a held child
without moving, or returning it to its original collection, cancels the gesture.
Drag a box on empty Canvas space with a mouse or pen to select cards; any touched
part of a card counts. Hold Shift when starting the box to add to your selection.
An empty click clears it, while Shift-click on empty space preserves it. Escape
cancels the box. Unused colored-region interiors also work; their labels and
borders remain available for moving and editing the region. Touch keeps swiping
and pinching. The selection box only changes this browser’s selection.
Select several cards, then drag any selected card to move the visible selection
together. Their arrangement stays intact on the canvas, inside a destination
board, or when dropping onto Parent. Dragging an unselected card, resizing a card,
or deliberately holding a cover child still acts on that one item. Group drags
save together; a rejected move leaves the entire selection in place.
The card’s bottom name bar also drags; clicking its title still opens the item.
Select without checkboxes: Shift-, ⌘- or Ctrl-click a tile (a plain click still
opens it), click its corner selection circle, or drag a box. Selected tiles get a
green ring and check, and one floating selection bar at the bottom acts on them.
On Home and regular boards, it keeps **Arrange** and **Move…** visible when
available; **⋯ More selection actions** holds the other commands, with scoped
Archive and Remove actions at the end.
The toolbar, selection circle and resize controls keep their separate actions.
Right-click a native card for a short menu: Open, Details…, Favorite, Move to
board…, Duplicate and Remove from board.

On Canvas, select two or more items, drawings or containers, then choose
**Group** or press **⌘G / Ctrl-G**. A group saves which objects belong together
and leaves their positions and appearance as they were. Select any member to
select the whole group. Drag or nudge it together, or Option/Alt-drag to place
a second group. Choose **Ungroup** or press the same shortcut again to keep the
objects in place as separate selections. Both actions support Undo and Redo.
Select a container itself to group it with other objects. Its children follow
the container's layout.

Everything on a Canvas, items and drawings alike, sits in one stacking order.
New things land on top, except that a colored region or other backdrop drawn
around existing objects goes under them. Dragging something onto an object above
it, that it was not touching before, brings it forward; a small slip, a slide
among the same neighbours, arrow-key nudges, resizing, recoloring and editing
leave the order alone. A backdrop you drag stays beneath the things resting on it
(more than half inside it and no more than half its size). Press **]** to bring the
selection to the front or **[** to send it to the back, or choose Bring to front /
Send to back from an item's ⋯ menu or a shape's, region's or arrow's options. Undo
restores the order with the move that changed it. On boards saved before this
order, drawings without a saved place keep their kind's level: regions, shapes and
text beneath every item, arrows and stickers above.

Hold **Option** (**Alt** on Windows or Linux) as you start dragging a card or
drawn element to place a copy on the same canvas. Drag a selected member to copy
the whole selection in one Undo step. A card copy has its own position and size
and shares the same item, name and source file. Deleting the copy leaves those
and the other cards in place. A copied Text block has its own editable text.
The preview follows the object, using a still of loaded local HTML when available.
Press Escape during the drag to cancel.

Use ⌘D / Ctrl-D to duplicate the visible selection without changing the clipboard.
The independent copies retain arrangement, dimensions, appearance and feedback,
share existing resource files, and appear 32 canvas units diagonally from the
originals. They become selected and are one Undo/Redo step. ⌘A / Ctrl-A selects
all rendered cards; Enter opens the sole selected item; ⌘/Ctrl-K or / opens
Navigator; ⌘/Ctrl-I opens the Inspector; F fits the selection, then the board;
Shift-1 fits the board, Shift-2 fits the selection (by physical key, on any
layout) and Shift-0 zooms to 100%; M shows or hides the board map. K / J (also Ctrl+← / Ctrl+→ on Windows and
Linux) select the previous or next item in the same order an opened item steps through,
and bring it into view; ⌥← / ⌥→ moves the focused item. With nothing selected they continue from the board's current
item: the one you last opened or stepped to inside it, stepped to on the board or
selected on its own (remembered per board in this tab). T, S and D add Text, a Sticky note or a Markdown
Document at the pointer, N opens Quick jot, A keeps the canvas tools open, E
edits the one selected Markdown document and ⇧⌘C / Ctrl-Shift-C copies the
board's notes as Markdown.
? or Inspector → Keyboard shortcuts shows the
shortcut sheet.
Editing fields, readers, iframes and dialogs keep their native keys.

Press Delete or Backspace to remove selected items from this board immediately.
⌘Z / Ctrl-Z restores the exact placements and arrangement; Redo removes them
again. Notes, stars, child boards, resource files and references on other boards
stay available. The toolbar’s Remove from board action is also undoable and
retains its confirmation. Editing fields, readers, dialogs and active gestures
keep their normal keys. A successful removal cancels any pending Cut intent.

Use ⌘Z / Ctrl-Z to undo a move and ⇧⌘Z / Ctrl-Shift-Z to redo it. The top bar and Inspector also have
Undo and Redo. This tab remembers up to 50 successful movement, paste or board-removal steps for this
workspace, including across Parent/child navigation: card positioning, resizing,
selected-card nudges, every change to drawn elements (text, stickies, shapes, regions and arrows), and moves into or out of existing boards. A selection moves
as one step, with exact placement identities and arrangement restored. Movement undo keeps notes,
titles and content; paste undo removes only the copies that paste created. New-board creation and canonical item deletion are outside
movement history. Text fields keep their own undo, and replay is available after
gestures and writes finish. A conflicting arrangement is never overwritten; review the
latest board before retrying. New successful movement clears the redo branch.

Select items or drawn elements and use ⌘C / Ctrl-C, then ⌘V / Ctrl-V on the same
board or another board in this workspace. Copies keep their relative arrangement,
size, appearance, groups and container contents. A copied arrow stays attached to
the copies of its selected targets. Item copies have independent identities and
keep their names, notes, stars and resource references.
A copied board keeps its layout and references its existing children. Originals
stay in place. The Inspector also offers Copy selection and a Paste shortcut reminder.
The clipboard carries the selection itself, including across tabs; unrelated text
never pastes a stale selection. Another workspace's items are rejected.

Use ⌘X / Ctrl-X on selected items to mark them for moving, then paste on another
board in this workspace. Cut leaves originals in place until paste succeeds. The
move keeps the same items, notes, stars, resources, children and relative layout;
Undo restores the original source placements. Pasting back onto the source board
makes no change and keeps the pending cut. Escape, Copy or a new Cut cancels it;
Undo first cancels a pending cut before replaying movement history. Cut is usable
once across tabs in the same browser profile. Browsers without Web Locks keep
Copy available but decline board Cut. Editing fields and readers retain native Cut.
If source placement layout/order changed, paste rejects the entire move; later
item content or feedback edits remain current. An uncertain response can retry the
same destination without creating a second move.

Paste a single HTTP(S) link to make a link item with a title, description and image
when available, including public tweet metadata. Unavailable pages retain the
original address and a recognizable fallback. This explicit paste looks up bounded
public metadata; it never runs the page's HTML. Paste other text to make a document,
with a readable card excerpt and its complete text in the reader; a leading
Markdown `#` heading mark is dropped from its title. Newlines are
preserved. Oversized pastes are rejected without truncating text. Paste selects the
new cards and clears filters so they are visible; large layouts are revealed without
changing card geometry. Each paste is one undo step. Editing fields and the reader
keep their ordinary clipboard behavior.

Paste clipboard PNG, JPEG, GIF or WebP images directly onto a board, or drop image
and PDF files onto it. Canvas imports begin at the logical cursor position; Grid
arranges them automatically. Image panels show the complete uncropped image and
open the original in the reader. PDF panels and collection covers show the first
page using the browser PDF viewer when available, with a filename/open fallback
when it is unsupported. Each batch accepts up to 20 files, at most 20 MiB each
and 50 MiB total, and becomes one undo/redo step. Undo removes the placements,
while original imported files stay available. Commit `design/boards/imports/`
(or your configured boards root’s `imports/`) with the other durable board data;
these files stay outside the replaceable app and workspace metadata.

Agents use the same operations as the browser through HTTP or
`workspace op --json JSON` / `workspace op --file PATH`. See the
[schema 2 protocol](docs/PROTOCOL.md#schema-2-workspace) for resource declarations,
content examples, shared references, conflicts and migration rollback.

## Draw, read and discuss

Choose **Sticker** for board favorites and emoji categories. Search across the
whole catalog by name or keyword, then click a result or drag it onto the canvas.
Use **Skin tones** in People & Body, or include the tone in your search.
Pasting one emoji onto the canvas also makes a sticker.
Drag a corner to resize it, or drag the circular handle to rotate it. Hold Shift
to rotate in 15-degree steps. The rotation handle also accepts arrow keys.

Select native Text, Sticky notes or shapes and choose **Make container**, or use
**+ Add → Container** to start typing in a blank Text block inside a new container.
Use **Stack**, **Row** or **Grid** in the selected container's toolbar. **More**
holds gap, padding, and grid columns. Gap and padding preview the layout as you
drag the adjustment control. The grid offers its column counts directly. Drag a native block, shape or item card
into a container and release at the insertion marker. Drag it to another slot,
another container, or the open canvas. Drag a container's exposed background to
move it with its children. Removing a container leaves its children in place.
Text set to Auto height fits at its saved width and reflows the layout.
Containers hold one level.

+ Add includes Sticky note, Process (rounded box), Decision (diamond)
and Start / end (ellipse) alongside text, colored regions and arrows. Drag any
side or corner of a selected drawing's dotted outline to resize it. Hold Shift
on a corner to keep its proportions. Select a shape or sticky and drag from its
edge connection point to attach an arrow. New
connections start with a gentle curve. Select an arrow to choose **Straight**,
**Elbow** or **Curve** from its toolbar. The stroke color dot opens its palette.
In **Line options**, pick
Thin, Medium or Thick, or drag **↔** to preview a custom width. With **↔**
focused, use the arrow keys to adjust it. Scrubbing several arrows adjusts
each from its own width. Exact widths from 1 to 100 board units
are available through the decoration tools. Drag the diamond on a curve to shape
its bend. Drag a round endpoint onto a target to connect it or onto empty
canvas to leave it free. An attached endpoint follows its target. With an
endpoint focused, the arrow keys move it and Delete detaches it in place.
**Reverse direction** swaps the endpoints. Double-click the line or its label
to edit the text at the middle of the arrow. Escape cancels a drag. Focus a
drawing and press F2 to edit its text or Enter for its actions.
⌘Z / Ctrl-Z undoes every change to text, stickies, shapes, regions
and arrows in one step each, like cards: adding, moving, resizing, restyling,
editing the text and deleting them, including a mixed Delete or ⌘/Ctrl-D of cards
with drawn elements and a change applied to several at once.
Sticky and label text use plain Enter for a newline and Cmd/Ctrl+Enter to finish;
Escape also finishes and keeps what you typed, while the Cancel button discards it.
Text and Sticky blocks show a small, safe Markdown subset: **bold**, *italic*,
`code`, `- ` or `1. ` lists, `[ ]` / `[x]` checkboxes and `# ` headings; anything
else stays plain text.

The floating **Canvas tools** keep Pointer, Pan, drawing and Comment together.
They start tucked behind a small **Tools** handle at the bottom of the board:
hover or tap it to open the rail. It tucks away again right after you use a
drawing tool, or a moment after the pointer leaves it. Press **A** or the
bottom-bar tools button to keep the rail open (and again to let it tuck); this
browser remembers that. **V** selects Pointer and **H** selects Pan. Drag with
Pan to move the view, including over a card or drawing. Escape returns to
Pointer. **Text (T)** and **Sticky (S)** work at the board pointer, including
when the rail is tucked away. Double-click empty Canvas space to start Text there.
The header **+ Add** offers other shapes, documents and imports. **D** creates a
Markdown file in the boards root's `imports/` folder and edits it on its card.

Local Markdown documents are edited where they are shown, on their card or in the
reader: choose **Edit** on the card's hover toolbar, **Edit document** in its ⋯ menu
or the selection bar, or press **E** with it selected. Editing is WYSIWYG with
Markdown typing shortcuts, ⌘/Ctrl-B, -I, -K and -E, list keys and clickable
checkboxes; it saves about a second after you stop typing and when you leave, and
Escape or ⌘/Ctrl-Enter ends it. While editing, ⌘/Ctrl-Z and ⇧⌘/Ctrl-Shift-Z undo and
redo inside the document, a word of typing or one formatting change at a time
(undoing a Markdown shortcut brings back the characters you typed), and keys typed
right after the double-click that starts editing are kept. Blocks you did not touch keep their exact source.
If the file changed elsewhere since editing began, the save is refused and fribblr
says so instead of overwriting it. Document cards look like paper and fill their
tile, with checklists, strikethrough, nested formatting, and live highlights and
comments. After a save, highlights and comments follow their exact quoted text when
it can be placed without guessing; edited quotes and ties stay for review.

Text blocks offer size, ink and alignment on their contextual bar. The Ink dot
shows the painted text color. The palette keeps the chosen color, and the dot
explains when contrast adjustment changes the displayed ink. Pick S, M or
L for text and label sizes, or drag the adjustment control. The control also
accepts the arrow keys and announces the current size. New Text uses
**Auto height** and grows as you type or change the font size at its current
wrapping width. Resizing its outline turns Auto height off. **Aa** chooses the
typeface. **Text box** holds fill, border, padding and the Auto height toggle.
**Fit height once** in that panel fits a fixed block once. Delete or Backspace removes selected drawings,
and Undo restores them. Stickies start with a paper color dot and text size.
Shapes, regions and containers show their fill color in the same place. Tile
paper and board color use the same palette from their Inspectors. Native colors
adapt together when switching between Light and Dark, including custom board
colors, paper, text and arrows. fribblr preserves the saved values and the colors
inside artwork and embedded pages. With several
selected, a shared choice applies
to all of them. On Canvas
a selection box also takes drawn elements, so cards and drawn elements move, copy
and delete together as one group. Dragging or resizing snaps edges and centres to
nearby objects with thin guides (hold ⌘, or Ctrl off macOS, to turn snapping off),
and with two or more selected, **Arrange** aligns, distributes or tidies them into
a grid in one Undo step. **Quick jot** (N) is one floating line: each Enter adds a
sticky to a tidy grid in a clear area, and Escape closes it. **⇧⌘C** /
Ctrl-Shift-C, or **Copy notes as Markdown** in the Inspector's Feedback section, copies the board's text, stickies
and item titles (with their fribblr links), top to bottom.
Notes and conversation composers use the same scoped shortcut, with a platform
hint. Failed saves preserve drafts; click-away never posts a comment. Small saved
cards keep their size and expose hidden actions through More and selection controls.

A linked local Markdown item uses its actual named-root file in both its full
preview panel and reader. The reader offers Contents, the root-relative source
link and Reload source. Select text in the current document to comment on that
passage or save a persistent Highlight without a comment. Comments and replies
open in a compact conversation inside the existing reader, keeping the passage
visible. Highlights retain source-match status after edits. Raw HTML is displayed as text. Documents are limited to
2 MiB. Simple pipe tables support up to 16 columns and 200 rows. Source edits retain comment history and report uncertain or unlocated
quotes instead of silently moving a highlight. Historical document versions
remain readable; open the current version to comment.

### Comments for you and your agent

Press **C** for the Comment tool, then click empty canvas, a card or a drawn element
to drop a pin and start a thread there; Shift-C shows or hides comments. Pins show
who wrote each thread and where it stands, and a pin's card holds the messages, a
reply box and the thread's status (Open, Sent to agent, Agent working, Addressed ·
check it, Agent asks you, Resolved). Type **@** in a comment to reference an item, a
drawn element or a board; the chip shows it on the board when clicked and opens it
with ⌘-click. **Send to agent** in the bottom bar marks the open threads as sent and
copies a short prompt to paste to your agent, and **Waiting on you** in the comments
menu lists the threads an agent has addressed or asked about. When an agent says a
thread is addressed, choose **Looks good · Resolve** or **Not yet**. A pin's card can stay
open while the agent works: its status, replies and new items appear as they happen, and
a reply you are typing is left as it is. Agents find their
work with `node fribblr/app/cli.mjs inbox --config fribblr/local/config.json` (the
`feedback.inbox` tool), reply with what they changed, and never resolve or reopen a
person's thread: only its author does. New `FRIBBLR.md` files and the agent guide tell
agents to check the inbox when you mention comments or feedback, and before they
finish a fribblr task.

An agent can also wait for comments live: `inbox --watch`, run in the background,
returns as soon as a comment arrives for it. While one is waiting, **Send to agent**
shows a dot and "Agent is watching", so what you send is picked up right away. A pin
can sit on an arrow and follows it as the arrow moves; drag a pin onto another card,
drawn element or arrow to move it there. Pins that crowd together become one cluster
showing the most urgent status; click it to choose a thread. Keys pressed while the
board is busy saving, for example just after ⌘Z, wait and then run in order instead
of being dropped; Escape clears them.

Open Comments for a board-wide note or use an item's comment button for
its discussion. Add point can attach a note within a card or shape so it follows
that target; old fixed points keep their original position. A missing target
retains an explicitly detached original point. Show/hide pins, unresolved-only
filtering and resolve/reopen keep discussions recoverable. Yes, No and Abstain
replace your own prior vote; Clear removes it. No vote and Abstain are distinct.
Actor names are self-reported local labels.

Open views receive local server push updates from browser, CLI and project-file
changes. Reconnecting resynchronizes current state. Incoming changes preserve
review drafts and defer reconciliation through active gestures and open editors
(typing in a comment's card holds nothing back); an open preview
gets a reload offer when its source changes. Each project retains its independent
stream and runtime identity. Healthy connections do not poll workspace documents.

## If you're an agent

Read the project's `FRIBBLR.md` and the [quick reference](docs/QUICKREF.md); for
everyday board work they are enough. Open [the agent guide](docs/AGENT.md) or
[folder protocol](docs/PROTOCOL.md) for the tasks the quick reference's last
section names, and a board's `AGENTS.md` if it has one. The app includes all
version-specific instructions. Browser prompts identify this installation's
app, config, boards and instruction paths; they do not require a skill.

Legacy board folders carry portable instructions. Add them to an older board
without replacing an existing guide:

```sh
node /absolute/app/cli.mjs board guide board-slug --config /absolute/config.json
```

An optional global `fribblr` skill (`skill/fribblr`) installs or updates fribblr where it isn't
installed yet and points agents to a project's `FRIBBLR.md`; fribblr itself needs no
skill once installed in a project. No global registry is needed for portable
projects. Legacy workspace pointers and external data layouts remain supported.

Browser storage keys include an identity derived from this config's canonical path and boards root, adding a custom workspace metadata root when it differs from the default. A different project later using the same port cannot inherit its notes or view settings. Note writes also check the workspace identity, so stale tabs cannot write into a project that later takes their old port. Legacy server notes remain in each board's `.state/notes.json`; schema 2 review notes are canonical item metadata. Older unscoped browser caches are left untouched and are not automatically imported. Export any browser-only notes from the old app before upgrading.

## Updates for one project

An app installed from a checkout updates by `git pull` and the same install command (see
[docs/INSTALL.md](docs/INSTALL.md#update)); it never checks for releases, and `update` prints that
command. The rest of this section describes the release updater, which applies once fribblr publishes
releases.

Run the normal start command whenever returning to a project's boards, even if its server is
already running:

```sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
```

Start verifies and returns the existing instance's URL, or starts it when stopped.
Automatic update discovery runs **at most once per rolling 24 hours** (`86,400,000ms`),
reserving `lastAttemptAt` atomically *before* network I/O under a dedicated non-blocking
`.update-check.lock`. Offline or failed checks also wait 24 hours instead of retrying
every few minutes, never block CLI commands, preserve any already-known newer version
offer and the last successful check date, and never show `"Check failed"` on the main
canvas status bar. Start checks when due; visible Home and board pages also check on
opening, returning to the foreground, and when the 24-hour window is due. Hidden tabs,
`off`, and source checkouts do not poll for releases.

Release discovery reads the `https://github.com/elenaOnline/fribblr/releases/latest` redirect
and downloads direct release assets with `User-Agent: fribblr-updater`. The app sends no
project paths, project IDs or client identifiers.

The default policy is **notify** (announcing `"↑ fribblr X.Y available"` in the UI and
`current → latest` on `start`). Use the same `--config` for CLI update commands:

```sh
node fribblr/app/cli.mjs update --config fribblr/local/config.json
node fribblr/app/cli.mjs update now --config fribblr/local/config.json
node fribblr/app/cli.mjs update check --config fribblr/local/config.json
node fribblr/app/cli.mjs update later --config fribblr/local/config.json
node fribblr/app/cli.mjs update status --config fribblr/local/config.json
node fribblr/app/cli.mjs update policy auto --config fribblr/local/config.json
node fribblr/app/cli.mjs update policy notify --config fribblr/local/config.json
node fribblr/app/cli.mjs update policy off --config fribblr/local/config.json
```

- Bare `update` or `update now` checks online and updates straight to the **latest** release (as do `node fribblr/setup.mjs` and `node /absolute/fribblr-install.mjs --project /absolute/project`).
- `update status` is read-only status; `update check` forces an immediate online check without installing; `update later` snoozes reminders for 24 hours.
- `policy auto` installs compatible minor updates automatically (pausing for confirmation only if a major or migration boundary is crossed); `policy off` disables automatic checks and in-browser update prompts while still allowing manual CLI updates (`cli.mjs update [now]` or `setup.mjs`).

Preferences and check cache stay in ignored `fribblr/local/updates.json` (or `CONFIG_PATH.updates.json`
beside manual/dotfolder configs, so different configs never silently share consent).
What is currently installed on this machine lives locally in ignored `fribblr/app/package.json`
and `fribblr/app/INSTALLATION.json`, never in `fribblr/project.json`. No background service,
daemon, model or registry is involved.

Releases bump the minor number and are shown as X.Y ("fribblr 1.12"); there are no patch
releases. Machinery keeps X.Y.Z (`package.json`, `lib/update-compatibility.json`, the
`vX.Y.Z` tag, and `fribblr/app/INSTALLATION.json`), and X.Y inputs normalize to X.Y.0.
Older releases with a non-zero patch number, such as 1.0.4, still display it.
Compatibility checks validate `migration`, supported workspace/config `schemas`,
`runtime`, and SHA-256 package digests; an app update never implicitly migrates
workspace data.

In the browser, `"↑ fribblr X.Y available"` appears quietly on a board's floating status
line and on Home's live line (a pill on phones), opening a popover with **Update now**,
**Later** (24 hours), and **Install compatible updates automatically** (`auto`). The
board Inspector's **fribblr** section shows the installed version and policy (**Ask first** /
**Automatic** / **Off** for `notify` / `auto` / `off`). Clicking **Update now**
(`POST /api/update/install`) installs the latest release directly—with no `NOT_PRISTINE`
browser block (an adjacent `.app.backup-*` copy is always saved), no stale-offer `--to`
failure, and no extra `--major` flag gate when the user explicitly initiated the update.

During an update, fribblr stages the verified archive into `.app.stage-*`, runs a pre-flight
check *before* stopping the running server, broadcasts `event: updating` over `/api/events`
SSE so all open browser tabs and Markdown editor iframes hold and retry writes cleanly
without `"Reconnecting…"` flicker, drains and stops the old server cleanly (cleaning up
stale dead `.pid.json` and foreground `serve` records within an 11s drain window), swaps
`fribblr/app` atomically (retaining `.app.backup-*`), rebinds the exact saved port (retrying
up to 2s across `TIME_WAIT` without hopping ports), verifies `/api/health` (rolling back
automatically to `.app.backup-*` on failure), reconnects `inbox --watch` automatically,
and refreshes portable `fribblr/setup.mjs`, `AGENTS.md` markers, and `FRIBBLR.md` markers
(stripping any legacy `version` key from `fribblr/project.json` with zero routine `project.json`
Git churn). Once pending saves flush and the swapped server answers, the **initiating tab
reloads automatically** preserving canvas zoom, pan, round, and open item, while *other*
open tabs or background CLI updates show the passive `"fribblr X.Y updated · Refresh"` prompt.

In a sandbox that allows no local server, the new app cannot be checked. A first
install is kept but not started, and an update changes nothing. Either way the output
ends with one command to run outside the sandbox.

`FRIBBLR_UPDATE_FEED=/absolute/folder` (or the older `TINKA_UPDATE_FEED`) makes the updater read releases from a local folder
of `scripts/package.mjs` outputs instead of GitHub, for offline mirrors and tests; every
other check still applies. Keep one installed app copy per project when projects need
independent upgrades; never share an app copy among configs you intend to update independently.

Config, boards, notes, logs, and PID state must stay outside the app directory. Existing version 0.1 configs remain fixed-port configurations; add `"projectLabel": "Your project"` and optionally `"portMode": "auto"`. The legacy `title` property remains accepted but project identity comes from `projectLabel`.

See [installing](docs/INSTALL.md), [operations](docs/README.md), [release packaging](docs/RELEASE.md), [branding notes](docs/BRANDING.md) and [maintainer guidance](AGENTS.md). fribblr is open source under the [MIT License](LICENSE), as is [Tinka](https://github.com/bladnman/tinka), which it is forked from.

Boards on Home appear last-changed first, including graph and legacy boards
together. A board's Grid keeps the board's own order unless you choose **Last
changed** or **Name** at its top; that is only a view, remembered in this browser.
In board order, nested board cards use the child board’s creation date within
each retained round, sorting only among board-card slots. Other items, Canvas
geometry, saved review order and reader comparison order stay intact. Renames,
notes and edits do not change this display order. Equal dates retain source order;
boards with missing or invalid dates follow dated boards in source order.
Each Home card's window is a miniature of the board — its regions and tiles at their real positions, with saved images and a few live HTML thumbnails — or, for boards too sprawling to read that small, a collage of four items; the same window appears on board-tiles inside boards. Select Home cards the same way as tiles: the corner circle, Shift/⌘/Ctrl-click or a drag box on empty space, then act from the floating selection bar. Every Home card carries the date anything
on its board last changed, and a neutral **New** marker for boards created in the
last 24 hours. Find opens the search panel (/ or ⌘/Ctrl-K), and the sort control
offers **Last changed** (the default), **Newest created** and **Name**; the choice is
remembered in this browser.

Tile surfaces use opaque tonal stone in Light and green-stone in Dark, with
14-unit host insets and no decorative resting outline. Authored preview content
and explicit paper choices retain their own appearance. Dots fade substantially
at 50% zoom and disappear at 25%. Legacy cards share the compact title, favorite,
notes state and ellipsis anatomy; their removal action still prepares an agent
prompt and does not mutate or delete files. Schema 2 removal remains undoable
placement removal. Tile Notes opens a draft editor: Save note or Cmd/Ctrl-Enter
commits, Cancel discards that draft, and Escape/click-away retains it for return.
Failed saves keep the draft available for retry. Reader and Inspector notes keep
their existing autosave behavior; notes and favorites remain shared by references.

Words being typed are kept in this browser within a third of a second and survive a
reload, a closed tab or an update of fribblr: board text (stickies, shapes, texts,
arrow labels, area names), documents, Quick jot, comments and the fields of fribblr's
dialogs. They come back when a board loads or when you open the same box. If you are
already typing or have something open, nothing moves and a notice offers **Bring
back**. They do not take the keyboard. Board text and documents
then save themselves with a short notice and **Undo**; if someone changed the same
text meanwhile, both versions are kept and nothing is overwritten. Quick jot opens
again with its words; a dialog offers to open. If two tabs held words for the same
box, the newest come first and the others after those are saved or thrown away.
Kept words stay until they are saved, thrown away, or the browser's data is cleared.
**Cancel** throws away what you typed on the board, **Start over** what is in a form;
closing a form with × or Escape, and Escape in Quick jot, keep them for next time. A
notice says so when the browser has no room left to keep words. While a document is
open in the reader, that message can be hidden behind it. If the whole browser or the
computer dies, the last few seconds can be missing. The words are not in another browser, a private window or at another port.
Pages opened by fribblr 1.24 or earlier do not keep text in an open editor, so finish
what you are typing before the update to 1.25.

Home keeps its responsive **Grid** and sorting, and offers **Canvas** for saved board-card positions. Select two or more active graph boards and choose **Arrange** directly from either view to align, distribute or tidy them using the same controls as a board. Arrange enters Canvas; drag or arrow-key nudge selected cards there. Layout Undo/Redo works across reloads in the same tab. Returning to Grid keeps the saved Canvas arrangement. Move, Add reference, Archive and Remove from home retain their existing membership behavior; legacy boards retain their conversion route.
