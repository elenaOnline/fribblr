# Widgets

A widget is a small tool on a board (a checklist, tracker, budget, planner) that a person uses by hand and you read and
change from here. You describe it in a few lines: its data, `---`, then what to show. No code, no styling.

```sh
node cli.mjs widget make BOARD --config PATH <<'EOF'
# Weekly chores
chores(name, who Ana|Bo, due date, done check)
- Dishes | Ana | today+1
- Bins | Bo | today | x
---
progress chores where done
table chores sort due
EOF
```

The answer gives its id (`weekly-chores`), its size, and in words what it shows: your check.

## Data

One line each. A list is `name(column type, column type)`; rows follow as `- a | b | c`, blanks allowed.
A single value is `budget number $ = 1200`. A formula is `left = budget - sum(costs, actual)`.
Names are one word: `next_step` shows as "Next step"; `next_step date "Do by"` shows other words. `= todo` after a type is a starting value, in a column for new rows. Values are plain: `1200`, `$1,200`, `9:30`, `2026-12-28`, `today+3`. A number, check, date or time can be worked out instead: `hours number h = minutes / 60`.

Types: `text` (when none is given), `long`, `number` (`number $`, `number kg`, `1..5` for a range), `check`, `date`, `time`,
`rating`, `tags`, `link` (`Docs https://…`), `progress` (0 to 100 as a bar; `done progress read of pages` works it out), options `todo|doing|done:good` (a tone after `:`), and `people.name` (options from another list).
Columns can share a type: `mon tue wed check` (options after a colon: `mon tue: off|half|full`). A column can be a formula of its row: `cost = price * count`, `late = due < today and not done`, `due date = last + every` (a date plus a number is a date).

Conditions and formulas: `= != < <= > >= and or not + - * /`, `today`, `today+7`, `yes`, `no`, `blank`, option words as they
are (quote ones with spaces: `"in progress"`). A name is the row's column first, then a single value; in a column `sum(sessions where subject = name, minutes)`, `name` is the outer row's. A blank is never less or more.
Functions: `count(L where c)`, `sum(L where c, expr)`, `avg min max` alike, `first(L sort column, expr)`, `if(c, a, b)`,
`count(mon, tue, wed)` (how many are yes or filled), `round(x, 1)`, `days(date)` (from today, negative when past). Sums take blanks as 0; averages leave them out.

## Parts, after `---`

- Lists, editable by hand: `table L`, `list L` (compact lines), `board L by status` (cards in columns),
  `calendar L by date`, `timeline L by date`. Then any of `where cond`, `sort column` (formulas too; `-column`: largest first),
  `show a, b`, `fixed` (no adding or removing). Tables and lists also take `by column` (in groups), `total a, b`, `search`.
- Values: `field x`, `slider x` (needs a range), `counter x` (− and +), `switch x`, `segments x` (options side by side). As a filter: `person all|Ana|Bo`, `segments person`, `table L where person = all or who = person`.
- Readouts: `progress L where cond`, `progress x of y`, `stat expr "Label"`, `text "{count(L)} left"`, `note "…"`,
  `heading "…"`, `chart sum(L, expr) by column` (bars; a line when the column is a date). Colour is for meaning:
  `good when cond`, `warn when cond`, `bad when cond`, also on a list, for its rows: `table stock bad when left < wanted`.
- Layout, with the parts inside indented two spaces: `row` (side by side), `column`, `tabs` holding `tab "Name"`, `fold "Name"`, `divider`.
- `button "Label" action; action`. Actions: `set x = expr`, `set L.column = expr where cond`, `add L a | {expr}`, `remove L where cond`. They run in order, each seeing the one before.
- `use saved-name as short`: a saved widget as a part; its data is `short.name`.

`"Words"` at a part's end label it. The card sizes itself. `widget help WORD` tells more of any word here.

## Two more examples

```text
# Trip budget
budget number $ = 1200
costs(item, kind travel|stay|food, planned number $, actual number $)
- Train | travel | 180 | 172
- Flat | stay | 420
spent = sum(costs, actual)
---
row
  field budget
  stat budget - spent "Left" bad when spent > budget
progress spent of budget "Spent"
table costs by kind total planned, actual
```

```text
# Mood log
mood rating = 3
why
log(day date, mood rating, why)
---
row
  field mood
  field why "What happened"
button "Log today" add log today | {mood} | {why}; set why = blank
calendar log by day
fold "By day"
  chart avg(log, mood) by day
  table log sort -day
```

## Reading and changing the data

```sh
node cli.mjs widget read weekly-chores --config PATH                 # its rows, with their ids
node cli.mjs widget read weekly-chores --list chores --where "done = no" --config PATH
node cli.mjs widget set weekly-chores chores.r1.done=yes chores.r2.who=Ana --config PATH   # rows are r1, r2, … in order; or budget=900
node cli.mjs widget add weekly-chores chores "Post | Bo | today+2" "Plants | Ana" --config PATH
node cli.mjs widget remove weekly-chores chores.r2 --config PATH
node cli.mjs widget press mood-log "Log today" --config PATH         # says what changed
```

Name only what changes: others may be using it, and their changes to other cells are kept.
`widget read ID --what outline` says what the card shows now, colours included.
To change the description: `widget edit ID --old TEXT --new TEXT`, or a whole new one as in `make`; the data stays.

## The library

```sh
node cli.mjs widget save weekly-chores chores --config PATH          # ID, then its NAME there; --rows keeps the rows
node cli.mjs widget library --config PATH                            # add a NAME to read one
node cli.mjs widget make BOARD --from chores --title "Spring clean" --data '{"chores": ["Windows | Bo"]}' --config PATH
```

Look in the library before writing a new one. A placed copy has its own data, and later library changes leave it alone.
The same calls are tools: `widget.make`, `widget.read`, `widget.data` (set, add, remove, press), `widget.edit`, `widget.save`, `widget.library`, `widget.help`.
