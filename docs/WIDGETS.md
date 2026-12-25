# Widgets

A widget is a small tool on a board (a checklist, tracker, budget, planner) that a person uses by hand and you read and
change from here. You describe it in a few lines: its data, `---`, then what to show.

```sh
node cli.mjs widget make BOARD --config PATH <<'EOF'
# Weekly chores
chores(name, who Ana|Bo, due date, done check)
- Dishes | Ana | today+1
- Bins | Bo | today | x
---
progress chores where done "Done this week"
table chores sort done, due bad when due < today and not done
  button "Next week" set due = due + 7; set done = no
EOF
```

The answer: its id (`weekly-chores`), its size, what it shows in words, and notes on anything cut off: your check.
`widget check` (no BOARD) answers the same and places nothing; `--press "Next week" --row chores.r1` tries a button.

## Data

One line each. A list is `name(column type, column type)`, with its rows below as `- a | b | c`, blanks allowed.
A single value is `budget number $ = 1200`; a formula is `left = budget - sum(costs, actual)`.
Names are one word and show as written: `next_step` is "Next step". For other words add them: `next_step date "Do by"`.
`= todo` is a starting value, in a column for new rows. Values are plain: `$1,200`, `9:30`, `2026-12-28`, `today+3`.

Types: `text` (when none is given), `long`, `number` (`number $`, `number kg`, `1..5` for a range), `check`, `date`, `time`,
`datetime`, `rating`, `progress` (0–100, a bar), options `todo|doing|"on hold"|done:good` (a tone after `:`), `people.name` (options from
another list). `mon tue wed check` is three columns. A column can be worked out from its row:
`cost = price * count`, `late = due < today and not done`, `end time = start + length`, `done progress read of pages`.

Conditions and formulas: `= != < <= > >= and or not + - * /`, `today`, `now`, `yes`, `no`, `blank`, option words as they are
(`"on hold"` in quotes). A date plus a number is a date, a time plus minutes a time; two times apart are minutes (`hours number h = end - start` gives hours).
Functions: `count(L where c)`, `sum(L where c, expr)`, `avg min max` alike, `first(L sort column, expr)`, `if(c, a, b)`,
`count(mon, tue)` (how many are filled), `round(x, 1)`, `days(date)` (from today). Inside a list's brackets a name is that list's column first;
the row outside is `this`: `clash check = count(blocks where start < this.end and end > this.start) > 1`.

## Parts, after `---`

- Lists, editable by hand: `table L`, `list L` (compact lines), `board L by status` (cards in columns),
  `calendar L by date`, `timeline L by date`. Then any of `where cond`, `sort a, -b` (`-`: largest first), `show a, b`,
  `fixed` (no adding or removing), and on tables and lists `by column` (groups), `total a, b`, `search`.
- Values: `field x`, `counter x` (− and +), `slider x`, `segments x` (options side by side). As a filter: `person all|Ana|Bo`,
  then `segments person` and `table L where person = all or who = person`.
- Readouts: `stat expr "Label"`, `progress L where cond`, `progress x of y`, `text "{count(L)} left"`, `heading "…"`, `note "…"`,
  `chart sum(L, expr) by column` (bars; a line for dates).
- On any part: `"Words"` label it, `when cond` shows it only then, and `good when cond`, `warn when cond`, `bad when cond` colour it (a list's rows).
- Layout, with the parts inside indented two spaces: `row` (side by side), `column`, `tabs` holding `tab "Name"`, `fold "Name"`.
- `use saved-name as work`: a saved widget as a part. Its data is `work.tasks`; that name on a line above `---`, then `- …`, gives it rows.

`button "Label" action; action`: `set x = expr`, `set L.column = expr where cond`, `add L a | {expr}`, `remove L where cond`.
Indented under a list it is on every row, and `set column = expr` and `remove` are about that row.
**Order does not matter: every action reads the data as it was before the press.** To carry a result on, set a single value to it:
after `set current = due`, the other actions see the new `current`.

The card sizes itself. `widget help WORD` tells more of any word here.

## Two more examples

```text
# Trip budget
budget number $ kept = 1200
costs(item, kind travel|stay|food, planned number $, actual number $)
- Train | travel | 180 | 172
- Flat | stay | 420
spent = sum(costs, actual)
---
row
  field budget
  stat budget - spent "Left" bad when spent > budget
table costs by kind total planned, actual
```

```text
# Time log
project = "Report"
started datetime
log(start datetime, project, minutes number min)
---
field project
stat now - started "Minutes so far" when started
button "Start" when not started set started = now
button "Stop" when started add log {started} | {project} | {now - started}; set started = blank
table log by project sort -start total minutes
```

## Reading and changing the data

```sh
node cli.mjs widget read weekly-chores --config PATH  # its rows, with their ids; also --list chores --where "done = no"
node cli.mjs widget set weekly-chores chores.r1.done=yes chores.r2.who=Ana --config PATH  # or budget=900
node cli.mjs widget add weekly-chores chores "Post | Bo | today+2" "Plants | Ana" --config PATH
node cli.mjs widget press weekly-chores "Next week" chores.r2 --config PATH  # says what changed
```

Name only what changes. `read ID --what outline` says what the card shows now.
To change the description, `widget edit ID --old TEXT --new TEXT`, or a whole new one as in `make`; the data stays.

## The library

```sh
node cli.mjs widget library --config PATH  # look here first; add a NAME to read one
node cli.mjs widget save weekly-chores chores --config PATH  # ID, then its NAME there
node cli.mjs widget make BOARD --from chores --config PATH
```

`save` keeps the form and leaves out what people wrote. Mark what belongs to the form `kept`: `meals(day kept, dinner)`
saves the seven days without the dinners. `--rows` saves everything. A placed copy has its own data, and
later library changes leave it alone; `widget edit ID --refresh` brings newer used widgets in.
