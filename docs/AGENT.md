# Using fribblr as an agent

fribblr works through ordinary folders and JSON. An installed skill is optional.
Use this installation's README and protocol as the authority for its version.

## Find this project's boards

Read the project's `AGENTS.md` and `FRIBBLR.md`. A portable project has a visible
`fribblr/project.json` with its pinned version, label and project-relative boards
path, plus `fribblr/setup.mjs`. Its replaceable app is `fribblr/app`; local absolute
config, PID and logs are in `fribblr/local`. See the root README for setup.

Manual installations may use a different config or external boards. Keep their
locations.
<!-- rebrand:off -->
A `tinka/` or `.tinka/app` folder in a project is upstream Tinka, a separate app
with its own boards; use it only when the user means Tinka.
<!-- rebrand:on -->
The app never reads a registry or discovers other processes.

When the app is missing after checkout, follow `FRIBBLR.md`: an app installed
from a fribblr checkout is restored by running that checkout's installer again;
otherwise run the project's checked-in setup script. It restores the pinned release (using a committed matching archive in
`fribblr/packages/` when present) and creates local config from relative paths.
Keep all boards and disk notes. If no setup exists, follow the root
README's installation procedure; do not require a skill. Ask for a location only
when the project gives none. Recommend visible `fribblr/` for tooling and
`design/boards/` for durable content. Installation paths are configurable.

When asked to open or return to boards, always run the normal `node /absolute/app/cli.mjs start --config /absolute/config.json`, even if the server is already healthy. This checks for updates once daily and returns the verified existing URL without restarting it. Relay an available update in one short sentence offering update now, later, or always install compatible updates; do not dump CLI lines or local paths into the user conversation. The CLI notice contains exact commands for the agent. Do not select auto policy without the user's explicit personal consent. When fribblr reports a major update ("This is a major update; ask the user before updating."), tell the user and ask before installing; run the notice's `update now --major` command only after they agree. A request the user copied from fribblr's browser notice that says they agree to the major update is that agreement.

Before claiming a running workspace, verify `/api/health` matches the selected
canonical config path and project label. Report the actual URL printed by start.
Do not kill, adopt or reconfigure another instance to resolve a collision.

## Showing visual work

In a project with fribblr, visual work you make for the user to look at (designs,
mockups, images, illustrations, diagrams, prototypes, alternatives to compare,
screenshots for review) goes on a board, where it can be found again, and you
give the user the fribblr link to that item. The board is added to the usual way of showing
work, not substituted for it: also send the same image or file in the
conversation, or show it however you otherwise would. Board links open only on
this computer (fribblr answers only `127.0.0.1`), so the copy in the conversation
is what reaches someone reading on another device. Send the file the board uses,
saved in the project, rather than a temporary copy that will not last. A
requested file, format or destination is provided as asked.
The project-root `AGENTS.md` (read by Codex, Claude Code and other agents) carries
this rule in a short fribblr-managed block that setup, installs, updates and
starts keep current. Do not edit between its markers; put project rules outside.

1. Run the normal `start` command and use the URL it prints.
2. Use the board the user or project guidance names, or the board holding related
   work (`workspace.search`); otherwise create one with a clear title (`board.create`). In a new project use
   `tools call board.create`, not `board create`, which makes a legacy folder there.
3. Save files in a project folder registered as a resource root
   (`workspace.update` with `resourceRoots`, paths relative to the workspace
   metadata), never in the app or metadata folders. For images and PDFs,
   `files.import` copies them into the boards root's `imports/` instead.
4. Add one item per piece with `item.create` and
   `content:{kind,resource:{rootId,path}}` (`html`, `image`, `pdf`, `markdown`,
   `video`). Visual kinds default to a Full preview panel; size detailed designs
   as described in [Make the work visible](#make-the-work-visible).
5. Check the rendered board, then give the user the link to exactly what you
   added or changed: the `link` in the call's result (below), not just the board
   or Home.

### Share the link, and a picture when useful

Always give the user the fribblr link to exactly what you added or changed; it lets
them review and decide fast. Every changing tool call (and `workspace op` and
`status`) returns it as `link`. For one item it is
`URL/boards/BOARD_ID/#items/PLACEMENT_ID`, which opens that item on its board;
leaving it lands on its tile. When a call changes several items, `link` is the
board and `links` lists each one (at most 20); an item on several boards gets its
first place as `link` and every place in `links`. Board-only changes return the
board's link; deleting or archiving an item returns none. Give one link per
changed item; for many, the board link plus the key items. The links use this
instance's saved port and open only on this computer.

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
asks the page for its dark look. It prints the item's fribblr link (`--board` picks
which board's), uses the same headless browser as `board overview`, never
overwrites a file and usually takes a few seconds. Save it wherever your chat
tool can send it; it is a copy for the conversation, not project material.

To show another board from a board, place that board itself rather than a card
holding its URL: `reference` its `ownerItemId` (from `board.get`) with
`{"type":"reference","itemIds":["OWNER_ITEM_ID"],"targetBoardId":"BOARD_ID"}`
through `workspace op`. The board tile keeps working when the port or machine
changes; a pasted `http://127.0.0.1:PORT/...` link does not.

A worked example: add a render saved at `renders/look-a.png` in the project to
board `art-directions`, beside a short note. `resourceRoots` paths are relative
to the workspace metadata folder (by default `design/boards/.tinka`), so the
project's `renders/` folder is `../../../renders`. Register it once:

```sh
node fribblr/app/cli.mjs tools call workspace.update --config fribblr/local/config.json \
  --json '{"patch":{"resourceRoots":{"renders":{"path":"../../../renders"}}}}'
node fribblr/app/cli.mjs tools call item.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions",
  "item":{"title":"Look A","content":{"kind":"image","resource":{"rootId":"renders","path":"look-a.png"}}},
  "placement":{"x":620,"y":0,"width":962,"height":600,"presentation":{"mode":"panel"}}}'
node fribblr/app/cli.mjs tools call item.create --config fribblr/local/config.json \
  --json '{"boardId":"art-directions",
  "item":{"title":"Which look? Star one, or just tell me.","content":{"kind":"note","text":"My pick is A."}},
  "placement":{"x":0,"y":0,"width":560,"height":300}}'
```

A changing call prints `{"revision":N,"result":{"itemId":"…","boardId":"…","placementIds":["…"]},"link":"http://127.0.0.1:PORT/boards/…/#items/…"}`.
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

`tools list` returns the full `{schemaVersion,name,tools}` catalog; each entry has
name, description and inputSchema. All named tools use `tools call NAME` with
`--json` or `--file`. Existing CLI and `workspace op` aliases remain supported.
HTTP uses GET `/api/tools` and POST `/api/tools/call` `{name,arguments}` with
normal runtime identity/origin guards. Local file-path imports are CLI-only;
browser imports retain their bounded multipart route.

`workspace.search` and `workspace.recent` find nested work by title, description,
creation/update dates and optional withinBoardId scope. Compact results provide
stable IDs, direct locations and links. Recursive scope is default; shared
descendants are visited once. Limit is 1–100, default 25. Sort uses stable ID ties;
the cursor binds query and workspace revision. Restart if it is stale.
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

placement.arrange sets per-object positions in one revision and one Undo step:
`{boardId,placements:[{id,x,y}],decorations:[{id,x,y}]}` (either list, unique ids,
board units; sizes unchanged). Use it to align, distribute or tidy a board into a
grid; placement.translate moves a selection by one delta.

decoration.create/update/remove provide scoped text, region/sticky/shape and line
operations. Region shape is rectangle/rounded/diamond/ellipse. Lines define both
from/to as exact `{x,y}` or attachments such as
`{placementId,side:"right",offset:0.5}` / `{decorationId,side:"left"}`.
Coordinates are board units. board.geometry returns resolved endpoints, silhouette
ports, bounds and detached state. Owned target moves/removals preserve the last
resolved point in an attachment fallback; target IDs remain visible. Copied board
attachments remap placement IDs. Cross-board moves detach source connectors.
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
filesystem watch when fribblr isn't running), then prints the brief line and one line per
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

Read [the workspace protocol](PROTOCOL.md#schema-2-workspace) before changing an
initialized workspace. Use `workspace show` or GET `/api/workspace` to obtain IDs,
board membership, resource roots and the current revision. Use `workspace op`
instead of hand-editing transaction metadata. After migration, original board
AGENTS guides, rounds, status and note files are historical snapshots. Follow the
schema 2 contract for organization/feedback even if an older guide instructs direct
manifest writes; those writes do not update canonical metadata. Prototype files
and assets remain live editable resources. `board create` creates a graph board
when initialized and a legacy folder otherwise; the workspace tools cannot use a
legacy folder until `workspace migrate --dry-run`, then `--apply`, so in a new
project create boards with `tools call board.create`. `status --board BOARD ITEM_ID STATE`
updates an initialized item's status; migrated `ROUND/CONCEPT` keys also work.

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

Read [PROTOCOL.md](PROTOCOL.md) and the board's own `AGENTS.md`. Create only the
requested content, register concept slots before work, preserve earlier rounds,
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
**Full preview**, 720 × 560 board units. A natural-size 360 × 650 viewport needs a 388 × 704 placement including the 14-unit host insets and 40-unit title row; existing saved sizes still fit the complete preview. Title-only ideas keep Compact card.
Explicit `placement.presentation.mode` and width/height always win. Existing
placements are never resized or converted when the app changes.

For detailed designs, declare the actual design viewport and size the placement
to make its text readable: a 1000 × 720 design can use `width:1002,height:766,
presentation:{mode:"panel",viewport:{width:1000,height:720}}`. Start related
comparisons with 40–60 units between their edges (for example x 0, 1060 and 2120),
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
update a migrated workspace. Legacy boards use the optional board-relative cover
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

| Kind | Put in the preview |
|---|---|
| HTML prototype | The hero or key screen in its meaningful state, cropped to the distinctive region |
| Image or photo set | The best single image, or a 2–3 image crop; don't letterbox |
| Markdown or document | The title in large type plus 2–3 key lines, a checklist score or the decision |
| Data or report | The chart or the headline number, not the table |
| Video | One telling frame with real content, never the black first frame |
| Board | A collage of up to 4 real children (or the best one); fribblr shows the count |
| Note or idea | Nothing. A card with readable text is the preview. |

Before marking work ready: open the board at 100% and at 25%, run the two-second
test against the tile's neighbours, and check that the preview still matches the
current revision. Replace it when the work changes.

### Dates

Store timestamps as ISO 8601 instants (the operations do this for you). fribblr
renders every date with one readable formatter in the viewer's local time zone:
"just now", "N min ago", "N hours ago" (same calendar day), "Yesterday, 3:40 PM",
a weekday and time for 2–6 days back ("Sat, 9:12 AM"), then "Oct 21" this year or
"Oct 28, 2025" for earlier years; future or clock-skewed times read "just now".
The exact time ("Tuesday, November 3, 2026 at 3:58 PM") is one hover away. Home
cards show when a board was created (the sort order) plus a quieter "edited" line;
board-tiles show when their board was last edited; the Inspector shows both. When
you write about dates in board text or handoffs, prefer the same forms rather
than "3 days ago", which hides the time and cannot be placed on a calendar.

## Install and upgrade

The app includes `scripts/install.mjs`; releases also provide the same standalone
`fribblr-install.mjs`. It verifies SHA-256 and ZIP paths, stages replacements,
stops only the verified owned process and retains a backup. The optional skill
contains no installer or version-specific operations. Project setup updates its
version pin only after verified successful health. Review and commit that change;
the updater never commits it. Run `update now`, `update later` (24h), or
`update policy notify|auto|off` with the same explicit config. `update check`
refreshes metadata without installing. Default notify announces each new release
once; failures/offline checks are cached for 24h. Auto policy installs only an
explicitly compatible stable release before starting a stopped instance and
never interrupts an already-running board. A failed auto install is not retried
until explicit `update now` or a different release.

Compatibility metadata must name eligible starting versions, runtime and schemas,
and declare no migration; missing/unknown compatibility and local app edits
require review. A major update is offered, never installed automatically or by
plain `update now`: ask the user, and only after they agree run
`update now --major`, which keeps every other check. Old installation receipts lack file baselines. Follow
the root README's current standalone-installer reinstall command to establish a
baseline even when already current; preserve custom setup.mjs/FRIBBLR.md. Never copy
version numbers or checksums into FRIBBLR.md: `fribblr/project.json` and
`fribblr/packages/*.sha256` are the record, and a copied number goes stale. App setup
with no arguments remains a pinned restore. Preferences/cache stay local, and
manual/dotfolder config paths stay in place.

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
