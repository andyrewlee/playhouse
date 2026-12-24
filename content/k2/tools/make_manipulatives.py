#!/usr/bin/env python3
"""Make every K2 printable manipulative as a US Letter PDF.

Run:  python3 -I k2/tools/make_manipulatives.py          (writes all PDFs)
      python3 -I k2/tools/make_manipulatives.py letter-cards ten-frame   (only some)

Output: k2/manipulatives/<id>.pdf. Needs reportlab and Pillow. Fonts: Andika
(k2/tools/fonts, SIL Open Font License, see OFL.txt). Pictures come only from
k2/assets/picture-library.json (Noto Color Emoji, rendered with Pillow).
"""

import math
import os
import random
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from reportlab.lib.colors import HexColor, white  # noqa: E402
from reportlab.lib.units import inch as I  # noqa: E402

import k2draw as K  # noqa: E402
from k2draw import (Doc, PORTRAIT, LANDSCAPE, CUT_NOTE, INK, SOFT, NAVY, RED,  # noqa: E402
                    BLUE, YELLOW, GREEN, ORANGE, PURPLE, LIGHTBLUE, LIGHTGRAY,
                    LINEBLUE, VOWELS)

OUT = os.path.join(K.K2, "manipulatives")

BROWN = HexColor("#B07A45")
BROWN_TOP = HexColor("#D4A574")
BROWN_SIDE = HexColor("#8E5E30")
TINTS = {
    "red": (HexColor("#D93A3A"), HexColor("#9E1F1F")),
    "blue": (HexColor("#2F7DE1"), HexColor("#1B4F96")),
    "yellow": (HexColor("#F5CB2E"), HexColor("#B38D00")),
    "green": (HexColor("#3BA651"), HexColor("#22702F")),
    "orange": (HexColor("#F2892B"), HexColor("#B45A0E")),
    "purple": (HexColor("#8E52C2"), HexColor("#5B2C85")),
}
SOFT_FILLS = [HexColor(h) for h in ("#FDE2E2", "#E3EEFA", "#FFF4C9", "#E2F4E5",
                                    "#FFE6CF", "#EFE3F8", "#DDF3F5", "#F9E1EF",
                                    "#E9F0D8", "#E6E6F7")]


def letter_color(ch):
    return RED if ch.lower() in VOWELS else NAVY


# =====================================================================
# Literacy
# =====================================================================

LETTER_PIC = {
    "a": "apple", "b": "ball", "c": "cat", "d": "dog", "e": "egg", "f": "fish",
    "g": "goat", "h": "hat", "i": "iguana", "j": "jar", "k": "kite", "l": "lion",
    "m": "moon", "n": "nest", "o": "octopus", "p": "pig", "q": "queen",
    "r": "rabbit", "s": "sun", "t": "tiger", "u": "umbrella", "v": "van",
    "w": "web", "x": "fox", "y": "yarn", "z": "zebra",
}

# Beginning-sound picture sets. Every word starts with the letter's most common
# sound (short vowel for a e i o u, hard c and g); blends and digraphs avoided.
# x is the exception: x usually ENDS words, so the x set is an ending-sound set.
PICTURE_SETS = [
    ("a", ["apple", "ant", "alligator", "ax"]),
    ("b", ["ball", "bat", "bear", "bed", "bee", "bus"]),
    ("c", ["cat", "cake", "cap", "car", "cow", "cup"]),
    ("d", ["dog", "duck", "deer", "door", "dice", "donut"]),
    ("e", ["egg", "elephant", "elf", "envelope"]),
    ("f", ["fish", "fox", "fan", "fire", "foot", "fork"]),
    ("g", ["goat", "gift", "goose", "gorilla", "ghost", "guitar"]),
    ("h", ["hat", "hen", "horse", "house", "hippo", "hand"]),
    ("i", ["iguana", "insect", "igloo"]),
    ("j", ["jar", "jeans", "jellyfish", "jet", "juice"]),
    ("k", ["key", "kite", "king", "kangaroo", "koala", "kid"]),
    ("l", ["lion", "leaf", "lemon", "ladder", "log", "lock"]),
    ("m", ["moon", "mouse", "monkey", "mitten", "map", "milk"]),
    ("n", ["nest", "net", "nose", "nut", "nine", "noodles"]),
    ("o", ["octopus", "otter", "ox", "olive"]),
    ("p", ["pig", "pan", "pie", "pizza", "penguin", "pumpkin"]),
    ("q", ["queen", "question", "quiet"]),
    ("r", ["rabbit", "ring", "robot", "rocket", "rose", "rainbow"]),
    ("s", ["sun", "sock", "seal", "soap", "saw", "seed"]),
    ("t", ["tiger", "tent", "tooth", "turtle", "tomato", "turkey"]),
    ("u", ["umbrella", "up"]),
    ("v", ["van", "vase", "vest", "violin", "volcano"]),
    ("w", ["web", "wolf", "watch", "window", "worm", "watermelon"]),
    ("x", ["fox", "box", "ax", "ox"]),
    ("y", ["yarn", "yo-yo", "yawn", "yellow"]),
    ("z", ["zebra", "zero", "zip"]),
]

RHYME_PAIRS = [
    ("cat", "hat"), ("goat", "boat"), ("moon", "spoon"), ("bee", "tree"),
    ("fox", "box"), ("bear", "pear"), ("mouse", "house"), ("cake", "snake"),
    ("king", "ring"), ("frog", "log"), ("star", "car"), ("sock", "clock"),
    ("can", "fan"), ("pan", "van"), ("hen", "pen"), ("net", "jet"),
    ("cap", "map"), ("nose", "rose"), ("dish", "fish"), ("bat", "rat"),
    ("shell", "bell"), ("ice", "dice"), ("snail", "whale"), ("cheese", "peas"),
]

SYLLABLES = [
    (1, ["cat", "dog", "sun", "fish", "ball", "cake", "moon", "bee", "hat",
         "sock", "bus", "duck"]),
    (2, ["apple", "rabbit", "monkey", "pencil", "rocket", "turtle", "zebra",
         "pizza", "tiger", "lemon", "cookie", "carrot"]),
    (3, ["elephant", "banana", "butterfly", "dinosaur", "kangaroo", "octopus",
         "tomato", "potato", "ladybug", "pineapple", "broccoli", "umbrella"]),
    (4, ["watermelon", "caterpillar", "alligator", "helicopter"]),
]


def picture_card(c, x, y, w, h, key, label, size=18, corner=None, pic_frac=0.62):
    pic_h = h * pic_frac
    K.draw_pic(c, key, x + w / 2, y + h - 0.12 * I - pic_h / 2 - 0.05 * I,
               w - 0.5 * I, pic_h - 0.1 * I)
    if label:
        K.text_center(c, label, x + w / 2, y + 0.28 * I, size, color=INK,
                      maxw=w - 0.25 * I)
    if corner:
        K.text_left(c, corner, x + 0.1 * I, y + h - 0.22 * I, 8, color=SOFT)


def make_letter_cards():
    doc = Doc(OUT, "letter-cards", "Letter cards")
    cw, ch = 3.5 * I, 4.5 * I
    x0, y0 = 0.75 * I, 0.75 * I
    letters = "abcdefghijklmnopqrstuvwxyz"
    up_size = 262
    low_size = 170
    for p in range(13):
        c = doc.page(note=CUT_NOTE + " Each letter has an uppercase card and a lowercase card with a picture.")
        for row in range(2):
            ltr = letters[p * 2 + row]
            y = y0 + (1 - row) * ch
            col = letter_color(ltr)
            # uppercase card
            U = ltr.upper()
            s = K.fit_size(U, up_size, cw - 0.55 * I)
            K.draw_ink_centered(c, U, x0 + cw / 2, y + ch * 0.5, s, color=col)
            # lowercase card: shared baseline for every letter
            xl = x0 + cw
            band_center = y + 3.0 * I
            base = band_center - (0.782 + (-0.24)) / 2 * low_size
            ix0, _, ix1, _ = K.ink_box(ltr, low_size)
            c.setFillColor(col)
            c.setFont("Andika", low_size)
            c.drawString(xl + cw / 2 - (ix0 + ix1) / 2, base, ltr)
            key = LETTER_PIC[ltr]
            K.draw_pic(c, key, xl + cw / 2, y + 1.0 * I, 1.0 * I, 0.85 * I)
            K.text_center(c, key, xl + cw / 2, y + 0.3 * I, 16)
            if ltr == "x":
                K.text_center(c, "x usually comes at the END: fox, box", xl + cw / 2,
                              y + 0.12 * I, 7.5, color=SOFT)
        K.cut_grid(c, x0, y0, 2, 2, cw, ch)
    return doc.save()


def make_letter_tiles():
    doc = Doc(OUT, "letter-tiles", "Letter tiles")
    base = list("abcdefghijklmnopqrstuvwxyz") + list("aeiou") + list("mstpncd") + list("aeio")
    sheet3 = list("aeiou") * 3 + list("mstpncd") * 3 + list("rfbghl")
    sheets = [base, base, sheet3]
    t = 1.25 * I
    cols, rows = 6, 7
    x0 = (8.5 * I - cols * t) / 2
    y0 = 1.0 * I
    size = 58
    for n, tiles in enumerate(sheets):
        assert len(tiles) == cols * rows, len(tiles)
        c = doc.page(heading="Letter tiles (sheet %d of 3)" % (n + 1),
                     note=CUT_NOTE + " Vowels (a e i o u) have red frames. Store in a zip bag.")
        for k, x, y in K.grid_cells(x0, y0, cols, rows, t, t):
            ltr = tiles[k]
            vowel = ltr in VOWELS
            frame = RED if vowel else BLUE
            K.solid(c, frame, 2.4)
            c.setFillColor(white)
            c.roundRect(x + 0.09 * I, y + 0.09 * I, t - 0.18 * I, t - 0.18 * I,
                        0.12 * I, stroke=1, fill=0)
            basey = y + t / 2 - (0.782 - 0.24) / 2 * size
            ix0, _, ix1, _ = K.ink_box(ltr, size)
            c.setFillColor(RED if vowel else INK)
            c.setFont("Andika", size)
            c.drawString(x + t / 2 - (ix0 + ix1) / 2, basey, ltr)
        K.cut_grid(c, x0, y0, cols, rows, t, t)
    return doc.save()


def make_picture_cards():
    doc = Doc(OUT, "picture-cards", "Beginning-sound picture cards")
    cw, ch = 2.5 * I, 2.3 * I
    cols, rows = 3, 4
    x0, y0 = 0.5 * I, 0.65 * I
    cards = []
    for ltr, keys in PICTURE_SETS:
        for k in keys:
            tag = "x (ends with)" if ltr == "x" else ltr
            cards.append((ltr, k, tag))
    per = cols * rows
    pages = [cards[i:i + per] for i in range(0, len(cards), per)]
    for pg in pages:
        ls = []
        for ltr, _, _ in pg:
            if ltr not in ls:
                ls.append(ltr)
        note = "Sets on this page: %s. The small letter in the corner tells you the set. " % ", ".join(ls)
        c = doc.page(note=note + "Cut on the gray dashed lines.")
        for (ltr, key, tag), (_, x, y) in zip(pg, K.grid_cells(x0, y0, cols, rows, cw, ch)):
            picture_card(c, x, y, cw, ch, key, key, corner=tag)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


def make_rhyme_cards():
    doc = Doc(OUT, "rhyme-cards", "Rhyme cards")
    cw, ch = 1.875 * I, 2.3 * I
    cols, rows = 4, 4
    x0, y0 = 0.5 * I, 0.7 * I
    per_page = 8
    for p in range(0, len(RHYME_PAIRS), per_page):
        pairs = RHYME_PAIRS[p:p + per_page]
        c = doc.page(note="Rhyming pairs sit side by side; the small number matches partners. Cut apart, then mix.")
        cells = list(K.grid_cells(x0, y0, cols, rows, cw, ch))
        for i, (a, b) in enumerate(pairs):
            num = str(p + i + 1)
            for j, key in enumerate((a, b)):
                _, x, y = cells[i * 2 + j]
                picture_card(c, x, y, cw, ch, key, key, size=16, corner=num)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


def dots_row(c, n, cx, cy, d=0.28 * I, gap=0.14 * I, color=NAVY):
    total = n * d + (n - 1) * gap
    x = cx - total / 2 + d / 2
    c.setFillColor(color)
    for _ in range(n):
        c.circle(x, cy, d / 2, stroke=0, fill=1)
        x += d + gap


def make_syllable_cards():
    doc = Doc(OUT, "syllable-cards", "Syllable cards")
    cw, ch = 2.5 * I, 2.3 * I
    cols, rows = 3, 4
    x0, y0 = 0.5 * I, 0.65 * I
    names = {1: "1 clap", 2: "2 claps", 3: "3 claps", 4: "4 claps (bonus, for a challenge)"}
    for n, words in SYLLABLES:
        c = doc.page(heading="Syllable cards: %s" % names[n],
                     note="Clap each word. Cut apart and mix all the pages together to sort. Key on the last page.")
        for key, (_, x, y) in zip(words, K.grid_cells(x0, y0, cols, rows, cw, ch)):
            picture_card(c, x, y, cw, ch, key, key)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    # optional self-check backs (mirrored for two-sided printing)
    for n, words in SYLLABLES:
        c = doc.page(heading="Card backs: %s (optional)" % names[n].split(" (")[0],
                     note="Optional: print this on the back of the matching card page (flip on long edge) so each card shows its dots.")
        for k, key in enumerate(words):
            r, col = divmod(k, cols)
            mcol = cols - 1 - col
            x = x0 + mcol * cw
            y = y0 + (rows - 1 - r) * ch
            dots_row(c, n, x + cw / 2, y + ch / 2 + 0.1 * I, d=0.36 * I, gap=0.16 * I)
            K.text_center(c, key, x + cw / 2, y + 0.35 * I, 11, color=SOFT)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    # key
    c = doc.page(heading="Syllable cards: answer key",
                 note="One dot for each clap (syllable). Say the word slowly and clap with your child.")
    colx = [0.5 * I, 2.45 * I, 4.4 * I, 6.35 * I]
    for i, (n, words) in enumerate(SYLLABLES):
        x = colx[i]
        y = 9.75 * I
        K.text_left(c, names[n].split(" (")[0], x, y, 14, bold=True, color=NAVY)
        y -= 0.45 * I
        for w in words:
            K.text_left(c, w, x, y, 12)
            c.setFillColor(NAVY)
            for d in range(n):
                c.circle(x + 1.15 * I + d * 0.17 * I, y + 4, 4.5, stroke=0, fill=1)
            y -= 0.38 * I
    return doc.save()


def make_sound_boxes():
    doc = Doc(OUT, "sound-boxes", "Sound boxes")
    for n in (3, 2):
        c = doc.page(size=LANDSCAPE, heading="Sound boxes: %d boxes" % n,
                     note="Say the word slowly. Push one token into a box for each sound, left to right, starting at the green dot.")
        pw = 11 * I
        box = 2.5 * I
        gx = (pw - n * box) / 2
        gy = 1.7 * I
        # picture slot
        K.solid(c, SOFT, 1)
        c.setDash(2, 3)
        c.roundRect(pw / 2 - 1.15 * I, 4.75 * I, 2.3 * I, 2.3 * I, 0.15 * I, stroke=1, fill=0)
        c.setDash()
        K.text_center(c, "picture card here", pw / 2, 5.85 * I, 12, color=SOFT)
        # boxes
        K.solid(c, NAVY, 3)
        for i in range(n):
            c.rect(gx + i * box, gy, box, box, stroke=1, fill=0)
        # arrow with start dot
        ay = gy - 0.5 * I
        c.setFillColor(GREEN)
        c.circle(gx + 0.3 * I, ay, 0.16 * I, stroke=0, fill=1)
        K.solid(c, GREEN, 3)
        c.line(gx + 0.5 * I, ay, gx + n * box - 0.4 * I, ay)
        p = c.beginPath()
        ex = gx + n * box - 0.15 * I
        p.moveTo(ex, ay)
        p.lineTo(ex - 0.3 * I, ay + 0.17 * I)
        p.lineTo(ex - 0.3 * I, ay - 0.17 * I)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
        K.text_left(c, "start", gx + 0.05 * I, ay - 0.45 * I, 12, color=GREEN)
    # tokens
    c = doc.page(heading="Sound box tokens",
                 note=CUT_NOTE + " Pennies, buttons or cereal work as tokens too.")
    t = 1.5 * I
    cols, rows = 5, 6
    x0, y0 = (8.5 * I - cols * t) / 2, 0.9 * I
    for k, x, y in K.grid_cells(x0, y0, cols, rows, t, t):
        fill, edge = TINTS["blue"] if k < 20 else TINTS["green"]
        c.setFillColor(fill)
        K.solid(c, edge, 1.5)
        c.circle(x + t / 2, y + t / 2, 0.6 * I, stroke=1, fill=1)
    K.cut_grid(c, x0, y0, cols, rows, t, t)
    return doc.save()


def primary_lines(c, x1, x2, base, band, descender=True, mid=True):
    """Primary-ruled writing row: top line, dashed midline, baseline."""
    K.solid(c, LINEBLUE, 1.0)
    c.line(x1, base + band, x2, base + band)
    if mid:
        c.setDash(5, 4)
        c.setLineWidth(0.8)
        c.line(x1, base + band / 2, x2, base + band / 2)
        c.setDash()
    K.solid(c, NAVY, 1.5)
    c.line(x1, base, x2, base)
    if descender:
        c.setStrokeColor(HexColor("#C9D6EA"))
        c.setLineWidth(0.6)
        c.setDash(1, 3)
        c.line(x1, base - band / 2, x2, base - band / 2)
        c.setDash()


def make_name_card():
    doc = Doc(OUT, "name-card", "Name card")
    # large strips
    for heading, n, sh, band in (("Name strips (large)", 4, 2.2 * I, 1.1 * I),
                                 ("Name strips (smaller)", 6, 1.5 * I, 0.75 * I)):
        c = doc.page(heading=heading,
                     note="Adult: write your child's name with a capital first letter, then lowercase. Begin the first letter at the green dot.")
        x0, w = 0.5 * I, 7.5 * I
        top = 9.95 * I
        gap = (top - 0.7 * I - n * sh) / (n - 1)
        for i in range(n):
            y = top - sh - i * (sh + gap)
            K.cut_rect(c, x0, y, w, sh)
            base = y + sh * 0.3
            primary_lines(c, x0 + 0.25 * I, x0 + w - 0.2 * I, base, band)
            # start dot area at the top line, left
            c.setFillColor(GREEN)
            c.circle(x0 + 0.42 * I, base + band, 0.085 * I if band < I else 0.11 * I, stroke=0, fill=1)
    # name puzzle
    c = doc.page(heading="Name puzzle",
                 note="Adult: write one letter of the name in each box (start at the left). Cut the boxes apart; your child puts the name back in order.")
    box = 0.9 * I
    x0 = (8.5 * I - 8 * box) / 2
    for i in range(5):
        y = 9.0 * I - i * 1.85 * I
        K.solid(c, LIGHTGRAY, 0)
        c.setFillColor(HexColor("#F7FAF7"))
        c.rect(x0, y, box, box, stroke=0, fill=1)
        c.setFillColor(GREEN)
        c.circle(x0 + 0.13 * I, y + box - 0.13 * I, 0.06 * I, stroke=0, fill=1)
        K.cut_grid(c, x0, y, 8, 1, box, box)
        K.text_left(c, "first letter here (green dot)", x0, y - 0.22 * I, 8, color=SOFT)
    return doc.save()


def make_alphabet_chart():
    doc = Doc(OUT, "alphabet-chart", "Alphabet chart")
    c = doc.page(note="Point and say: \"A, apple, /a/.\" Vowels are red. Hang it at your child's eye level.")
    cols, rows = 4, 7
    cw, ch = 1.85 * I, 1.32 * I
    x0 = (8.5 * I - cols * cw) / 2
    y0 = 0.7 * I
    letters = "abcdefghijklmnopqrstuvwxyz"
    cells = []
    for r in range(6):
        for col in range(cols):
            cells.append((x0 + col * cw, y0 + (rows - 1 - r) * ch))
    for col in (1, 2):
        cells.append((x0 + col * cw, y0))
    size = min(K.fit_size(l.upper() + l, 40, cw - 1.12 * I, bold=True) for l in letters)
    for ltr, (x, y) in zip(letters, cells):
        c.setFillColor(SOFT_FILLS[letters.index(ltr) % len(SOFT_FILLS)])
        K.solid(c, HexColor("#BBBBBB"), 0.8)
        c.roundRect(x + 0.04 * I, y + 0.04 * I, cw - 0.08 * I, ch - 0.08 * I, 0.1 * I, stroke=1, fill=1)
        txt = ltr.upper() + ltr
        base = y + ch * 0.52 - (0.782 - 0.24) / 2 * size
        c.setFillColor(letter_color(ltr))
        c.setFont("Andika-Bold", size)
        c.drawString(x + 0.12 * I, base, txt)
        key = LETTER_PIC[ltr]
        K.draw_pic(c, key, x + cw - 0.47 * I, y + ch * 0.58, 0.62 * I, 0.68 * I)
        K.text_center(c, key, x + cw - 0.47 * I, y + 0.12 * I, 9, color=INK)
    return doc.save()


def make_handwriting_paper():
    doc = Doc(OUT, "handwriting-paper", "Handwriting paper")
    x1, x2 = 0.6 * I, 7.9 * I
    for nrows, band, pitch in ((3, 1.6 * I, 3.0 * I), (4, 1.2 * I, 2.25 * I)):
        c = doc.page(heading="Handwriting paper: %d rows" % nrows,
                     note="Tall letters touch the top line; small letters touch the dashed middle line; tails (g, p, y) go below.")
        top = 9.95 * I
        for i in range(nrows):
            base = top - band - i * pitch
            primary_lines(c, x1, x2, base, band)
    c = doc.page(heading="Draw and write",
                 note="Draw a picture in the box. Write (or dictate) a word or two on the lines.")
    K.solid(c, NAVY, 1.5)
    c.roundRect(x1, 5.0 * I, x2 - x1, 4.9 * I, 0.15 * I, stroke=1, fill=0)
    for i in range(2):
        primary_lines(c, x1, x2, 3.55 * I - i * 2.25 * I, 1.2 * I)
    return doc.save()


def make_story_cards():
    doc = Doc(OUT, "story-cards", "Story cards")
    cw, ch = 2.5 * I, 3.0 * I
    cols, rows = 3, 3
    x0, y0 = 0.5 * I, 0.9 * I
    c = doc.page(note=CUT_NOTE + " Use after any read-aloud to retell: beginning, middle, end.")
    cells = list(K.grid_cells(x0, y0, cols, rows, cw, ch))
    seq = [("Beginning", 0, TINTS["green"]), ("Middle", 1, TINTS["yellow"]), ("End", 2, TINTS["red"])]
    for (word, k, (fill, edge)), (_, x, y) in zip(seq, cells[:3]):
        K.solid(c, edge, 3)
        c.roundRect(x + 0.12 * I, y + 0.12 * I, cw - 0.24 * I, ch - 0.24 * I, 0.15 * I, stroke=1, fill=0)
        cy = y + ch * 0.6
        K.solid(c, SOFT, 2)
        c.line(x + 0.55 * I, cy, x + cw - 0.55 * I, cy)
        for d in range(3):
            dx = x + 0.55 * I + d * (cw - 1.1 * I) / 2
            if d == k:
                c.setFillColor(fill)
                K.solid(c, edge, 1.5)
                c.circle(dx, cy, 0.3 * I, stroke=1, fill=1)
                K.draw_ink_centered(c, str(d + 1), dx, cy, 22, bold=True, color=white)
            else:
                c.setFillColor(white)
                K.solid(c, SOFT, 1.5)
                c.circle(dx, cy, 0.14 * I, stroke=1, fill=1)
        K.text_center(c, word, x + cw / 2, y + 0.55 * I, 24, bold=True, color=edge)
    qs = [("Who?", ["kid", "bear"]), ("Where?", ["house", "tree"]), ("What happened?", ["question"]),
          ("Character", ["girl"]), ("Setting", ["tree", "sun"]), ("My favorite part", ["heart"])]
    for (word, keys), (_, x, y) in zip(qs, cells[3:]):
        K.solid(c, NAVY, 2)
        c.roundRect(x + 0.12 * I, y + 0.12 * I, cw - 0.24 * I, ch - 0.24 * I, 0.15 * I, stroke=1, fill=0)
        n = len(keys)
        pw = (cw - 0.6 * I) / n
        for i, key in enumerate(keys):
            K.draw_pic(c, key, x + 0.3 * I + pw * (i + 0.5), y + ch * 0.6, min(pw - 0.1 * I, 1.3 * I), 1.3 * I)
        K.text_center(c, word, x + cw / 2, y + 0.5 * I, 20, bold=True, color=NAVY, maxw=cw - 0.4 * I)
    K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


# =====================================================================
# Math
# =====================================================================

def make_numeral_cards():
    doc = Doc(OUT, "numeral-cards", "Numeral cards 0-20")
    cw, ch = 2.5 * I, 3.0 * I
    cols, rows = 3, 3
    x0, y0 = 0.5 * I, 0.9 * I
    one = 180
    two = min(K.fit_size(str(n), 180, cw - 0.75 * I) for n in range(10, 21))
    nums = list(range(21))
    for p in range(0, 21, 9):
        c = doc.page(note=CUT_NOTE + " The line under 6 and 9 shows which way is up.")
        for n, (_, x, y) in zip(nums[p:p + 9], K.grid_cells(x0, y0, cols, rows, cw, ch)):
            t = str(n)
            s = one if n < 10 else two
            cx, cy = x + cw / 2, y + ch / 2 + 0.1 * I
            K.draw_ink_centered(c, t, cx, cy, s, bold=True, color=NAVY)
            if n in (6, 9):
                ix0, yb, ix1, yt = K.ink_box(t, s, True)
                K.solid(c, NAVY, 5)
                ly = cy - (yt - yb) / 2 - 0.18 * I
                c.line(cx - (ix1 - ix0) / 2, ly, cx + (ix1 - ix0) / 2, ly)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


PIPS = {
    0: [], 1: [(0, 0)], 2: [(-1, 1), (1, -1)], 3: [(-1, 1), (0, 0), (1, -1)],
    4: [(-1, 1), (1, 1), (-1, -1), (1, -1)],
    5: [(-1, 1), (1, 1), (0, 0), (-1, -1), (1, -1)],
    6: [(-1, 1), (1, 1), (-1, 0), (1, 0), (-1, -1), (1, -1)],
}


def dice_face(c, cx, cy, size, n, pip=None):
    K.solid(c, HexColor("#555555"), 1.5)
    c.setFillColor(white)
    c.roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.14, stroke=1, fill=1)
    pip = pip or size * 0.18
    off = size * 0.29
    c.setFillColor(NAVY)
    for dx, dy in PIPS[n]:
        c.circle(cx + dx * off, cy + dy * off, pip / 2, stroke=0, fill=1)


def ten_frame_drawing(c, x, y, cell, n, rows=2, cols=5, dot_color=NAVY):
    K.solid(c, INK, 1.6)
    for r in range(rows):
        for col in range(cols):
            c.rect(x + col * cell, y + (rows - 1 - r) * cell, cell, cell, stroke=1, fill=0)
    c.setFillColor(dot_color)
    for k in range(n):
        r, col = divmod(k, cols)
        c.circle(x + col * cell + cell / 2, y + (rows - 1 - r) * cell + cell / 2, cell * 0.33,
                 stroke=0, fill=1)


def random_dots(n, seed):
    rng = random.Random(seed)
    for _ in range(5000):
        pts = []
        tries = 0
        while len(pts) < n and tries < 2000:
            tries += 1
            p = (rng.uniform(-0.8, 0.8), rng.uniform(-0.8, 0.8))
            if all(math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5 for q in pts):
                pts.append(p)
        if len(pts) == n:
            return pts
    raise RuntimeError("could not place dots")


def make_dot_cards():
    doc = Doc(OUT, "dot-cards", "Dot cards 0-10")
    cw, ch = 2.5 * I, 3.0 * I
    cols, rows = 3, 3
    x0, y0 = 0.5 * I, 0.9 * I
    sets = []
    # dice layout 0-10 (7-10 as two dice: 5 and 2, 5 and 3, 5 and 4, 5 and 5)
    sets.append(("Dot cards: dice layout 0-10", [("dice", n) for n in range(11)]))
    sets.append(("Dot cards: ten-frame layout 0-10", [("tf", n) for n in range(11)]))
    sets.append(("Dot cards: scattered layout 1-6", [("rand", n) for n in range(1, 7)]))
    for heading, cards in sets:
        for p in range(0, len(cards), 9):
            chunk = cards[p:p + 9]
            c = doc.page(heading=heading,
                         note="Flash a card for 2 seconds: \"How many?\" No counting needed for small amounts. " + CUT_NOTE)
            for (kind, n), (_, x, y) in zip(chunk, K.grid_cells(x0, y0, cols, rows, cw, ch)):
                cx, cy = x + cw / 2, y + ch / 2
                if kind == "dice":
                    if n <= 6:
                        dice_face(c, cx, cy, 2.0 * I, n, pip=0.34 * I)
                    else:
                        dice_face(c, cx, cy + 0.7 * I, 1.3 * I, 5, pip=0.24 * I)
                        dice_face(c, cx, cy - 0.7 * I, 1.3 * I, n - 5, pip=0.24 * I)
                elif kind == "tf":
                    cell = 0.42 * I
                    ten_frame_drawing(c, cx - 2.5 * cell, cy - cell, cell, n)
                else:
                    c.setFillColor(NAVY)
                    for px, py in random_dots(n, 100 + n):
                        c.circle(cx + px * 1.0 * I, cy + py * 1.15 * I, 0.17 * I, stroke=0, fill=1)
            K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


def frame_mat(c, x, y, cell, rows, cols=5):
    K.solid(c, INK, 3)
    c.rect(x, y, cols * cell, rows * cell, stroke=1, fill=0)
    K.solid(c, INK, 1.6)
    for col in range(1, cols):
        c.line(x + col * cell, y, x + col * cell, y + rows * cell)
    for r in range(1, rows):
        c.line(x, y + r * cell, x + cols * cell, y + r * cell)


def make_frames(doc_id, title, rows):
    doc = Doc(OUT, doc_id, title)
    note = "Fill from the top left, left to right, one counter in each box."
    c = doc.page(heading=title + " (2 per page)", note=note + " Cut on the dashed line to make two mats.")
    cell = 1.4 * I
    w = 5 * cell
    x = (8.5 * I - w) / 2
    for i in range(2):
        area_y = 0.7 * I + (1 - i) * 4.75 * I
        fy = area_y + (4.75 * I - rows * cell) / 2
        frame_mat(c, x, fy, cell, rows)
    K.cut_style(c)
    c.line(0.5 * I, 5.45 * I, 8.0 * I, 5.45 * I)
    c.setDash()
    c = doc.page(size=LANDSCAPE, heading=title + " (large)", note=note)
    cell = 1.85 * I
    w = 5 * cell
    frame_mat(c, (11 * I - w) / 2, (8.5 * I - rows * cell) / 2 - 0.2 * I, cell, rows)
    return doc.save()


def make_counters():
    doc = Doc(OUT, "counters", "Counters")
    cell = 1.0 * I
    cols, rows = 7, 9
    x0 = (8.5 * I - cols * cell) / 2   # centered, so the red and yellow pages line up back to back
    y0 = 0.7 * I
    for name in ("red", "yellow"):
        fill, edge = TINTS[name]
        c = doc.page(heading="Two-color counters: %s side" % name,
                     note="Glue the red page and the yellow page back to back (edges lined up), let dry, then cut on the dashed lines.")
        for _, x, y in K.grid_cells(x0, y0, cols, rows, cell, cell):
            c.setFillColor(fill)
            K.solid(c, edge, 1.4)
            c.circle(x + cell / 2, y + cell / 2, 0.42 * I, stroke=1, fill=1)
        K.cut_grid(c, x0, y0, cols, rows, cell, cell)
    types = ["apple", "strawberry", "fish", "ladybug", "star", "car", "ball", "flower", "bear"]
    c = doc.page(heading="Picture counters", note="Cut apart. Use for counting, sorting and picture graphs.")
    for k, x, y in K.grid_cells(x0, y0, cols, rows, cell, cell):
        key = types[k // cols]
        c.setFillColor(SOFT_FILLS[(k // cols) % len(SOFT_FILLS)])
        K.solid(c, HexColor("#BBBBBB"), 1)
        c.circle(x + cell / 2, y + cell / 2, 0.42 * I, stroke=1, fill=1)
        K.draw_pic(c, key, x + cell / 2, y + cell / 2, 0.6 * I, 0.6 * I)
    K.cut_grid(c, x0, y0, cols, rows, cell, cell)
    return doc.save()


def path_strip(c, x, y, start, box, tab=True, fills=(LIGHTBLUE, white)):
    """One strip of 10 numbered boxes. A gray glue tab on the left (if tab)."""
    tw = 0.45 * I
    if tab:
        c.setFillColor(LIGHTGRAY)
        c.rect(x - tw, y, tw, box, stroke=0, fill=1)
        c.saveState()
        c.translate(x - tw / 2, y + box / 2)
        c.rotate(90)
        K.text_center(c, "glue", 0, -3, 9, color=SOFT)
        c.restoreState()
    for i in range(10):
        n = start + i
        c.setFillColor(fills[((n - 1) // 5) % 2])
        K.solid(c, INK, 1.4)
        c.rect(x + i * box, y, box, box, stroke=1, fill=1)
        K.draw_ink_centered(c, str(n), x + i * box + box / 2, y + box / 2, 28, bold=True, color=INK)
    left = x - (tw if tab else 0)
    K.cut_rect(c, left - 0.06 * I, y - 0.06 * I, (x + 10 * box) - left + 0.12 * I, box + 0.12 * I)


def make_number_path():
    doc = Doc(OUT, "number-path", "Number path")
    box = 0.9 * I
    x = (11 * I - 10 * box) / 2 + 0.2 * I
    note = "Cut out each strip. Glue each gray tab under the end of the strip before it, so the numbers make one long, straight path."
    layout = [("Number path 1-20", [1, 11]), ("Number path 1-50 (part 1)", [1, 11, 21]),
              ("Number path 1-50 (part 2)", [31, 41])]
    for heading, starts in layout:
        c = doc.page(size=LANDSCAPE, heading=heading, note=note)
        y = 6.2 * I
        for s in starts:
            path_strip(c, x, y, s, box, tab=(s != 1))
            y -= 1.9 * I
    return doc.save()


RACE_COLORS = [HexColor(h) for h in ("#F9C6C6", "#FFE0B3", "#FFF3B0", "#D2F0C8", "#C8E6F5",
                                     "#D9D2F5", "#F7CDE6", "#CDEFEA", "#F3E2C7", "#E2E2E2")]


def race_squares(c, x, y, start, count, sq):
    for i in range(count):
        n = start + i
        c.setFillColor(RACE_COLORS[(n - 1) % 10])
        K.solid(c, INK, 1.4)
        c.rect(x + i * sq, y, sq, sq, stroke=1, fill=1)
        K.draw_ink_centered(c, str(n), x + i * sq + sq / 2, y + sq / 2, 26, bold=True)


def end_cell(c, x, y, w, h, word, color):
    c.setFillColor(color)
    K.solid(c, INK, 1.4)
    c.rect(x, y, w, h, stroke=1, fill=1)
    c.saveState()
    c.translate(x + w / 2, y + h / 2)
    c.rotate(90)
    K.text_center(c, word, 0, -6, 17, bold=True, color=white)
    c.restoreState()


def spinner(c, cx, cy, r):
    for i, (lab, col) in enumerate((("1", HexColor("#CFE3FA")), ("2", HexColor("#FFE1B8")))):
        c.setFillColor(col)
        K.solid(c, INK, 2)
        p = c.beginPath()
        p.moveTo(cx, cy)
        p.arcTo(cx - r, cy - r, cx + r, cy + r, 90 + i * 180, 180)
        p.close()
        c.drawPath(p, stroke=1, fill=1)
        ang = math.radians(180 + i * 180)
        K.draw_ink_centered(c, lab, cx + math.cos(ang) * r * 0.5, cy, r * 0.75, bold=True, color=NAVY)
    c.setFillColor(INK)
    c.circle(cx, cy, 3, stroke=0, fill=1)
    K.cut_style(c)
    c.circle(cx, cy, r + 0.12 * I, stroke=1, fill=0)
    c.setDash()


def make_race_board():
    doc = Doc(OUT, "race-board", "Number race board game")
    sq = 0.85 * I
    ew = 0.75 * I
    # 1-10
    c = doc.page(size=LANDSCAPE, heading="Number race 1-10",
                 note="Straight line, equal squares. Spin 1 or 2, then move and SAY THE NUMBERS on the squares: \"4, 5!\" Rules are on the last page.")
    x = (11 * I - (10 * sq + 2 * ew)) / 2
    y = 4.0 * I
    end_cell(c, x, y, ew, sq, "Start", GREEN)
    race_squares(c, x + ew, y, 1, 10, sq)
    end_cell(c, x + ew + 10 * sq, y, ew, sq, "End", RED)
    K.cut_rect(c, x - 0.08 * I, y - 0.08 * I, 10 * sq + 2 * ew + 0.16 * I, sq + 0.16 * I)
    K.text_center(c, "Print on cardstock. A coin or a small toy works as a playing piece.", 5.5 * I, 2.6 * I, 12, color=SOFT)
    # 1-20 in two strips
    c = doc.page(size=LANDSCAPE, heading="Number race 1-20",
                 note="Cut out both strips. Glue the gray tab under square 10 so the board is one long straight line.")
    xa = 0.5 * I + 0.3 * I
    ya = 5.6 * I
    end_cell(c, xa, ya, ew, sq, "Start", GREEN)
    race_squares(c, xa + ew, ya, 1, 10, sq)
    K.cut_rect(c, xa - 0.08 * I, ya - 0.08 * I, ew + 10 * sq + 0.16 * I, sq + 0.16 * I)
    xb = 0.5 * I + 0.45 * I
    yb = 3.0 * I
    c.setFillColor(LIGHTGRAY)
    c.rect(xb - 0.45 * I, yb, 0.45 * I, sq, stroke=0, fill=1)
    c.saveState()
    c.translate(xb - 0.225 * I, yb + sq / 2)
    c.rotate(90)
    K.text_center(c, "glue", 0, -3, 9, color=SOFT)
    c.restoreState()
    race_squares(c, xb, yb, 11, 10, sq)
    end_cell(c, xb + 10 * sq, yb, ew, sq, "End", RED)
    K.cut_rect(c, xb - 0.45 * I - 0.08 * I, yb - 0.08 * I, 0.45 * I + 10 * sq + ew + 0.16 * I, sq + 0.16 * I)
    # spinners and pieces
    c = doc.page(heading="Spinners and playing pieces",
                 note="Spinner: put a pencil tip through a paper clip on the center dot and flick the clip. " + CUT_NOTE)
    for i, cx in enumerate((2.35 * I, 6.15 * I)):
        spinner(c, cx, 7.3 * I, 1.55 * I)
    pieces = ["bear", "rabbit", "cat", "dog", "frog", "penguin"]
    cell = 1.4 * I
    x0 = (8.5 * I - 3 * cell) / 2
    y0 = 1.6 * I
    for key, (_, x, y) in zip(pieces, K.grid_cells(x0, y0, 3, 2, cell, cell)):
        c.setFillColor(HexColor("#F4F4F4"))
        K.solid(c, HexColor("#BBBBBB"), 1)
        c.circle(x + cell / 2, y + cell / 2, 0.58 * I, stroke=1, fill=1)
        K.draw_pic(c, key, x + cell / 2, y + cell / 2, 0.85 * I, 0.85 * I)
    K.cut_grid(c, x0, y0, 3, 2, cell, cell)
    K.text_center(c, "playing pieces", 4.25 * I, y0 + 2 * cell + 0.15 * I, 11, color=SOFT)
    # how to play
    c = doc.page(heading="Number race: how to play (for the adult)")
    y = 10.0 * I
    x = 0.75 * I
    mw = 7.0 * I
    paras = [
        ("Why this game", True),
        ("Children who play a simple race game on a straight row of numbered squares get better at "
         "knowing which numbers are bigger, where numbers go on a line, and counting on [Siegler & Ramani 2008]. "
         "The straight row of equal squares is the point: each number is one more step farther from Start.", False),
        ("Set up", True),
        ("Each player puts a piece on Start. Keep the spinner close. Start with the 1-10 board. Move to the "
         "1-20 board when your child plays 1-10 easily.", False),
        ("Take turns", True),
        ("1. Spin. The spinner says 1 or 2.", False),
        ("2. Move that many squares, one square at a time.", False),
        ("3. Say the number on each square you land on. If your piece is on 3 and you spin 2, say \"4, 5!\" "
         "(not \"1, 2\"). This is the important part, so the adult does it too.", False),
        ("4. The first player to reach End wins. Games are short, so play again!", False),
        ("If your child gets stuck", True),
        ("Point to each square and say the numbers together: \"Let's hop and say: 4, 5.\" Keep it light. "
         "If a number is missed, you can say, \"Hmm, I think this one is 6. Let's say it together.\"", False),
        ("Talk while you play", True),
        ("\"Who is farther along? Which number is bigger, 7 or 4? How many more squares to End?\"", False),
        ("Keep it short and fun", True),
        ("A few games several days a week beats one long session. Stop while your child still wants more.", False),
    ]
    for text, bold in paras:
        if bold:
            y -= 0.1 * I
            K.text_left(c, text, x, y, 14, bold=True, color=NAVY)
            y -= 0.3 * I
        else:
            y = K.paragraph(c, text, x, y, 12, mw, leading=17) - 4
    return doc.save()


# ---------- shapes ----------

def reg_poly(n, rot=0.0):
    return [(math.cos(math.radians(rot + 90 + i * 360.0 / n)),
             math.sin(math.radians(rot + 90 + i * 360.0 / n))) for i in range(n)]


def transform(pts, rot=0.0, sx=1.0, sy=1.0):
    a = math.radians(rot)
    out = []
    for x, y in pts:
        x, y = x * sx, y * sy
        out.append((x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)))
    return out


def fit_points(pts, cx, cy, size):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    s = size / max(w, h)
    mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2
    return [(cx + (x - mx) * s, cy + (y - my) * s) for x, y in pts]


def draw_poly(c, pts, fill, edge, width=2.0, closed=True):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if closed:
        p.close()
    c.setFillColor(fill)
    K.solid(c, edge, width)
    c.drawPath(p, stroke=1, fill=1 if closed else 0)


def ellipse_pts(rx, ry, rot=0.0, n=72, gap=0.0):
    pts = []
    for i in range(n + 1):
        t = 2 * math.pi * i / n
        if gap and (t < gap / 2 or t > 2 * math.pi - gap / 2):
            continue
        pts.append((rx * math.cos(t), ry * math.sin(t)))
    return transform(pts, rot)


def make_shape_cards():
    doc = Doc(OUT, "shape-cards", "Shape cards")
    cw, ch = 2.5 * I, 2.3 * I
    cols, rows = 3, 4
    x0, y0 = 0.5 * I, 0.65 * I
    cols_cycle = ["red", "blue", "yellow", "green", "orange", "purple"]
    S = 1.55 * I
    tri_eq = reg_poly(3)
    cards = []  # (label, kind, points or special, size factor, is_example)
    # circles
    for f in (1.0, 0.7, 0.45):
        cards.append(("circle", ellipse_pts(1, 1), f, True, True))
    # squares
    sq = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    for rot, f in ((0, 1.0), (0, 0.55), (45, 1.0), (20, 0.8)):
        cards.append(("square", transform(sq, rot), f * (0.72 if rot == 45 else 0.85 if rot == 20 else 1), True, True))
    # triangles
    tris = [
        tri_eq,
        [(0, 0), (2, 0), (0, 1.6)],                       # right
        [(-0.35, 0), (0.35, 0), (0, 2.2)],                # tall skinny
        [(0, 0), (3, 0), (0.6, 0.9)],                     # wide, low
        transform(tri_eq, 180),                           # upside down
        transform([(0, 0), (2, 0), (0, 1.6)], 35),        # tilted right triangle
    ]
    for t, f in zip(tris, (1.0, 0.85, 0.95, 1.0, 0.75, 0.85)):
        cards.append(("triangle", t, f, True, True))
    # rectangles
    rect = lambda w, h: [(-w, -h), (w, -h), (w, h), (-w, h)]
    for pts, f in ((rect(1.6, 0.7), 1.0), (rect(0.6, 1.3), 0.95), (transform(rect(1.5, 0.6), 30), 1.0),
                   (rect(2.2, 0.35), 1.0), (rect(1.2, 0.8), 0.6)):
        cards.append(("rectangle", pts, f, True, True))
    # hexagons
    for pts, f in ((reg_poly(6, 30), 1.0), (reg_poly(6, 0), 0.85), (reg_poly(6, 30), 0.5),
                   (transform(reg_poly(6, 30), 0, 1.6, 0.8), 1.0)):
        cards.append(("hexagon", pts, f, True, True))
    # ovals
    for rot in (0, 90, 35):
        cards.append(("oval", ellipse_pts(1.5, 0.85, rot), 1.0, True, True))
    # rhombus
    rh = [(0, -1.4), (0.9, 0), (0, 1.4), (-0.9, 0)]
    for pts, f in ((rh, 1.0), (transform(rh, 30), 0.95), (transform([(0, -0.5), (1.8, 0), (0, 0.5), (-1.8, 0)], 0), 1.0)):
        cards.append(("rhombus", pts, f, True, True))
    # non-examples
    open_tri = [(-0.15, 1.6), (-1.0, 0), (1.0, 0), (0.15, 1.6)]
    cards.append(("not a triangle (not closed)", open_tri, 0.95, False, False))
    # triangle with one curved side
    cs = [(-1.0, 0.0), (1.0, 0.0)]
    for i in range(1, 20):
        t = i / 20.0
        # quadratic bulge from (1,0) to apex (0,1.7) via control (1.3,1.3)
        x = (1 - t) ** 2 * 1.0 + 2 * (1 - t) * t * 1.4 + t * t * 0.0
        y = (1 - t) ** 2 * 0.0 + 2 * (1 - t) * t * 1.4 + t * t * 1.7
        cs.append((x, y))
    cs.append((0.0, 1.7))
    cards.append(("not a triangle (curved side)", cs, 0.95, True, False))
    # rounded triangle: sample corners
    rt = []
    base = reg_poly(3)
    for i in range(3):
        cx_, cy_ = base[i]
        a0 = math.degrees(math.atan2(cy_, cx_))
        for k in range(13):
            a = math.radians(a0 - 60 + k * 10)
            rt.append((cx_ * 0.62 + math.cos(a) * 0.38, cy_ * 0.62 + math.sin(a) * 0.38))
    cards.append(("not a triangle (round corners)", rt, 0.95, True, False))
    cards.append(("not a circle (not closed)", ellipse_pts(1, 1, 0, gap=0.7), 1.0, False, False))
    cards.append(("not a circle (an oval)", ellipse_pts(1.5, 0.9), 1.0, True, False))
    cards.append(("not a square (a rectangle)", rect(1.6, 0.8), 1.0, True, False))
    cards.append(("not a hexagon (5 sides)", reg_poly(5), 1.0, True, False))
    cards.append(("not a rectangle", [(-1.6, -0.7), (1.6, -0.7), (0.9, 0.7), (-0.9, 0.7)], 1.0, True, False))
    per = cols * rows
    for p in range(0, len(cards), per):
        c = doc.page(note="Sizes, turns and \"not\" cards: a shape keeps its name when it is turned, big or small. " + CUT_NOTE)
        for i, ((label, pts, f, closed, example), (_, x, y)) in enumerate(
                zip(cards[p:p + per], K.grid_cells(x0, y0, cols, rows, cw, ch))):
            fill, edge = TINTS[cols_cycle[(p + i) % len(cols_cycle)]]
            cx, cy = x + cw / 2, y + ch / 2 + 0.2 * I
            fp = fit_points(pts, cx, cy, S * f)
            if closed:
                draw_poly(c, fp, fill, edge, 2.0)
            else:
                draw_poly(c, fp, fill, edge, 5.0, closed=False)
            if example:
                K.text_center(c, label, cx, y + 0.18 * I, 15, color=INK)
            else:
                K.text_center(c, label, cx, y + 0.18 * I, 10.5, color=SOFT, maxw=cw - 0.2 * I)
        K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


# ---------- solid shape nets ----------

def tab(c, p1, p2, depth=0.32 * I, inset=0.22):
    """Gray glue tab on edge p1->p2, pointing to the RIGHT of the direction p1->p2."""
    (x1, y1), (x2, y2) = p1, p2
    dx, dy = x2 - x1, y2 - y1
    L = math.hypot(dx, dy)
    nx, ny = dy / L, -dx / L
    ins = min(inset * L, depth)
    a = (x1 + dx / L * ins + nx * depth, y1 + dy / L * ins + ny * depth)
    b = (x2 - dx / L * ins + nx * depth, y2 - dy / L * ins + ny * depth)
    p = c.beginPath()
    p.moveTo(x1, y1)
    p.lineTo(*a)
    p.lineTo(*b)
    p.lineTo(x2, y2)
    p.close()
    c.setFillColor(LIGHTGRAY)
    c.setStrokeColor(LIGHTGRAY)
    c.drawPath(p, stroke=0, fill=1)
    K.cut_style(c)
    p = c.beginPath()
    p.moveTo(x1, y1)
    p.lineTo(*a)
    p.lineTo(*b)
    p.lineTo(x2, y2)
    c.drawPath(p, stroke=1, fill=0)
    K.fold_style(c)
    c.line(x1, y1, x2, y2)
    c.setDash()


def box_net(c, cx, top, l, w, h, fill):
    """Cross net: column top(l x w), front(l x h), bottom(l x w), back(l x h); sides (w x h) beside front."""
    xL = cx - l / 2
    faces = {}
    y = top
    for name, fh in (("top", w), ("front", h), ("bottom", w), ("back", h)):
        faces[name] = (xL, y - fh, l, fh)
        y -= fh
    fx, fy, _, _ = faces["front"]
    faces["left"] = (fx - w, fy, w, h)
    faces["right"] = (fx + l, fy, w, h)
    for (x, y, ww, hh) in faces.values():
        c.setFillColor(fill)
        c.rect(x, y, ww, hh, stroke=0, fill=1)
    # tabs (drawn so they point outward)
    lx, ly, lw, lh = faces["left"]
    rx, ry, rw, rh = faces["right"]
    tx, ty, tw, th = faces["top"]
    tab(c, (lx + lw, ly + lh), (lx, ly + lh))      # left side top edge
    tab(c, (lx, ly), (lx + lw, ly))                # left side bottom edge
    tab(c, (lx, ly + lh), (lx, ly))                # left side outer edge
    tab(c, (rx + rw, ry + rh), (rx, ry + rh))      # right top
    tab(c, (rx, ry), (rx + rw, ry))                # right bottom
    tab(c, (rx + rw, ry), (rx + rw, ry + rh))      # right outer
    tab(c, (tx + tw, ty + th), (tx, ty + th))      # top far edge
    # edges: shared -> fold, else cut (tabbed edges already drawn as folds)
    edges = {}
    for (x, y, ww, hh) in faces.values():
        for e in (((x, y), (x + ww, y)), ((x + ww, y), (x + ww, y + hh)),
                  ((x, y + hh), (x + ww, y + hh)), ((x, y), (x, y + hh))):
            k = tuple(sorted((tuple(round(v, 2) for v in e[0]), tuple(round(v, 2) for v in e[1]))))
            edges[k] = edges.get(k, 0) + 1
    tabbed = set()
    for e in (((lx + lw, ly + lh), (lx, ly + lh)), ((lx, ly), (lx + lw, ly)), ((lx, ly + lh), (lx, ly)),
              ((rx + rw, ry + rh), (rx, ry + rh)), ((rx, ry), (rx + rw, ry)), ((rx + rw, ry), (rx + rw, ry + rh)),
              ((tx + tw, ty + th), (tx, ty + th))):
        tabbed.add(tuple(sorted((tuple(round(v, 2) for v in e[0]), tuple(round(v, 2) for v in e[1])))))
    for k, n in edges.items():
        if k in tabbed:
            continue
        if n > 1:
            K.fold_style(c)
        else:
            K.cut_style(c)
        c.line(k[0][0], k[0][1], k[1][0], k[1][1])
    c.setDash()


def circle_with_teeth(c, cx, cy, r, n_teeth, fill, teeth=True):
    if teeth:
        for i in range(n_teeth):
            a1 = 2 * math.pi * i / n_teeth
            a2 = 2 * math.pi * (i + 1) / n_teeth
            p1 = (cx + r * math.cos(a1), cy + r * math.sin(a1))
            p2 = (cx + r * math.cos(a2), cy + r * math.sin(a2))
            tab(c, p1, p2, depth=0.25 * I, inset=0.12)
    c.setFillColor(fill)
    c.circle(cx, cy, r, stroke=0, fill=1)
    if teeth:
        K.fold_style(c)
    else:
        K.cut_style(c)
    c.circle(cx, cy, r, stroke=1, fill=0)
    c.setDash()


def make_solid_nets():
    doc = Doc(OUT, "solid-shape-nets", "Solid shape nets")
    note = "Cut on gray dashed lines. Fold on blue dotted lines. Glue the gray tabs inside. Cardstock works best."
    # cube
    c = doc.page(heading="Cube", note=note)
    box_net(c, 4.25 * I, 9.4 * I, 1.75 * I, 1.75 * I, 1.75 * I, HexColor("#E3EEFA"))
    K.text_center(c, "A cube has 6 faces. Every face is a square.", 4.25 * I, 1.3 * I, 12, color=SOFT)
    # rectangular prism
    c = doc.page(heading="Rectangular prism (box)", note=note)
    box_net(c, 4.25 * I, 9.4 * I, 3.0 * I, 1.5 * I, 2.0 * I, HexColor("#E2F4E5"))
    K.text_center(c, "A box shape has 6 faces. The faces are rectangles.", 4.25 * I, 1.3 * I, 12, color=SOFT)
    # cylinder
    c = doc.page(heading="Cylinder", note=note)
    r = 0.85 * I
    W = 2 * math.pi * r
    H = 3.3 * I
    x = (8.5 * I - W) / 2 - 0.2 * I
    yb = 5.9 * I
    n = 10
    for i in range(n):  # teeth top and bottom
        tab(c, (x + W * (i + 1) / n, yb + H), (x + W * i / n, yb + H), depth=0.28 * I, inset=0.12)
        tab(c, (x + W * i / n, yb), (x + W * (i + 1) / n, yb), depth=0.28 * I, inset=0.12)
    tab(c, (x + W, yb), (x + W, yb + H), depth=0.4 * I, inset=0.05)   # seam tab, right
    c.setFillColor(HexColor("#FFF4C9"))
    c.rect(x, yb, W, H, stroke=0, fill=1)
    K.cut_style(c)
    c.line(x, yb, x, yb + H)
    c.setDash()
    for cx in (2.6 * I, 5.9 * I):
        circle_with_teeth(c, cx, 3.6 * I, r, 0, HexColor("#FFF4C9"), teeth=False)
    K.text_center(c, "Roll the big piece into a tube. Glue a circle on each end.", 4.25 * I, 1.6 * I, 12, color=SOFT)
    # cone
    c = doc.page(heading="Cone", note=note)
    R = 4.0 * I
    rb = 1.5 * I
    ang = 360.0 * rb / R
    ax, ay = 4.25 * I, 9.7 * I
    a0 = 270 - ang / 2
    a1 = 270 + ang / 2
    pR = (ax + R * math.cos(math.radians(a1)), ay + R * math.sin(math.radians(a1)))
    pL = (ax + R * math.cos(math.radians(a0)), ay + R * math.sin(math.radians(a0)))
    tab(c, pR, (ax, ay), depth=0.4 * I, inset=0.06)   # seam tab on right edge, outward
    c.setFillColor(HexColor("#FDE2E2"))
    p = c.beginPath()
    p.moveTo(ax, ay)
    p.arcTo(ax - R, ay - R, ax + R, ay + R, a0, ang)
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    K.cut_style(c)
    p = c.beginPath()
    p.moveTo(*pL)
    p.lineTo(ax, ay)
    c.drawPath(p, stroke=1, fill=0)
    p = c.beginPath()
    p.arc(ax - R, ay - R, ax + R, ay + R, a0, ang)
    c.drawPath(p, stroke=1, fill=0)
    c.setDash()
    circle_with_teeth(c, 4.25 * I, 3.15 * I, rb, 14, HexColor("#FDE2E2"))
    K.text_center(c, "Curl the big piece into a cone and glue the seam. Fold the circle's tabs up and glue them inside.",
                  4.25 * I, 1.0 * I, 11, color=SOFT)
    return doc.save()


def heart_path(c, cx, cy, s):
    p = c.beginPath()
    p.moveTo(cx, cy - 0.45 * s)
    p.curveTo(cx - 0.15 * s, cy - 0.3 * s, cx - 0.5 * s, cy - 0.05 * s, cx - 0.5 * s, cy + 0.17 * s)
    p.curveTo(cx - 0.5 * s, cy + 0.42 * s, cx - 0.13 * s, cy + 0.52 * s, cx, cy + 0.27 * s)
    p.curveTo(cx + 0.13 * s, cy + 0.52 * s, cx + 0.5 * s, cy + 0.42 * s, cx + 0.5 * s, cy + 0.17 * s)
    p.curveTo(cx + 0.5 * s, cy - 0.05 * s, cx + 0.15 * s, cy - 0.3 * s, cx, cy - 0.45 * s)
    p.close()
    return p


def star_pts(cx, cy, r):
    pts = []
    for i in range(10):
        rr = r if i % 2 == 0 else r * 0.45
        a = math.radians(90 + i * 36)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


def draw_tile_shape(c, shape, cx, cy, s, fill, edge):
    c.setFillColor(fill)
    K.solid(c, edge, 1.6)
    if shape == "circle":
        c.circle(cx, cy, s * 0.42, stroke=1, fill=1)
    elif shape == "square":
        c.rect(cx - s * 0.38, cy - s * 0.38, s * 0.76, s * 0.76, stroke=1, fill=1)
    elif shape == "triangle":
        pts = [(cx, cy + s * 0.42), (cx - s * 0.46, cy - s * 0.38), (cx + s * 0.46, cy - s * 0.38)]
        draw_poly(c, pts, fill, edge, 1.6)
    elif shape == "star":
        draw_poly(c, star_pts(cx, cy + s * 0.03, s * 0.47), fill, edge, 1.6)
    elif shape == "heart":
        c.drawPath(heart_path(c, cx, cy, s * 0.95), stroke=1, fill=1)


def make_pattern_tiles():
    doc = Doc(OUT, "pattern-tiles", "Pattern tiles")
    colors = ["red", "blue", "yellow", "green", "orange", "purple"]
    t = 1.2 * I
    cols, rows = 6, 7
    x0 = (8.5 * I - cols * t) / 2
    y0 = 1.0 * I
    for shape in ("circle", "square", "triangle", "star", "heart"):
        c = doc.page(heading="Pattern tiles: %ss" % shape,
                     note="Make patterns: red, blue, red, blue... or circle, star, circle, star... " + CUT_NOTE)
        for k, x, y in K.grid_cells(x0, y0, cols, rows, t, t):
            fill, edge = TINTS[colors[k % cols]]
            draw_tile_shape(c, shape, x + t / 2, y + t / 2, t * 0.8, fill, edge)
        K.cut_grid(c, x0, y0, cols, rows, t, t)
    return doc.save()


# ---------- position cards ----------

def box3d(c, x, y, w, h, d=None, open_top=False):
    d = d if d is not None else w * 0.25
    K.solid(c, BROWN_SIDE, 1.2)
    # top
    p = c.beginPath()
    p.moveTo(x, y + h)
    p.lineTo(x + d, y + h + d * 0.6)
    p.lineTo(x + w + d, y + h + d * 0.6)
    p.lineTo(x + w, y + h)
    p.close()
    c.setFillColor(HexColor("#5A3A1C") if open_top else BROWN_TOP)
    c.drawPath(p, stroke=1, fill=1)
    box_front(c, x, y, w, h, d)


def box_front(c, x, y, w, h, d):
    K.solid(c, BROWN_SIDE, 1.2)
    p = c.beginPath()
    p.moveTo(x + w, y)
    p.lineTo(x + w + d, y + d * 0.6)
    p.lineTo(x + w + d, y + h + d * 0.6)
    p.lineTo(x + w, y + h)
    p.close()
    c.setFillColor(BROWN_SIDE)
    c.drawPath(p, stroke=1, fill=1)
    c.setFillColor(BROWN)
    c.rect(x, y, w, h, stroke=1, fill=1)


def make_position_cards():
    doc = Doc(OUT, "position-cards", "Position cards")
    cw, ch = 3.5 * I, 2.25 * I
    cols, rows = 2, 4
    x0, y0 = 0.75 * I, 0.8 * I
    B = 0.72 * I     # bear size
    bw, bh = 1.05 * I, 0.7 * I
    words = ["on", "under", "next to", "behind", "in front of", "between", "inside", "above"]
    c = doc.page(note="Say: \"Where is the bear?\" Your child answers with the word: on, under, next to... " + CUT_NOTE)
    for word, (_, x, y) in zip(words, K.grid_cells(x0, y0, cols, rows, cw, ch)):
        floor = y + 0.62 * I
        mid = x + cw / 2
        K.solid(c, HexColor("#9C9C9C"), 1.2)
        c.line(x + 0.3 * I, floor, x + cw - 0.3 * I, floor)
        if word == "on":
            box3d(c, mid - bw / 2, floor, bw, bh)
            K.draw_pic(c, "bear", mid + 0.08 * I, floor + bh + 0.05 * I + B / 2, B, B)
        elif word == "under":
            # table
            top = floor + 1.0 * I
            c.setFillColor(BROWN)
            K.solid(c, BROWN_SIDE, 1.2)
            c.rect(mid - 0.95 * I, top, 1.9 * I, 0.14 * I, stroke=1, fill=1)
            c.rect(mid - 0.85 * I, floor, 0.12 * I, top - floor, stroke=1, fill=1)
            c.rect(mid + 0.73 * I, floor, 0.12 * I, top - floor, stroke=1, fill=1)
            K.draw_pic(c, "bear", mid, floor + 0.02 * I + B * 0.45, B * 0.9, B * 0.9)
        elif word == "next to":
            box3d(c, mid - bw - 0.15 * I, floor, bw, bh)
            K.draw_pic(c, "bear", mid + 0.55 * I, floor + B / 2, B, B)
        elif word == "behind":
            K.draw_pic(c, "bear", mid + 0.05 * I, floor + 0.62 * I + B * 0.4, B * 0.85, B * 0.85)
            box3d(c, mid - 0.65 * I, floor, 1.3 * I, 0.78 * I)
        elif word == "in front of":
            box3d(c, mid - 0.55 * I, floor + 0.25 * I, 1.1 * I, 0.75 * I)
            K.draw_pic(c, "bear", mid, floor + B / 2 - 0.02 * I, B, B)
        elif word == "between":
            box3d(c, mid - 1.4 * I, floor, 0.8 * I, 0.6 * I)
            box3d(c, mid + 0.45 * I, floor, 0.8 * I, 0.6 * I)
            K.draw_pic(c, "bear", mid - 0.05 * I, floor + B / 2, B * 0.9, B * 0.9)
        elif word == "inside":
            w2, h2 = 1.3 * I, 0.72 * I
            bx = mid - w2 / 2 - 0.1 * I
            box3d(c, bx, floor, w2, h2, open_top=True)
            K.draw_pic(c, "bear", bx + w2 / 2 + 0.12 * I, floor + h2 + 0.05 * I, B * 0.85, B * 0.85)
            box_front(c, bx, floor, w2, h2, w2 * 0.25)
        elif word == "above":
            box3d(c, mid - bw / 2, floor, bw, bh * 0.6)
            K.draw_pic(c, "bear", mid + 0.08 * I, floor + 1.2 * I, B * 0.75, B * 0.75)
            K.solid(c, SOFT, 1)
            c.setDash(2, 2)
            c.line(mid + 0.08 * I, floor + 0.9 * I, mid + 0.08 * I, floor + bh * 0.6 + 0.25 * I)
            c.setDash()
        K.text_center(c, word, mid, y + 0.2 * I, 20, bold=True, color=NAVY)
    K.cut_grid(c, x0, y0, cols, rows, cw, ch)
    return doc.save()


def make_part_whole():
    doc = Doc(OUT, "part-whole-mat", "Part-whole mat")
    for heading, five in (("Part-whole mat: partners of 5", True), ("Part-whole mat (blank)", False)):
        c = doc.page(heading=heading,
                     note="Put 5 counters in the whole. Move some to each part: \"5 is 3 and 2.\" Then try another way.")
        wc, wy, wr = 4.25 * I, 7.3 * I, 1.75 * I
        pr = 1.55 * I
        parts = [(2.3 * I, 2.75 * I), (6.2 * I, 2.75 * I)]
        K.solid(c, HexColor("#9C9C9C"), 4)
        for px, py in parts:
            c.line(wc, wy - wr + 0.1 * I, px, py + pr - 0.1 * I)
        c.setFillColor(HexColor("#EEF4FC"))
        K.solid(c, NAVY, 3)
        c.circle(wc, wy, wr, stroke=1, fill=1)
        if five:
            K.draw_ink_centered(c, "5", wc, wy, 150, bold=True, color=HexColor("#D5E2F3"))
        K.text_center(c, "whole", wc, wy + wr + 0.15 * I, 16, bold=True, color=NAVY)
        for px, py in parts:
            c.setFillColor(HexColor("#FFF6DD"))
            K.solid(c, ORANGE, 3)
            c.circle(px, py, pr, stroke=1, fill=1)
            K.text_center(c, "part", px, py - pr - 0.32 * I, 16, bold=True, color=ORANGE)
    return doc.save()


def paper_clip(c, x, y, L):
    h = 0.3 * I
    K.solid(c, HexColor("#7A7A7A"), 1.6)
    c.roundRect(x, y, L, h, h / 2, stroke=1, fill=0)
    c.roundRect(x + 0.1 * I, y + 0.06 * I, L * 0.72, h - 0.12 * I, (h - 0.12 * I) / 2, stroke=1, fill=0)


def measure_strip(c, x, y, unit, n, height, draw_clip=False, label=None):
    for i in range(n):
        c.setFillColor(HexColor("#E3EEFA") if i % 2 == 0 else HexColor("#FFF4C9"))
        K.solid(c, INK, 1)
        c.rect(x + i * unit, y, unit, height, stroke=1, fill=1)
        if draw_clip:
            paper_clip(c, x + i * unit + unit * 0.05, y + height / 2 - 0.15 * I, unit * 0.9)
    K.cut_rect(c, x - 0.06 * I, y - 0.06 * I, n * unit + 0.12 * I, height + 0.12 * I)
    if label:
        K.text_left(c, label, x, y + height + 0.12 * I, 10, color=SOFT)


def make_measuring_strips():
    doc = Doc(OUT, "measuring-strips", "Measuring strips")
    clip = 1.33 * I     # a standard small paper clip is about 1 1/3 inches (33 mm)
    cube = 2.0 / 2.54 * I   # snap / linking cubes are 2 cm
    c = doc.page(size=LANDSCAPE, heading="Paper-clip measuring strips",
                 note="Each box is one paper clip long (a standard small clip, about 1 1/3 in). Lay the strip from the end of the object; count the boxes.")
    x = (11 * I - 7 * clip) / 2
    for i in range(4):
        measure_strip(c, x, 6.1 * I - i * 1.55 * I, clip, 7, 0.75 * I, draw_clip=True)
    c = doc.page(size=LANDSCAPE, heading="Cube measuring strips",
                 note="Top three strips: each box is one snap cube (2 cm). Bottom three: each box is one 1-inch cube. Use the strip that matches your cubes.")
    for i in range(3):
        measure_strip(c, (11 * I - 12 * cube) / 2, 6.5 * I - i * 1.0 * I, cube, 12, cube,
                      label="snap-cube units (2 cm)" if i == 0 else None)
    for i in range(3):
        measure_strip(c, (11 * I - 9 * I) / 2, 3.1 * I - i * 1.2 * I, 1 * I, 9, 1 * I,
                      label="1-inch cube units" if i == 0 else None)
    c = doc.page(heading="Loose units to line up",
                 note="Cut apart. Line the units end to end with no gaps or overlaps, then count. " + CUT_NOTE)
    # paper clip units: 5 columns x 6 rows
    uw, uh = clip, 0.6 * I
    x0 = (8.5 * I - 5 * uw) / 2
    y0 = 6.1 * I
    for _, x, y in K.grid_cells(x0, y0, 5, 6, uw, uh):
        c.setFillColor(HexColor("#E3EEFA"))
        c.rect(x, y, uw, uh, stroke=0, fill=1)
        paper_clip(c, x + uw * 0.05, y + uh / 2 - 0.15 * I, uw * 0.9)
    K.cut_grid(c, x0, y0, 5, 6, uw, uh)
    K.text_left(c, "paper-clip units", x0, y0 + 6 * uh + 0.1 * I, 10, color=SOFT)
    x0 = (8.5 * I - 8 * cube) / 2
    y0 = 1.0 * I
    for _, x, y in K.grid_cells(x0, y0, 8, 5, cube, cube):
        c.setFillColor(HexColor("#FFF4C9"))
        c.rect(x, y, cube, cube, stroke=0, fill=1)
    K.cut_grid(c, x0, y0, 8, 5, cube, cube)
    K.text_left(c, "cube units (2 cm)", x0, y0 + 5 * cube + 0.1 * I, 10, color=SOFT)
    return doc.save()


def make_graph_mat():
    doc = Doc(OUT, "graph-mat", "Picture graph mat")
    for heading, pics in (("Picture graph: Our graph is about ____________", None),
                          ("Picture graph: Which fruit do we like best?", ["apple", "banana", "grapes"])):
        c = doc.page(heading=heading,
                     note="Put a picture at the bottom of each column. Fill from the bottom up, one in each box. Which has more? Fewer?")
        colw, rowh = 1.9 * I, 1.0 * I
        x0 = (8.5 * I - 3 * colw) / 2 + 0.2 * I
        slot_y = 0.7 * I
        slot_h = 1.1 * I
        gy = slot_y + slot_h
        K.solid(c, INK, 1.2)
        for col in range(3):
            for r in range(8):
                c.setFillColor(SOFT_FILLS[col] if r % 2 == 0 else white)
                c.rect(x0 + col * colw, gy + r * rowh, colw, rowh, stroke=1, fill=1)
        K.solid(c, INK, 2.5)
        c.rect(x0, gy, 3 * colw, 8 * rowh, stroke=1, fill=0)
        for r in range(8):
            K.draw_ink_centered(c, str(r + 1), x0 - 0.3 * I, gy + r * rowh + rowh / 2, 18, bold=True, color=SOFT)
        for col in range(3):
            sx = x0 + col * colw
            K.solid(c, NAVY, 2)
            c.setFillColor(white)
            c.roundRect(sx + 0.1 * I, slot_y + 0.08 * I, colw - 0.2 * I, slot_h - 0.16 * I, 0.1 * I, stroke=1, fill=1)
            if pics:
                K.draw_pic(c, pics[col], sx + colw / 2, slot_y + slot_h / 2 + 0.12 * I, 0.65 * I, 0.65 * I)
                K.text_center(c, pics[col], sx + colw / 2, slot_y + 0.15 * I, 11)
            else:
                K.text_center(c, "picture", sx + colw / 2, slot_y + slot_h / 2 - 4, 11, color=SOFT)
    return doc.save()


def make_sort_mats():
    doc = Doc(OUT, "sort-mats", "Sorting mats")
    for n, d, xs in ((2, 4.4 * I, (2.95 * I, 8.05 * I)), (3, 3.0 * I, (1.95 * I, 5.5 * I, 9.05 * I))):
        c = doc.page(size=LANDSCAPE, heading="Sorting mat: %d groups" % n,
                     note="Choose a sorting rule together (color, shape, size, first sound...). Draw or write a label on each line.")
        cy = 4.6 * I
        for i, cx in enumerate(xs):
            fill, edge = TINTS[("blue", "orange", "green")[i]]
            c.setFillColor(SOFT_FILLS[(1, 4, 3)[i]])
            K.solid(c, edge, 4)
            c.circle(cx, cy, d / 2, stroke=1, fill=1)
            K.solid(c, SOFT, 1.2)
            c.line(cx - d * 0.38, 1.3 * I, cx + d * 0.38, 1.3 * I)
            K.text_center(c, "label", cx, 1.05 * I, 10, color=SOFT)
    return doc.save()


BUILDERS = {
    "letter-cards": make_letter_cards,
    "letter-tiles": make_letter_tiles,
    "picture-cards": make_picture_cards,
    "rhyme-cards": make_rhyme_cards,
    "syllable-cards": make_syllable_cards,
    "sound-boxes": make_sound_boxes,
    "name-card": make_name_card,
    "alphabet-chart": make_alphabet_chart,
    "handwriting-paper": make_handwriting_paper,
    "numeral-cards": make_numeral_cards,
    "dot-cards": make_dot_cards,
    "five-frame": lambda: make_frames("five-frame", "Five-frame", 1),
    "ten-frame": lambda: make_frames("ten-frame", "Ten-frame", 2),
    "counters": make_counters,
    "number-path": make_number_path,
    "race-board": make_race_board,
    "shape-cards": make_shape_cards,
    "solid-shape-nets": make_solid_nets,
    "pattern-tiles": make_pattern_tiles,
    "position-cards": make_position_cards,
    "part-whole-mat": make_part_whole,
    "measuring-strips": make_measuring_strips,
    "graph-mat": make_graph_mat,
    "sort-mats": make_sort_mats,
    "story-cards": make_story_cards,
}


def check_data():
    """Fail early if a picture key is missing from the library."""
    keys = set(LETTER_PIC.values())
    for _, ks in PICTURE_SETS:
        keys.update(ks)
    for a, b in RHYME_PAIRS:
        keys.update((a, b))
    for _, ks in SYLLABLES:
        keys.update(ks)
    keys.update(["kid", "bear", "house", "tree", "question", "girl", "sun", "heart",
                 "apple", "strawberry", "fish", "ladybug", "star", "car", "ball", "flower",
                 "rabbit", "cat", "dog", "frog", "penguin", "banana", "grapes"])
    missing = sorted(k for k in keys if k not in K.PICTURES)
    if missing:
        raise SystemExit("picture keys missing from picture-library.json: %s" % missing)


def main(argv):
    check_data()
    os.makedirs(OUT, exist_ok=True)
    ids = argv or list(BUILDERS)
    for i in ids:
        if i not in BUILDERS:
            raise SystemExit("unknown manipulative id: %s" % i)
        path = BUILDERS[i]()
        print("wrote", os.path.relpath(path, K.K2))


if __name__ == "__main__":
    main(sys.argv[1:])
