# Screen types

Every lesson, at every level, is converted into a list of shared screens (`Screen` in
`packages/curriculum/src/course.ts`, checked by `ScreenSchema` in `schema.ts`). The lessons app plays
them with `apps/app/src/islands/player/`. This page lists all 25 types, the JSON shape
of each, and one example. A level in the shared content format ([content-format.md](content-format.md),
K2 today) writes its screens in exactly these shapes.

## Fields every screen has

| Field        | Type       | Notes                                                                |
| ------------ | ---------- | -------------------------------------------------------------------- |
| `type`       | string     | One of the 25 types below.                                           |
| `say`        | string     | The spoken line. Short.                                              |
| `phoneme`    | string?    | A phoneme key so the app can play a modelled sound.                  |
| `hints`      | string[]?  | The hint ladder: narrower questions first. The answer shows after the last hint. |
| `praise`     | string?    | Praise that names what the child did.                                |
| `parentCard` | string?    | A question for the grown-up to ask off screen.                       |
| `aloud`      | boolean?   | Worded choices are read aloud up to Grade 1 when one is longer than a word and the question isn't about reading. `true` reads them anyway, `false` never does. |
| `look`       | Visual?    | A picture kept in sight above the task: the graph, coins or shape the question is about. |

When a question is about a picture, put the picture in `look` and leave what it shows out of `say` and
the first hint, so the child has to read it:

```json
{
	"type": "choose",
	"say": "How many more cats than dogs?",
	"look": {
		"model": {
			"kind": "graph",
			"as": "bar",
			"title": "Pets on our street",
			"bars": [{ "label": "cats", "value": 7 }, { "label": "dogs", "value": 4 }]
		}
	},
	"options": [{ "numeral": 3 }, { "numeral": 4 }, { "numeral": 11 }],
	"answer": 0
}
```

When `hints` is missing, a scored screen still gets narrower steps from the app (`NARROW_HINTS` in
islands/player/rules.ts), so the answer is never the first help. After the answer is shown the child still
does the step herself, and the screen counts as "not yet".

### Visuals

Many fields take a `Visual`: an object with one of `picture` (a picture key), `letter`, `numeral`,
`dots`, `shape`, `token` (a pattern token such as `"circle-red"`), `text` or `model` (a math tool,
below), plus optional `size` (0.4 to 1) and `rotate` (degrees).

```json
{ "picture": "apple" }
```

### Math tools

A `model` is a math tool drawn the same way on screens, in games and on paper. It works anywhere a
`Visual` does, and the `model` screen lets the child set it.

| Tool | Example |
| --- | --- |
| Fraction bar or circle | `{ "kind": "fraction", "parts": 4, "shaded": 3, "as": "circle" }` |
| Number line, each unit cut in `parts` | `{ "kind": "number-line", "from": 0, "to": 2, "parts": 4, "point": 0.75 }` |
| Array | `{ "kind": "array", "rows": 3, "columns": 4 }` |
| Coordinate plane | `{ "kind": "coordinate-plane", "max": 6, "points": [{ "x": 2, "y": 5 }] }` |
| Clock | `{ "kind": "clock", "hour": 3, "minute": 30 }` |
| Base-ten blocks | `{ "kind": "base-ten", "hundreds": 1, "tens": 2, "ones": 4 }` |
| Angle (seen, never set) | `{ "kind": "angle", "degrees": 60 }` |
| Lines: `point`, `line`, `segment`, `ray`, `parallel`, `perpendicular` or `intersecting` (seen, never set) | `{ "kind": "lines", "show": "ray", "turn": 30 }` |
| Bar or picture graph, 2 to 6 bars, at most 10 steps long; `step` is what one line or one picture stands for (seen, never set) | `{ "kind": "graph", "as": "picture", "step": 2, "bars": [{ "label": "Ana", "value": 7 }, { "label": "Leo", "value": 4 }] }` |
| Coins, 1 to 12 (seen, never set) | `{ "kind": "coins", "coins": ["quarter", "dime", "penny"] }` |
| Line plot: how many Xs stand above each mark; the `point` isn't drawn (seen, never set) | `{ "kind": "number-line", "from": 0, "to": 1, "parts": 4, "point": 0, "xs": [0, 2, 3, 1, 0] }` |
| Parts that are not equal (seen, never set) | `{ "kind": "fraction", "parts": 3, "shaded": 0, "uneven": true }` |
| A square cut corner to corner in 2 or 4 (seen, never set) | `{ "kind": "fraction", "as": "triangles", "parts": 4, "shaded": 1 }` |
| Histogram: bars that touch (seen, never set) | `{ "kind": "graph", "as": "histogram", "bars": [{ "label": "0-9", "value": 2 }, { "label": "10-19", "value": 5 }] }` |
| Lines on a grid: `join` is `line` (through each two points), `path` or `shape` (seen, never set) | `{ "kind": "coordinate-plane", "min": -5, "max": 5, "points": [{ "x": 0, "y": 2 }, { "x": 1, "y": 0 }], "join": "line" }` |
| A lettered shape on a grid and its `image` (seen, never set) | `{ "kind": "coordinate-plane", "min": -5, "max": 5, "points": [{ "x": 1, "y": 1 }, { "x": 4, "y": 1 }, { "x": 4, "y": 5 }], "names": ["A", "B", "C"], "join": "shape", "image": [{ "x": -1, "y": 1 }, { "x": -4, "y": 1 }, { "x": -4, "y": 5 }] }` |
| Scatter plot or line graph with named scales; `fit` is a line's two ends, `join` joins the points (seen, never set) | `{ "kind": "scatter", "x": { "name": "minutes", "max": 50, "step": 10 }, "y": { "name": "liters", "max": 40, "step": 10 }, "points": [{ "x": 10, "y": 8 }, { "x": 40, "y": 33 }], "fit": [{ "x": 0, "y": 0 }, { "x": 48, "y": 40 }] }` |
| Box plot (seen, never set) | `{ "kind": "box-plot", "from": 0, "to": 20, "step": 2, "low": 3, "q1": 6, "median": 10, "q3": 13, "high": 19 }` |
| Two box plots on one line, to compare (seen, never set) | `{ "kind": "box-plot", "from": 0, "to": 20, "step": 2, "low": 3, "q1": 6, "median": 10, "q3": 13, "high": 19, "second": { "low": 1, "q1": 4, "median": 7, "q3": 9, "high": 14 }, "names": ["Team A", "Team B"] }` |
| Two lines that cross; `angles` top, right, bottom, left; `right` for square corners (seen, never set) | `{ "kind": "crossing", "angles": ["", "105°", "", "x"] }` |
| Angles side by side, drawn to size from the right around to the left: 180 in all is a straight line, 90 a square corner, 360 a full turn (seen, never set) | `{ "kind": "split-angle", "degrees": [70, 110], "angles": ["70°", "x"] }` |
| Every number on one `side` of `at`; `open` leaves `at` out (seen, never set) | `{ "kind": "inequality", "from": -5, "to": 5, "step": 1, "at": 2, "side": "right", "open": true }` |
| Spinner, equal sections unless `sizes` says otherwise (seen, never set) | `{ "kind": "spinner", "sections": ["red", "blue", "green"], "sizes": [3, 2, 1] }` |
| Two parallel lines and one across; eight angles, numbered 1 to 8 without `angles` (seen, never set) | `{ "kind": "transversal", "angles": ["110°", "", "", "", "x", "", "", ""] }` |
| Triangle: `sides` bottom, left, right; `angles` and `corners` bottom left, top, bottom right; also `right`, `outside`, `across` (seen, never set) | `{ "kind": "triangle", "right": true, "sides": ["4", "3", "?"] }` |
| Table, 2 to 7 columns and 1 to 6 rows (seen, never set) | `{ "kind": "table", "head": ["", "bus", "walks"], "rows": [["Grade 7", "12", "8"], ["Grade 8", "15", "?"]] }` |
| A bar on a ruler (seen, never set) | `{ "kind": "ruler", "unit": "inches", "length": 6, "from": 0, "to": 4, "parts": 2 }` |
| Solid: `box`, `prism`, `pyramid`, `cylinder`, `cone` or `sphere`; what `labels` stand for is in `solids.ts`; `across` for a diameter (seen, never set) | `{ "kind": "solid", "as": "cone", "labels": ["6 cm", "8 cm", ""], "across": true }` |
| Box to scale, or cut in unit cubes (seen, never set) | `{ "kind": "solid", "as": "box", "size": [4, 2, 3], "cubes": true }` |
| Prism with other ends: `right` (a right triangle), `hexagon` or `trapezoid`; a pyramid with a `size` can have a rectangle base (seen, never set) | `{ "kind": "solid", "as": "prism", "ends": "right", "size": [8, 6, 5], "labels": ["8 cm", "6 cm", "10 cm", "5 cm"] }` |
| Flat cut through a solid: `flat` (parallel to the base, or to a lying prism's ends), `upright`, and for a box `slanted` or `corner`; `at` is how far along, 0 to 1 (seen, never set) | `{ "kind": "solid", "as": "pyramid", "cut": { "way": "upright", "at": 0.75 } }` |
| The flat shape that cut leaves, seen straight on: it shows the answer, so keep it off a question about it (seen, never set) | `{ "kind": "slice", "as": "pyramid", "cut": { "way": "upright", "at": 0.75 } }` |
| Net of a `box`, `prism` (also with `"ends": "right"`) or `pyramid` (seen, never set) | `{ "kind": "net", "as": "box", "size": [5, 3, 2], "labels": ["5", "3", "2"] }` |
| Protractor on an angle; `rays` read on the outer scale, 0 on the left (seen, never set) | `{ "kind": "protractor", "rays": [0, 50] }` |

### Grids

The computing screens use a `ProgramGrid`. Row 0 is the top row and column 0 the left column.

```json
{
	"size": 4,
	"start": { "row": 0, "col": 0 },
	"goal": { "row": 3, "col": 3 },
	"rocks": [{ "row": 1, "col": 1 }],
	"character": "rabbit",
	"goalPicture": "carrot"
}
```

`size` is 3, 4 or 5. `rocks`, `character` (default `"rabbit"`) and `goalPicture` (default
`"carrot"`) are optional. The start, goal and rocks must be on the grid, the start and goal must
differ, no rock may sit on either, and there must be a way around the rocks.

## Not scored

### show

Shows one visual or a row of them.

```json
{ "type": "show", "say": "This is the letter M.", "show": { "letter": "M" } }
```

### listen

Speaks `say`. An optional `word` is shown as a picture or text and isn't spoken, so anything the child should hear goes in `say`.

```json
{ "type": "listen", "say": "Listen: moon.", "word": "moon" }
```

### say-aloud

The child says something out loud to the grown-up. The app can't judge speech, so the grown-up marks it with "Got it" or "Not yet" beside the screen (`apps/app/src/engine/saymark.ts`): "Got it" counts like a right answer for review and mastery, "Not yet" gives the next hint like a wrong tap. The child sees no score, pressing just Next logs nothing, and in Hand to child the buttons don't show. A `read-word` with no `options` is marked the same way. Use `hints` for the steps "Not yet" walks through.

```json
{ "type": "say-aloud", "say": "Say a word that starts like moon." }
```

### trace

Trace one letter or numeral with a finger. `glyph` is a single character: to trace a word or a teen number, use one trace screen per character, each with its own `say`.

```json
{ "type": "trace", "say": "Trace the M.", "glyph": "M", "case": "upper" }
```

### story

A short story told page by page.

```json
{
	"type": "story",
	"say": "Listen to the story.",
	"pages": [{ "say": "The cat sat on a mat.", "picture": "cat" }]
}
```

### draw

A blank page to draw on.

```json
{ "type": "draw", "say": "Draw your favorite fruit." }
```

### done

The calm last screen, with an optional idea to do away from the screen.

```json
{ "type": "done", "say": "All done!", "offscreen": "Find three round things at home." }
```

## Scored

### choose

Tap the right visual. `answer` is an index, or a list of indexes when more than one is right.

```json
{
	"type": "choose",
	"say": "Which one starts like moon?",
	"options": [{ "picture": "mouse" }, { "picture": "cat" }, { "picture": "sun" }],
	"answer": 0
}
```

### count

Count pictures and tap the number. `arrangement` is `line`, `scatter`, `ten-frame`, `circle`,
`array` (with `columns`) or `dice`.

```json
{
	"type": "count",
	"say": "How many ducks?",
	"picture": "duck",
	"count": 4,
	"arrangement": "line",
	"options": [3, 4, 5],
	"answer": 4
}
```

### flash

Dots show for a moment (`flashMs`); tap how many.

```json
{
	"type": "flash",
	"say": "How many dots?",
	"dots": 5,
	"layout": "dice",
	"flashMs": 1500,
	"options": [4, 5, 6],
	"answer": 5
}
```

### sort

Put each item in its bin. `bin` is the index of the bin.

```json
{
	"type": "sort",
	"say": "Big ones here, little ones there.",
	"bins": [{ "text": "Big" }, { "text": "Little" }],
	"items": [
		{ "picture": "elephant", "bin": 0 },
		{ "picture": "mouse", "bin": 1 }
	]
}
```

### build

Put counters in a frame to make `target`. `container` is `ten-frame`, `five-frame`,
`double-ten-frame` or `plate`. `twoColor` asks for two parts, `firstPart` fixes how many are red.

```json
{ "type": "build", "say": "Make 7.", "target": 7, "container": "ten-frame", "item": "counter" }
```

### order

Put the items in order. The order in the JSON is the right order; the app shuffles them.

```json
{
	"type": "order",
	"say": "What happens first?",
	"items": [{ "picture": "egg" }, { "picture": "chick" }, { "picture": "hen" }]
}
```

### pattern

Find what comes next in a pattern of tokens.

```json
{
	"type": "pattern",
	"say": "What comes next?",
	"sequence": ["circle-red", "square-blue", "circle-red", "square-blue"],
	"options": ["circle-red", "square-blue", "star-yellow"],
	"answer": 0
}
```

### blend

Hear word parts, then tap the picture they make.

```json
{
	"type": "blend",
	"say": "Put it together: c-at.",
	"parts": ["c", "at"],
	"options": [{ "picture": "cat" }, { "picture": "hat" }],
	"answer": 0
}
```

### build-word

Tap letters in order to spell a word.

```json
{ "type": "build-word", "say": "Spell sun.", "word": "sun", "letters": ["s", "u", "n", "t"] }
```

### read-word

Read a word, optionally matching it to a picture.

```json
{
	"type": "read-word",
	"say": "Read the word.",
	"word": "dog",
	"options": [{ "picture": "dog" }, { "picture": "log" }],
	"answer": 0
}
```

### equation

A true fact `a op b = result`. `unknown` picks the slot to find (`result`, `a` or `b`), and
`answer` is that slot's value. `resultFirst: true` writes the total first (`5 = 3 + ?`).

`op` is one of four signs:

| `op` | Shown | Read aloud | Picture, when `picture` is set |
| --- | --- | --- | --- |
| `"+"` | `+` | plus | two groups side by side |
| `"-"` | `−` | take away | `a` pictures with `b` faded |
| `"×"` | `×` | times | `a` rows of `b` |
| `"÷"` | `÷` | divided by | `a` shared into `b` rows of the result |

Write `×` (U+00D7) and `÷` (U+00F7) as those exact characters, not `x`, `*` or `/`. The result
is never below zero, and division is exact: a screen whose `b` is 0 for `÷`, or whose division
leaves a remainder, is dropped with a warning. Rows are drawn only while the picture stays small
(at most 10 rows of 10 and 50 pictures in all); a bigger fact shows just the numbers. When the
child is finding `a` or `b`, the rows show as empty boxes until the answer is found.

```json
{
	"type": "equation",
	"say": "3 and 2 more makes how many?",
	"a": 3,
	"b": 2,
	"op": "+",
	"options": [4, 5, 6],
	"answer": 5,
	"picture": "apple"
}
```

```json
{
	"type": "equation",
	"say": "How many apples in 3 rows of 4?",
	"a": 3,
	"b": 4,
	"op": "×",
	"options": [7, 12, 34],
	"answer": 12,
	"picture": "apple"
}
```

### number-line

A line from `from` to `to` in steps of `step`, with some numbers missing.

```json
{
	"type": "number-line",
	"say": "Which numbers are missing?",
	"from": 0,
	"to": 10,
	"missing": [4, 7],
	"options": [4, 6, 7]
}
```

### place

Drag (or tap, then tap) each item onto its spot. `answer[i]` is the spot for `items[i]`.

```json
{
	"type": "place",
	"say": "Put the bird on the tree.",
	"items": [{ "picture": "bird" }],
	"spots": [{ "picture": "tree" }, { "picture": "house" }],
	"answer": [0]
}
```

### model

The child sets a math tool until it shows the `model`: shades the parts, puts the point, plots the
points or sets the clock, by touch or with buttons. Every tool but those marked "seen, never set".

```json
{
	"type": "model",
	"say": "Shade three fourths.",
	"model": { "kind": "fraction", "parts": 4, "shaded": 3 }
}
```

## Computing (standard PK.CS)

These four teach step-by-step thinking and a first look at how computers learn. They are scored
like the others and work by touch, mouse and keyboard.

### program

The child taps arrows to plan a path, presses Go, and watches the character move one square at a
time. A rock or the edge stops it, the step that failed is marked, and she fixes the plan. Arrow
keys add steps; Backspace takes the last one back. `loops` (K3) adds "Repeat ×2" and "Repeat ×3"
blocks. `maxSteps` caps the plan (default 12).

```json
{
	"type": "program",
	"say": "Help the rabbit get to the carrot.",
	"grid": {
		"size": 3,
		"start": { "row": 0, "col": 0 },
		"goal": { "row": 0, "col": 2 },
		"rocks": [{ "row": 0, "col": 1 }]
	}
}
```

### debug

A short sequence of steps where `steps[wrong]` is the wrong one; the child taps it, and `fix` shows
in its place. Steps are visuals, or arrows (`arrow`) when `grid` is set. With a grid, every step must
be an arrow, the steps must not already reach the goal, and the fix must make them reach it. `name`
on a step is what is spoken.

```json
{
	"type": "debug",
	"say": "One step is silly. Which one?",
	"steps": [{ "picture": "seed" }, { "picture": "fire" }, { "picture": "sprout" }],
	"wrong": 1,
	"fix": { "picture": "water" }
}
```

```json
{
	"type": "debug",
	"say": "The rabbit missed the carrot. Find the wrong arrow.",
	"grid": { "size": 3, "start": { "row": 0, "col": 0 }, "goal": { "row": 0, "col": 2 } },
	"steps": [{ "arrow": "right" }, { "arrow": "down" }],
	"wrong": 1,
	"fix": { "arrow": "right" }
}
```

### teach-robot

Exactly two `groups`. The child sorts the `examples` (at least two, covering both groups) into
them. The robot then guesses each of the `tests` from the example that shares the most features
(`looks`, picture, shape, letter, numeral, dots; never the group). On a tie the group with more tied
examples wins, then the most recent example. She says whether each guess is right; when it is wrong
she shows the robot where the item goes, and that becomes one more example. Write the data so the
robot makes one mistake that one more example fixes (`robotTurns` in `@playhouse/curriculum` checks this).

```json
{
	"type": "teach-robot",
	"say": "Teach the robot: fruit or toys?",
	"groups": [{ "picture": "basket", "text": "Fruit" }, { "picture": "box", "text": "Toys" }],
	"examples": [
		{ "picture": "apple", "group": 0, "looks": ["red", "round"] },
		{ "picture": "car", "group": 1, "looks": ["blue", "wheels"] },
		{ "picture": "banana", "group": 0, "looks": ["yellow", "long"] },
		{ "picture": "teddy", "group": 1, "looks": ["brown", "soft"] }
	],
	"tests": [
		{ "picture": "strawberry", "group": 0, "looks": ["red", "small"] },
		{ "picture": "ball", "group": 1, "looks": ["red", "round"] }
	]
}
```

### next-word

A familiar rhyme or sentence without its last word, and picture choices. After her pick the robot
says: "Computers that talk guess the next word like you just did, and they can be wrong, so we
check." `robot` replaces that line.

```json
{
	"type": "next-word",
	"say": "Twinkle, twinkle, little... what comes next?",
	"words": "Twinkle, twinkle, little",
	"options": [{ "picture": "car" }, { "picture": "star" }, { "picture": "cake" }],
	"answer": 1
}
```

### Writing computing screens in source content

In the shared content format (all three levels), these four types are written exactly in the shapes above.
Older source JSON, if a converter meets it, passes them through
`computingScreen` in `packages/content/src/lib/screens.ts`, then keeps a screen only when
`screenProblems` finds nothing wrong. That older source form is looser than the shapes above:

- Keys may be camelCase or snake_case (`goalPicture` or `goal_picture`, `maxSteps` or `max_steps`).
- A square may be `{ "row": 1, "col": 2 }` or `[1, 2]`.
- A visual may be a bare picture key (`"apple"`); a debug step may be a bare arrow (`"up"`).
- A next-word `answer` may be an index or the picture key of one option.
- `label` is read as `text`.

```json
{
	"type": "debug",
	"say": "Find the wrong arrow.",
	"grid": { "size": 3, "start": [0, 0], "goal": [0, 2], "goal_picture": "carrot" },
	"steps": ["right", "down"],
	"wrong": 1,
	"fix": "right"
}
```

```json
{
	"type": "next-word",
	"say": "Humpty Dumpty sat on a...",
	"words": "Humpty Dumpty sat on a",
	"options": ["wall", "cat", "boat"],
	"answer": "wall"
}
```
