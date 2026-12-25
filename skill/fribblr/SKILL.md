---
name: fribblr
description: Install or update fribblr in a project, and use a project's fribblr boards when FRIBBLR.md or fribblr/project.json is present. Trigger whenever the user asks to install, set up, restore or update fribblr, mentions fribblr or board comments, is brainstorming, planning, weighing a choice or thinking something through in a project that has fribblr, or wants explorations, alternatives to compare, designs, mockups, prototypes, diagrams or review rounds shown on a project's fribblr boards.
---

# fribblr

fribblr runs one instance per project, with its own app copy, boards and port. It is installed from a checkout of its repository; there are no published releases yet. Installing again from an updated checkout updates it on the same port and keeps the boards.

## Using fribblr in a project (`FRIBBLR.md` or `fribblr/project.json`)

Read the project's `AGENTS.md` and `FRIBBLR.md` first, then the installed app's `fribblr/app/docs/QUICKREF.md` (on an install without it, `fribblr/app/docs/AGENT.md`). Open `AGENT.md` or `PROTOCOL.md` only for the tasks the quick reference's last section names, and a board's `AGENTS.md` only if one exists.

In a project with fribblr, boards are the expected place for explorations, alternatives to compare, designs, mockups, prototypes, diagrams, review rounds, and visual work worth finding again: put the work on a board and give the user its direct fribblr `link` whenever you mention it (not just Home or the board; `cli.mjs link FILE_OR_TITLE` finds it again), in addition to showing it the usual way in the conversation. Board links open only on this computer (`127.0.0.1`), so when the user may be away (such as on a phone) or wants to see it immediately, also send a picture with the link (`item shot` or `board overview`; see `docs/AGENT.md`). fribblr assists your workflow and never overrides what the user asks for.

<!-- rebrand:off -->
A project can also have upstream Tinka (a `tinka/` folder and `TINKA.md`); that is
a separate app with its own boards. Use fribblr's only when the user means fribblr.
<!-- rebrand:on -->

### Items vs. fribblr tools

- **Items (`item.create`):** Real work pieces to show, compare, version, or review (images, HTML mockups/prototypes, PDFs, videos, long-form Markdown docs, URLs).
- **Widgets (`widget.make`):** a checklist, tracker, budget or planner that a person uses by hand and you read and change. Read the installed app's `fribblr/app/docs/WIDGETS.md` first, and look in `widget.library` before writing a new one.
- **fribblr tools (directly on the board):**
  - *Everyday canvas tools:* `text.create` (auto-height Markdown headings, intros, bullets, clickable `[ ]` checklists — omit `height`), `sticky.create` (colored callouts, questions, `"Still building…"` status notes), `arrow.create` (curved/elbow/straight connectors with optional labels — bounding box computed automatically), `sticker.create` (emoji badges/reactions).
  - *Organization & diagram tools:* `region.create` (tinted background zones with headers), `container.create` (auto-layout vertical/horizontal/grid stacks), `shape.create` (flowchart shapes: `rounded`, `diamond`, `ellipse`, `rectangle`).
- **Never wrap a board intro, caption, checklist, or status note inside an item card** — put it directly on the board with `text.create` or `sticky.create`.

Whenever opening or returning to boards, run `node fribblr/app/cli.mjs start --config fribblr/local/config.json` even if a saved URL answers, and always give the person the actual URL it prints. `start` checks that address itself; only if it does not say so, verify `/api/health` matches this project's canonical config path, boards root, and project label. When `fribblr/app/` and `fribblr/project.json` are already present without `fribblr/local/` (such as a project copied from a pre-installed template), `start`—as well as `inbox`, `tools call`, and `update`—creates `fribblr/local/config.json` and `<boards>` automatically on first run with no `setup.mjs` step.

When the user mentions comments, notes, or feedback on the boards, run `node fribblr/app/cli.mjs inbox --config fribblr/local/config.json`.

## Updating fribblr

Never treat `fribblr/project.json`, `fribblr/setup.mjs`, or `FRIBBLR.md` as a version pin, and never answer an update request by keeping an older installed version.

`node fribblr/app/cli.mjs update --config fribblr/local/config.json` says where this copy came from:

- **From a checkout** (`"source": "checkout"` in `fribblr/project.json`): it prints the command. Bring the checkout up to date first, then run it:

  ```sh
  git -C ~/fribblr pull
  node ~/fribblr/scripts/install.mjs --project /absolute/project
  ```

- **From a release:** it installs the latest release.

Either way the running instance is replaced on the same port, the old app is kept as `fribblr/.app.backup-*`, and `fribblr/setup.mjs` and the managed sections of `AGENTS.md` and `FRIBBLR.md` are refreshed.

## Installing fribblr, or restoring it after a clone

When `fribblr/app/` and `fribblr/project.json` are present without `fribblr/local/` (a project copied from a template with the app in it), just run `start`; it creates the config and the boards folder.

`fribblr/app/` and `fribblr/local/` are git-ignored, so a fresh clone has no app. That is normal and nothing was lost. On a new project with empty boards, tell the user you are installing fribblr; do not call it missing. Say restoring only when the project clearly used fribblr before: its boards already hold work, or its app folder was removed.

Install, restore and add to a new project are the same command (Node.js 22 or newer, macOS or Linux):

```sh
git clone https://github.com/elenaOnline/fribblr.git ~/fribblr   # once per computer
node ~/fribblr/scripts/install.mjs --project /absolute/project
```

It prints the project's URL. Options and details: `docs/INSTALL.md` in that repository. Preserve existing boards, earlier rounds, stable IDs, and notes, and keep all project files outside the replaceable `fribblr/app` directory.
