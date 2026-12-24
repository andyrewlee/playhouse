# Pre-K 4 manipulatives (printable PDFs)

Every manipulative id a Pre-K 4 lesson may list under `manipulatives:` is here as a print-ready PDF, `<id>.pdf`, on US Letter paper (8.5 x 11 in). Cut on the light gray dashed lines. On the solid-shape nets, fold on the blue dotted lines. Each page has a footer with the id, the page number and "Pre-K 4".

To rebuild every PDF (for example after changing a picture or a word list):

```
python3 -I k2/tools/make_manipulatives.py              # all of them
python3 -I k2/tools/make_manipulatives.py letter-cards  # only some
```

The script uses Python 3, reportlab and Pillow. Helpers are in `k2/tools/k2draw.py`. Letters are set in Andika, a font made for early readers, with a single-story a and g like the ones children learn to write (SIL Open Font License, see `k2/tools/fonts/OFL.txt`). Pictures come only from `k2/assets/picture-library.json`.

## Safety first

- **Small cut pieces are choking hazards for children under 3.** Tiles, tokens, counters, playing pieces and small cards are all small enough to swallow. Keep them away from babies and toddlers, including younger siblings, and store them in a zip bag or lidded box out of their reach.
- **An adult does the cutting.** Your 4- to 5-year-old can practice cutting on scrap paper or on the big lines of a mat, but the small pieces need an adult and sharp scissors (or a paper trimmer).
- Laminating plastic and glue sticks are for adult use. Let glued pieces dry before play.

## General prep tips

- **Cardstock** (65 to 110 lb) makes cards that last and that little hands can pick up. Plain paper works for anything you will glue down or use once.
- **Laminating is optional.** It helps for mats you will use with dry-erase markers (sound boxes, frames, part-whole mat, graph mat, name strips). Clear packing tape over the front works too.
- Print at **100% / actual size** (turn off "fit to page"), most of all for the measuring strips, so the units are the right length.
- Store each set in its own labeled zip bag.

## Table

| id | file | what it is | how to prep | how many to print |
|---|---|---|---|---|
| letter-cards | letter-cards.pdf | 52 large cards: an uppercase card and a lowercase card for every letter (13 pages). Each lowercase card has a picture of a word that starts with the letter's sound: short-vowel words for vowels (apple, egg, iguana, octopus, umbrella). The x card shows fox, with a note that x usually comes at the end of a word. Vowels are red. | Cardstock, cut on the dashed lines. Laminate optional. | 1 set |
| letter-tiles | letter-tiles.pdf | 126 small lowercase tiles (1.25 in), 3 sheets. Consonants have blue frames, vowels have red frames. Sheets 1 and 2: a to z plus extra a e i o u, m s t p n c d. Sheet 3: more vowels and common letters (m s t p n c d, r f b g h l). For building words and names. | Cardstock, cut on the grid. Store in a zip bag. | 1 set (all 3 sheets) |
| picture-cards | picture-cards.pdf | 131 beginning-sound picture cards, 2 to 6 per letter, grouped by letter (11 pages). Every word starts with the letter's main sound (hard c and g, short vowels); blends are avoided. The tiny letter in the corner tells you the set. The x set is an ENDING-sound set (fox, box, ax, ox). Some letters have few good pictures: i (3), q (3), u (2), z (3). | Cardstock, cut apart. Print only the pages for the letters you are teaching. | 1 set |
| rhyme-cards | rhyme-cards.pdf | 24 rhyming picture pairs (48 cards): cat/hat, goat/boat, moon/spoon, bee/tree, fox/box, bear/pear, mouse/house, cake/snake, king/ring, frog/log, star/car, sock/clock, can/fan, pan/van, hen/pen, net/jet, cap/map, nose/rose, dish/fish, bat/rat, shell/bell, ice/dice, snail/whale, cheese/peas. The small number in the corner matches partners. | Cardstock, cut apart, mix. For memory, use 4 to 6 pairs at a time. | 1 set |
| syllable-cards | syllable-cards.pdf | 40 picture cards sorted by syllables (claps): 12 one-clap, 12 two-clap, 12 three-clap, 4 bonus four-clap. Then optional card backs with dots (one dot per clap) and an answer key page. | Cardstock, cut apart. Optional: print each "card backs" page on the back of its matching card page (two-sided, flip on long edge) so every card can self-check. | 1 set (the card backs are optional) |
| sound-boxes | sound-boxes.pdf | Elkonin sound box mats: a 3-box mat and a 2-box mat (landscape) with a place for a picture card and a green start dot and arrow, plus a page of 30 token circles. | Paper or cardstock; laminate the mats if you like. Cut the tokens apart (or use pennies or buttons). | 1 of each mat, 1 token page |
| name-card | name-card.pdf | Name strip templates on primary lines with a green start dot (large and smaller sizes), and a name puzzle page (one letter per box, cut apart, rebuild). The adult writes the child's name: capital first letter, then lowercase. | Cardstock. Write the name with a marker. Laminate to reuse with dry-erase. | 1 copy; reprint as needed |
| alphabet-chart | alphabet-chart.pdf | One-page Aa to Zz chart with a picture for each letter (the same pictures as the letter cards). | Paper or cardstock. Hang at your child's eye level. | 1 |
| handwriting-paper | handwriting-paper.pdf | Wide primary-ruled paper: a 3-row page, a 4-row page, and a draw-and-write page (picture box plus 2 rows). Top line, dashed middle line, baseline, faint tail line. | Plain paper. | As many as needed |
| numeral-cards | numeral-cards.pdf | Numeral cards 0 to 20, large and bold. 6 and 9 are underlined so you know which way is up. | Cardstock, cut apart. | 1 set (2 sets for matching games) |
| dot-cards | dot-cards.pdf | Dot cards 0 to 10 in three layouts: dice (7 to 10 as two dice: 5 and 2, 5 and 3, 5 and 4, 5 and 5), ten-frame (0 to 10), and scattered dots (1 to 6). For quick "how many?" (subitizing) and matching to numerals. | Cardstock, cut apart. Keep each layout in its own bag. | 1 set |
| five-frame | five-frame.pdf | Five-frame mats: 2 per page (cut apart) and 1 large landscape mat. | Cardstock; laminate optional. | 1 copy |
| ten-frame | ten-frame.pdf | Ten-frame mats: 2 per page (cut apart) and 1 large landscape mat. | Cardstock; laminate optional. | 1 copy (2 if you play "make 10" games) |
| counters | counters.pdf | Two-color counters: a red page and a yellow page that line up when glued back to back (63 counters), plus a page of 63 picture counters (apple, strawberry, fish, ladybug, star, car, ball, flower, bear). | Glue the red and yellow pages back to back with edges lined up, let dry, then cut on the grid. Cardstock for picture counters. Beans, buttons or cereal also work. | 1 copy |
| number-path | number-path.pdf | A number PATH (each number in its own box, not a number line): 1-20 in two strips and 1-50 in five strips. Every group of 5 is shaded so 5s and 10s stand out. Gray glue tabs join the strips into one straight path. | Cardstock. Cut out the strips and glue each tab under the end of the strip before it. Laminate optional. | 1 copy |
| race-board | race-board.pdf | Number race board games in a straight line of equal squares: 1-10 (one strip, Start to End) and 1-20 (two strips to glue into one long line), two 1-2 spinners, 6 picture playing pieces, and a how-to-play page for the adult (children say the numbers on the squares as they move) [Siegler & Ramani 2008]. | Cardstock. Glue the 1-20 strips. Spinner: a paper clip held by a pencil tip on the center dot. | 1 copy |
| shape-cards | shape-cards.pdf | 36 shape cards: circle, square, triangle, rectangle, hexagon, oval and rhombus in different sizes, turns and proportions (skinny, wide and tilted triangles; a turned square), plus 8 "not" cards (open shapes, a curved side, round corners, oval vs circle, rectangle vs square, pentagon, trapezoid) for "is it or isn't it?" sorting. | Cardstock, cut apart. | 1 set |
| solid-shape-nets | solid-shape-nets.pdf | Fold-and-glue nets: cube, rectangular prism (box), cylinder, cone. | Cardstock. Adult cuts; child can help fold and press glued tabs. Glue stick or tape. | 1 of each (more for a "shape store") |
| pattern-tiles | pattern-tiles.pdf | Colored shape tiles: circle, square, triangle, star and heart, each in red, blue, yellow, green, orange and purple (7 of each color-shape, 210 tiles, 5 pages). For AB, AAB and ABC patterns by color or shape. | Cardstock, cut on the grid. Print only the shapes you need. | 1 set |
| position-cards | position-cards.pdf | 8 scene cards of a bear and boxes: on, under (a table), next to, behind, in front of, between, inside, above. The position word is under each picture. | Cardstock, cut apart. Also act them out with a real stuffed animal and box. | 1 set |
| part-whole-mat | part-whole-mat.pdf | Part-whole (number bond) mat with a "whole" circle on top and two "part" circles: one with a light 5 for partners of 5, one blank. | Cardstock; laminate optional. | 1 copy |
| measuring-strips | measuring-strips.pdf | Paper-clip strips (each box is one standard small paper clip, about 1 1/3 in), cube strips (2 cm snap cubes and 1-inch cubes), and loose units to cut apart and line up end to end. | Print at 100% size. Cardstock, cut out. | 1 copy |
| graph-mat | graph-mat.pdf | Picture graph mat with 3 columns and 8 rows, numbered on the side, with a picture slot at the bottom of each column: one blank, one ready-made for apple / banana / grapes. Use with picture counters. | Cardstock; laminate optional. | 1 copy |
| sort-mats | sort-mats.pdf | Sorting mats: 2 big circles and 3 circles (landscape), each with a label line. | Paper or cardstock; laminate optional. | 1 copy |
| story-cards | story-cards.pdf | 9 retelling cards for any read-aloud: Beginning, Middle, End (green, yellow, red, with 1-2-3 dots), Who?, Where?, What happened?, Character, Setting, My favorite part. | Cardstock, cut apart. | 1 set |

## Notes for lesson authors

- Use the ids exactly as in the first column.
- Picture-card sets for each letter: a (apple, ant, alligator, ax), b (ball, bat, bear, bed, bee, bus), c (cat, cake, cap, car, cow, cup), d (dog, duck, deer, door, dice, donut), e (egg, elephant, elf, envelope), f (fish, fox, fan, fire, foot, fork), g (goat, gift, goose, gorilla, ghost, guitar), h (hat, hen, horse, house, hippo, hand), i (iguana, insect, igloo), j (jar, jeans, jellyfish, jet, juice), k (key, kite, king, kangaroo, koala, kid), l (lion, leaf, lemon, ladder, log, lock), m (moon, mouse, monkey, mitten, map, milk), n (nest, net, nose, nut, nine, noodles), o (octopus, otter, ox, olive), p (pig, pan, pie, pizza, penguin, pumpkin), q (queen, question, quiet), r (rabbit, ring, robot, rocket, rose, rainbow), s (sun, sock, seal, soap, saw, seed), t (tiger, tent, tooth, turtle, tomato, turkey), u (umbrella, up), v (van, vase, vest, violin, volcano), w (web, wolf, watch, window, worm, watermelon), x ending sound (fox, box, ax, ox), y (yarn, yo-yo, yawn, yellow), z (zebra, zero, zip).
- Letter-card and alphabet-chart key words: apple, ball, cat, dog, egg, fish, goat, hat, iguana, jar, kite, lion, moon, nest, octopus, pig, queen, rabbit, sun, tiger, umbrella, van, web, fox (for x), yarn, zebra.
- The "insect" picture is a ladybug, the "igloo" picture is a small hut, and the "hat" picture is a top hat; say the label word when you show them.
