# Worksheets (`tools/worksheets/`)

Every grade 1 to 8 lesson, and every Kindergarten science and history lesson, has a printable student page: the lesson's practice set (Day 2: Practice, or Show what you know in science and history), laid out for your child to write on. `render.py` draws it from the lesson's `printableSpec` into `content/<grade>/printables/lessons/<id>.pdf`, the path the lesson lists in `printablePdfs`. `bun run printables:pdf` merges the pages into each unit's student pages, in lesson order, just as it does for the younger levels.

```
python3 -I tools/worksheets/render.py                  # every grade 1 to 8 worksheet (about 10 seconds)
python3 -I tools/worksheets/render.py g3               # one grade
python3 -I tools/worksheets/render.py g3-m06-l02 ...   # these lessons
python3 -I tools/worksheets/draft.py g3-m06-l02        # print a first draft of a lesson's spec from its teacher's edition
python3 -I tools/worksheets/draft.py --tidy g3         # lay specs out one item per line
python3 -I tools/worksheets/checks.py                  # the pages a child works on alone in unit and end-of-year checks
python3 -I tools/worksheets/cards.py                   # the cards, slips and sorts to cut out
python3 -I tools/worksheets/test_render.py             # the checks (also run by `bun test` in packages/printables)
```

These need `reportlab`. Without it, put `uv run -q --no-project --with reportlab==5.0.0 python` in place of `python3`. The fonts are the project's own, in `packages/printables/assets/fonts`.

`check_spec` in `render.py` reads each spec before it is drawn and warns about anything that would be left off the page: a field the drawing code doesn't read, a point or mark that falls outside the drawing, a name it doesn't know, or words such as "this shape" with nothing drawn. The checks fail on any warning. When you teach a drawing a new field, add it to `VISUAL_FIELDS` or `ITEM_FIELDS`.

A file is rewritten only when its content changes, and reportlab runs in invariant mode, so a second run changes nothing. `test_render.py` fails while a committed PDF differs from a fresh render: after changing a spec, render that lesson and commit the PDF with it.

## The page matches the teacher's edition

The worksheet is the Day 2: Practice list, one numbered item for each numbered problem, in the same order, so the answer key in the teacher's edition marks the page. `test_render.py` checks the count. Passages and info boxes are not numbered. To change a problem, change it in both places.

## The spec

In the lesson JSON, just before `interactive`, one item per line:

```json
"printablePdfs": ["printables/lessons/g1-m01-l01.pdf"],
"printableSpec": {
  "worksheets": [
    {
      "title": "Count on and count back",
      "instructions_parent": "Your child solves each problem on the page...",
      "items": [
        {"type": "equation", "expression": "5 + 2 = ___"},
        {"type": "problem", "text": "Start at 11. Count on 3. Then count back 2. Where are you?", "answer": "box"}
      ]
    }
  ]
},
```

`title` is the lesson's title. `instructions_parent` is printed small at the bottom of page 1 for the grown-up: how to run the page (what to read aloud, what your child writes, what to have on hand). Call the learner "your child". No em dashes.

In any text, `___` (three or more underscores) is a line to write on, and `**bold**` is bold. A minus typed as a hyphen (`-5`, `10 - k`) prints as a minus sign, `H2O` prints with a small 2, and a line never breaks inside `1 1/2`, `17 °C` or `(2, −3)`.

### Numbered items

| type | fields | draws |
| --- | --- | --- |
| `equation` | `expression`, or `expressions` (a list), optional `text`, `visual`, `work` | the expression large; `___`, `__` or `?` is a box to write in, `3/4` is a stacked fraction, and `___ / 4` one with a box to fill in. Runs of plain equations sit two or three to a row. `work` adds a work space that many inches tall. |
| `vertical` | `numbers` (or `top` and `bottom`), `op`, optional `rows` | column arithmetic with room above for carried figures, a line and `rows` dashed answer rows (default 1; more for multi-digit multiplication). Runs sit three or four to a row. |
| `problem` | `text`, `answer`, optional `lines`, `space`, `work`, `big`, `box_width`, `visual` | the text, then the answer place: `"box"` (an answer box at the right), `"lines"` (`lines` writing lines, default 1), `"space"` (a drawing box `space` inches tall, default 1.5) or `"none"` (the text has its own `___` blanks; more underscores make a longer one, and up to Grade 2 the shortest is drawn longer where a word goes). `work` adds a dashed work space that many inches tall. `big` prints the text large (a word to read). |
| `choice` | `text`, `choices`, optional `pictures`, `visual` | the question, then the choices to circle: in a row when they are short, otherwise a list with a bubble each. `pictures` (one name each from `content/k3/assets/pictures`) draws a picture over each choice, for a child who can't read the words yet. |
| `oral` | `text`, optional `visual` | a task your child says or does aloud, with a Done box to tick. |
| `write` | `text`, optional `lines` (default 4) | a writing task with lines. |
| `match` | `text`, `left`, `right`, optional `left_pictures`, `right_pictures` | two columns with dots to join, with a picture beside each word where there are names of pictures. |

### Unnumbered items

| type | fields | draws |
| --- | --- | --- |
| `passage` | optional `section` (default `"Reading passage"`), `part`, `title`, `numbered` (true prints paragraph numbers in the margin, counting again at each `###` text; "by Jordan" and an all-italic line are not counted; a poem numbers its lines instead, every line up to 20 lines and every fifth line in a longer one), `figures` (`{"heading start": visual}`: draws that visual, usually a `figure`, in place of the words of the `###` part whose heading starts that way, for a diagram the text describes) | the teacher's edition's `## Reading passage` section, in a reading type. `part` prints one `###` part only (for lessons with two texts). `####` lines print as headings. A paragraph whose lines are all list items, or all short (a poem), keeps its line breaks; `-` and `*` become bullets. A markdown table prints as a table. `*words*` print slanted, and a numbered or bulleted item never breaks across pages. |
| `info` | `text`, optional `title`, `visual` | a word bank, a story to read, data, a card: anything the problems below use. |

### Visuals

Any numbered item and `info` can carry `"visual": {...}` (or a list of them), drawn under the text:

| kind | fields |
| --- | --- |
| `number-line` | `from`, `to`, `step` or `denominator`, `labels` (`"all"`, `"ends"`, `"wholes"`), `label_every` (label every nth tick), `blank` (values shown as empty boxes), `marks` (dots), `room` (inches kept free above the line, for a line plot's Xs), `rays` (`{"at", "open", "dir"}`: an open or filled circle and a bold arrow to the `left` or `right`, to graph an inequality) |
| `fraction` | `shape` (`"bar"` or `"circle"`), `parts`, `shaded`, `count` (wholes), `label_parts` |
| `array` | `rows`, `cols` |
| `grid` | `rows`, `cols`, `shaded` (the first n cells) or `cells` ([row, col] pairs), `cell` (inches), `cell_width` (inches, for cells wider than they are tall), `edges` (true leaves room above and on the left to label an area model), `label` |
| `clock` | `hour`, `minute` (no hands when `hour` is left out) |
| `base-ten` | `hundreds`, `tens`, `ones` |
| `table` | `rows` (the first is the header; `""`, or a label that ends in a colon, is a cell to fill in, drawn taller, and outside math as wide as the page allows, and so is a bare `"1."` in a row with no empty cell; text too long for its column wraps), `header`, `min_cell` (the least width of a column, inches), `cell_height` (the least height of a row to fill in, inches) |
| `bar-graph` | `labels`, `values`, `title`, `max`, `step`, `blank` (empty axes to draw on), `touching` (a histogram: bars side by side with no gaps), `pale` (the labels of the bars drawn pale, so the others stand out) |
| `picture-graph` | `labels`, `values`, `each`, `title`, `blank` |
| `line-plot` | `from`, `to`, `denominator`, `xs` (one X each), `title` |
| `shapes` | `shapes`: names or `{"name", "label"}`; names: triangle, right-triangle, square, rectangle, rhombus, parallelogram, trapezoid, quadrilateral, pentagon, hexagon, octagon, circle, half-circle, cube, rectangular-prism, cylinder, cone, sphere, point, line, ray, segment, parallel, perpendicular, intersecting |
| `angle` | `degrees`, `length` (inches of each side, default 1.25; 2 to measure with a protractor), `arc` (false leaves out the small arc) |
| `coordinate` | `size` (the largest value, in squares, default 10), `cell` (inches a square, default 0.25), `min` (a negative value draws all four quadrants, e.g. `-6`), `label_every`, `x_step` and `y_step` (what one square stands for on each axis; points and segments are in those units), `x_start` and `y_start` (the values where the axes begin, for data far from 0, first quadrant only), `x_label` and `y_label` (axis titles), `hide_numbers`, `points` (`{"x", "y", "label"}`), `segments` (`{"x1", "y1", "x2", "y2"}`, a line drawn between two points) |
| `box-plot` | `from`, `to`, `step`, `label_every`, `title`, `plots` (`{"label", "min", "q1", "median", "q3", "max"}`, one row each over a shared number line), or `blank` with `rows` for empty rows to draw on |
| `double-number-line` | `top` and `bottom`, each `{"label", "values"}`; the two lines share their tick marks, and a value of `""` prints an empty box to fill in; `title` |
| `spinner` | `sections` (labels, or `{"label", "size", "fill"}` where `size` is the share of the circle, default 1; a color word such as `red` as the label also colors the section), `size` (diameter in inches, default 1.6), `pointer` (degrees), `title` |
| `figure` | `width`, `height` (inches) and `shapes`, drawn in inches from the bottom left: `{"rect": [x, y, w, h]}`, `{"circle": [x, y, r]}`, `{"line": [x1, y1, x2, y2, ...]}`, `{"poly": [...]}`, `{"text": "...", "at": [x, y]}`. Options: `fill` (`water`, `ground`, `grass`, `wood`, `stone`, `sky`, `yellow`, `gray`, `dark`, `light`, `color` or `#rrggbb`), `stroke` (`none`, `color`, `soft` or `#rrggbb`), `width`, `dash`, `arrow` (`end`, `start`, `both`), `size`, `bold`, `align`. For a simple diagram that a lesson describes. |
| `coins` | `coins`: penny, nickel, dime, quarter, dollar, five, ten |
| `ruler` | `length` (of the bar to measure), `unit` (`"in"` or `"cm"`), `marks` per unit. True size when printed at 100%. |
| `card` | `text`, `title`, `width` (inches) |

## Print rules

US Letter, 0.6 in side margins, nothing within 0.45 in of an edge. Each page has a Name and Date line, the title in the strand's color (M math, F foundations, R reading, W writing, L language), and a footer with the grade, unit, lesson, page count, the lesson's standards and its id. Type sizes grow down the grades: problems are 16 pt in grade 1, 15 in grade 2, 14 in grade 3 and 13 in grades 4 and 5; writing lines are 0.5 in tall with a dashed midline in grades 1 and 2, and wide-ruled after that. Items never split across pages; a long passage breaks between lines. When the last page would be nearly empty, the page is drawn a little smaller (never under 91%, or 87% in grade 3, whose words are bigger) and closer together if that saves the page (grade 3 and up), except where something is true size. When it doesn't, items move onto the last page from the one before.

In Kindergarten and grades 1 and 2 nothing is drawn smaller to save paper. The last two pages share the problems evenly, a page with room to spare sets them further apart and gives the bigger drawing and work spaces more room, a short sum such as `5 + 5 + 5` stays on one line, and passages are set in Andika, a typeface made for new readers.

Keep a page short: grades 1 and 2 aim for one or two pages, grades 3 to 5 for two, plus the passage. Give each problem the room its answer needs and no more: `work`, `space` and rows to fill in (outside math) grow by themselves into room left on their page, and never add a page.

## Pages for the checks

`checks.py` draws what a child reads or works on alone in a unit check or an end-of-year check: the texts, the problems with room to work, and the writing task with lines. The words come straight from `check.md` and `readiness-check.md`; `checks/<level>.json` only says which parts to print and how much room each answer gets. The top of `checks.py` lists the fields. The PDFs go to `content/<level>/printables/checks/`, and the check links to each one, which is what makes the app serve it. After changing a check's words, run `checks.py` again; `test_checks.py` fails on an old page.

## Cards to cut

`cards.py` prints the cards, slips and sorts a lesson's Prep asks for, so nobody has to write them the evening before. Each such lesson has a text file, `cards/<lesson id>.txt`, one card to a line; the top of `cards.py` lists what a line can say. The PDF is `content/<level>/printables/lessons/<id>-cards-to-cut.pdf`: the lesson lists it last in `printablePdfs`, and its Prep links to it and gives an honest time for printing and for writing by hand.

Cards come out in a mixed order, all of a set the same size, with no numbers, years or groups that would solve the sort; what the grown-up needs to know is on gray strips that are cut off. The words must be in the lesson's page: `test_cards.py` fails on a card the page doesn't say (put `+` before a card that is meant to be new), on an old PDF and on a sheet nobody links. So when you change a card's words in a lesson, change its card file and run `cards.py <lesson id>` in the same commit.
