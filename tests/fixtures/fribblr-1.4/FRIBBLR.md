# fribblr in this project

fribblr is this project's local board app. Its boards are in `design/boards`. Their
manifests, experiments, assets, handoffs and disk notes are durable project
material. Keep them in version control, including each board's
`.state/notes.json`. Check your project's ignore rules. The boards can be read
and edited without running fribblr.

## Start

With Node.js 22 or newer, run from the project root:

```sh
node fribblr/app/cli.mjs start --config fribblr/local/config.json
```

It prints this project's URL. Run it whenever you return to the boards, also when
fribblr is already running: it then prints the URL again and changes nothing.
Stop it with `node fribblr/app/cli.mjs stop --config fribblr/local/config.json`.

## Work on the boards

Before editing boards, read the installed app's
[agent guide](fribblr/app/docs/AGENT.md) and [protocol](fribblr/app/docs/PROTOCOL.md),
and a board folder's own `AGENTS.md` where one exists.
The agent guide explains how to create boards, add items and show visual work at a
useful size, including how to show representative work from a nested board on its
parent. In a new project the boards folder starts empty: create the first board
with
`node fribblr/app/cli.mjs tools call board.create --config fribblr/local/config.json --json '{"id":"first-ideas","title":"First ideas"}'`.
Files you show on a board live in a project folder registered as a resource root;
its `path` is relative to the boards' metadata folder `design/boards/.tinka`, so a
project folder `design/mockups` is `../../mockups`. Preserve earlier rounds, stable IDs, assets and notes. Record actual
project requirements, such as which board is the accepted style guide, in project
guidance.

## Share what you add or change

Give the user the fribblr link to exactly what you added or changed. Tool results
that change a board carry it as `link`; it opens that item on its board, so the
user can review and decide fast. Board links open only on this computer, so when
the user may be away (on a phone, say) or just needs to see the work, also send a
picture with the link:

```sh
node fribblr/app/cli.mjs item shot ITEM_ID --config fribblr/local/config.json --out /absolute/shot.png
node fribblr/app/cli.mjs board overview BOARD_ID --config fribblr/local/config.json --out /absolute/board.png
```

`item shot` saves one item's own content (`--width 390` for a phone-sized page) and
prints its link; `board overview` saves a whole board. Both need fribblr running and
a Chrome-family browser on this computer; the installed
[install guide](fribblr/app/docs/INSTALL.md) says where fribblr looks for one.

## Comments for you

People leave comments for you on the boards. When the user mentions notes,
comments, feedback or a review, or pastes a "Send to agent" line, run:

```sh
node fribblr/app/cli.mjs inbox --config fribblr/local/config.json
```

Work each thread: read it, use its `refs` to find what it points at, make the change,
then reply with what changed and mark it addressed (or ask a question). Never resolve
a person's comment; they resolve it. The agent guide's "Working your comment inbox"
has the exact calls. Before finishing any fribblr task, check the inbox once. For live
pickup, run `inbox --watch` in the background: it returns when a comment arrives.

## What travels with Git

Commit `FRIBBLR.md`, the project's `AGENTS.md` fribblr section, `fribblr/project.json`,
`fribblr/setup.mjs`, `fribblr/.gitignore`, and all of `design/boards/`, including disk
notes. Browser-only view preferences are local. `fribblr/app/` and `fribblr/local/`
are ignored: they hold the replaceable app, this computer's config, logs and process
state. A dot folder is not automatically ignored by Git; verify the actual staged files.

## Install, update and restore

`node fribblr/app/cli.mjs update status --config fribblr/local/config.json` says how
this copy was installed and how to update it.

When `fribblr/project.json` has `"source": "checkout"`, the app was installed from a
fribblr checkout. Update it by running the same install again from that checkout
(`update status` prints the exact command); it replaces `fribblr/app/`, keeps the
boards, notes and config, and restarts fribblr if it was running. On another
computer, install it the same way from a checkout there.

Otherwise the app came from a fribblr release. Restore it on a new computer with
`node fribblr/setup.mjs`, then start it. Setup installs the version pinned in
`fribblr/project.json` and verifies its checksum. Upgrade deliberately with
`node fribblr/setup.mjs --version X.Y`, then review and commit the changed pin.
When fribblr reports a major update, tell the user and ask before installing; only
after they agree, run the `update now --major` command the notice gives.
Do not copy version numbers or checksums into this file: `fribblr/project.json`
is the record.
