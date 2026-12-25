# Using fribblr as an agent

fribblr works through ordinary folders and JSON; no separate skill is needed once fribblr is in a project.
Use this installation's README and protocol as the authority for its version.

For everyday board work (start, boards, items, status, previews, drawing tools,
pictures and comments), [QUICKREF.md](QUICKREF.md) is enough. Read this guide
and the protocol for the tasks its last section names.

## Find this project's boards

Read the project's `AGENTS.md` and `FRIBBLR.md`. A portable project has a visible
`fribblr/project.json` (`{ "schemaVersion": 1, "projectLabel": "...", "boards": "...", "repo": "elenaOnline/fribblr" }`—never version-pinned; legacy `version` keys are ignored and stripped automatically),
plus `fribblr/setup.mjs`. Its replaceable app is `fribblr/app` (where `fribblr/app/package.json` and `fribblr/app/INSTALLATION.json` record what is locally installed on this machine); local absolute
config, PID and logs are in `fribblr/local`. See the root README for setup.

Manual installations may use a different config or external boards. Keep their
locations.
<!-- rebrand:off -->
A `tinka/` or `.tinka/app` folder in a project is upstream Tinka, a separate app
with its own boards; use it only when the user means Tinka.
<!-- rebrand:on -->
The app never reads a registry or discovers other processes.

When `fribblr/app` and `fribblr/project.json` are already present without `fribblr/local`
(for example, a project copied from a pre-installed template), `start`—and any other
`--config fribblr/local/config.json` command (`inbox`, `tools call`, `update`)—validates
`fribblr/project.json` and creates `<boards>` and `fribblr/local/config.json` (with an
automatic port from 45080 up) automatically on first run, with no `setup.mjs` step. If an
existing `fribblr/local/config.json` points at another folder's `boardsRoot` (such as
after copying a project with its `fribblr/local/` folder), fribblr refuses with an
actionable error rather than touching the other project's boards.

When a project has no `fribblr/app` yet—after cloning from Git, say, since
`fribblr/app/` and `fribblr/local/` are git-ignored—fribblr is simply not installed on this
machine yet. That is normal and nothing was lost: on a new project with empty boards,
tell the user you are installing fribblr, not that it is missing. Say restoring only
when the project clearly used fribblr before: its boards already hold work (after
cloning to another machine, say), or its app folder was removed. To install, restore
or update fribblr, look at `fribblr/project.json`: with `"source": "checkout"` run the
installer of a fribblr checkout (`git -C /absolute/fribblr pull`, then
`node /absolute/fribblr/scripts/install.mjs --project /absolute/project`; see
[INSTALL.md](INSTALL.md)). Otherwise run `node fribblr/setup.mjs`, which installs the latest
published release (`--zip PATH --checksum PATH` for a local package).
Both create local config from relative paths while preserving all boards and disk notes. If no setup exists, follow the root
README's installation procedure; no separate skill is required. Ask for a location only
when the project gives none. Recommend visible `fribblr/` for tooling and
`design/boards/` for durable content. Installation paths are configurable.

When asked to open or return to boards, always run the normal `node /absolute/app/cli.mjs start --config /absolute/config.json`, even if the server is already healthy. This checks for updates at most once per rolling 24 hours (reserving `lastAttemptAt` atomically before network I/O under non-blocking `.update-check.lock`) and returns the verified existing URL without restarting it. Under default `notify` policy, fribblr announces `"↑ fribblr X.Y available"` (`current → latest`) when a newer release exists; relay an available update in one short sentence offering update now, later, or always install compatible updates, without dumping raw CLI lines or local paths into the conversation. Do not select `auto` policy without the user's explicit personal consent (`auto` installs compatible minor updates automatically and pauses for confirmation only when a major or migration boundary is crossed). When the user asks to update fribblr, run `node /absolute/app/cli.mjs update --config /absolute/config.json` (bare `update` or `update now`): an app from a release is updated straight to the latest one; an app installed from a checkout prints the install command to run instead.

Treat saved URLs in conversations, bookmarks and project notes as hints: after an
instance stops, another project may use its port. Run this project's config-specific
`start` before following or sharing those links, then use the actual URL it prints.
When it says the address is checked, no further check is needed; otherwise verify
`URL/api/health` matches the selected canonical config path, boards root and project
label. Keep the board/item path from an older link only after confirming it exists in
this verified workspace.

If start reports that the remembered port was occupied and selects a new URL, tell
the user that something was using the old port, this project's fribblr moved to the
printed URL, and the chosen port was saved for next time. Share links using that
new URL. A fixed-port collision fails instead; report it for a deliberate config
choice. Do not kill, adopt or reconfigure another instance to resolve a collision.

If a fribblr command says it runs inside a sandbox, or that a sandbox refused something,
run the command it names outside the sandbox: ask for permission with the plain
question it gives, or ask the person to run it in their own terminal. Never answer with
a foreground `serve` in the sandbox; it stops when your command or turn ends.

Always give the person the address start printed, with any returned `linkPath` added.
If you could not check it from inside the sandbox, say so; never leave it out.
If fribblr still runs inside the sandbox, say that the address can stop working, and
give the command too.
A later start outside the sandbox takes over a server that a sandbox started, normally
on the same address.

## Your fribblr toolkit: items vs. fribblr tools

Keep a clear boundary between **items** (the work you are showing) and **fribblr tools** (what you draw and compose directly on the board):

- **Items (`item.create`)** are the actual work pieces you are showing, comparing, versioning, or reviewing — images, HTML mockups and prototypes, PDFs, videos, long-form or file-backed Markdown documents, external URLs, and child boards. If your page uses Escape, call `preventDefault()`; otherwise fribblr takes it as leaving.
- **fribblr tools** are native board elements you draw directly on the canvas around and between items:
  - **Basic everyday tools:**
    - `text.create` — Markdown headings, intros, bullets, and clickable `[ ]` checklists directly on the board (**auto-height by default** — omit `height`).
    - `sticky.create` — colored sticky notes (`palette:gold` by default) for quick callouts, open questions, and `"Still building…"` status notes.
    - `arrow.create` — curved, elbow, or straight arrows connecting items, stickies, shapes, or coordinates, with optional midpoint labels (no bounding-box math needed).
    - `sticker.create` — emoji badges and reactions (`🚀`, `⭐`, `🔥`).
  - **Organization & diagram tools:**
    - `region.create` — tinted background zones with optional headers for grouping areas of a board.
    - `container.create` — auto-layout `vertical`, `horizontal`, or `grid` stacks for Text blocks, shapes, and item placements.
    - `shape.create` — flowchart shapes (`rounded`, `diamond`, `ellipse`, `rectangle`) with centered labels.

**Rule of thumb:** Never wrap a board intro, caption or status note inside an item card (`item.create`): put it straight on the board, and keep it short. Reserve `item.create` for real artifacts.

## Showing visual work

To think something through with the user (a brainstorm, a plan, a choice), follow
"Thinking together on a board" in the [quick reference](QUICKREF.md). To add to a
board, [KINDS.md](KINDS.md) says where things go.

A checklist, tracker, budget or planner that the person will use by hand and you
will read and change is a widget, not a page or drawn text: describe it in a few
lines ([widgets](WIDGETS.md)). Work to look at or review stays an item.

In a project with fribblr, boards are the expected place for explorations,
alternatives to compare, designs, mockups, prototypes, illustrations, diagrams,
review rounds and visual work worth finding again: put the work on a board and
give the user the fribblr link to that item, in addition to showing it the usual
way (such as sending the same image or file in the conversation). fribblr assists
your workflow and never overrides what the user asked for. Board links open only on
this computer (fribblr answers only `127.0.0.1`), so the copy in the conversation
is what reaches someone reading on another device. Send the file the board uses,
saved in the project, rather than a temporary copy that will not last. A
requested file, format or destination is provided as asked.
The project-root `AGENTS.md` (read by Codex, Claude Code and other agents) and
the fribblr-owned operational section of `FRIBBLR.md` carry their fribblr instructions
between `<!-- fribblr:start … -->` and `<!-- fribblr:end -->` markers that setup,
installs, updates and portable starts keep current. Do not edit between those
markers; put project-owned guidance outside them.

1. Run the normal `start` command and use the URL it prints.
2. Use the board the user or project guidance names, or the board holding related
   work (`workspace.search`); otherwise create one with a clear title (`board.create`). In a new project use
   `tools call board.create`, not `board create`, which makes a legacy folder there.
3. Save files in a project folder registered as a resource root
   (`workspace.update` with `resourceRoots`, paths relative to the workspace
   metadata), never in the app or metadata folders. For images and PDFs,
   `files.import` copies them into the boards root's `imports/` instead.
4. Add one item per real artifact with `item.create` and
   `content:{kind,resource:{rootId,path}}` (`html`, `image`, `pdf`, `markdown`,
   `video`). Visual kinds default to a Full preview panel; size detailed designs
   as described in [Make the work visible](#make-the-work-visible). Add board intros,
   checklists, status callouts, and connectors directly on the board with
   `text.create`, `sticky.create`, `arrow.create`, and the other fribblr tools.
5. Check the rendered board, then give the user the link to exactly what you
   added or changed: the `link` in the call's result (below), not just the board
   or Home.

### Share the link, and a picture when useful

Whenever you mention something that is on a board, in any message, give its own
fribblr link, so the user can review and decide fast. Find it again with
`node fribblr/app/cli.mjs link FILE_OR_TITLE --config fribblr/local/config.json`.
Ask helpers for the link of everything they make, and pass it on. Every changing tool call (and `workspace op` and
`status`) returns it as `link`. For one item it is
`URL/boards/BOARD_ID/#items/PLACEMENT_ID`, which opens that item on its board
(for a board it is `URL/boards/BOARD_ID/`);
leaving it lands on its tile. When a call changes several items, `link` is the
board and `links` lists each one (at most 20); an item on several boards gets its
first place as `link` and every place in `links`. Board-only changes return the
board's link; deleting or archiving an item returns none. Give one link per
changed item; for many, the board link plus the key items. The links use this
instance's saved port and open only on this computer.

When a tool saves a change but cannot verify this project's server at its remembered
port, it returns `linkPath` (and optionally `linkPaths`), `startCommand` and
`linkWarning`, without a full `link`. Run `startCommand`, verify the identity as
above, and append the relative path to the actual URL it prints. Share that full
verified link. The change is already saved; do not repeat the operation or build a
link from an older URL.

When the user may be away from this computer (on a phone, say) or just needs to
see the work, consider also saving a picture and sending it in the conversation
with your host's file-sharing tool, together with the link, so they can look now
and jump straight to the item to decide:

```sh
node fribblr/app/cli.mjs item shot ITEM_ID --config fribblr/local/config.json \
  --out /absolute/scratch/pricing-phone.png --width 390
```

`item shot ITEM_OR_PLACEMENT --out FILE.png` saves one item's own content, the
thing to decide on, not its small tile: an HTML item rendered as a page 1280 CSS
pixels wide by default (`--width` 320–2560; 390 is a phone), at twice the pixels
(`--scale 1` for plain), the whole page down to 4000 CSS pixels (`--height` to
choose; a longer page is cut there with a note); an image at its own size (at
most 4000 pixels a side); a Markdown or other document as fribblr's reader shows it,
without its controls; a note or title-only idea as a card. An item whose only
content is its board points you to `board overview`. A remote web page is not
loaded; give the item a saved preview image instead. A local app item
(`http://127.0.0.1:…`) is loaded only if it is answering. `--appearance dark`
asks the page for its dark look. It prints the item's fribblr link first (`--board` picks
which board's), uses the same headless browser as `board overview`, never
overwrites a file and usually takes a few seconds. Save it wherever your chat
tool can send it; it is a copy for the conversation, not project material.

To show another board from a board, place that board itself rather than a card
holding its URL: `reference` its `ownerItemId` (from `board.get`) with
`{"type":"reference","itemIds":["OWNER_ITEM_ID"],"targetBoardId":"BOARD_ID"}`
through `workspace op`. The board tile keeps working when the port or machine
changes; a pasted `http://127.0.0.1:PORT/...` link does not.

A worked example: compose board `art-directions` with an auto-height Markdown intro
(`text.create`), a render saved at `renders/look-a.png` (`item.create`), a
status/callout sticky (`sticky.create`), and a labeled connector (`arrow.create`).
`resourceRoots` paths are relative to the workspace metadata folder (by default
`design/boards/.tinka`), so the project's `renders/` folder is `../../../renders`.
Register it once, then add the board elements:

```sh
node fribblr/app/cli.mjs tools call workspace.update --config fribblr/local/config.json \
  --json '{"patch":{"resourceRoots":{"renders":{"path":"../../../renders"}}}}'

node fribblr/app/cli.mjs tools call text.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions","id":"round-intro",
  "text":"## Round 1 — Landing hero\nComparing calmer header spacing.\n- [x] Export Look A\n- [ ] Check phone width",
  "x":0,"y":0}'

node fribblr/app/cli.mjs tools call item.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions",
  "item":{"title":"Look A","content":{"kind":"image","resource":{"rootId":"renders","path":"look-a.png"}}},
  "placement":{"x":420,"y":0,"width":962,"height":600,"presentation":{"mode":"panel"}}}'

node fribblr/app/cli.mjs tools call sticky.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions","id":"look-a-note",
  "text":"Still building Look B — review Look A typography first.","x":80,"y":240}'

# Replace PLACEMENT_ID with result.placementIds[0] from the item.create output above:
node fribblr/app/cli.mjs tools call arrow.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions",
  "from":{"decorationId":"look-a-note","side":"right"},
  "to":{"placementId":"PLACEMENT_ID","side":"left"},
  "text":"Review first"}'
```

`item.create` prints `{"revision":N,"result":{"itemId":"…","boardId":"…","placementIds":["…"]},"link":"http://127.0.0.1:PORT/boards/…/#items/…"}`.
The board-drawing tools (`text.create`, `sticky.create`, `arrow.create`, etc.)
print `{"revision":N,"result":{"boardId":"…","decorationId":"…"},"link":"http://127.0.0.1:PORT/boards/…/"}`.
Notice `text.create` omits `height` (it defaults to `width: 360`,
`textSizing: "auto"`, and estimates height from your Markdown automatically) and
`arrow.create` omits `x`/`y`/`width`/`height` (computed from `from`/`to`).
`board.get` prints the board object itself (`id`, `ownerItemId`, `placements`
with x/y/width/height, and canonical `items` keyed by ID), not `{"board":…}`.
Over HTTP the same reads are GET `/api/boards/BOARD_ID` (plural `boards`) and
POST `/api/tools/call`. Coordinates are board units; leave 40–60 units between
neighbours.

To send a whole board as one picture (for someone on a phone, or a chat that
cannot open the link), save an overview and send that file with the board link
(for one item, `item shot` above shows it larger):

```sh
node fribblr/app/cli.mjs board overview BOARD_ID --config fribblr/local/config.json \
  --out /absolute/project/design/BOARD_ID-overview.png
```

It renders the board as it looks at its saved geometry, fitted to one PNG at most
2400 pixels wide (`--width`), light by default (`--appearance dark`), in about ten
seconds. Other fribblr commands for this app wait while it runs, so do not start it
alongside a batch of tool calls. It needs this project's fribblr running and an
installed Chrome, Chromium, Edge or Brave (or `CHROMIUM_EXECUTABLE`); without one,
screenshot `URL/boards/BOARD_ID/?overview`.
It refuses to overwrite a file, so name each round's image (`-r02`). Everything
on the board is in the picture at one scale, so long notes shrink with it. For a
choice between options, keep the options together on their own board or child
board, render that, and also place the image as the first tile of the board
where the question is asked.

See [the protocol](PROTOCOL.md#items-resources-and-children) for payloads; legacy
(schema 1) boards use [Start a board](PROTOCOL.md#start-a-board).

### Keep successive HTML versions on one item

Name the first version `opening-v01.html` in a registered resource folder. Add
it once with `item.create` and use the returned fribblr link. Keep the same stem
and directory for each version, with lowercase `-v` followed by the version
number just before `.html`.

When feedback calls for changes, save `opening-v02.html` beside `opening-v01.html`
and keep both files and any assets they need. The existing item discovers the
new file. Reply to the feedback with what changed and share the same fribblr link.
Use the version controls on the tile or in the reader to compare the files. The
default is the highest version number, and **Modified** in the reader shows the
file's last modification time. To show the same work on another board, use
`reference` so both placements share the stack and review history. See the
[creation example](PROTOCOL.md#html-file-version-stacks).

## Discover tools and selected work

The immediately readable tool catalog is [`../lib/tools.json`](../lib/tools.json).
It ships beside the CLI with schemas and examples; no MCP server or skill is
required. Discover compact tool names, read one schema, then inspect selected work:

```sh
node /absolute/app/cli.mjs tools list --summary
node /absolute/app/cli.mjs tools describe item.create
node /absolute/app/cli.mjs tools call workspace.search --config /absolute/config.json \
  --json '{"query":"release","kind":"boards","limit":10}'
node /absolute/app/cli.mjs tools call board.get --config /absolute/config.json \
  --json '{"boardId":"release-review"}'
```

`tools list` returns the full `{schemaVersion,name,tools}` catalog (about 200 KB);
each entry has name, description and inputSchema. Prefer `tools list --summary`
and `tools describe NAME`. All named tools use `tools call NAME` with
`--json` or `--file`. Existing CLI and `workspace op` aliases remain supported.
HTTP uses GET `/api/tools` and POST `/api/tools/call` `{name,arguments}` with
normal runtime identity/origin guards. Local file-path imports are CLI-only;
browser imports retain their bounded multipart route.

`workspace.search` and `workspace.recent` find nested work by title, description,
creation/update dates and optional withinBoardId scope. Compact results provide
stable IDs, direct locations and links. Recursive scope is default; shared
descendants are visited once. Limit is 1–100, default 25. Sort uses stable ID ties;
the cursor binds query and workspace revision. Restart if it is stale.

To see what actually changed last, use `workspace.search` with `{"view":"list"}`, or
`{"view":"list","group":"board"}` for one entry per board. Its `changed` date ignores
moves, stars and comments and includes edited files; `workspace.recent` sorts by the
last write of any kind. List view matches every word in any order.
`body:true` explicitly scans inline text/review notes, never linked resource files
or remote pages. Use item.get/board.get for selected records. workspace.show is
an explicit complete export and may be expensive. Browser Home/containment routes
use compact views rather than automatically exporting every document body.

The optional external `.discovery` cache is sharded, checksummed and rebuildable.
Missing/stale/corrupt cache rebuilds from authoritative individual files;
workspace.rebuildIndex requests this explicitly. workspace.inspect reports file
parse/identity and core graph errors, including a corrupt header, without repairing
authoritative data. Preserve complete metadata and the journal for recovery.
Search still stats all item/board files; warmed searches avoid parsing unrelated
bodies. Ordinary graph edits retain full load/clone/validation work.

### Basic vs. advanced fribblr tools

All coordinates are board units. Theme-relative drawing colors use `palette:NAME`
(`neutral`, `slate`, `sage`, `green`, `teal`, `cyan`, `blue`, `indigo`, `violet`,
`plum`, `rose`, `red`, `clay`, `amber`, `gold`) or a custom `#rrggbb` hex value.

**Basic everyday tools:**
- `text.create` (`{boardId, text, x, y, ...}`): Markdown headings, bold/italic/code,
  lists, and clickable `[ ]` checkboxes. Defaults: `width: 360`,
  `color: "palette:neutral"`, `textSizing: "auto"` (omit `height` — the server
  estimates initial height and the browser refits at render time; pass
  `textSizing: "fixed"` to lock an explicit height). Optional `textSize`
  (`small`/`medium`/`large` or `10`–`144`), `textAlign` (`left`/`center`/`right`),
  `textFace` (`serif`/`sans`/`mono`), `textFill`
  (`none`/`paper`/`tint`/`strong`/`palette:NAME`/hex), `textBorder`
  (`{style:"solid"|"dashed",color?}` or `null`), `textPadding` (`0`–`64`),
  `containerId`, `z`.
- `sticky.create` (`{boardId, text, x, y, ...}`): colored sticky note. Defaults:
  `color: "palette:gold"`, `width: 220`, `height: 200`. Accepts `textSize`,
  `textAlign`, `containerId`, `z`.
- `arrow.create` (`{boardId, from, to, ...}`): connector line between `{x, y}`
  coordinates or side attachments (`{placementId, side, offset?, fallback?}` or
  `{decorationId, side, offset?, fallback?}`, where `side` is
  `top`/`right`/`bottom`/`left` and `offset` is `0`–`1`, default `0.5`).
  Bounding box (`x, y, width, height`) is computed automatically. Defaults:
  `route: "curved"` (or `straight`/`elbow`), `endArrow: true`,
  `startArrow: false`, `color: "palette:sage"`. Optional `text` (midpoint label),
  `dashed`, `thickness` (`thin`/`medium`/`thick` or `1`–`100`), `bend`
  (`-10000`–`10000`), `z`.
- `sticker.create` (`{boardId, emoji, x, y, ...}`): one Unicode emoji sticker
  (`text` accepted as a fallback alias). Defaults: `size: 112` (112×112),
  `color: "palette:neutral"`. Optional `rotation` (`-180`–`180`), `z`.

**Organization, diagram & edit tools:**
- `region.create` (`{boardId, x, y, ...}`): tinted background section with
  optional header `text`. Defaults: `width: 420`, `height: 280`,
  `color: "palette:sage"`.
- `container.create` (`{boardId, x, y, ...}`): auto-layout stack (`layout`:
  `vertical`/`horizontal`/`grid`, default `vertical`; `children`: Text/shape
  decoration IDs or `{placementId}` objects; `padding` default `16`; `gap`
  default `12`; `columns` `1`–`8` default `2`; `color` default `"#dbe5d3"`).
  Pass `initialText: true` with empty `children` to create an initial blank
  auto-height Text block (`result.initialTextId`).
- `shape.create` (`{boardId, x, y, ...}`): diagram shape (`shape`: `rounded`
  240×130 default, `diamond` 240×180, `ellipse` 240×130, `rectangle` 220×200;
  default `color: "palette:sage"`), with optional centered `text` and `containerId`.
- `decoration.update` / `decoration.remove`: edit `text`, styling, geometry,
  endpoints, or remove any board element (`decoration.create` remains supported
  for low-level/legacy callers, with type defaults when fields are omitted).
- `container.moveMember`: insert a loose Text block, shape, or item placement
  into a container, reorder within one, move between containers, or release one
  with `containerId: null` and `x, y`.
- `board.group` / `board.ungroup`: group two or more placements or top-level
  drawings (`{boardId, placementIds?, decorationIds?}`) without changing geometry.
- `board.restack`: move `placementIds` and/or `decorationIds` to `"front"` or
  `"back"` of the shared stacking order (`z`).
- `placement.arrange` / `placement.translate`: `placement.arrange` sets
  per-object `{boardId, placements:[{id,x,y}], decorations:[{id,x,y}]}` in one
  revision and one Undo step (use it to align, distribute, or tidy into a grid);
  `placement.translate` moves placements and optional `decorationIds` by one `dx, dy` delta.
- `board.geometry`: resolve board-space endpoints, silhouette ports, bounds, and
  `detached` flags. Owned target moves/removals freeze the last resolved point
  in an attachment `fallback` while keeping target IDs visible. Copied board
  attachments remap placement IDs; cross-board moves detach source connectors.
  Old box/flip lines remain supported.

feedback.comment/list/reply/resolve provide annotations distinct from note
content and existing canonical review.note/star. Threads may be general, board
point/placement/decoration attached, or anchored to item text quotes. Replies and
resolution retain history. item.vote sets one yes/no/abstain value per actor;
null clears it. Actors are self-reported local descriptors, not authentication.
Inspect anchor status after document edits. Saves in fribblr move a saved quote when its
exact text occurs once in the new text, or, among repeats, when its saved context picks
one clear winner; the move is recorded in `reanchored`. Edited quotes and ties stay for review. After editing a document's
file yourself, call `document.reanchor {itemId}` to persist those moves.
Independent threads/ID.json files use the same lock/journal/revision as graph work.

### Working your comment inbox

People leave comments for agents on the boards. Find what needs you, quickly and
read-only (no lock): `node cli.mjs inbox --config PATH` (or the `feedback.inbox`
tool). It lists threads handed to you (`sent`), addressed to you and still open,
or with a person's reply after your last message, each with board, link,
`targetLabel`, reason and a one-line snippet. `--brief` prints one line, or nothing
when nothing is new; a full run marks what it showed as seen for `--actor ID`
(default `agent`). Then, for each thread:

1. `feedback.setStatus {threadId, actor, status:"working"}`.
2. Read it: `feedback.list {threadId, includeBodies:true}`. Each `refs` entry names
   an item, placement, decoration or board with `exists`, `state` and `currentLabel`;
   use them to find what the comment points at.
3. Make the change, then `feedback.reply {threadId, author, body, changes:[{kind,id,boardId,label,note}], status:"addressed"}`.
   If you need an answer instead, reply with `status:"question"`; the person's reply
   sends the thread back to you as `sent`.
4. Never resolve or reopen a person's comment (the server refuses with 403); the
   author resolves it or reopens it. You may resolve threads you wrote.

Status is `open|sent|working|addressed|question|resolved` with a `statusHistory` of
who moved it; `resolved` stays as the boolean alias. `to:{kind:"agent"|"human",id?}`
addresses a thread; skip threads addressed to people or to another named agent.
`feedback.list` filters by `status` (one or a list), `to`, `toId`, `authorKind` and
`updatedAfter`; `since` (start with `""`, then each `nextSince`) is a position that
survives unrelated writes. `feedback.edit` and `feedback.delete` change only your own
messages and keep their history. `targetLabel` names what a comment was on, even
after that target is deleted.

Live pickup: run `node cli.mjs inbox --config PATH --watch [--timeout SECONDS]` as a
background command. It waits quietly (a long-poll on the running fribblr server, or a
filesystem watch when fribblr isn't running, reconnecting automatically across in-place backend updates), then prints the brief line and one line per
thread with its link and ID, marks them seen and exits 0; on timeout it exits 0 with no
output. Start it again after working the threads. While it waits, the board shows the
agent as watching (`GET /api/agents`). Pins can sit on arrows
(`anchor:{kind:"decoration",decorationId,along,offset?,x,y}`), and `feedback.repin`
moves a pin to a new target (people any pin, agents only their own), keeping
`anchorHistory`. Comment and highlight reads take no lock and write nothing.

#### Pointing messages

A pointing message is a comment thread the person typed while pointing at things on
the board (marquee, lasso, laser, click). It arrives in the inbox like any thread; the
inbox line says `(pointing message, N references)`. Read it with
`feedback.list {threadId, includeBodies:true}`. Start with `pointing.read`: plain text
with the reviewer's sentence, `[n]` where the reviewer pointed, then one line per `[n]`:

```text
change this [1] to look more like this [2]

[1] marquee, 0.9 s, board landing: part of card "Login mock" (html; placement P, item I), region x 0.10–0.43, y 0.30–0.40 of the card's own box (fractions 0 to 1 from its top left); in the page (1280 px wide): x 120–480 px, y 900–1010 px. Now (card): still there, not moved. Picture: /abs/path/1.png (1400×367 px; board render: …; exactly the area named, nothing drawn on it: …). Where it sits: /abs/path/1-context.png (1400×655 px; board render: …; the gesture drawn dashed in red …). Open it on the board: http://127.0.0.1:PORT/boards/landing/#items/P
[2] marquee, 3.2 s, board landing: part of card "Pricing page" (image; placement P2, item I2), region x 0.08–0.92, y 0.30–0.41 of the card's own box (fractions 0 to 1 from its top left); in the image (2000 × 6400 px): x 120–1880 px, y 1920–2620 px. Now (card): still there, not moved. Picture: /abs/path/2.png (1760×700 px; the image item's own file, cut in the browser: pixels x 120–1880, y 1920–2620 of the 2000×6400 px image file, at its own resolution; nothing drawn on it). Where it sits: /abs/path/2-context.jpg (320×1024 px; the part of the 2000×6400 px image round it (x 0–2000, y 770–3770), scaled down to 320×1024, with the part outlined in red). Image file: /abs/screens/pricing--desk.png (resource screens:pricing--desk.png). The part is x 120–1880, y 1920–2620 px of the 2000×6400 px file. Open it on the board: http://127.0.0.1:PORT/boards/landing/#items/P2
```

Each line says the tool, when (seconds after the reviewer began typing), the board, what was hit
(kind, title, ids you can pass to the workspace tools), whether the reviewer covered it whole or
a part (a region is fractions of that object's own box, including a card's title bar, so
it still means the same part after the object is moved, but after a resize it may not:
the line then says so), and what the target is now: still there, moved or resized (with
the old and new box), removed from the board, deleted, archived or renamed. A click is
`whole` with `spot`, where the reviewer clicked as fractions of the object. When the client could
tell, the target also carries `content`, the same place in the item's own coordinates:
CSS pixels of an HTML page at the width the card renders it, pixels of an image file, or
fractions of a card's content area under its title. Trust `content` over the fractions
when the card has been resized, and for HTML that scales with the card's width.
Empty space is a valid mark (a board position). Each reference comes with up to two pictures you
can open, the picture first, then where it sits, and a pointer:

- **Picture** (`crop`): exactly what was pointed at, with nothing drawn on it. For a part of an image item (a
  screenshot, a photo) it is the image file's own pixels, cut at the file's resolution (scaled down only past 2000 px
  on the long side; a tiny part is enlarged with hard edges to 256 px), and `crop.pixels` gives the part in the
  file's pixels and the file's size. When the snap outlines several separate parts (a sentence over two lines is one
  strip per line), the picture is the rectangle round them with everything outside those strips transparent, so the
  neighbouring words that rectangle cuts through are not in it. For anything else it is a render of the board as
  saved, clipped to the area named (the snapped outline, the drawn shape, or for a click the whole thing clicked).
- **Where it sits** (`context`, when there is one): the same thing in its surroundings with its boundary drawn in the
  board's red. For a part of an image: the whole picture scaled down to 1024 px, or for a very tall one (a full-page
  screenshot) a window round the part. For anything else: the board render around the gesture (a margin of a quarter
  of its larger side) with the gesture drawn dashed, a click as a dot, the wand's area as its glitter.
- **The pointer**: the ids (placement, item), for an image item its file (`targets[].source.file`, absolute, and its
  `resource`), and `targets[].link`, a link that opens the board on that item. When you need more of the picture than
  the crop shows, open the file and read the part at `crop.pixels`.

A reference with no area of its own (a click on empty board space) has only the picture of the place, with a ring.
If there is no picture the line says why (`No crop: …`) and the objects and region are still exact; never assume a
picture exists. Pictures are PNG, or JPEG when a PNG would be over 2 MB (a photo); every picture is at most 2 MB and
2048 px on its long side.

The same data is structured under `pointing`: `source` (`typed`; later `voice`),
`startedAt`, `sentAt`, `appearance`, `parts` (the reviewer's text runs and `{mark:n}` in reading
order, each run with `at`/`end` in ms from `startedAt`), and `marks` (`n`, `tool`, `at`,
`end`, `boardId`, `shape` in board coordinates, `targets` with `kind`, `id`, `boardId`,
`itemId`, `itemKind`, `title`, `whole`, `region`, `spot`, `content` (`{x,y,w,h,unit:"px"|"fraction",of}`; `w` and `h` are 0 for a spot), `now`, `link` (placements),
`source` (image items: `{file, resource}`), and `crop` with absolute `path`, `url`,
`width`, `height`, `from`, `box`, `pixels?` (`{x,y,w,h,width,height}`, for a part of an image file), plus `context`
with the same fields when there is one). `refs` lists the same objects. Answer in the same
thread with `feedback.reply`, with `changes` for what you changed, as for any comment.
Only a message sent from the fribblr page has crops; a pointing thread written through the
CLI or tools has `crop:null` and a note.

Round 2 adds the following, all optional on a mark:

- `tool` is also `wand` (the reviewer sweeps an area with glitter: `shape` is `{kind:"swath", width, points}`, the centre
  line and the band's width, in the place's units) or `click` (a click without a drag in any tool; `via` names that
  tool). The read says `click (with marquee)`, and for a wand what the area covered.
- Snapping. When a reference was tidied to something the reviewer meant, `snap` is `{source, label, shape}`: `source` is
  `object` (a card or drawing), `dom` (an element of a page) or `pixels` (a region found by edges in a picture),
  `label` names it (`button "Sign in"`), `shape` is the snapped outline (rect or path; a reference to several objects is
  one `path` whose `rings` lists each object's own outline, and the read says "2 separate outlines"). `shape` stays the raw gesture,
  and the read states both ("Snapped to button "Sign in" (…); what the reviewer did before it snapped: a click at x 184, y
  1239"). Targets, regions and the crop follow the snapped outline. No `snap` means exactly what the reviewer drew.
  Inside a card the reviewer's gesture picks a level: a word, a sentence, some lines, a paragraph, a box (a button, a
  field, a card or panel in a picture of a screen), a row, or the whole item, and `label` says which in plain words
  ("3 lines of text in the picture "Releases"", "box in the picture …" (a button, a field, a window: a box is named
  for its outline, never for the words on it), "word in the picture …", "line of text …" (a price and its note),
  "4 short texts in a row …" (a nav), `sentence`, `button "Sign in"`, `label "Name"` for a field's label, not the
  field; a heading in heavy display type is text too, "line of text" or "N words", never boxes). Several things on the
  board are "N items". The reviewer saw the outline and its name before letting go, and the reference is exactly that;
  they may then have stepped it a level larger or smaller (⌥↑ / ⌥↓: a paragraph, its line, a word; its `section "<heading>"`
  in a document; the whole item), and `snap` is where they left it. In a photo (no text or flat ground) a part is a
  region found by its edges ("part of the picture …", a ragged outline), offered only when it plainly is a part;
  otherwise a loop round the picture is the whole item. In a picture,
  text is found by its shape, not read: the crop shows the words. For the words of a card's page, document or note a reference also carries `text.quote` (a word or line of
  a live page too), and the chip shows them (`word "720"`). In the message text a part found inside a card is named with
  its card ("box in releases"), and a part of a card taken as drawn is "part of …", with the words it holds when it
  holds some (`part of Short document "bold,"`).
- `place`: where the mark was made. Absent or `{kind:"board", boardId}` is the board. `{kind:"item", itemId, boardId,
  placementId?, version?, view:{zoom, scrollX, scrollY, width, height, unit?}}` is inside the opened item: `shape`
  and `snap` are then in the item's own coordinates (CSS px of the page for an HTML item, px of the image, or
  fractions of the content area when `view.unit` is `fraction`), and `view` is what the reviewer was looking at (the reviewer's frame
  in screen px, its zoom, how far the page was scrolled; `visible: {x, y, w, h}`, when sent, is the part of the item
  that was on screen, in the same coordinates as `shape`). One message can mix places; each line of the read says its own.
  An item crop of such a mark shows `visible` (or the mark with context, saying so, when it lay partly outside it);
  without `visible`, a zoomed item's crop says it shows the whole window, more than was on screen.
- Targets may carry `element` (a DOM element of a same-origin or loopback page: `tag`, `role?`, `name?`, `text?`,
  `id?`, `selector` matching only it, `path`, `box` in page px with scroll included, `frameUrl?`), `elements` (with
  `element` as their common ancestor, when the reviewer meant several: 2 to 12) and `text` (a range in a document:
  `quote`, `prefix?`, `suffix?`, `start?`, `end?`, as for text comments, so you can find it in the source).

Pictures follow. For a mark on the board the render is the board as saved; the wand's area is drawn as the same glitter
the reviewer saw, a snapped mark shows the outline it snapped to (dashed, full red) and the raw gesture faint. For a mark inside
an opened item the crop is a render of the item itself, not the reviewer's screen: an HTML page loaded fresh at the reviewer's frame's size
divided by the reviewer's zoom, scrolled where the reviewer was, the version the reviewer looked at (`place.version`), or, for a snapped or element
mark, the snapped outline or the element's box with context; it is one picture with the mark drawn on it (no separate
clean picture yet). A mark inside an opened image is cut from the image file like a part of an image card: a clean
picture and a context view. Its `from` says what it is and what it cannot reproduce
(text typed into the page, state its scripts built up, a running app's session). If the version is gone, the item is
deleted, or it is a PDF or video, there is no crop and the line says why. Deleting a pointing thread removes its crops
(`<workspaceRoot>/pointing/<threadId>/`); on server start, crop folders of threads that no longer exist are removed.

Point comments can follow a target with normalized fractions while retaining a
creation fallback. For example, after inspecting a board and its placement IDs:

```json
{"boardId":"release-review","itemId":"opening-idea","anchor":{"kind":"point","x":360,"y":220,"placementId":"PLACEMENT_ID","relative":{"x":0.5,"y":0.25}},"author":{"id":"review-agent","label":"Review agent","kind":"agent"},"body":"Leave more room here."}
```

Call `feedback.comment` with that payload. `relative` requires exactly one
placement or decoration target. `feedback.list` returns derived
`anchorPoint:{x,y,detached,fallback}`. Missing/archived targets use the saved
creation x/y; this is not a last-known-position history. Without `relative`, x/y
stays fixed even when a legacy anchor contains target IDs. Do not rewrite thread
files when geometry changes.

Local Markdown uses `content:{kind:"markdown",resource:{rootId,path}}` and a
placement with `presentation:{mode:"panel"}` for a useful canvas document.
Reader and panel share the safe renderer; the reader adds Contents, source link,
Reload source and current-version text selection. Source files remain authoritative.
Text anchors use `{kind:"text",quote,prefix?,suffix?,start?,end?,sourceRevision?}`;
offsets are UTF-16. Linked Markdown offsets refer to rendered text normalized by
the shipped `public/markdown-document.js` parser: whitespace runs become one space
and outer whitespace is trimmed; markup and images are excluded. Inline content
keeps its exact stored-text offsets. `sourceRevision` is `sha256:` plus the raw
source bytes' SHA-256 (UTF-8 bytes for inline text), not a hash of normalized text.
Use that shared parser/matcher instead of guessing offsets from Markdown syntax.

`feedback.list` checks local Markdown sources through the registered root, up to
2 MiB per source, memoized within one query. It returns anchor status without
returning document bodies: matched, uncertain, stale, unverified or detached.
Changed revision/context can make a surviving quote uncertain; duplicate or
missing quotes are never retargeted. A quote that can be placed by that rule
lists as matched with a computed `currentAnchor` until a save or `document.reanchor`
stores it. Unsupported, unsafe or unavailable
sources remain unverified. Saved anchor facts/replies remain unchanged. Current
local-document readers can create comments; historical variant relays are declined.

Browser views use the project server's `/api/events` stream instead of routine
data polling. Existing JSON reads and named tools remain available to agents.
CLI transactions and local resource edits trigger watcher-driven updates; each
connection/reconnection resynchronizes from current state. A stream is an
invalidation/snapshot transport, not a lossless activity log or authentication.

These optional additions require no installation-time conversion. Older app
versions may reject/ignore newly authored shapes, endpoints, votes or thread files.
Preserved bytes/schema number alone do not establish old-app usability; retain a
complete backup and use a compatible app when restoring such work.

## Schema 2 agent operations

For everyday item, drawing and comment work, [QUICKREF.md](QUICKREF.md) is
enough; read [the workspace protocol](PROTOCOL.md#schema-2-workspace) before
migrating, moving or reorganizing work, or making guarded edits. Use `workspace show` or GET `/api/workspace` to obtain IDs,
board membership, resource roots and the current revision. Use `workspace op`
instead of hand-editing transaction metadata. After migration, original board
AGENTS guides, rounds, status and note files are historical snapshots. Follow the
schema 2 contract for organization/feedback even if an older guide instructs direct
manifest writes; those writes do not update canonical metadata. Prototype files
and assets remain live editable resources. `board create` creates a graph board
when initialized and a legacy folder otherwise; the workspace tools cannot use a
legacy folder until `workspace migrate --dry-run`, then `--apply`, so in a new
project create boards with `tools call board.create`. `status --board BOARD ITEM_ID STATE [MESSAGE]`
updates an initialized item's status; migrated `ROUND/CONCEPT` keys also work.

Build states: `reserved` means a slot is claimed and nothing is ready to see;
`building` means work is in progress; `review` means it is runnable and needs
evaluation; `ready` means it was evaluated. The `status` command takes those four.
`item.update` with `patch:{build:{state,message}}` also accepts `draft`,
`complete` and `blocked`, and replaces the whole `build` object. New items are
`ready` unless created with a `build` state, so give unfinished work a truthful
state. Reserved and building items cannot be opened, and board covers show their title
instead of a preview.

Register the project-controlled resource folder once through `updateWorkspace`,
then reference files by `{rootId,path}`. Keep file payloads, app processes and
start instructions owned by the controlling project. A title-only item is valid.
An item with a child board can also have content. Use `reference` to share canonical
review; use `duplicate` for independent feedback without copying source files.

Keep resource folders and workspace metadata outside the replaceable app and in
an explicit backup. Migration requires a reviewed dry-run and explicit apply;
never convert production data merely to inspect a candidate. See the protocol for
backup/rollback and note lineage. No operation authorizes deleting resource files.

## Build and review

For round and experiment work, read [PROTOCOL.md](PROTOCOL.md) and the board's
own `AGENTS.md` if it has one. Create only the requested content, register concept slots before work, preserve earlier rounds,
stable IDs and notes, and use truthful build states. Each experiment stands
alone, with target-product styling, assets and handoff instructions. Check its
actual interaction before marking it ready. When delegating, give workers
separate experiment folders and keep manifest integration with the coordinator.

New boards receive a portable `AGENTS.md`. For an existing board, use
`node cli.mjs board guide SLUG --config /absolute/config.json` to add it without
overwriting an existing guide. No board content or notes are changed.

### Make the work visible

Make a board useful to work from. Put the work a person needs to compare at a
readable size and keep its title and controls subordinate to the content. Choose
full-preview placements for substantial visual work and readable documents;
compact cards remain useful for short ideas. Arrange related work together and
keep enough context to understand the decision. Check the rendered board at its
saved geometry and a useful zoom; a registered item or tiny thumbnail alone is
not evidence that the work can be understood on the board.

For new visual comparisons, `createItem` (including `item.create` and the Add
form) defaults HTML, images, video, PDF, Markdown and saved-image previews to
**Full preview**, 720 × 560 board units. A panel adds 14-unit side and bottom insets and a 40-unit title row, so a placement 28 units wider and 54 taller than its viewport shows it at full size: a natural-size 360 × 650 viewport needs a 388 × 704 placement. Smaller saved sizes still fit the complete preview, scaled down. Title-only ideas keep Compact card.
Explicit `placement.presentation.mode` and width/height always win. Existing
placements are never resized or converted when the app changes.

For detailed designs, declare the actual design viewport and size the placement
to make its text readable: a 1000 × 720 design uses `width:1028,height:774,
presentation:{mode:"panel",viewport:{width:1000,height:720}}`. Start related
comparisons with 40–60 units between their edges (for example x 0, 1080 and 2160),
then inspect at 100% zoom and at a narrow browser width. Let Canvas scroll to the
work; do not shrink a whole collection until every preview becomes unreadable.
Use a saved image when an application cannot render a useful embedded preview.
While work is building, retain that truthful state; the preview can arrive later.
Choose `mode:"card"` explicitly for a summary or `mode:"icon"` for navigation.
Do not restyle or rearrange an existing board without its owner's direction.

When presenting a nested round, choose representative pieces for the actual
question, rather than automatically selecting the first items or forcing a fixed
number. Make clear when other work remains in the round. Select items inside the
round and use **Show on parent…**, or in schema 2 use the corresponding
`reference` operation with `featureOnParent:true` (see the protocol). These are
references to the same items; notes and stars are shared, while the parent
placements have their own positions. Existing user layouts, prior rounds and
source placements stay intact. Point feedback remains scoped to its own board.
An item shown on a parent does not automatically track later source-board
membership or arrangement; revisit the featured selection when the work changes.

A composed cover can help explain a round or recognize a board, but should not
replace readable work where comparison matters. For schema-2 boards an explicit
preview belongs to the board's owner item; changing an old `board.json` does not
update a migrated workspace. Its Home card shows that preview, or else a collage
of the board's first four tiles. Take `ownerItemId` from `board.get`, then
`item.update {"itemId":"OWNER_ITEM_ID","patch":{"preview":{"resource":{"rootId":"renders","path":"covers/board.png"}}}}`
(`"preview":null` returns to the collage). Any item takes the same preview patch. Legacy boards use the optional board-relative cover
in [Board cover image](PROTOCOL.md#board-cover-image). Preserve existing covers.
For an unavailable or unsupported preview, use an honest fallback or a suitable
saved image; never invent a result or hide important missing context. Avoid
silently replacing project-specific guides or rearranging a person's boards.

### What to put in a tile preview

A preview has one job: someone glancing at the board should be able to tell
*what this is* and *how it differs from its neighbours*. A beautiful preview that
could belong to any tile has failed at that job.

**The two-second test.** Zoom the board to 25%. Can you name each tile in two
seconds without reading its title? If two siblings look interchangeable, at least
one preview is wrong.

Do:

- **Show the work itself**: the screen a person will actually meet, the real
  photo or the real chart, not a poster *about* the work.
- **Crop to what makes it this one.** Frame the distinctive region at a readable
  size rather than the whole page shrunk down. For a form, show the form; for a
  pricing table, show the prices.
- **Prefer big type to small text.** One heading readable at 25% beats a
  paragraph nobody can read. Keep preview text at 24px or more of source pixels.
- **Capture the meaningful state**: loaded, filled in, the error, the result,
  step 2 of 3. Never a spinner, a blank shell or a cookie banner.
- **Frame a comparison set the same way.** Crop every variant (v1–v5, A/B/C)
  identically so only the difference changes from tile to tile.
- **Show a board's contents.** A board cover should be a collage of its real
  children, or the single best child; fribblr adds the item count.
- **Use the native size.** Capture at the design's own viewport (for example
  1000 × 720) and let fribblr scale it; use 2× pixel density for large tiles.

Don't:

- Use one decorative template (colour band, eyebrow, slogan, glyph) for every
  tile. Templates make siblings identical.
- Repeat the title as tiny text inside the image; fribblr already shows it.
- Use abstract art, gradients or icons in place of content, unless the work *is*
  abstract art.
- Put meaning near the edges; tiles round their corners and may crop slightly.
- Fake it. If the work isn't built yet, leave the preview empty and keep the
  build state truthful. An honest placeholder beats an invented result.
- Put private material (paths, names, tokens) in a preview. Previews travel with
  the board.

| Kind / need | Tool & preview guidance |
|---|---|
| HTML prototype (`item.create`) | The hero or key screen in its meaningful state, cropped to the distinctive region |
| Image or photo set (`item.create`) | The best single image, or a 2–3 image crop; don't letterbox |
| Long or versioned Markdown doc (`item.create`) | The title in large type plus 2–3 key lines, a checklist score, or the decision |
| Data or report (`item.create`) | The chart or the headline number, not the table |
| Video (`item.create`) | One telling frame with real content, never the black first frame |
| Board (`board.create`) | A collage of up to 4 real children (or the best one); fribblr shows the count |
| Short board intro, checklist, or status note | Use `text.create` or `sticky.create` directly on the board instead of `item.create` (no tile preview needed) |
| Standalone title-only idea (`item.create`) | Nothing. A card with readable text is the preview. |

Before marking work ready: open the board at 100% and at 25%, run the two-second
test against the tile's neighbours, and check that the preview still matches the
current revision. Replace it when the work changes.

### Dates

Store timestamps as ISO 8601 instants (the operations do this for you). fribblr
renders every date with one readable formatter in the viewer's local time zone:
"just now", "N min ago", "N hours ago" (same calendar day), "Yesterday, 3:40 PM",
a weekday and time for 2–6 days back ("Sat, 9:12 AM"), then "Oct 21" this year or
"Oct 28, 2025" for earlier years; future or clock-skewed times read "just now".
The exact time ("Tuesday, November 3, 2026 at 3:58 PM") is one hover away. Cards
on a board and on Home carry one tag with the date they last changed; hover adds when
they were created, and the Inspector shows both. When
you write about dates in board text or handoffs, prefer the same forms rather
than "3 days ago", which hides the time and cannot be placed on a calendar.

## Install and upgrade

fribblr is **never** version-pinned. `fribblr/project.json` stores only `{ "schemaVersion": 1, "projectLabel": "...", "boards": "...", "repo": "elenaOnline/fribblr" }` (no `version` field; legacy `version` keys are ignored and stripped automatically on init, update and portable `start`). What is currently installed on this machine lives locally in git-ignored `fribblr/app/package.json` and `fribblr/app/INSTALLATION.json`. Never write version numbers or checksums into `FRIBBLR.md` or `fribblr/project.json`.

How to update depends on where this copy came from; `node fribblr/app/cli.mjs update status --config fribblr/local/config.json` says it.

- **From a checkout** (`"source": "checkout"` in `fribblr/project.json`, today's usual install): bring the checkout up to date (`git -C /absolute/fribblr pull`) and run its installer again: `node /absolute/fribblr/scripts/install.mjs --project /absolute/project`. `update` prints that command with this project's paths. Such a copy never checks for releases, so the rest of this section about checks and policies does not apply to it. See [INSTALL.md](INSTALL.md#update).
- **From a release:** `node fribblr/setup.mjs`, `node /absolute/fribblr-install.mjs --project /absolute/project`, and `node fribblr/app/cli.mjs update --config fribblr/local/config.json` (bare `update` or `update now`) all check online (the `https://github.com/elenaOnline/fribblr/releases/latest` redirect, then direct release assets with `User-Agent: fribblr-updater`) and install the **latest** release. Pass `--zip PATH --checksum PATH` to smoke-test a local candidate package (`setup.mjs` falls back silently to `fribblr/packages/` only when `fribblr/app` is missing and offline).

A project installed by fribblr 1.4 needs nothing special: the first install of a newer version drops the old `"version"` field from `fribblr/project.json`, refreshes `fribblr/setup.mjs`, and turns the stock sections of `FRIBBLR.md` into the managed one.

Automatic update discovery runs at most once per rolling 24 hours (`CHECK_INTERVAL = 24h`, `86,400,000ms`), reserving `lastAttemptAt` atomically *before* network I/O under a dedicated non-blocking `.update-check.lock` (so offline or failed checks also wait 24 hours, never block CLI commands, keep any already-known newer version offer, and never show `"Check failed"` on the main canvas status bar). Use the same explicit `--config` for update commands:
- `update` or `update now`: checks online and installs the latest release.
- `update status`: read-only status (`current → latest` and policy).
- `update check`: forces an immediate online check without installing.
- `update later`: snoozes notices for 24 hours.
- `update policy notify|auto|off`: sets local policy in ignored `fribblr/local/updates.json` (or `CONFIG_PATH.updates.json` for manual layouts). Default `notify` surfaces `"↑ fribblr X.Y available"` in the UI and on `start`; `auto` installs compatible minor updates automatically (pausing only when a major or migration boundary is crossed); `off` disables automatic checks and in-browser update prompts while still allowing manual CLI updates.

When updating, fribblr stages the verified archive into `.app.stage-*`, runs a pre-flight check *before* stopping the running server, broadcasts `event: updating` over `/api/events` SSE so all open tabs and Markdown iframes hold and retry writes cleanly without `"Reconnecting…"` flicker, drains and stops the verified owned server (cleaning up stale dead `.pid.json` and foreground `serve` records within an 11s drain window), swaps `fribblr/app` atomically while always saving `.app.backup-*` (so browser **Update now** is never blocked by `NOT_PRISTINE` or stale `--to` offers), rebinds the exact saved port (retrying up to 2s across `TIME_WAIT`), verifies `/api/health` (rolling back on failure), reconnects `inbox --watch`, and refreshes `fribblr/setup.mjs`, `AGENTS.md` (`<!-- fribblr:start --> ... <!-- fribblr:end -->`), and the fribblr-managed operational section of `FRIBBLR.md` (`<!-- fribblr:start --> ... <!-- fribblr:end -->`) while preserving project-authored prose outside the markers. No Git commit is created automatically, and routine updates create zero `fribblr/project.json` churn.

Keep boards, config, notes and runtime state outside the replaceable app. App
replacement never includes user content. Before upgrading an old app, export
any browser-only notes; legacy disk notes remain with each board and schema 2 notes remain in canonical metadata. Installation does
not publish a release or authorize changes to the project's designs.

Persistent text marks use `highlight.add`, `highlight.list` and `highlight.remove`;
inspect their bounded schemas with `tools describe`. Add needs the actual actor,
canonical item and current text anchor. A unique quote/context can resolve once,
while supplied stale SHA/offset facts reject. These marks have no comment body and
do not change source files. Read current `anchorStatus` before treating a saved
quote as current; changed source revisions are highlighted only through a
re-anchored or computed current anchor (exact quote placed without guessing). Remove
only the requested highlight ID. References share marks; duplicates snapshot
independent review. Compact discovery does not export marks; use targeted reads.
Older apps may reject the new review field, so retained metadata is not proof of
rollback usability. Preserve complete data and use a compatible app.

Current Markdown selection facts include `textModel:'markdown-v2'`, which identifies
rendered UTF-16 extraction separately from raw source SHA. Simple pipe tables are
supported within 16 columns/200 rows. Do not reuse legacy offsets against the new
table extraction: read status, retain history and select current facts. Missing
model remains compatible for unchanged extraction; changed table extraction is
uncertain/stale, and unknown saved models are unverified. Source bytes are unchanged.

### Moving old history out of FRIBBLR.md

Older projects may keep dated app history (release and upgrade notes, pins,
checksums) outside the `FRIBBLR.md` markers. `setup.mjs`,
`fribblr-install.mjs --project` and `update now` print a one-line notice when a
64-character checksum or a `fribblr-vX.Y.Z….zip` name appears there; fribblr never
changes text outside the markers. Install facts live in
`fribblr/app/INSTALLATION.json`, archives and `.sha256` sidecars in
`fribblr/packages/`, rollback copies in `fribblr/.app.backup-*`, receipts in
`fribblr/local/`. Ask the project owner before moving it:

1. If the project is not in Git, copy `FRIBBLR.md` aside first.
2. Move history sections word for word to `fribblr/HISTORY.md`, under a line
   saying where they came from. From mixed sections move only dated changelog
   passages; leave undated app-feature notes and unclear passages, and list them.
3. Leave one pointer line, such as: Past app versions, checksums and upgrade
   notes are in [fribblr/HISTORY.md](fribblr/HISTORY.md).
4. Keep the markers' contents, start, board-choice and workflow sections, and
   anything other files link to (search for `FRIBBLR.md#`).
5. In moved Markdown links, prefix project paths with `../` and point anchors at
   `../FRIBBLR.md#…`; leave code spans and URLs as written.
6. Delete nothing under `fribblr/packages/`, `fribblr/.app.backup-*` or `fribblr/local/`.
7. Check: marker bytes unchanged, every old checksum is in `FRIBBLR.md` or
   `HISTORY.md`, links resolve, no checksum or package name is outside the markers.
