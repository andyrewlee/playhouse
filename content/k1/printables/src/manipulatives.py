"""Build every K1 printable manipulative in ../../manipulatives/CATALOG.md.

Run from this folder:
    python3 manipulatives.py                 # all PDFs -> k1/manipulatives/<id>.pdf
    python3 manipulatives.py --only dot-cards,counters
    python3 manipulatives.py --name EMMA     # also writes name-cards-personal.pdf with your child's real name
    python3 manipulatives.py --only name-cards --name EMMA --personal-dir /tmp   # personal file elsewhere

Uses the shared helpers in k1print.py (not edited here). All pages are US Letter.
Child-facing text is uppercase only, in the Andika child font ("Child-Bold"). The one exception is
the name card that shows your child's name the usual way (big first letter, small rest), for noticing only.
"""
import argparse, math, os, sys
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.units import inch
from reportlab.lib.colors import HexColor, Color, white
from reportlab.pdfbase import pdfmetrics

from k1print import (new_pdf, page_header, footer, picture, cut_box, scissors_note, dashed_line,
                     start_dot, big_char, dots, shape, grid_cells, COLORS, PICTURES, emoji_png,
                     page_size, MARGIN, INK, SOFT, LIGHT)

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "manipulatives"))
BOTTOM = 42          # lowest y any card may reach (footer text tops out at 38)
WARN = []            # layout warnings collected while drawing

# One picture not in the shared library: the troll for Billy Goats Gruff.
EXTRA_PICTURES = {"troll": "\U0001F9CC"}


# ----------------------------------------------------------------- small helpers
def pic(c, name, x, y, size):
    """Like k1print.picture, plus the few EXTRA_PICTURES."""
    if name in PICTURES or name not in EXTRA_PICTURES:
        if name not in PICTURES:
            WARN.append(f"missing picture: {name}")
        picture(c, name, x, y, size)
        return
    from reportlab.lib.utils import ImageReader
    path = emoji_png(EXTRA_PICTURES[name])
    iw, ih = ImageReader(path).getSize()
    s = size / max(iw, ih)
    c.drawImage(path, x + (size - iw * s) / 2, y + (size - ih * s) / 2, iw * s, ih * s, mask="auto")


def tint(col, f=0.82):
    """Lighter version of a color (f=1 is white)."""
    return Color(col.red + (1 - col.red) * f, col.green + (1 - col.green) * f, col.blue + (1 - col.blue) * f)


def fit_font(text, font, max_size, max_w):
    w = pdfmetrics.stringWidth(text, font, max_size)
    return max_size if w <= max_w else max_size * max_w / w


def outline_char(c, ch, cx, cy, size, fill=HexColor("#eeeeee"), width=4):
    """A big letter filled light gray with a dark outline (a path to cover with playdough)."""
    # stroke first (twice as wide), then fill on top, so overlapping parts of the glyph show no inner lines
    tw = pdfmetrics.stringWidth(ch, "Child-Bold", size)
    c.setFillColor(fill); c.setStrokeColor(INK); c.setLineWidth(width * 2); c.setLineJoin(1)
    for mode in (1, 0):
        t = c.beginText(); t.setTextRenderMode(mode); t.setFont("Child-Bold", size)
        t.setTextOrigin(cx - tw / 2, cy - size * 0.36); t.textOut(ch); c.drawText(t)
    c.setLineWidth(1); c.setLineJoin(0); c.setFillColor(INK)


def label(c, text, cx, y, size=15, color=INK, font="Child-Bold"):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawCentredString(cx, y, text)
    c.setFillColor(INK)


def cells(c, cols, rows, top, cw, ch, gx=10, gy=10):
    """Cards of cw x ch points centered across the page, rows going down from top."""
    w, _ = page_size(c)
    x0 = (w - (cols * cw + (cols - 1) * gx)) / 2
    out = []
    for r in range(rows):
        for k in range(cols):
            out.append((x0 + k * (cw + gx), top - (r + 1) * ch - r * gy, cw, ch))
    low = min(y for _, y, _, _ in out)
    if low < BOTTOM - 0.5 or x0 < MARGIN * 0.5:
        WARN.append(f"cards run off the page (bottom {low:.0f}, left {x0:.0f})")
    return out


def card_grid(c, top, kind="picture"):
    """Standard card grids.
    picture: 2 x 3 cards, 3.6 in wide and 2.5 to 2.9 in tall (6 per page).
    big:     2 x 2 cards, 3.6 in wide and up to 4.5 in tall (letters, numerals, scenes)."""
    if kind == "picture":
        ch = min(2.9 * inch, (top - BOTTOM - 2 * 10) / 3)
        if ch < 2.5 * inch:
            WARN.append(f"picture card only {ch / inch:.2f} in tall")
        return cells(c, 2, 3, top, 3.6 * inch, ch)
    ch = min(4.5 * inch, (top - BOTTOM - 10) / 2)
    if ch < 4.0 * inch:
        WARN.append(f"big card only {ch / inch:.2f} in tall")
    return cells(c, 2, 2, top, 3.6 * inch, ch)


def duplex_top(c, top):
    """Same card top on a front page and its back page, whatever the length of each parent note."""
    fixed = page_size(c)[1] - MARGIN - 40 - 86
    if top < fixed:
        WARN.append("parent note too long for a double-sided page")
    return min(top, fixed)


def pic_card(c, cell, name, text=None, frac=0.66, cut=True):
    x, y, w, h = cell
    if cut:
        cut_box(c, x, y, w, h)
    lab = 30 if text else 0
    s = min(w, h - lab) * frac
    pic(c, name, x + (w - s) / 2, y + lab + (h - lab - s) / 2, s)
    if text:
        label(c, text, x + w / 2, y + 13, fit_font(text, "Child-Bold", 16, w - 20))


def corner_mark(c, cell, col):
    """Small colored dot in a card corner, so you can keep sets together."""
    x, y, w, h = cell
    c.setFillColor(col)
    c.circle(x + w - 14, y + h - 14, 5, stroke=0, fill=1)
    c.setFillColor(INK)


def cut_grid(c, x, y, cols, rows, cw, ch):
    """Shared dashed cut lines for tiles that sit edge to edge."""
    c.setStrokeColor(SOFT); c.setLineWidth(1); c.setDash(6, 4)
    for k in range(cols + 1):
        c.line(x + k * cw, y, x + k * cw, y + rows * ch)
    for r in range(rows + 1):
        c.line(x, y + r * ch, x + cols * cw, y + r * ch)
    c.setDash(); c.setStrokeColor(INK)


def arrow(c, x1, y1, x2, y2, width=4, color=INK, head=12):
    c.setStrokeColor(color); c.setFillColor(color); c.setLineWidth(width)
    ang = math.atan2(y2 - y1, x2 - x1)
    bx, by = x2 - head * math.cos(ang), y2 - head * math.sin(ang)
    c.line(x1, y1, bx, by)
    p = c.beginPath()
    p.moveTo(x2, y2)
    p.lineTo(bx + head * 0.6 * math.cos(ang + math.pi / 2), by + head * 0.6 * math.sin(ang + math.pi / 2))
    p.lineTo(bx + head * 0.6 * math.cos(ang - math.pi / 2), by + head * 0.6 * math.sin(ang - math.pi / 2))
    p.close(); c.drawPath(p, stroke=0, fill=1)
    c.setLineWidth(1); c.setStrokeColor(INK); c.setFillColor(INK)


def shape2(c, kind, cx, cy, w, h, rot=0, fill=None, stroke=INK, width=3, dash=None):
    """rect | ellipse | tri (isosceles, base w, height h) | rtri (right triangle) centered on its box."""
    c.saveState()
    c.translate(cx, cy); c.rotate(rot)
    if fill is not None:
        c.setFillColor(COLORS.get(fill, fill) if isinstance(fill, str) else fill)
    if stroke is not None:
        c.setStrokeColor(stroke); c.setLineWidth(width)
    if dash:
        c.setDash(*dash)
    f, s = int(fill is not None), int(stroke is not None)
    if kind == "rect":
        c.rect(-w / 2, -h / 2, w, h, stroke=s, fill=f)
    elif kind == "ellipse":
        c.ellipse(-w / 2, -h / 2, w / 2, h / 2, stroke=s, fill=f)
    else:
        p = c.beginPath()
        if kind == "tri":
            p.moveTo(-w / 2, -h / 2); p.lineTo(w / 2, -h / 2); p.lineTo(0, h / 2)
        else:
            p.moveTo(-w / 2, -h / 2); p.lineTo(w / 2, -h / 2); p.lineTo(-w / 2, h / 2)
        p.close(); c.drawPath(p, stroke=s, fill=f)
    c.restoreState()


def text_lines(c, lines, x, y, size=13, lead=None, font="K1"):
    from reportlab.lib.utils import simpleSplit
    lead = lead or size * 1.45
    max_w = page_size(c)[0] - MARGIN - x
    i = 0
    for ln in lines:
        bold = ln.startswith("**")
        f = "K1-Bold" if bold else font
        indent = len(ln) - len(ln.lstrip(" "))
        for part in simpleSplit(ln.strip("*").strip(), f, size, max_w - indent * size * 0.3) or [""]:
            c.setFont(f, size)
            c.drawString(x + indent * size * 0.3, y - i * lead, part)
            i += 1
    if y - i * lead < BOTTOM:
        WARN.append("list page runs off the page")
    return y - i * lead


# ----------------------------------------------------------------- page plumbing
class Page:
    def __init__(self, title, note, draw, cut=True, land=False):
        self.title, self.note, self.draw, self.cut, self.land = title, note, draw, cut, land


def write(mid, pages, name=None, outdir=None):
    path = os.path.join(outdir or OUT, (name or mid) + ".pdf")
    c = new_pdf(path, title=f"Pre-K 3 manipulative: {mid}")
    n = len(pages)
    for i, p in enumerate(pages):
        c.setPageSize(landscape(letter) if p.land else letter)
        w, h = page_size(c)
        tw = pdfmetrics.stringWidth(p.title, "K1-Bold", 26)
        if p.cut and tw > w - 2 * MARGIN - 190:
            WARN.append(f"{mid}: title may touch the scissors note: {p.title}")
        # k1print's parent box indents its text by 60pt but wraps at the full width, so wrap here first
        from reportlab.lib.utils import simpleSplit
        note = "\n".join(simpleSplit(p.note, "K1", 10.5, w - 2 * MARGIN - 80)) if p.note else None
        top = page_header(c, p.title, f"manipulatives/{mid}", parent_note=note)
        footer(c, f"manipulatives/{mid}", f"page {i + 1} of {n}")
        if p.cut:
            scissors_note(c)
        p.draw(c, top)
        c.showPage()
    c.save()
    return path, n


# ======================================================================= builders
DECOYS = ["SAM", "LILY", "BEN"]
SPARE_DECOYS = ["MAX", "ZOE", "TED"]


def name_strip(c, x, y, w, h, text, color=INK, outline=False):
    cut_box(c, x, y, w, h)
    if text:
        size = fit_font(text, "Child-Bold", 100, w - 50)
        big_char(c, text, x + w / 2, y + h / 2, size, outline=outline, color=color)


def usual_case(name):
    """Your child's name as normally written: first letter of each part capital, the rest lowercase."""
    import re
    return re.sub(r"[A-Za-z]+", lambda m: m.group(0)[0].upper() + m.group(0)[1:].lower(), name.strip())


USUAL_NOTE = "your child can notice big and small letters; we don't teach lowercase yet"


def usual_way_card(c, x, y, w, h, text):
    """One card with your child's name as normally written (big first letter, small rest). Not a lowercase lesson."""
    cut_box(c, x, y, w, h)
    if text:
        size = fit_font(text, "Child-Bold", 100, w - 50)
        big_char(c, text, x + w / 2, y + h / 2 + 8, size)
    else:
        c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
        c.line(x + 30, y + 0.55 * inch, x + w - 30, y + 0.55 * inch)
        c.setLineWidth(1)
        label(c, "Write your child's name the usual way here: first letter big, the rest small (like Sam)",
              x + w / 2, y + h - 22, 10, SOFT, "K1")
    label(c, "The usual way: " + USUAL_NOTE, x + w / 2, y + 10, 8.5, SOFT, "K1")


def build_name_cards(child=None):
    strip_w, strip_h = 7.4 * inch, 1.95 * inch

    def strips(c, top, n):
        sh = min(strip_h, (top - BOTTOM - 12 * (n - 1)) / n)
        return [(c._pagesize[0] / 2 - strip_w / 2, top - (i + 1) * sh - i * 12, strip_w, sh) for i in range(n)]

    if not child:
        def p1(c, top):
            s = strips(c, top, 4)
            name_strip(c, *s[0], "NAME HERE", color=SOFT)
            x, y, w, h = s[1]
            cut_box(c, x, y, w, h)
            c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
            c.line(x + 30, y + 0.45 * inch, x + w - 30, y + 0.45 * inch)
            c.setLineWidth(1)
            label(c, "WRITE YOUR CHILD'S NAME HERE IN BIG UPPERCASE LETTERS", x + w / 2, y + 14, 9, SOFT, "K1")
            name_strip(c, *s[2], DECOYS[0])
            name_strip(c, *s[3], DECOYS[1])

        def p2(c, top):
            s = strips(c, top, 4)
            name_strip(c, *s[0], DECOYS[2])
            # name puzzle strip: blank, you write your child's name then cut between letters
            x, y, w, h = s[1]
            cut_box(c, x, y, w, h)
            c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
            c.line(x + 30, y + 0.45 * inch, x + w - 30, y + 0.45 * inch)
            c.setLineWidth(1)
            label(c, "NAME PUZZLE: WRITE YOUR CHILD'S NAME, THEN CUT BETWEEN THE LETTERS", x + w / 2, y + 14, 9, SOFT, "K1")
            x, y, w, h = s[2]
            cut_box(c, x, y, w, h)
            c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
            c.line(x + 30, y + 0.45 * inch, x + w - 30, y + 0.45 * inch)
            c.setLineWidth(1)
            label(c, "SPARE CARD", x + w / 2, y + 14, 9, SOFT, "K1")
            usual_way_card(c, *s[3], None)

        return [
            Page("Name Cards", "Print on cardstock. Write your child's name on the blank card with a thick marker, "
                 "in uppercase, as big as NAME HERE. Or print your child's name instead: see the README. "
                 "Lay out your child's card and 1 to 3 others: Which one is your name?", p1),
            Page("Name Cards 2", "SAM, LILY and BEN are the other names to choose from. For the name puzzle, "
                 "write your child's name, cut it apart between letters and let them put it back together "
                 "with your child's name card above as a model. On the last card, write their name the usual way "
                 "(like Sam). Your child can notice big and small letters; we don't teach lowercase yet.", p2),
        ]

    name = child.upper()
    usual = usual_case(child)
    decoys = [d for d in DECOYS if d != name]
    decoys += [d for d in SPARE_DECOYS if d != name][: 3 - len(decoys)]
    letters = [ch for ch in name if ch.strip()]

    def q1(c, top):
        s = strips(c, top, 4)
        name_strip(c, *s[0], name)
        for i in range(3):
            name_strip(c, *s[i + 1], decoys[i])

    def q2(c, top):
        # puzzle strip with cut lines between letters, then the model card
        s = strips(c, top, 3)
        x, y, w, h = s[0]
        n = len(name)
        tile = min((w) / n, h)
        x0 = x + (w - tile * n) / 2
        cut_grid(c, x0, y + (h - tile) / 2, n, 1, tile, tile)
        for i, ch in enumerate(name):
            big_char(c, ch, x0 + tile * (i + 0.5), y + h / 2, min(90, tile * 0.75))
        name_strip(c, *s[1], name)
        usual_way_card(c, *s[2], usual)

    def q3(c, top):
        # name-letter tiles, 2 sets
        t = 1.6 * inch
        cols = 4
        tiles = letters * 2
        rows = math.ceil(len(tiles) / cols)
        rows = min(rows, int((top - BOTTOM) // t))
        x0 = (c._pagesize[0] - cols * t) / 2
        y0 = top - rows * t
        for i, ch in enumerate(tiles[: rows * cols]):
            r, k = divmod(i, cols)
            cut_box(c, x0 + k * t + 3, y0 + (rows - 1 - r) * t + 3, t - 6, t - 6, 8)
            big_char(c, ch, x0 + k * t + t / 2, y0 + (rows - 1 - r) * t + t / 2, 80)
        if len(tiles) > rows * cols:
            WARN.append("name too long for one tile page")

    def q4(c, top):
        w, _ = c._pagesize
        box_h = top - BOTTOM - 10
        c.setStrokeColor(LIGHT); c.setLineWidth(2)
        c.roundRect(MARGIN, BOTTOM, w - 2 * MARGIN, box_h, 16)
        c.setLineWidth(1)
        size = min(520, box_h * 0.95, (w - 2 * MARGIN - 70) / (pdfmetrics.stringWidth(letters[0], "Child-Bold", 1)))
        outline_char(c, letters[0], w / 2, BOTTOM + box_h / 2 + 10, size)

    return [
        Page("Name Cards", f"Your child's card and three others. Lay out their card and 1 to 3 others: "
             f"Which one says {name}?", q1),
        Page("Name Puzzle", "Cut the top strip apart between the letters. Your child puts the name back "
             "together on top of the whole name card, matching letter to letter. The last card shows it "
             "the usual way. Your child can notice big and small letters; we don't teach lowercase yet.", q2),
        Page("Name Letter Tiles", "Two sets of your child's letters for building their name from a model. "
             "Name each letter as your child places it, left to right.", q3),
        Page("My First Letter", "A playdough mat for the first letter of your child's name: your child rolls "
             "snakes and lays them on the outline. Laminate it or slide it into a page protector.", q4, cut=False),
    ]


TAUGHT = set("MSATPI")
# Keyword for each K1 set letter: (letter, sound as you say it, keyword, picture name or a drawing).
KEYWORDS = [("M", "/mmm/", "moon", "moon"), ("S", "/sss/", "sun", "sun"),
            ("A", "/a/", "apple", "apple"), ("T", "/t/", "tiger", "tiger"),
            ("P", "/p/", "pig", "pig"), ("I", "/i/", "itch", None)]


def draw_itch_picture(c, x, y, size):
    """'Itch': a child with a mosquito and scratch marks on the arm (no single emoji says itch)."""
    pic(c, "kid", x + size * 0.02, y + size * 0.05, size * 0.72)
    from reportlab.lib.utils import ImageReader
    path = emoji_png("\U0001F99F")      # mosquito
    iw, ih = ImageReader(path).getSize()
    m = size * 0.3
    c.drawImage(path, x + size * 0.68, y + size * 0.66, m, m * ih / iw, mask="auto")
    # two little red bumps on the cheek, a hand scratching, and scratch marks
    c.setFillColor(COLORS["red"])
    c.circle(x + size * 0.56, y + size * 0.27, size * 0.022, stroke=0, fill=1)
    c.circle(x + size * 0.61, y + size * 0.31, size * 0.018, stroke=0, fill=1)
    pic(c, "hand", x + size * 0.62, y + size * 0.14, size * 0.26)
    c.setStrokeColor(SOFT); c.setLineWidth(max(2, size / 45)); c.setLineCap(1)
    for k in range(3):
        bx, by = x + size * (0.88 + 0.04 * k), y + size * (0.42 - 0.06 * k)
        c.line(bx, by, bx + size * 0.06, by + size * 0.03)
    c.setLineCap(0); c.setLineWidth(1)
    c.setFillColor(INK); c.setStrokeColor(INK)


def build_letter_cards():
    letters = [chr(65 + i) for i in range(26)]
    pages = []
    for p in range(0, 26, 4):
        chunk = letters[p:p + 4]

        def draw(c, top, chunk=chunk):
            for cell, ch in zip(card_grid(c, top, "big"), chunk):
                x, y, w, h = cell
                cut_box(c, x, y, w, h)
                big_char(c, ch, x + w / 2, y + h / 2, 210)
                if ch in TAUGHT:
                    c.setFillColor(COLORS["yellow"])
                    shape(c, "star", x + w - 22, y + h - 22, 22, fill="yellow", width=1)
        note = ("Uppercase only. A small star marks the Pre-K 3 letters M, S, A, T, P, I; your child's name letters "
                "come first. O is a plain card (use it as a name letter if it is in their name). Use only a few "
                "cards at a time, never the whole deck.") if p == 0 else \
            "Use only the cards for letters your child is working on, plus your child's name letters."
        pages.append(Page(f"Letter Cards {chunk[0]}-{chunk[-1]}", note, draw))

    # K1 set cards with a keyword picture on the back (back pages are mirrored for long-edge duplex)
    def set_front(c, top, chunk):
        for cell, (ch, _, _, _) in zip(card_grid(c, duplex_top(c, top), "big"), chunk):
            x, y, w, h = cell
            cut_box(c, x, y, w, h)
            big_char(c, ch, x + w / 2, y + h / 2, 210)
            shape(c, "star", x + w - 22, y + h - 22, 22, fill="yellow", width=1)

    def set_back(c, top, chunk):
        grid = card_grid(c, duplex_top(c, top), "big")
        for i, (ch, snd, word, nm) in enumerate(chunk):
            r, k = divmod(i, 2)
            x, y, w, h = grid[r * 2 + (1 - k)]      # mirrored for long-edge double-sided printing
            cut_box(c, x, y, w, h)
            s = min(w - 40, h - 110)
            px, py = x + (w - s) / 2, y + 78 + (h - 110 - s) / 2
            if nm:
                pic(c, nm, px, py, s)
            else:
                draw_itch_picture(c, px, py, s)
            label(c, word.upper(), x + w / 2, y + 44, 30)
            label(c, f"Say: {ch}, {snd}, {word}" + (" (scratch your arm)" if word == "itch" else ""),
                  x + w / 2, y + 16, 10, SOFT, "K1")
            c.setFont("Child-Bold", 22); c.setFillColor(LIGHT)
            c.drawString(x + 14, y + h - 32, ch); c.setFillColor(INK)

    for chunk in (KEYWORDS[:4], KEYWORDS[4:]):
        tag = " ".join(k[0] for k in chunk)
        pages.append(Page(f"Pre-K 3 Letters {tag}",
                          "The six Pre-K 3 letters, with a keyword picture on the back. Print this page and the next "
                          "double-sided (flip on the long edge), or glue the next page on the back. Say the name, "
                          "the sound and the keyword together: M, /mmm/, moon. Only the letter name is ever checked.",
                          lambda c, top, chunk=chunk: set_front(c, top, chunk)))
        pages.append(Page(f"Backs for {tag}",
                          "Backs for the set letters. The sound is playful exposure: never ask your child for it or "
                          "score it. The itch card has no single picture, so scratch your arm as you say it.",
                          lambda c, top, chunk=chunk: set_back(c, top, chunk)))
    return pages


def build_letter_tiles():
    tiles = [chr(65 + i) for i in range(26) for _ in range(3)]
    t = 1.3 * inch
    cols, rows = 5, 6
    pages = []
    for p in range(0, len(tiles), cols * rows):
        chunk = tiles[p:p + cols * rows]

        def draw(c, top, chunk=chunk):
            r_used = math.ceil(len(chunk) / cols)
            x0 = (c._pagesize[0] - cols * t) / 2
            y0 = top - r_used * t
            if y0 < BOTTOM:
                WARN.append("letter tiles run off the page")
            # cut lines only around tiles that exist
            full_rows = len(chunk) // cols
            if full_rows:
                cut_grid(c, x0, top - full_rows * t, cols, full_rows, t, t)
            extra = len(chunk) - full_rows * cols
            if extra:
                cut_grid(c, x0, top - (full_rows + 1) * t, extra, 1, t, t)
            for i, ch in enumerate(chunk):
                r, k = divmod(i, cols)
                big_char(c, ch, x0 + k * t + t / 2, top - r * t - t / 2, 54)
        pages.append(Page(f"Letter Tiles {chunk[0]}-{chunk[-1]}",
                          "Three of each uppercase letter. Pull out only the letters of your child's name (plus 1 or 2 "
                          "others) and let them copy your child's name card, left to right.", draw))
    return pages


def mat_frame(c, top):
    w, _ = c._pagesize
    c.setStrokeColor(LIGHT); c.setLineWidth(2)
    c.roundRect(MARGIN, BOTTOM, w - 2 * MARGIN, top - BOTTOM, 16)
    c.setLineWidth(1); c.setStrokeColor(INK)
    return MARGIN, BOTTOM, w - 2 * MARGIN, top - BOTTOM


def band(c, x1, y1, x2, y2, thick=0.9 * inch):
    """A thick outlined band (the playdough path) from (x1,y1) to (x2,y2)."""
    c.setLineCap(1)
    c.setStrokeColor(INK); c.setLineWidth(thick + 6); c.line(x1, y1, x2, y2)
    c.setStrokeColor(HexColor("#eeeeee")); c.setLineWidth(thick); c.line(x1, y1, x2, y2)
    c.setLineCap(0); c.setLineWidth(1); c.setStrokeColor(INK)


def build_playdough_mats():
    NOTE = ("Laminate or use a page protector. Your child rolls playdough snakes and lays them on the gray path, "
            "starting at the green dot. Say the stroke as your child goes: down, across, around.")

    def vert(c, top):
        x, y, w, h = mat_frame(c, top)
        pic(c, "cloud", x + w / 2 - 0.9 * inch, y + h - 1.75 * inch, 1.8 * inch)
        band(c, x + w / 2, y + h - 2.2 * inch, x + w / 2, y + 0.9 * inch)
        start_dot(c, x + w / 2, y + h - 2.2 * inch, 16)
        arrow(c, x + w / 2 + 1.1 * inch, y + h - 2.6 * inch, x + w / 2 + 1.1 * inch, y + h - 4.2 * inch, color=SOFT)
        label(c, "DOWN", x + w / 2 + 1.1 * inch, y + h - 4.6 * inch, 18, SOFT)

    def horiz(c, top):
        x, y, w, h = mat_frame(c, top)
        cy = y + h / 2
        pic(c, "car", x + 0.3 * inch, cy + 0.7 * inch, 1.3 * inch)
        pic(c, "house", x + w - 1.6 * inch, cy + 0.7 * inch, 1.3 * inch)
        band(c, x + 0.9 * inch, cy, x + w - 0.9 * inch, cy)
        start_dot(c, x + 0.9 * inch, cy, 16)
        arrow(c, x + 3.5 * inch, cy - 1.0 * inch, x + 6.5 * inch, cy - 1.0 * inch, color=SOFT)
        label(c, "ACROSS", x + 5 * inch, cy - 1.5 * inch, 18, SOFT)

    def circ(c, top):
        x, y, w, h = mat_frame(c, top)
        cx, cy, r = x + w / 2, y + h / 2 - 0.3 * inch, 2.35 * inch
        c.setStrokeColor(INK); c.setLineWidth(0.9 * inch + 6); c.circle(cx, cy, r)
        c.setStrokeColor(HexColor("#eeeeee")); c.setLineWidth(0.9 * inch); c.circle(cx, cy, r)
        c.setLineWidth(1); c.setStrokeColor(INK)
        pic(c, "ball", cx - 0.7 * inch, cy - 0.7 * inch, 1.4 * inch)
        start_dot(c, cx, cy + r, 16)
        # arrow going counterclockwise from the top
        a = [math.radians(d) for d in (100, 130)]
        arrow(c, cx + (r + 0.75 * inch) * math.cos(a[0]), cy + (r + 0.75 * inch) * math.sin(a[0]),
              cx + (r + 0.75 * inch) * math.cos(a[1]), cy + (r + 0.75 * inch) * math.sin(a[1]), color=SOFT)
        label(c, "AROUND", x + 1.2 * inch, y + h - 0.6 * inch, 18, SOFT)

    def cross(c, top):
        x, y, w, h = mat_frame(c, top)
        cx, cy = x + w / 2, y + h / 2
        band(c, cx, cy + 3.0 * inch, cx, cy - 3.0 * inch)
        band(c, cx - 3.0 * inch, cy, cx + 3.0 * inch, cy)
        start_dot(c, cx, cy + 3.0 * inch, 16)
        start_dot(c, cx - 3.0 * inch, cy, 16)
        label(c, "1", cx + 0.75 * inch, cy + 2.9 * inch, 24, SOFT)
        label(c, "2", cx - 3.0 * inch, cy + 0.65 * inch, 24, SOFT)
        label(c, "DOWN, THEN ACROSS", x + w / 2, y + 0.5 * inch, 18, SOFT)

    def blank(c, top):
        x, y, w, h = mat_frame(c, top)
        c.setStrokeColor(LIGHT); c.setDash(10, 8); c.setLineWidth(2)
        c.roundRect(x + 0.6 * inch, y + 0.6 * inch, w - 1.2 * inch, h - 1.2 * inch, 20)
        c.setDash(); c.setLineWidth(1)
        label(c, "YOUR CHILD'S FIRST LETTER", x + w / 2, y + h / 2 + 10, 22, LIGHT)
        label(c, "WRITE IT HERE, VERY BIG", x + w / 2, y + h / 2 - 20, 16, LIGHT)

    return [
        Page("Rain Line Mat", NOTE, vert, cut=False),
        Page("Road Line Mat", NOTE, horiz, cut=False),
        Page("Ball Circle Mat", NOTE, circ, cut=False),
        Page("Plus Sign Mat", "Same as the line mats. Line 1 goes down from the top dot, line 2 goes across "
             "from the left dot. Lay them on, then trace them with a finger.", cross, cut=False),
        Page("First Letter Mat", "Write the first letter of your child's name here in uppercase, as big as the box, "
             "with a thick marker, then laminate. Or print it outlined: see the README.", blank,
             cut=False),
    ]


def build_stroke_cards():
    def card_box(c, top, i):
        w, _ = c._pagesize
        ch = (top - BOTTOM - 14) / 2
        return (MARGIN, top - (i + 1) * ch - i * 14, w - 2 * MARGIN, ch)

    STROKE = dict(width=10, color=HexColor("#9a9a9a"))

    def rain(c, cell):
        x, y, w, h = cell
        cut_box(c, x, y, w, h)
        for k in range(3):
            lx = x + w * (0.3 + 0.2 * k)
            pic(c, "cloud", lx - 0.55 * inch, y + h - 1.25 * inch, 1.1 * inch)
            dashed_line(c, lx, y + h - 1.45 * inch, lx, y + 0.5 * inch, **STROKE)
            start_dot(c, lx, y + h - 1.45 * inch, 11)
        label(c, "RAIN", x + 0.7 * inch, y + 0.35 * inch, 18)

    def road(c, cell):
        x, y, w, h = cell
        cut_box(c, x, y, w, h)
        for k in range(3):
            ly = y + h * (0.75 - 0.25 * k)
            pic(c, "car", x + 0.2 * inch, ly - 0.45 * inch, 0.9 * inch)
            dashed_line(c, x + 1.35 * inch, ly, x + w - 0.5 * inch, ly, **STROKE)
            start_dot(c, x + 1.35 * inch, ly, 11)
        label(c, "ROAD", x + w - 0.7 * inch, y + 0.3 * inch, 18)

    def ball(c, cell):
        x, y, w, h = cell
        cut_box(c, x, y, w, h)
        cx, cy, r = x + w / 2, y + h / 2, h * 0.36
        c.setStrokeColor(STROKE["color"]); c.setLineWidth(10); c.setDash(8, 6)
        c.circle(cx, cy, r); c.setDash(); c.setLineWidth(1)
        start_dot(c, cx, cy + r, 11)
        arrow(c, cx - 0.2 * inch, cy + r + 0.3 * inch, cx - 0.9 * inch, cy + r + 0.1 * inch, width=3, color=SOFT, head=10)
        pic(c, "ball", x + 0.3 * inch, y + 0.3 * inch, 1.1 * inch)
        label(c, "BALL", x + w - 0.7 * inch, y + 0.35 * inch, 18)

    def plus(c, cell):
        x, y, w, h = cell
        cut_box(c, x, y, w, h)
        cx, cy, a = x + w / 2, y + h / 2, h * 0.38
        dashed_line(c, cx, cy + a, cx, cy - a, **STROKE)
        dashed_line(c, cx - a, cy, cx + a, cy, **STROKE)
        start_dot(c, cx, cy + a, 11)
        start_dot(c, cx - a, cy, 11)
        label(c, "1", cx + 0.35 * inch, cy + a - 0.1 * inch, 16, SOFT)
        label(c, "2", cx - a, cy + 0.3 * inch, 16, SOFT)
        label(c, "PLUS", x + w - 0.7 * inch, y + 0.35 * inch, 18)

    NOTE = ("Your child traces each gray line with one finger, starting on the green dot. Then your child can try it "
            "with a crayon on plain paper. Laminate to use a dry-erase marker too.")

    def p1(c, top):
        rain(c, card_box(c, top, 0)); road(c, card_box(c, top, 1))

    def p2(c, top):
        ball(c, card_box(c, top, 0)); plus(c, card_box(c, top, 1))

    return [Page("Stroke Cards", NOTE, p1),
            Page("Stroke Cards 2", "The circle starts at the top and goes around to the left. For the plus, "
                 "line 1 goes down, then line 2 goes across.", p2)]


def picture_card_pages(title, note, items, more_notes=None, marks=None):
    """items: list of (picture, label). 6 per page."""
    pages = []
    for p in range(0, len(items), 6):
        chunk = items[p:p + 6]
        mk = marks[p:p + 6] if marks else None

        def draw(c, top, chunk=chunk, mk=mk):
            for i, (cell, (nm, lab)) in enumerate(zip(card_grid(c, top), chunk)):
                pic_card(c, cell, nm, lab)
                if mk and mk[i] is not None:
                    corner_mark(c, cell, mk[i])
        n = p // 6
        pages.append(Page(title if n == 0 else f"{title} {n + 1}",
                          note if n == 0 or not more_notes else more_notes, draw))
    return pages


def list_page(title, note, lines, size=14):
    def draw(c, top):
        text_lines(c, lines, MARGIN + 10, top - 20, size)
    return Page(title, note, draw, cut=False)


def build_sound_cards():
    items = [("dog", "DOG"), ("bell", "BELL"), ("drum", "DRUM"), ("car", "CAR"),
             ("water", "WATER"), ("phone", "PHONE"), ("duck", "DUCK"), ("cow", "COW")]
    return picture_card_pages("Sound Cards",
                              "Make the sound yourself (or play it) while your child listens with eyes closed. "
                              "Your child points to the card that made it, or tells you same or different for two sounds.",
                              items)


RHYME_PAIRS = [("cat", "hat"), ("bee", "tree"), ("frog", "log"), ("cake", "snake"), ("goat", "boat"),
               ("mouse", "house"), ("moon", "spoon"), ("king", "ring"), ("bear", "pear")]
RHYME_ODD = ["sun", "fish", "apple", "duck", "ball", "cup"]


def build_rhyme_cards():
    items, marks = [], []
    pal = [COLORS[k] for k in ("red", "blue", "green", "orange", "purple", "pink", "yellow", "brown", "gray")]
    for i, (a, b) in enumerate(RHYME_PAIRS):
        items += [(a, a.upper()), (b, b.upper())]
        marks += [pal[i], pal[i]]
    odd = [(o, o.upper()) for o in RHYME_ODD]
    pages = picture_card_pages("Rhyme Cards",
                               "Each row is a rhyming pair, and the matching corner dots keep pairs together. "
                               "Say both words: Cat, hat. Do they rhyme? Your child answers with a thumb up or down.",
                               items, "More rhyming pairs. Say the words slowly and stretch the ending a little.",
                               marks)
    pages += picture_card_pages("No-Rhyme Cards",
                                "These do not rhyme with any card. Use them as the odd one out: CAT, HAT, SUN. "
                                "Which one does not sound the same at the end?", odd)
    pages[-1].title = "No-Rhyme Cards"
    lines = ["**Rhyming pairs**"] + [f"{a.upper()} / {b.upper()}" for a, b in RHYME_PAIRS] + [
        "", "**No-rhyme cards**", ", ".join(o.upper() for o in RHYME_ODD), "",
        "**Odd one out, ready-made sets of 3 (the last one is odd)**",
        "CAT, HAT, SUN", "BEE, TREE, FISH", "FROG, LOG, APPLE",
        "GOAT, BOAT, DUCK", "MOON, SPOON, BALL", "BEAR, PEAR, CUP"]
    pages.append(list_page("Rhyme Card List", "Keep this list with the cards. Every pair is a true rhyme. "
                           "Your child only says yes or no, or picks the odd one: your child does not have to make up rhymes.",
                           lines))
    return pages


SYLLABLES = [("dog", 1, "DOG"), ("monkey", 2, "MON-KEY"), ("butterfly", 3, "BUT-TER-FLY"),
             ("cat", 1, "CAT"), ("rabbit", 2, "RAB-BIT"), ("elephant", 3, "EL-E-PHANT"),
             ("fish", 1, "FISH"), ("pizza", 2, "PIZ-ZA"), ("banana", 3, "BA-NAN-A"),
             ("sun", 1, "SUN"), ("rocket", 2, "ROCK-ET"), ("dinosaur", 3, "DI-NO-SAUR"),
             ("duck", 1, "DUCK"), ("turtle", 2, "TUR-TLE"), ("kangaroo", 3, "KAN-GA-ROO"),
             ("cow", 1, "COW"), ("zebra", 2, "ZE-BRA"), ("octopus", 3, "OC-TO-PUS")]


def build_syllable_cards():
    items = [(p, p.upper()) for p, _, _ in SYLLABLES]
    pages = picture_card_pages("Syllable Cards",
                               "Say the word and clap each part: BUT-TER-FLY, 3 claps. Then your child sorts the card "
                               "under the 1, 2 or 3 clap card. Counts are on the last page.", items,
                               "Clap with them, and say the word in a robot voice to hear the parts.")

    def headers(c, top):
        w, _ = c._pagesize
        ch = (top - BOTTOM - 2 * 12) / 3
        for i in range(3):
            x, y, cw = MARGIN, top - (i + 1) * ch - i * 12, w - 2 * MARGIN
            cut_box(c, x, y, cw, ch)
            n = i + 1
            s = min(ch * 0.62, 1.6 * inch)
            gap = 0.3 * inch
            x0 = x + (cw - (n * s + (n - 1) * gap)) / 2
            for k in range(n):
                pic(c, "hand", x0 + k * (s + gap), y + (ch - s) / 2 + 8, s)
            label(c, ["1 CLAP", "2 CLAPS", "3 CLAPS"][i], x + cw / 2, y + 12, 18)
    pages.append(Page("Clap Sort Cards", "Lay these three in a row as sorting headers. One hand means one clap.",
                      headers))
    def slist(c, top):
        w, _ = c._pagesize
        colw = (w - 2 * MARGIN) / 3
        for n in (1, 2, 3):
            x = MARGIN + 10 + (n - 1) * colw
            c.setFont("K1-Bold", 14)
            c.drawString(x, top - 20, f"{n} CLAP{'S' if n > 1 else ''}")
            yy = top - 46
            for p_, k, lab in SYLLABLES:
                if k == n:
                    c.setFont("K1", 13); c.drawString(x, yy, f"{p_.upper()}")
                    c.setFont("K1", 10); c.setFillColor(SOFT); c.drawString(x, yy - 13, f"{lab}  =  {n}")
                    c.setFillColor(INK)
                    yy -= 36
        text_lines(c, ["Every word here has the same number of parts however you say it.",
                       "Clap the parts as you say them, not the letters."], MARGIN + 10, top - 300, 12)
    lines = []
    pages.append(list_page("Syllable Card List", "The number after = is how many claps. "
                           "Use the 1 and 2 clap cards first (unit 3), and add the 3 clap cards in unit 6.", lines, 12))
    pages[-1].draw = slist
    return pages


def build_sequence_cards():
    """One 3-card sequence per landscape page."""
    def seed1(c, x, y, w, h):
        c.setFillColor(HexColor("#8b5a2b"))
        c.roundRect(x + w * 0.12, y + h * 0.18, w * 0.76, h * 0.22, 8, stroke=0, fill=1)
        c.setFillColor(HexColor("#f5deb3"))
        for k in range(3):
            c.ellipse(x + w * (0.33 + 0.12 * k), y + h * 0.36, x + w * (0.33 + 0.12 * k) + 18, y + h * 0.36 + 11,
                      stroke=0, fill=1)
        pic(c, "hand", x + w * 0.3, y + h * 0.45, w * 0.4)

    def seed2(c, x, y, w, h):
        c.setFillColor(HexColor("#8b5a2b"))
        c.roundRect(x + w * 0.12, y + h * 0.18, w * 0.76, h * 0.22, 8, stroke=0, fill=1)
        pic(c, "sprout", x + w * 0.32, y + h * 0.38, w * 0.36)
        for k in range(3):
            pic(c, "drop", x + w * (0.12 + 0.3 * k), y + h * 0.74, w * 0.14)

    def seed3(c, x, y, w, h):
        c.setFillColor(HexColor("#8b5a2b"))
        c.roundRect(x + w * 0.12, y + h * 0.18, w * 0.76, h * 0.22, 8, stroke=0, fill=1)
        pic(c, "sunflower", x + w * 0.22, y + h * 0.36, w * 0.56)
        pic(c, "sun", x + w * 0.68, y + h * 0.72, w * 0.22)

    def sand1(c, x, y, w, h):
        pic(c, "bread", x + w * 0.08, y + h * 0.3, w * 0.42)
        pic(c, "bread", x + w * 0.5, y + h * 0.3, w * 0.42)

    def sand2(c, x, y, w, h):
        pic(c, "bread", x + w * 0.25, y + h * 0.15, w * 0.5)
        pic(c, "cheese", x + w * 0.1, y + h * 0.6, w * 0.3)
        pic(c, "tomato", x + w * 0.6, y + h * 0.6, w * 0.3)

    def sand3(c, x, y, w, h):
        pic(c, "sandwich", x + w * 0.15, y + h * 0.2, w * 0.7)

    def snow1(c, x, y, w, h):
        for (fx, fy, s) in ((0.15, 0.6, 0.25), (0.55, 0.65, 0.3), (0.35, 0.3, 0.28), (0.7, 0.25, 0.2)):
            pic(c, "snowflake", x + w * fx, y + h * fy, w * s)

    def snow2(c, x, y, w, h):
        c.setStrokeColor(HexColor("#7aa7d8")); c.setFillColor(white); c.setLineWidth(3)
        c.circle(x + w * 0.35, y + h * 0.3, w * 0.2, stroke=1, fill=1)
        c.circle(x + w * 0.7, y + h * 0.27, w * 0.15, stroke=1, fill=1)
        c.setStrokeColor(HexColor("#9ab")); c.setLineWidth(2)
        c.line(x + w * 0.08, y + h * 0.1, x + w * 0.92, y + h * 0.1)
        c.setLineWidth(1); c.setStrokeColor(INK)
        pic(c, "mitten", x + w * 0.12, y + h * 0.62, w * 0.25)
        pic(c, "mitten", x + w * 0.6, y + h * 0.62, w * 0.25)

    def snow3(c, x, y, w, h):
        pic(c, "snowman", x + w * 0.18, y + h * 0.15, w * 0.64)

    def bath1(c, x, y, w, h):
        pic(c, "bath", x + w * 0.15, y + h * 0.15, w * 0.6)
        for k in range(3):
            pic(c, "drop", x + w * (0.62 + 0.0 * k), y + h * (0.62 + 0.1 * k), w * 0.12)

    def bath2(c, x, y, w, h):
        pic(c, "soap", x + w * 0.2, y + h * 0.15, w * 0.6)
        c.setStrokeColor(HexColor("#7aa7d8")); c.setLineWidth(2); c.setFillColor(HexColor("#eef6ff"))
        for bx, by, br in ((0.15, 0.82, 0.08), (0.32, 0.9, 0.05), (0.7, 0.85, 0.09), (0.86, 0.7, 0.05),
                           (0.12, 0.62, 0.05)):
            c.circle(x + w * bx, y + h * by, w * br, stroke=1, fill=1)
        c.setLineWidth(1); c.setStrokeColor(INK)

    def bath3(c, x, y, w, h):
        pic(c, "bed", x + w * 0.12, y + h * 0.2, w * 0.6)
        pic(c, "moon", x + w * 0.66, y + h * 0.66, w * 0.24)

    SETS = [("Plant a Seed", [seed1, seed2, seed3], ["PLANT THE SEED", "WATER IT", "IT GROWS"]),
            ("Make a Sandwich", [sand1, sand2, sand3], ["GET THE BREAD", "ADD THE FILLING", "EAT IT"]),
            ("Build a Snowman", [snow1, snow2, snow3], ["IT SNOWS", "ROLL THE BALLS", "A SNOWMAN"]),
            ("Bath Time", [bath1, bath2, bath3], ["FILL THE BATH", "WASH", "OFF TO BED"])]
    pal = [COLORS["green"], COLORS["orange"], COLORS["blue"], COLORS["purple"]]
    pages = []
    for si, (name, fns, caps) in enumerate(SETS):
        def draw(c, top, fns=fns, caps=caps, si=si):
            w, _ = c._pagesize
            cw = 3.1 * inch
            ch = min(4.3 * inch, top - BOTTOM - 10)
            for i, cell in enumerate(cells(c, 3, 1, top - 4, cw, ch, gx=0.3 * inch)):
                x, y, cw_, ch_ = cell
                cut_box(c, x, y, cw_, ch_)
                side = min(cw_ - 0.3 * inch, ch_ - 0.75 * inch)
                fns[i](c, x + (cw_ - side) / 2, y + 0.45 * inch + (ch_ - 0.65 * inch - side) / 2, side, side)
                label(c, caps[i], x + cw_ / 2, y + 14, fit_font(caps[i], "Child-Bold", 14, cw_ - 20))
                corner_mark(c, cell, pal[si])
        pages.append(Page(f"Sequence: {name}", "Shown here in order, left to right. Cut, mix up the 3 cards "
                          "and ask: What happened first? Next? Last? Point left to right as your child tells it.",
                          draw, land=True))
    lines = []
    for name, _, caps in SETS:
        lines += [f"**{name}**", "    1. FIRST: " + caps[0], "    2. NEXT: " + caps[1], "    3. LAST: " + caps[2], ""]
    lines += ["Start with one set of 3. When that is easy, mix two sets and sort them by the corner dot first."]
    pages.append(list_page("Sequence Card List", "The correct order for each set. The words on the cards are "
                           "for you to read aloud; your child tells the story from the pictures.", lines, 13))
    return pages


def puppet(c, x, y, w, h, name, size, text, tab_w=0.75 * inch, tab_h=1.0 * inch):
    """A cut-out puppet: picture box with a tab underneath for a craft stick."""
    cx = x + w / 2
    c.setStrokeColor(SOFT); c.setDash(6, 4); c.setLineWidth(1)
    p = c.beginPath()
    p.moveTo(x, y + tab_h); p.lineTo(cx - tab_w / 2, y + tab_h); p.lineTo(cx - tab_w / 2, y)
    p.lineTo(cx + tab_w / 2, y); p.lineTo(cx + tab_w / 2, y + tab_h); p.lineTo(x + w, y + tab_h)
    p.lineTo(x + w, y + h); p.lineTo(x, y + h); p.close()
    c.drawPath(p, stroke=1, fill=0)
    c.setDash()
    label(c, "STICK", cx, y + tab_h / 2 - 4, 9, LIGHT, "K1")
    body_h = h - tab_h
    pic(c, name, cx - size / 2, y + tab_h + 24 + (body_h - 24 - size) / 2, size)
    label(c, text, cx, y + tab_h + 9, fit_font(text, "Child-Bold", 13, w - 12))


def build_story_props():
    def goats(c, top):
        w, _ = c._pagesize
        avail = top - BOTTOM
        # three goats in a row, growing, then the troll
        specs = [("goat", 1.2, "LITTLE BILLY GOAT"), ("goat", 1.9, "MIDDLE BILLY GOAT"),
                 ("goat", 2.6, "BIG BILLY GOAT")]
        xs = MARGIN
        row_h = 3.9 * inch
        y = top - row_h
        widths = [2.0, 2.4, 3.0]
        for (nm, s, t), bw in zip(specs, widths):
            puppet(c, xs, y, bw * inch, row_h, nm, s * inch, t)
            xs += bw * inch + 0.05 * inch
        # troll and bridge
        y2 = y - 0.15 * inch - (avail - row_h - 0.15 * inch)
        h2 = avail - row_h - 0.15 * inch
        puppet(c, MARGIN, y2, 2.6 * inch, h2, "troll", min(2.4 * inch, h2 - 1.6 * inch), "TROLL")
        # bridge: a cut-out strip with planks and rails
        bx, by, bw, bh = MARGIN + 2.8 * inch, y2 + 0.4 * inch, w - 2 * MARGIN - 2.8 * inch, 2.2 * inch
        cut_box(c, bx, by, bw, bh, 6)
        brown, dark = HexColor("#b07a43"), HexColor("#6b4423")
        c.setFillColor(brown); c.rect(bx + 10, by + 0.5 * inch, bw - 20, 0.9 * inch, stroke=0, fill=1)
        c.setStrokeColor(dark); c.setLineWidth(2)
        for k in range(1, 12):
            px = bx + 10 + k * (bw - 20) / 12
            c.line(px, by + 0.5 * inch, px, by + 1.4 * inch)
        c.setLineWidth(5)
        c.line(bx + 10, by + 1.75 * inch, bx + bw - 10, by + 1.75 * inch)
        for k in range(5):
            px = bx + 20 + k * (bw - 40) / 4
            c.line(px, by + 1.4 * inch, px, by + 1.75 * inch)
        c.setLineWidth(1); c.setStrokeColor(INK)
        label(c, "BRIDGE", bx + bw / 2, by + 0.2 * inch, 13)

    def bears(c, top):
        avail = top - BOTTOM
        row_h = (avail - 0.15 * inch) / 2
        specs = [("girl", 2.0, "GOLDILOCKS", 3.6), ("bear", 2.4, "PAPA BEAR", 3.6)]
        specs2 = [("bear", 1.9, "MAMA BEAR", 3.6), ("bear", 1.2, "BABY BEAR", 3.6)]
        for r, row in enumerate((specs, specs2)):
            xs = MARGIN
            y = top - (r + 1) * row_h - r * 0.15 * inch
            for nm, s, t, bw in row:
                puppet(c, xs + 0.075 * inch, y, (bw - 0.1) * inch, row_h, nm, min(s * inch, row_h - 1.5 * inch), t)
                xs += bw * inch + 0.1 * inch

    def things(c, top):
        rows = [("bowl", "BOWL"), ("chair", "CHAIR"), ("bed", "BED")]
        avail = top - BOTTOM
        rh = (avail - 2 * 10) / 3
        w, _ = c._pagesize
        for r, (nm, t) in enumerate(rows):
            y = top - (r + 1) * rh - r * 10
            sizes = [1.0, 1.45, 2.0]
            bws = [1.9, 2.3, 2.9]
            xs = MARGIN + 0.1 * inch
            for s, bw, sz in zip(sizes, bws, ["BIG", "MIDDLE", "LITTLE"][::-1]):
                cut_box(c, xs, y, bw * inch, rh, 8)
                pic(c, nm, xs + (bw * inch - s * inch) / 2, y + 26 + (rh - 26 - s * inch) / 2, s * inch)
                label(c, f"{sz} {t}", xs + bw * inch / 2, y + 10, fit_font(f"{sz} {t}", "Child-Bold", 12, bw * inch - 10))
                xs += bw * inch + 0.15 * inch

    return [
        Page("Billy Goats Gruff", "Cut out each puppet and tape a craft stick or straw to the tab. "
             "The goats go across the bridge one at a time: little, middle, big. Retell it together.", goats),
        Page("The Three Bears", "Cut out and tape a stick to each tab. Act out the story, then ask: "
             "What happened at the beginning? In the middle? At the end?", bears),
        Page("Bowls, Chairs, Beds", "Three sizes of each, for Goldilocks to try: too big, too big, just right. "
             "Stand them up on a little lump of playdough.", things),
    ]


DOT_ORDER = [("dice", "Dot Cards 1: Dice", "green"), ("line", "Dot Cards 2: Lines", "blue"),
             ("scatter", "Dot Cards 3: Scattered", "orange")]


def build_dot_cards():
    """Deck order: dice, then lines, then scattered (easiest to hardest to see at a glance)."""
    notes = {
        "dice": "Use the deck in page order: dice first, then lines, then scattered. Show a card for 1 to 2 "
                "seconds, then hide it. How many did you see? Start with 1 to 3 only; add 4 and 5 later.",
        "line": "Second in the deck: the same numbers in a line. Flash, hide, ask: How many? If your child counts, "
                "that is fine; flash it a little faster next time.",
        "scatter": "Last in the deck: scattered dots are the hardest. Use these only after the dice and line "
                   "cards are easy for 1 to 3. The corner dot (green, blue, orange) keeps the order.",
    }
    pages = []
    for arr, title, col in DOT_ORDER:
        def draw(c, top, arr=arr, col=col):
            for n, cell in zip(range(1, 6), card_grid(c, top)):
                x, y, w, h = cell
                cut_box(c, x, y, w, h)
                if arr == "line":
                    dots(c, n, x + w / 2, y + h / 2, w * 0.9, "line", r=0.19 * inch)
                else:
                    dots(c, n, x + w / 2, y + h / 2, h * 0.9, arr, r=0.2 * inch)
                corner_mark(c, cell, COLORS[col])
        pages.append(Page(title, notes[arr], draw))
    return pages


def ten_frame(c, n, cx, cy, cell=0.62 * inch):
    x0, y0 = cx - 2.5 * cell, cy - cell
    c.setStrokeColor(INK); c.setLineWidth(2)
    for r in range(2):
        for k in range(5):
            c.rect(x0 + k * cell, y0 + (1 - r) * cell, cell, cell)
    c.setLineWidth(1)
    c.setFillColor(COLORS["red"])
    for i in range(n):
        r, k = divmod(i, 5)
        c.circle(x0 + k * cell + cell / 2, y0 + (1 - r) * cell + cell / 2, cell * 0.36, stroke=0, fill=1)
    c.setFillColor(INK)


def build_numeral_cards():
    pages = []
    nums = list(range(1, 11))
    for p in range(0, 10, 4):
        chunk = nums[p:p + 4]

        def front(c, top, chunk=chunk):
            for cell, n in zip(card_grid(c, duplex_top(c, top), "big"), chunk):
                x, y, w, h = cell
                cut_box(c, x, y, w, h)
                big_char(c, str(n), x + w / 2, y + h / 2, 200 if n < 10 else 170)

        def back(c, top, chunk=chunk):
            grid = card_grid(c, duplex_top(c, top), "big")
            for i, n in enumerate(chunk):
                r, k = divmod(i, 2)
                x, y, w, h = grid[r * 2 + (1 - k)]      # mirrored for long-edge double-sided printing
                cut_box(c, x, y, w, h)
                ten_frame(c, n, x + w / 2, y + h / 2)
        pages.append(Page(f"Numeral Cards {chunk[0]}-{chunk[-1]}",
                          "Look and say only: your child does not write numerals in Pre-K 3. Your child needs 1 to 5 by sight; "
                          "6 to 10 are for the number road. Print the next page on the back.", front))
        pages.append(Page(f"Dots for {chunk[0]}-{chunk[-1]} (back)",
                          "Print double-sided, flip on the long edge, so each numeral has its dots on the back. "
                          "Or cut these out and glue them on. Your child counts the dots to check.", back))
    return pages


def build_counters():
    kinds = ["bear", "apple", "star"]
    cols_c = ["red", "blue", "yellow"]

    def draw(c, top):
        t = 1.4 * inch
        cols, rows = 5, 6
        x0 = (c._pagesize[0] - cols * t) / 2
        y_top = top
        for i in range(30):
            r, k = divmod(i, cols)
            kind = kinds[r // 2]
            col = COLORS[cols_c[(i % 10) % 3]]
            x, y = x0 + k * t, y_top - (r + 1) * t
            c.setFillColor(tint(col, 0.7)); c.setStrokeColor(col); c.setLineWidth(6)
            c.roundRect(x + 9, y + 9, t - 18, t - 18, 12, stroke=1, fill=1)
            c.setLineWidth(1)
            if kind == "star":
                shape(c, "star", x + t / 2, y + t / 2, t * 0.6, fill=col, width=2)
            else:
                pic(c, kind, x + t * 0.22, y + t * 0.22, t * 0.56)
        cut_grid(c, x0, y_top - rows * t, cols, rows, t, t)
        if y_top - rows * t < BOTTOM:
            WARN.append("counters run off the page")
    return [Page("Counters", "30 counters: 10 bears, 10 apples, 10 stars, in red, blue and yellow. "
                 "Print on cardstock and cut on the dashed grid. Keep them in a zip bag.", draw)]


def counting_circles(c, top, n, start=True, finish=True, trim_right=False, lineup_left=False):
    w, _ = c._pagesize
    d, gap = 1.6 * inch, 0.32 * inch
    row_w = n * d + (n - 1) * gap
    x0 = (w - row_w) / 2 + (0.3 * inch if start else -0.3 * inch if trim_right else 0)
    if trim_right:
        x0 = w - MARGIN - row_w - gap / 2
    if lineup_left:
        x0 = MARGIN + gap / 2
    cy = (top + BOTTOM) / 2 - 0.2 * inch
    c.setStrokeColor(LIGHT); c.setLineWidth(10)
    c.line(x0 + d / 2, cy, x0 + row_w - d / 2, cy)
    for k in range(n):
        c.setFillColor(white); c.setStrokeColor(INK); c.setLineWidth(4)
        c.circle(x0 + d / 2 + k * (d + gap), cy, d / 2, stroke=1, fill=1)
    c.setLineWidth(1)
    if start:
        start_dot(c, x0 - 0.35 * inch, cy, 14)
        label(c, "START", x0 - 0.35 * inch, cy - 0.5 * inch, 12, SOFT)
    arrow(c, x0 + d / 2, cy + d / 2 + 0.45 * inch, x0 + min(row_w, 4 * inch), cy + d / 2 + 0.45 * inch, color=SOFT)
    if trim_right:
        c.setStrokeColor(SOFT); c.setDash(6, 4)
        c.line(w - MARGIN, BOTTOM, w - MARGIN, top); c.setDash()
        label(c, "TRIM", w - MARGIN - 18, BOTTOM + 6, 9, SOFT, "K1")
    if lineup_left:
        c.setStrokeColor(SOFT); c.setDash(2, 3)
        c.line(MARGIN, BOTTOM, MARGIN, top); c.setDash()
        c.saveState(); c.translate(MARGIN - 8, BOTTOM + 60); c.rotate(90)
        c.setFont("K1", 9); c.setFillColor(SOFT); c.drawString(0, 0, "TAPE THE FIRST PAGE HERE"); c.restoreState()
    c.setStrokeColor(INK)


def five_frame_mat(c, top):
    """A true five-frame: one row of 5 touching square boxes."""
    w, _ = c._pagesize
    box = 1.75 * inch
    x0 = (w - 5 * box) / 2 + 0.25 * inch
    cy = (top + BOTTOM) / 2 - 0.2 * inch
    c.setFillColor(HexColor("#fff7d6")); c.setStrokeColor(INK); c.setLineWidth(6)
    c.rect(x0, cy - box / 2, 5 * box, box, stroke=1, fill=1)
    c.setLineWidth(3)
    for k in range(1, 5):
        c.line(x0 + k * box, cy - box / 2, x0 + k * box, cy + box / 2)
    c.setLineWidth(1)
    start_dot(c, x0 - 0.4 * inch, cy, 14)
    label(c, "START", x0 - 0.4 * inch, cy - 0.5 * inch, 12, SOFT)
    arrow(c, x0 + box / 2, cy + box / 2 + 0.45 * inch, x0 + 4 * box, cy + box / 2 + 0.45 * inch, color=SOFT)


def build_counting_mats():
    def five(c, top):
        five_frame_mat(c, top)

    def ten_a(c, top):
        counting_circles(c, top, 5, start=True, trim_right=True)

    def ten_b(c, top):
        counting_circles(c, top, 5, start=False, lineup_left=True)

    def plate(c, top):
        w, _ = c._pagesize
        cy = (top + BOTTOM) / 2
        cx = w / 2 - 1.2 * inch
        r = min(2.9 * inch, (top - BOTTOM) / 2 - 6)
        c.setFillColor(HexColor("#f3f3f3")); c.setStrokeColor(SOFT); c.setLineWidth(3)
        c.circle(cx, cy, r, stroke=1, fill=1)
        c.setFillColor(white); c.setStrokeColor(LIGHT); c.setLineWidth(2)
        c.circle(cx, cy, r * 0.72, stroke=1, fill=1)
        c.setLineWidth(1); c.setStrokeColor(INK)
        pic(c, "teddy", w - MARGIN - 3.0 * inch, cy - 1.3 * inch, 2.6 * inch)
        label(c, "TEDDY'S PLATE", w - MARGIN - 1.7 * inch, cy - 1.7 * inch, 14, SOFT)

    return [
        Page("Five Frame", "One counter in each box, left to right from the green dot. Touch and count each one "
             "once, then ask: How many? The last number tells how many. This one-row frame is the same model as "
             "the ten frame your child will use in Pre-K 4 and Kindergarten.", five, cut=False, land=True),
        Page("Counting Line: 10 (part 1)", "For lesson Count to 10. Trim this page on the dashed line at the right "
             "and tape it to part 2 so the 10 circles make one long line.", ten_a, cut=False, land=True),
        Page("Counting Line: 10 (part 2)", "Tape part 1 along the left edge here. Keep the circles in one straight "
             "line, left to right.", ten_b, cut=False, land=True),
        Page("Give Teddy Some", "Give-N game: Teddy wants 3 apples. Can you put 3 on his plate? Then ask: "
             "How many did you give him? Start with 1 and 2.", plate, cut=False, land=True),
    ]


def road_spaces(c, x0, cy, n_from, n_to, size):
    pal = [HexColor("#fde68a"), HexColor("#bfdbfe"), HexColor("#bbf7d0"), HexColor("#fecaca"), HexColor("#e9d5ff")]
    for i, n in enumerate(range(n_from, n_to + 1)):
        x = x0 + i * size
        c.setFillColor(pal[(n - 1) % 5]); c.setStrokeColor(INK); c.setLineWidth(3)
        c.rect(x, cy - size / 2, size, size, stroke=1, fill=1)
        big_char(c, str(n), x + size / 2, cy, size * (0.5 if n < 10 else 0.42))
    c.setLineWidth(1)


def start_flag(c, x, cy, size, text="START"):
    c.setFillColor(tint(COLORS["green"], 0.5)); c.setStrokeColor(INK); c.setLineWidth(3)
    c.rect(x, cy - size / 2, size, size, stroke=1, fill=1)
    c.setLineWidth(1)
    start_dot(c, x + size / 2, cy + size * 0.12, size * 0.16)
    label(c, text, x + size / 2, cy - size * 0.32, fit_font(text, "Child-Bold", 14, size - 6))


def finish_flag(c, x, cy, size, text="FINISH"):
    c.setStrokeColor(INK); c.setLineWidth(3)
    q = size / 4
    for r in range(4):
        for k in range(4):
            c.setFillColor(INK if (r + k) % 2 == 0 else white)
            c.rect(x + k * q, cy - size / 2 + r * q, q, q, stroke=0, fill=1)
    c.rect(x, cy - size / 2, size, size, stroke=1, fill=0)
    c.setFillColor(white); c.roundRect(x + 4, cy - 12, size - 8, 22, 4, stroke=0, fill=1)
    label(c, text, x + size / 2, cy - 6, fit_font(text, "Child-Bold", 13, size - 12))
    c.setLineWidth(1)


ROAD_THEMES = [  # (title, unit, decoration pictures, two pawns)
    ("Animals", "unit 3", ["dog", "cat", "cow", "pig", "duck", "rabbit", "horse", "sheep"], ["dog", "cat"]),
    ("Food", "unit 4", ["apple", "banana", "carrot", "bread", "cheese", "strawberry", "cookie", "pizza"],
     ["apple", "banana"]),
    ("Weather", "unit 5", ["sun", "cloud", "rain", "umbrella", "snowflake", "rainbow", "wind", "snowman"],
     ["sun", "umbrella"]),
    ("Things That Go", "unit 6", ["car", "bus", "train", "truck", "bike", "plane", "boat", "tractor"],
     ["firetruck", "tractor"]),
    ("Garden", "unit 7", ["flower", "tulip", "sunflower", "sprout", "bee", "butterfly", "worm", "carrot"],
     ["bee", "butterfly"]),
]


def road_board(c, top, deco=None, pawns=("car", "bus")):
    """The one-page Number Road: START, spaces 1 to 10 strictly left to right, FINISH, two pawns.
    deco: optional theme pictures in a row above the road (decoration only, never on a space)."""
    w, _ = c._pagesize
    s = 0.84 * inch
    flag = 0.8 * inch
    total = flag + 10 * s + flag
    x0 = (w - total) / 2
    cy = (top + BOTTOM) / 2 + (0.0 if deco else 0.3 * inch)
    start_flag(c, x0, cy, flag)
    road_spaces(c, x0 + flag, cy, 1, 10, s)
    finish_flag(c, x0 + flag + 10 * s, cy, flag)
    arrow(c, x0 + flag, cy + s / 2 + 0.5 * inch, x0 + flag + 10 * s, cy + s / 2 + 0.5 * inch, color=SOFT)
    pic(c, pawns[0], x0, cy + s / 2 + 0.15 * inch, 0.7 * inch)
    label(c, "THIS WAY", x0 + flag + 5 * s, cy + s / 2 + 0.75 * inch, 12, SOFT)
    if deco:
        d = 0.75 * inch
        gap = (total - len(deco) * d) / (len(deco) - 1)
        yd = cy + s / 2 + 1.35 * inch
        if yd + d > top - 4:
            WARN.append("number road decorations touch the header")
        for i, nm in enumerate(deco):
            pic(c, nm, x0 + i * (d + gap), yd, d)
    # small pawns to cut
    for i, nm in enumerate(pawns):
        px = x0 + flag + 3 * s + i * 2.2 * inch
        py = cy - s / 2 - 1.5 * inch
        cut_box(c, px, py, 0.75 * inch, 0.75 * inch, 6)
        pic(c, nm, px + 0.08 * inch, py + 0.08 * inch, 0.59 * inch)
    label(c, "PAWNS FOR THIS BOARD", x0 + flag + 4.5 * s + 0.6 * inch, cy - s / 2 - 1.9 * inch, 10, SOFT, "K1")


def build_number_road():
    def small_board(c, top):
        road_board(c, top)

    def big_a(c, top):
        w, _ = c._pagesize
        s = 1.66 * inch
        flag = 1.4 * inch
        cy = (top + BOTTOM) / 2
        x_end = w - MARGIN
        x0 = x_end - 5 * s - flag
        start_flag(c, x0, cy, flag)
        road_spaces(c, x0 + flag, cy, 1, 5, s)
        arrow(c, x0 + flag, cy + s / 2 + 0.5 * inch, x_end - 0.2 * inch, cy + s / 2 + 0.5 * inch, color=SOFT)
        c.setStrokeColor(SOFT); c.setDash(6, 4); c.line(x_end, BOTTOM, x_end, top); c.setDash()
        label(c, "TRIM", x_end - 16, BOTTOM + 6, 9, SOFT, "K1")

    def big_b(c, top):
        w, _ = c._pagesize
        s = 1.66 * inch
        flag = 1.4 * inch
        cy = (top + BOTTOM) / 2
        x0 = MARGIN
        road_spaces(c, x0, cy, 6, 10, s)
        finish_flag(c, x0 + 5 * s, cy, flag)
        arrow(c, x0 + 0.2 * inch, cy + s / 2 + 0.5 * inch, x0 + 5 * s, cy + s / 2 + 0.5 * inch, color=SOFT)
        c.setStrokeColor(SOFT); c.setDash(2, 3); c.line(MARGIN, BOTTOM, MARGIN, top); c.setDash()

    def parts(c, top):
        w, _ = c._pagesize
        # big pawns
        for i, nm in enumerate(["car", "bus"]):
            px, py = MARGIN + i * 1.75 * inch, top - 1.7 * inch
            cut_box(c, px, py, 1.5 * inch, 1.5 * inch, 8)
            pic(c, nm, px + 0.15 * inch, py + 0.15 * inch, 1.2 * inch)
        label(c, "BIG PAWNS", MARGIN + 1.6 * inch, top - 2.0 * inch, 11, SOFT, "K1")
        # spinner
        cx, cy, r = MARGIN + 1.6 * inch, BOTTOM + 2.0 * inch, 1.65 * inch
        cut_box(c, cx - r - 12, cy - r - 12, 2 * r + 24, 2 * r + 24, 12)
        c.setStrokeColor(INK); c.setLineWidth(3)
        c.setFillColor(HexColor("#bfdbfe")); c.wedge(cx - r, cy - r, cx + r, cy + r, 90, 180, stroke=1, fill=1)
        c.setFillColor(HexColor("#fde68a")); c.wedge(cx - r, cy - r, cx + r, cy + r, 270, 180, stroke=1, fill=1)
        c.setLineWidth(1)
        big_char(c, "1", cx - r * 0.5, cy + r * 0.25, 54)
        dots(c, 1, cx - r * 0.5, cy - r * 0.42, 40, r=7)
        big_char(c, "2", cx + r * 0.5, cy + r * 0.25, 54)
        c.setFillColor(INK)
        c.circle(cx + r * 0.38, cy - r * 0.42, 7, stroke=0, fill=1)
        c.circle(cx + r * 0.62, cy - r * 0.42, 7, stroke=0, fill=1)
        c.circle(cx, cy, 4, stroke=0, fill=1)
        label(c, "SPINNER", cx, cy + r + 18, 11, SOFT, "K1")
        # die net: cross of 6 squares, faces 1 and 2 dots
        q = 1.25 * inch
        net = [(1, 0), (0, 1), (1, 1), (2, 1), (3, 1), (1, 2)]
        vals = [2, 1, 1, 2, 2, 1]
        nx0 = MARGIN + 4.3 * inch
        ny0 = BOTTOM + 0.5 * inch
        sset = set(net)
        for (gx, gy), v in zip(net, vals):
            x, y = nx0 + gx * q, ny0 + gy * q
            c.setFillColor(white)
            dots(c, v, x + q / 2, y + q / 2, q * 0.9, "dice", r=0.13 * inch)
            for (dx, dy, x1, y1, x2, y2) in ((0, -1, x, y, x + q, y), (0, 1, x, y + q, x + q, y + q),
                                             (-1, 0, x, y, x, y + q), (1, 0, x + q, y, x + q, y + q)):
                if (gx + dx, gy + dy) in sset:
                    c.setStrokeColor(LIGHT); c.setLineWidth(1.5); c.line(x1, y1, x2, y2)
                else:
                    c.setStrokeColor(SOFT); c.setLineWidth(1); c.setDash(6, 4); c.line(x1, y1, x2, y2); c.setDash()
        c.setLineWidth(1); c.setStrokeColor(INK)
        label(c, "DOT CUBE (1 AND 2)", nx0 + 2 * q, ny0 + 3 * q + 16, 11, SOFT, "K1")
        c.setFont("K1", 10); c.setFillColor(SOFT)
        c.drawString(nx0 + 2.2 * q, ny0 + 0.55 * q, "Cut on dashed lines, fold on gray lines,")
        c.drawString(nx0 + 2.2 * q, ny0 + 0.55 * q - 13, "tape into a cube.")
        c.setFillColor(INK)

    return [
        Page("Number Road", "Take turns: spin or roll, move 1 or 2 spaces and say each number as you land: "
             "1, 2! Numbers always go left to right. Whoever reaches FINISH starts the next game.", small_board,
             land=True),
        Page("Big Number Road (part 1)", "A bigger road for small hands. Trim on the dashed line at the right, "
             "then tape this page to part 2 so the road reads 1 to 10 in one straight line.", big_a, cut=False, land=True),
        Page("Big Number Road (part 2)", "Tape part 1 along the left edge here. Lay it flat on the floor or a table.",
             big_b, cut=False, land=True),
        Page("Pawns, Spinner, Cube", "Choose the spinner or the cube. Spinner: hold a paper clip on the center "
             "dot with a pencil tip and flick it. Pawns stand up if you tape them to a bottle cap.", parts, land=True),
    ] + [Page(f"Number Road: {name}", f"The same game with {name.lower()} pictures for {unit}. The pictures are "
              "only decoration: your child says the number on each space your child lands on, and the numbers still go 1 to 10, "
              "left to right. Use the board for the unit you are in; any board works for review weeks.",
              lambda c, top, deco=deco, pawns=pawns: road_board(c, top, deco, pawns), land=True)
         for name, unit, deco, pawns in ROAD_THEMES]


def group_pics(c, cell, name, n):
    x, y, w, h = cell
    cols = 1 if n == 1 else 2 if n in (2, 4) else 3
    rows = math.ceil(n / cols)
    s = min((w - 30) / cols, (h - 30) / rows) * 0.82
    gx = (w - 30) / cols
    gy = (h - 30) / rows
    for i in range(n):
        r, k = divmod(i, cols)
        in_row = min(cols, n - r * cols)
        off = (cols - in_row) * gx / 2
        px = x + 15 + off + k * gx + (gx - s) / 2
        py = y + h - 15 - (r + 1) * gy + (gy - s) / 2
        pic(c, name, px, py, s)


def build_more_fewer_cards():
    pages = []
    for nm, title in (("apple", "More or Fewer: Apples"), ("duck", "More or Fewer: Ducks"),
                      ("fish", "More or Fewer: Fish")):
        def draw(c, top, nm=nm):
            for n, cell in zip(range(1, 7), card_grid(c, top)):
                cut_box(c, *cell)
                group_pics(c, cell, nm, n)
        pages.append(Page(title, "Pick two cards that are very different first, like 1 and 5: Which has more? "
                          "Check by putting real counters on the pictures, one on each.", draw))
    pages[1].note = ("Mix apples and ducks: Is there an apple for every duck? Line them up one to one to see "
                     "which group has more, or if they are the same.")
    pages[2].note = ("Two cards can show the same number in different pictures. Same number? Match them one to one "
                     "with counters to check.")
    return pages


def tri_points(w, h):
    return [(-w / 2, -h / 2), (w / 2, -h / 2), (0, h / 2)]


def rounded_poly(c, pts, cx, cy, r, rot=0, fill=None, width=3):
    """A closed polygon whose corners are rounded off with radius-ish r (a not-quite shape)."""
    c.saveState(); c.translate(cx, cy); c.rotate(rot)
    c.setStrokeColor(INK); c.setLineWidth(width)
    if fill:
        c.setFillColor(COLORS.get(fill, fill) if isinstance(fill, str) else fill)
    n = len(pts)

    def toward(p, q, d):
        L = math.hypot(q[0] - p[0], q[1] - p[1])
        return (p[0] + (q[0] - p[0]) * d / L, p[1] + (q[1] - p[1]) * d / L)
    path = c.beginPath()
    for i in range(n):
        prev, cur, nxt = pts[i - 1], pts[i], pts[(i + 1) % n]
        a, b = toward(cur, prev, r), toward(cur, nxt, r)
        (path.moveTo if i == 0 else path.lineTo)(*a)
        path.curveTo(cur[0], cur[1], cur[0], cur[1], *b)
    path.close()
    c.drawPath(path, stroke=1, fill=1 if fill else 0)
    c.restoreState()


def open_poly(c, pts, cx, cy, gap, color, rot=0, width=9):
    """A triangle-like outline whose last side stops short, so the shape is not closed."""
    c.saveState(); c.translate(cx, cy); c.rotate(rot)
    c.setStrokeColor(COLORS.get(color, color)); c.setLineWidth(width); c.setLineCap(1); c.setLineJoin(1)
    p0, p1 = pts[-1], pts[0]
    L = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    end = (p1[0] + (p0[0] - p1[0]) * gap / L, p1[1] + (p0[1] - p1[1]) * gap / L)
    path = c.beginPath(); path.moveTo(*pts[0])
    for q in pts[1:]:
        path.lineTo(*q)
    path.lineTo(p0[0] + (p1[0] - p0[0]) * (1 - gap / L), p0[1] + (p1[1] - p0[1]) * (1 - gap / L))
    c.drawPath(path, stroke=1, fill=0)
    c.restoreState()


def open_circle(c, cx, cy, r, color, width=9):
    c.setStrokeColor(COLORS.get(color, color)); c.setLineWidth(width); c.setLineCap(1)
    p = c.beginPath(); p.arc(cx - r, cy - r, cx + r, cy + r, startAng=60, extent=300)
    c.drawPath(p, stroke=1, fill=0)
    c.setLineCap(0); c.setLineWidth(1); c.setStrokeColor(INK)


def shape_cards_spec():
    """Pages of (label, draw(c, cx, cy)). Labels starting with NOT are non-examples."""
    I = inch
    S = lambda kind, size, col, rot=0: (lambda c, x, y: shape(c, kind, x, y, size * I, fill=col, rotate=rot))
    R = lambda kind, w, h, col, rot=0: (lambda c, x, y: shape2(c, kind, x, y, w * I, h * I, rot, fill=col))
    return [
        ("Circles", [("CIRCLE", S("circle", 1.9, "red")), ("CIRCLE", S("circle", 0.9, "blue")),
                     ("CIRCLE", S("circle", 1.5, "yellow")), ("CIRCLE", S("circle", 0.6, "green")),
                     ("NOT A CIRCLE", R("ellipse", 2.5, 1.3, "purple")),
                     ("NOT A CIRCLE", lambda c, x, y: open_circle(c, x, y, 0.8 * I, "orange"))]),
        ("Squares", [("SQUARE", S("square", 1.7, "blue")), ("SQUARE", S("square", 0.8, "red")),
                     ("SQUARE", S("square", 1.3, "green", 45)), ("SQUARE", S("square", 1.4, "yellow", 20)),
                     ("SQUARE", S("square", 0.9, "purple", 45)),
                     ("NOT A SQUARE", R("rect", 2.6, 1.0, "pink"))]),
        ("Triangles", [("TRIANGLE", S("triangle", 2.0, "green")), ("TRIANGLE", S("triangle", 1.0, "yellow")),
                       ("TRIANGLE", S("triangle", 1.8, "red", 180)), ("TRIANGLE", S("triangle", 1.7, "purple", 90)),
                       ("TRIANGLE", S("triangle", 1.7, "orange", 30)), ("TRIANGLE", R("rtri", 1.7, 1.7, "blue"))]),
        ("Odd Triangles", [("TRIANGLE", R("tri", 0.8, 2.1, "green")), ("TRIANGLE", R("tri", 0.7, 2.3, "blue", 70)),
                           ("TRIANGLE", R("tri", 2.8, 0.8, "yellow")),
                           ("NOT A TRIANGLE", lambda c, x, y: rounded_poly(c, tri_points(2.0 * I, 1.8 * I), x, y,
                                                                         0.62 * I, fill="red")),
                           ("NOT A TRIANGLE", lambda c, x, y: open_poly(c, tri_points(2.0 * I, 1.8 * I), x, y,
                                                                      0.45 * I, "purple")),
                           ("NOT A TRIANGLE", lambda c, x, y: rounded_poly(
                               c, [(-1.1 * I, -0.8 * I), (1.1 * I, -0.8 * I), (0.45 * I, 0.8 * I), (-0.45 * I, 0.8 * I)],
                               x, y, 1, fill="orange"))]),
        ("Rectangles", [("RECTANGLE", R("rect", 2.6, 1.3, "orange")), ("RECTANGLE", R("rect", 1.0, 1.9, "blue")),
                        ("RECTANGLE", R("rect", 2.8, 0.6, "green")), ("RECTANGLE", S("rectangle", 1.6, "red", 30)),
                        ("RECTANGLE", R("rect", 1.6, 1.0, "pink")),
                        ("NOT A RECTANGLE", lambda c, x, y: rounded_poly(
                            c, [(-1.2 * I, -0.65 * I), (1.2 * I, -0.65 * I), (1.2 * I, 0.65 * I), (-1.2 * I, 0.65 * I)],
                            x, y, 0.55 * I, fill="purple"))]),
    ]


def build_shape_cards():
    notes = {
        "Circles": "Shapes come in many sizes, colors and turns. Cards that say NOT are non-examples: "
                   "Is this a circle? How do you know? (It is stretched; it has a gap.) Sort by shape, not color.",
        "Squares": "A turned square is still a square. Turn a card on the table to show it. The long card is "
                   "not a square: two sides are long and two are short.",
        "Triangles": "Triangles pointing up, down and tipped over are all triangles: 3 sides, 3 corners. "
                     "For checks, use the upright cards; the tipped ones are for talking.",
        "Odd Triangles": "Long, thin and flat triangles are still triangles. The NOT cards: round corners, "
                         "a gap in the sides, or 4 sides. Count the sides and feel the corners together.",
        "Rectangles": "Rectangles can be long, tall and turned. The NOT card has no pointy corners. "
                      "Run a finger around each one: side, corner, side, corner.",
    }
    pages = []
    for name, cards in shape_cards_spec():
        def draw(c, top, cards=cards):
            for cell, (lab, fn) in zip(card_grid(c, top), cards):
                x, y, cw, ch = cell
                cut_box(c, x, y, cw, ch)
                fn(c, x + cw / 2, y + 30 + (ch - 30) / 2)
                c.setLineWidth(1); c.setStrokeColor(INK); c.setLineCap(0)
                label(c, lab, x + cw / 2, y + 12, 14, SOFT)
        pages.append(Page(f"{name[:-1]} Cards", notes[name], draw))
    lines = ["**Examples and non-examples (NOT cards)**",
             "CIRCLE: round all the way, no corners. NOT: an oval (stretched), an open circle (a gap).",
             "SQUARE: 4 sides all the same, 4 corners, even when turned. NOT: a long rectangle.",
             "TRIANGLE: 3 straight sides, 3 corners, closed, any size or turn, even long and thin.",
             "NOT A TRIANGLE: round corners; sides that do not meet; 4 sides.",
             "RECTANGLE: 4 sides, 4 square corners, any turn. NOT: round corners.", "",
             "**How to use them**",
             "Start with 2 shapes. Add one turned card and one NOT card each time you play.",
             "Ask: Is this a triangle? How do you know? Help them count sides and touch corners.",
             "Pre-K 3 checks use the usual upright shapes only. Turned and NOT cards are for looking and talking.",
             "Bring out only the NOT cards for the shape you are on, so your child is never guessing at everything."]
    pages.append(list_page("Shape Card Guide", "Keep this page with the cards. It says why each NOT card is "
                           "not that shape, in words you can use with them.", lines, 12.5))
    return pages


SHAPE_PICTURES = {
    "House": [("rect", 0, -1.2, 3.6, 3.6, 0, "yellow"), ("tri", 0, 1.7, 4.4, 2.2, 0, "red"),
              ("rect", 0.8, -2.1, 1.0, 1.8, 0, "brown"), ("rect", -0.9, -0.6, 1.0, 1.0, 0, "blue")],
    "Rocket": [("rect", 0, -0.4, 1.8, 4.0, 0, "gray"), ("tri", 0, 2.4, 1.8, 1.6, 0, "red"),
               ("tri", -1.4, -1.7, 1.0, 1.4, 0, "blue"), ("tri", 1.4, -1.7, 1.0, 1.4, 0, "blue"),
               ("ellipse", 0, 0.5, 1.0, 1.0, 0, "yellow"), ("tri", 0, -2.95, 1.0, 1.1, 180, "orange")],
    "Snowman": [("ellipse", 0, -2.0, 3.0, 3.0, 0, "#e5f0ff"), ("ellipse", 0, 0.55, 2.2, 2.2, 0, "#e5f0ff"),
                ("ellipse", 0, 2.25, 1.5, 1.5, 0, "#e5f0ff"), ("rect", 0, 3.1, 2.0, 0.35, 0, "purple"),
                ("rect", 0, 3.75, 1.2, 1.0, 0, "purple")],
    "Cat": [("ellipse", 0, -1.6, 3.0, 3.0, 0, "orange"), ("ellipse", 0, 0.85, 2.2, 2.2, 0, "orange"),
            ("tri", -0.65, 2.15, 0.8, 0.9, 0, "orange"), ("tri", 0.65, 2.15, 0.8, 0.9, 0, "orange"),
            ("rect", 1.85, -1.6, 0.45, 2.2, 25, "brown")],
}


def _col(col):
    return COLORS.get(col, HexColor(col) if col.startswith("#") else col)


def build_shape_pieces():
    I = inch
    pages = []
    for name, pieces in SHAPE_PICTURES.items():
        # bounding box in inches
        xs, ys = [], []
        for k, x, y, w, h, rot, col in pieces:
            r = max(w, h) / 2 if rot else None
            hw, hh = (r, r) if r else (w / 2, h / 2)
            xs += [x - hw, x + hw]; ys += [y - hh, y + hh]
        bw, bh = max(xs) - min(xs), max(ys) - min(ys)
        mx, my = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2

        def mat(c, top, pieces=pieces, bw=bw, bh=bh, mx=mx, my=my):
            w, _ = c._pagesize
            avail_h, avail_w = top - BOTTOM - 20, w - 2 * MARGIN - 20
            sc = min(1.0, avail_h / (bh * I), avail_w / (bw * I))
            cx, cy = w / 2 - mx * I * sc, (top + BOTTOM) / 2 - my * I * sc
            for k, x, y, pw, ph, rot, col in pieces:
                shape2(c, k, cx + x * I * sc, cy + y * I * sc, pw * I * sc, ph * I * sc, rot,
                       fill=tint(_col(col), 0.75), stroke=SOFT, width=3)
            c._k1_scale = sc

        def piece_page(c, top, pieces=pieces, bw=bw, bh=bh):
            w, _ = c._pagesize
            avail_h, avail_w = top - BOTTOM - 20, w - 2 * MARGIN - 20
            sc = min(1.0, avail_h / (bh * I), avail_w / (bw * I))
            # shelf packing, unrotated, biggest first
            order = sorted(pieces, key=lambda p: -p[4])
            pad = 0.3 * I
            x, y_top, shelf = MARGIN + 10, top - 10, 0
            for k, _, _, pw, ph, rot, col in order:
                W, H = pw * I * sc, ph * I * sc
                if x + W > w - MARGIN:
                    x, y_top, shelf = MARGIN + 10, y_top - shelf - pad, 0
                if y_top - H < BOTTOM:
                    WARN.append(f"shape pieces for {name} run off the page")
                shape2(c, k, x + W / 2, y_top - H / 2, W, H, 0, fill=_col(col), stroke=None)
                shape2(c, k, x + W / 2, y_top - H / 2, W, H, 0, fill=None, stroke=SOFT, width=1.2, dash=(6, 4))
                x += W + pad
                shelf = max(shelf, H)
        pages.append(Page(f"Shape Picture: {name}", "The guide mat. Your child puts each cut-out shape on top of the "
                          "shape that matches. Name the shapes as your child goes: a triangle for the roof.", mat, cut=False))
        pages.append(Page(f"{name} Pieces", "Cut on the dashed line around each shape (the same size as the mat). "
                          "Later, let them build the picture without the mat, or make their own.", piece_page))
    return pages


COLOR_CARDS = {
    "red": ["apple", "strawberry", "tomato", "firetruck"],
    "blue": ["whale", "jeans", "dolphin", "drop"],
    "yellow": ["banana", "lemon", "chick", "star"],
    "green": ["frog", "broccoli", "turtle", "cactus"],
}


def build_color_sort_mats():
    def mat(a, b):
        def draw(c, top):
            w, _ = c._pagesize
            bw = (w - 2 * MARGIN - 0.4 * inch) / 2
            bh = top - BOTTOM
            for i, col in enumerate((a, b)):
                x = MARGIN + i * (bw + 0.4 * inch)
                c.setFillColor(tint(COLORS[col], 0.82)); c.setStrokeColor(COLORS[col]); c.setLineWidth(10)
                c.roundRect(x + 5, BOTTOM + 5, bw - 10, bh - 10, 18, stroke=1, fill=1)
                c.setLineWidth(1)
                c.setFillColor(COLORS[col]); c.circle(x + bw / 2, BOTTOM + bh - 0.85 * inch, 0.45 * inch, stroke=0, fill=1)
                label(c, col.upper(), x + bw / 2, BOTTOM + bh - 1.75 * inch, 28,
                      COLORS[col] if col != "yellow" else HexColor("#b08900"))
        return draw

    items = [(p, p.upper() if p != "drop" else "WATER") for col in COLOR_CARDS for p in COLOR_CARDS[col]]
    marks = [COLORS[col] for col in COLOR_CARDS for _ in COLOR_CARDS[col]]
    pages = [Page("Color Sort Mat: Red, Blue", "Lay the mat flat. Your child puts each picture card on the mat of its "
                  "color. Start with just 2 colors and 4 cards.", mat("red", "blue"), cut=False, land=True),
             Page("Color Sort Mat: Yellow, Green", "The second mat. Use it on its own, or put both mats out "
                  "for a 4-color sort once 2 colors are easy.", mat("yellow", "green"), cut=False, land=True)]
    pages += picture_card_pages("Color Picture Cards", "Picture cards for the mats. The corner dot shows the "
                                "color, so you can check. Real toys work well too.", items,
                                "More picture cards. The words are for you to read.", marks)
    return pages


def pair_rows(title, note, pairs, more_note, size_pairs=None):
    """Pairs of picture cards, one pair per row."""
    pages = []
    for p in range(0, len(pairs), 3):
        chunk = pairs[p:p + 3]

        def draw(c, top, chunk=chunk):
            grid = card_grid(c, top)
            for r, pr in enumerate(chunk):
                for k in range(2):
                    nm, lab, frac = pr[k]
                    pic_card(c, grid[r * 2 + k], nm, lab, frac)
        n = p // 3
        pages.append(Page(title if n == 0 else f"{title} {n + 1}", note if n == 0 else more_note, draw))
    return pages


def build_same_different_cards():
    names = ["dog", "cat", "fish", "apple", "banana", "car", "ball", "star", "sun", "duck", "house", "tree"]
    pairs = [((n, n.upper(), 0.66), (n, n.upper(), 0.66)) for n in names]
    pages = pair_rows("Matching Pairs", "Each row is a matching pair. Start with 2 or 3 pairs face up: "
                      "Find the one that is the same. Later, play memory face down with 3 to 4 pairs.", pairs,
                      "Print on cardstock so the pictures do not show through when the cards are face down.")
    return pages


def build_big_little_cards():
    names = ["elephant", "dog", "apple", "ball", "house", "teddy", "car", "tree", "duck"]
    pairs = [((n, "BIG", 0.8), (n, "LITTLE", 0.26)) for n in names]
    return pair_rows("Big and Little", "Each row shows the same picture big and little. "
                     "Ask: Which one is big? Which one is little? Then mix them up and find the pairs.", pairs,
                     "Mix the cards and sort them into a big pile and a little pile.")


def build_heavy_light_cards():
    pairs = [("elephant", "feather"), ("rock", "leaf"), ("truck", "balloon"), ("hippo", "butterfly"),
             ("bear", "bee"), ("whale", "fish")]
    rows = [((a, a.upper(), 0.7), (b, b.upper(), 0.7)) for a, b in pairs]
    return pair_rows("Heavy and Light", "Heavy on the left, light on the right. Talk about each pair: "
                     "Could you lift it? Then hold two real things, one in each hand: Which is heavier?", rows,
                     "Pretend to lift each one: heavy is slow and hard, light is easy and floaty.")


def snake_strip(c, x, y, L, H, col):
    c.setFillColor(col); c.setStrokeColor(INK); c.setLineWidth(2)
    c.roundRect(x, y, L - H * 0.3, H, H / 2, stroke=1, fill=1)
    c.circle(x + L - H * 0.55, y + H / 2, H * 0.55, stroke=1, fill=1)
    c.setFillColor(white); c.circle(x + L - H * 0.4, y + H * 0.68, H * 0.13, stroke=0, fill=1)
    c.setFillColor(INK); c.circle(x + L - H * 0.36, y + H * 0.68, H * 0.06, stroke=0, fill=1)
    c.setFillColor(tint(col, 0.5))
    k = x + H * 0.6
    while k < x + L - H * 1.4:
        c.circle(k, y + H / 2, H * 0.14, stroke=0, fill=1)
        k += H * 0.7
    c.setFillColor(INK); c.setLineWidth(1)


def train_strip(c, x, y, cars, H):
    e = H * 1.2
    pic(c, "train", x, y + (H - e) / 2 + 4, e)
    cw = H * 1.05
    for i in range(cars):
        cx = x + e + 6 + i * (cw + 6)
        col = [COLORS["red"], COLORS["blue"], COLORS["yellow"], COLORS["green"]][i % 4]
        c.setFillColor(col); c.setStrokeColor(INK); c.setLineWidth(2)
        c.roundRect(cx, y + H * 0.25, cw, H * 0.65, 5, stroke=1, fill=1)
        c.setFillColor(INK)
        c.circle(cx + cw * 0.25, y + H * 0.22, H * 0.12, stroke=0, fill=1)
        c.circle(cx + cw * 0.75, y + H * 0.22, H * 0.12, stroke=0, fill=1)
        if i:
            c.line(cx - 6, y + H * 0.45, cx, y + H * 0.45)
    c.setLineWidth(1)
    return e + 6 + cars * (cw + 6) - 6


def pencil_strip(c, x, y, L, H, col):
    tip = H * 1.1
    c.setStrokeColor(INK); c.setLineWidth(2)
    c.setFillColor(COLORS["pink"]); c.roundRect(x, y, H * 0.5, H, 5, stroke=1, fill=1)
    c.setFillColor(COLORS["gray"]); c.rect(x + H * 0.5, y, H * 0.3, H, stroke=1, fill=1)
    c.setFillColor(col); c.rect(x + H * 0.8, y, L - H * 0.8 - tip, H, stroke=1, fill=1)
    p = c.beginPath(); p.moveTo(x + L - tip, y); p.lineTo(x + L, y + H / 2); p.lineTo(x + L - tip, y + H); p.close()
    c.setFillColor(HexColor("#f5d6a8")); c.drawPath(p, stroke=1, fill=1)
    p = c.beginPath(); p.moveTo(x + L - tip * 0.3, y + H * 0.35); p.lineTo(x + L, y + H / 2)
    p.lineTo(x + L - tip * 0.3, y + H * 0.65); p.close()
    c.setFillColor(INK); c.drawPath(p, stroke=0, fill=1)
    c.setLineWidth(1)


def build_long_short_strips():
    I = inch
    H = 0.85 * I

    def strips(kind):
        def draw(c, top):
            lengths = {"snake": [7.0, 5.0, 3.0, 1.6], "pencil": [7.0, 5.2, 3.6, 2.2], "train": [6, 4, 2, 1]}[kind]
            cols = [COLORS["green"], COLORS["purple"], COLORS["orange"], COLORS["blue"]]
            row = (top - BOTTOM - 3 * 12) / 4
            for i, L in enumerate(lengths):
                y = top - (i + 1) * row - i * 12
                yy = y + (row - H) / 2
                x = MARGIN + 0.2 * I
                if kind == "train":
                    length = H * 1.2 + 6 + L * (H * 1.05 + 6) - 6
                    cut_box(c, x - 8, yy - 10, length + 16, H + 20, 8)
                    train_strip(c, x, yy, L, H)
                else:
                    cut_box(c, x - 8, yy - 10, L * I + 16, H + 20, 8)
                    (snake_strip if kind == "snake" else pencil_strip)(c, x, yy, L * I, H, cols[i])
        return draw

    return [
        Page("Long and Short Snakes", "Cut out the snakes. Hold up two: Which one is longer? Line up the ends "
             "first, then look at the other end. That is the fair way to compare.", strips("snake")),
        Page("Long and Short Trains", "Line up two trains at the engine end. Which train is longer? "
             "Which is shorter?", strips("train")),
        Page("Long and Short Pencils", "Compare two pencils with the ends lined up. Then find a real crayon or "
             "spoon that is longer or shorter than a paper pencil.", strips("pencil")),
    ]


def draw_box(c, bx, by, bw, bh, open_top=False):
    d = bw * 0.28
    brown, light, dark = HexColor("#c8924f"), HexColor("#e0b77f"), HexColor("#8f6230")
    c.setStrokeColor(INK); c.setLineWidth(2.5)
    # side face
    p = c.beginPath(); p.moveTo(bx + bw, by); p.lineTo(bx + bw + d, by + d * 0.6)
    p.lineTo(bx + bw + d, by + bh + d * 0.6); p.lineTo(bx + bw, by + bh); p.close()
    c.setFillColor(dark); c.drawPath(p, stroke=1, fill=1)
    # top face
    p = c.beginPath(); p.moveTo(bx, by + bh); p.lineTo(bx + d, by + bh + d * 0.6)
    p.lineTo(bx + bw + d, by + bh + d * 0.6); p.lineTo(bx + bw, by + bh); p.close()
    c.setFillColor(HexColor("#5a3a1a") if open_top else light); c.drawPath(p, stroke=1, fill=1)
    # front face
    c.setFillColor(brown); c.rect(bx, by, bw, bh, stroke=1, fill=1)
    c.setLineWidth(1)


def draw_box_front_only(c, bx, by, bw, bh):
    d = bw * 0.28
    c.setStrokeColor(INK); c.setLineWidth(2.5)
    p = c.beginPath(); p.moveTo(bx + bw, by); p.lineTo(bx + bw + d, by + d * 0.6)
    p.lineTo(bx + bw + d, by + bh + d * 0.6); p.lineTo(bx + bw, by + bh); p.close()
    c.setFillColor(HexColor("#8f6230")); c.drawPath(p, stroke=1, fill=1)
    c.setFillColor(HexColor("#c8924f")); c.rect(bx, by, bw, bh, stroke=1, fill=1)
    c.setLineWidth(1)


def build_position_cards():
    def scene(c, cell, kind):
        x, y, w, h = cell
        cut_box(c, x, y, w, h)
        ground = y + 0.85 * inch
        c.setStrokeColor(LIGHT); c.setLineWidth(3); c.line(x + 12, ground, x + w - 12, ground); c.setLineWidth(1)
        bw, bh = w * 0.44, w * 0.34
        bx = x + (w - bw * 1.28) / 2
        by = ground
        bear = w * 0.4
        if kind == "IN":
            draw_box(c, bx, by, bw, bh, open_top=True)
            pic(c, "teddy", bx + bw * 0.5 - bear / 2 + bw * 0.14, by + bh - bear * 0.3, bear)
            draw_box_front_only(c, bx, by, bw, bh)
        elif kind == "ON":
            draw_box(c, bx, by, bw, bh)
            pic(c, "teddy", bx + bw / 2 - bear / 2 + bw * 0.14, by + bh + bw * 0.12, bear)
        elif kind == "UNDER":
            leg = bear * 1.05
            c.setFillColor(HexColor("#9ca3af")); c.setStrokeColor(INK); c.setLineWidth(2)
            c.rect(bx, by, bw * 0.16, leg, stroke=1, fill=1)
            c.rect(bx + bw * 0.84, by, bw * 0.16, leg, stroke=1, fill=1)
            c.setLineWidth(1)
            pic(c, "teddy", bx + bw / 2 - bear * 0.8 / 2, by, bear * 0.8)
            draw_box(c, bx, by + leg, bw, bh * 0.8)
        elif kind == "NEXT TO":
            draw_box(c, x + w * 0.06, by, bw, bh)
            pic(c, "teddy", x + w * 0.63, by, w * 0.33)
        elif kind == "BEHIND":
            pic(c, "teddy", bx + bw * 0.75, by + bh * 0.35, bear * 1.05)
            draw_box(c, bx, by, bw, bh)
        elif kind == "IN FRONT OF":
            draw_box(c, bx, by + bh * 0.25, bw, bh)
            pic(c, "teddy", bx + bw / 2 - bear / 2, by - bear * 0.12, bear)
        label(c, kind, x + w / 2, y + 0.3 * inch, 18)

    kinds = ["IN", "ON", "UNDER", "NEXT TO", "BEHIND", "IN FRONT OF"]

    def p1(c, top):
        for cell, k in zip(card_grid(c, top, "big"), kinds[:4]):
            scene(c, cell, k)

    def p2(c, top):
        for cell, k in zip(card_grid(c, top, "big"), kinds[4:]):
            scene(c, cell, k)

    return [Page("Position Cards", "Show a card and say: The bear is IN the box. Then your child copies it with a real "
                 "toy and a box. Use in, on, under first; the rest come in unit 7.", p1),
            Page("Position Cards 2", "Behind: the box hides part of the bear. In front of: the bear is closer "
                 "to you than the box.", p2)]


PATTERNS = [  # (A, B, index of the missing cell)
    ("apple", "banana", 5), (("circle", "red"), ("circle", "blue"), 3), ("star", "moon", 5),
    ("dog", "cat", 2), ("sun", "cloud", 4), (("square", "yellow"), ("square", "green"), 1),
    ("car", "bus", 5), ("frog", "duck", 3)]


def pattern_item(c, item, x, y, s):
    if isinstance(item, tuple):
        shape(c, item[0], x + s / 2, y + s / 2, s * 0.65, fill=item[1], width=2)
        if item == ("circle", "blue"):      # red and blue print as the same gray, so blue has a white middle
            shape(c, item[0], x + s / 2, y + s / 2, s * 0.28, fill=white, width=2)
    else:
        pic(c, item, x + s * 0.12, y + s * 0.12, s * 0.76)


def build_pattern_strips():
    I = inch
    s = 1.12 * I

    def strips(chunk):
        def draw(c, top):
            w, _ = c._pagesize
            row = (top - BOTTOM) / 4
            for i, (a, b, miss) in enumerate(chunk):
                y = top - (i + 1) * row + (row - s) / 2
                x0 = (w - 6 * s) / 2
                cut_box(c, x0 - 8, y - 8, 6 * s + 16, s + 16, 8)
                c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
                for k in range(6):
                    c.rect(x0 + k * s, y, s, s)
                c.setLineWidth(1)
                for k in range(6):
                    if k == miss:
                        c.setStrokeColor(SOFT); c.setDash(4, 4); c.setLineWidth(2)
                        c.rect(x0 + k * s + 8, y + 8, s - 16, s - 16); c.setDash(); c.setLineWidth(1)
                        label(c, "?", x0 + k * s + s / 2, y + s / 2 - 12, 34, LIGHT)
                    else:
                        pattern_item(c, a if k % 2 == 0 else b, x0 + k * s, y, s)
                start_dot(c, x0 - 20, y + s / 2, 7)
        return draw

    def pieces(c, top):
        w, _ = c._pagesize
        cols = 4
        items = []
        for a, b, _ in PATTERNS:
            items += [a, b]
        rows = math.ceil(len(items) / cols)
        x0 = (w - cols * s) / 2
        y0 = top - 10 - rows * s
        cut_grid(c, x0, y0, cols, rows, s, s)
        for i, it in enumerate(items):
            r, k = divmod(i, cols)
            pattern_item(c, it, x0 + k * s, y0 + (rows - 1 - r) * s, s)

    return [Page("Pattern Strips", "Read the strip from the green dot, left to right: apple, banana, apple, "
                 "banana... What comes next? Your child finds the missing piece and puts it on the ?.",
                 strips(PATTERNS[:4])),
            Page("Pattern Strips 2", "Some pieces are missing in the middle. Read it aloud together in a "
                 "sing-song voice to hear what is missing.", strips(PATTERNS[4:])),
            Page("Pattern Pieces", "Loose pieces for every strip, 2 for each. Your child chooses between the two. "
                 "Later they can make their own AB pattern with them.", pieces)]


# ============================================================ routines, movement games, feelings, reading
SCHEDULE = [("WAKE UP", ["clock", "sun"]), ("EAT", ["bowl", "spoon"]), ("PLAY", ["teddy", "ball"]),
            ("BOOK", ["book"]), ("OUTSIDE", ["tree", "bike"]), ("REST", ["yawn"]),
            ("BATH", ["bath", "soap"]), ("BED", ["bed", "moon"])]


def pics_in_box(c, names, x, y, w, h):
    """One big picture, or two side by side (the second a little smaller), centred in the box."""
    if len(names) == 1:
        s = min(w, h)
        pic(c, names[0], x + (w - s) / 2, y + (h - s) / 2, s)
        return
    s1, s2 = min(w * 0.56, h), min(w * 0.4, h * 0.75)
    gap = (w - s1 - s2) / 3
    pic(c, names[0], x + gap, y + (h - s1) / 2, s1)
    pic(c, names[1], x + 2 * gap + s1, y + (h - s2) / 2 + s1 * 0.1, s2)


def schedule_card(c, x, y, s, lab, names):
    cut_box(c, x, y, s, s, 10)
    if names:
        pics_in_box(c, names, x + 12, y + 34, s - 24, s - 46)
        label(c, lab, x + s / 2, y + 12, fit_font(lab, "Child-Bold", 17, s - 16))
    else:
        label(c, "Draw your own:", x + s / 2, y + s / 2 + 6, 9, SOFT, "K1")
        label(c, "a car ride, a visit, a class", x + s / 2, y + s / 2 - 8, 9, SOFT, "K1")


def build_picture_schedule():
    I = inch
    card = 2.2 * I

    def cards(c, top):
        cs = cells(c, 3, 3, top - 4, card, card, gx=0.25 * I, gy=0.2 * I)
        for cell, item in zip(cs, SCHEDULE + [("", None)]):
            schedule_card(c, cell[0], cell[1], card, item[0], item[1])

    def strips(c, top):
        w, _ = c._pagesize
        slot, icon = 2.3 * I, 0.6 * I
        sw = icon + 4 * slot + 0.3 * I
        x0 = (w - sw) / 2
        sh = slot + 0.3 * I
        gap = (top - BOTTOM - 2 * sh) / 3
        for r, sky in enumerate(("sun", "moon")):
            y = top - gap - (r + 1) * sh - r * gap
            cut_box(c, x0, y, sw, sh, 12)
            pic(c, sky, x0 + 0.1 * I, y + sh / 2 - icon / 2 + 0.1 * I, icon - 0.05 * I)
            start_dot(c, x0 + icon / 2 + 0.05 * I, y + sh / 2 - 0.45 * I, 9)
            for k in range(4):
                sx = x0 + icon + 0.15 * I + k * slot
                c.setFillColor(HexColor("#f4f4f4")); c.setStrokeColor(LIGHT); c.setLineWidth(2)
                c.roundRect(sx + 0.05 * I, y + 0.2 * I, slot - 0.1 * I, slot - 0.1 * I, 10, stroke=1, fill=1)
            c.setLineWidth(1); c.setFillColor(INK)
        arrow(c, x0 + icon + 0.4 * I, top - gap / 2 + 2, x0 + sw - 0.4 * I, top - gap / 2 + 2, width=3, color=SOFT)

    return [Page("Picture Schedule Cards", "Our day in pictures. Cut out the cards (laminate if you can). Each "
                 "morning, lay out 3 or 4 of today's cards in order on the strip, left to right, and say the plan: "
                 "First eat, then play. When a thing is done, your child turns its card over.", cards),
            Page("Picture Schedule Strips", "Two strips of 4: the sun strip for the morning, the moon strip for "
                 "later. Tape them to the fridge or a wall at your child's eye level. A dot of sticky tack on each card "
                 "keeps it in place. Start with 3 cards, not the whole day.", strips, land=True)]


def big_sign(c, x, y, w, h, word, col, names, text_col=white, shape_kind="circle"):
    """A big round (or rounded-square) signal card with a word and a picture."""
    cut_box(c, x, y, w, h, 14)
    d = min(w, h) - 0.5 * inch
    cx, cy = x + w / 2, y + h / 2
    c.setFillColor(COLORS[col] if isinstance(col, str) else col); c.setStrokeColor(INK); c.setLineWidth(5)
    if shape_kind == "circle":
        c.circle(cx, cy, d / 2, stroke=1, fill=1)
    else:
        c.roundRect(cx - d / 2, cy - d / 2, d, d, d * 0.12, stroke=1, fill=1)
    c.setLineWidth(1)
    fs = fit_font(word, "Child-Bold", d * 0.3, d * 0.78)
    big_char(c, word, cx, cy - d * 0.17, fs, color=text_col)
    ps = d * 0.34
    if len(names) == 1:
        pic(c, names[0], cx - ps / 2, cy + d * 0.02, ps)
    else:
        for k, nm in enumerate(names):
            pic(c, nm, cx - ps * 1.05 + k * ps * 1.1, cy + d * 0.02, ps)


def build_stop_go_cards():
    def full(word, col, names, text_col=white):
        def draw(c, top):
            w, _ = c._pagesize
            big_sign(c, MARGIN, BOTTOM + 6, w - 2 * MARGIN, top - BOTTOM - 10, word, col, names, text_col)
        return draw

    def slow_fast(c, top):
        w, _ = c._pagesize
        h = (top - BOTTOM - 16) / 2
        cw = h + 0.2 * inch
        big_sign(c, (w - cw) / 2, top - h, cw, h, "SLOW", HexColor("#fde68a"), ["snail"], INK, "square")
        big_sign(c, (w - cw) / 2, BOTTOM + 4, cw, h, "FAST", HexColor("#bfdbfe"), ["rabbit"], INK, "square")

    return [Page("STOP Card", "Red Light, Green Light. Cut out the circle and tape a paint stick, ruler or "
                 "paper-towel tube to the back. Hold it up high: STOP means freeze. Make the signal big and clear.",
                 full("STOP", "red", ["hand"])),
            Page("GO Card", "GO means walk (or dance) toward you. Switch between STOP and GO slowly at first. "
                 "Make it harder only after your child stops in time about 4 times out of 5.", full("GO", "green", ["run"])),
            Page("SLOW and FAST Cards", "Unit 4 adds these: walk slow like a snail, walk fast like a bunny, and "
                 "STOP still means freeze. In unit 8 your child holds the cards and you move.", slow_fast)]


# Stick-figure poses in a 100 x 100 box (y up). Each: head (x, y), then polylines.
POSES = [
    ("RUN", "run", "Freeze mid-run", (58, 84),
     [[(55, 74), (45, 46)], [(53, 68), (68, 58), (74, 70)], [(53, 68), (36, 60), (28, 50)],
      [(45, 46), (62, 28), (70, 6)], [(45, 46), (32, 26), (16, 24)]]),
    ("STAR", "star", "Arms and legs out wide", (50, 86),
     [[(50, 77), (50, 45)], [(50, 70), (20, 94)], [(50, 70), (80, 94)], [(50, 45), (24, 4)], [(50, 45), (76, 4)]]),
    ("TREE", "tree", "Arms up like branches", (50, 72),
     [[(50, 63), (50, 32)], [(50, 58), (32, 72), (24, 98)], [(50, 58), (68, 72), (76, 98)], [(50, 32), (46, 2)],
      [(50, 32), (54, 2)]]),
    ("FROG", "frog", "Squat low, hands down", (50, 58),
     [[(50, 49), (50, 26)], [(50, 26), (24, 32), (20, 2)], [(50, 26), (76, 32), (80, 2)],
      [(50, 42), (42, 18), (42, 2)], [(50, 42), (58, 18), (58, 2)]]),
    ("BIRD", "bird", "Arms out like wings", (50, 82),
     [[(50, 73), (50, 42)], [(50, 66), (8, 70)], [(50, 66), (92, 70)], [(50, 42), (42, 2)], [(50, 42), (58, 2)]]),
    ("CAT", "cat", "Hands and knees, back up", (14, 44),
     [[(24, 40), (50, 56), (76, 42)], [(26, 42), (26, 2)], [(76, 42), (74, 4), (94, 4)]]),
    ("GIRAFFE", "giraffe", "Reach up tall on tiptoes", (50, 74),
     [[(50, 65), (50, 36)], [(50, 60), (36, 66), (38, 99)], [(50, 60), (64, 66), (62, 99)], [(50, 36), (46, 4), (49, 1)],
      [(50, 36), (54, 4), (57, 1)]]),
    ("MOUSE", "mouse", "Curl up small", (16, 20),
     [[(80, 40), (56, 58), (28, 34)], [(80, 40), (52, 6), (94, 4)], [(32, 36), (44, 12)]]),
]


def stick_figure(c, head, lines, x, y, size, col=INK):
    k = size / 100
    c.setStrokeColor(col); c.setLineWidth(max(3, size / 22)); c.setLineCap(1); c.setLineJoin(1)
    for pl in lines:
        p = c.beginPath(); p.moveTo(x + pl[0][0] * k, y + pl[0][1] * k)
        for q in pl[1:]:
            p.lineTo(x + q[0] * k, y + q[1] * k)
        c.drawPath(p, stroke=1, fill=0)
    c.setFillColor(col)
    c.circle(x + head[0] * k, y + head[1] * k, 9 * k, stroke=0, fill=1)
    c.setLineCap(0); c.setLineJoin(0); c.setLineWidth(1); c.setFillColor(INK); c.setStrokeColor(INK)


def build_pose_cards():
    pages = []
    for p in range(0, 8, 4):
        chunk = POSES[p:p + 4]

        def draw(c, top, chunk=chunk):
            for cell, (lab, nm, how, head, lines) in zip(card_grid(c, top, "big"), chunk):
                x, y, w, h = cell
                cut_box(c, x, y, w, h)
                s = min(w * 0.36, (h - 70) * 0.4)
                pic(c, nm, x + w / 2 - s / 2, y + h - s - 14, s)
                fs = min(w * 0.6, h - 62 - s - 30)
                stick_figure(c, head, lines, x + w / 2 - fs / 2, y + 62, fs, HexColor("#3b5b8a"))
                label(c, lab, x + w / 2, y + 30, 22)
                label(c, how, x + w / 2, y + 12, 10, SOFT, "K1")
        pages.append(Page("Freeze Pose Cards" if p == 0 else "Freeze Pose Cards 2",
                          "Freeze dance: play music, your child dances; stop the music and hold up a card. Your child freezes "
                          "in that pose. The stick figure shows the pose; you can show it too." if p == 0 else
                          "Unit 2: you call a pose. Unit 7: show the card instead. Make it harder only after "
                          "your child freezes in time about 4 times out of 5.", draw))
    return pages


FEELINGS = [("HAPPY", HexColor("#fde047")), ("SAD", HexColor("#93c5fd")),
            ("MAD", HexColor("#fca5a5")), ("SCARED", HexColor("#d8b4fe"))]


def feeling_face(c, kind, cx, cy, r):
    """A simple drawn face: happy, sad, mad or scared."""
    col = dict(FEELINGS)[kind]
    lw = max(2, r / 18)
    c.setFillColor(col); c.setStrokeColor(INK); c.setLineWidth(lw * 1.3)
    c.circle(cx, cy, r, stroke=1, fill=1)
    c.setLineWidth(lw); c.setLineCap(1)
    ex, ey, er = r * 0.36, r * 0.18, r * 0.09

    def mouth(y0, depth, width=0.42):
        p = c.beginPath(); p.moveTo(cx - r * width, cy + y0)
        p.curveTo(cx - r * width * 0.5, cy + y0 - depth, cx + r * width * 0.5, cy + y0 - depth, cx + r * width, cy + y0)
        c.drawPath(p, stroke=1, fill=0)
    c.setFillColor(INK)
    if kind == "SCARED":
        for sx in (-1, 1):
            c.setFillColor(white); c.circle(cx + sx * ex, cy + ey, er * 2.1, stroke=1, fill=1)
            c.setFillColor(INK); c.circle(cx + sx * ex, cy + ey, er * 0.9, stroke=0, fill=1)
            p = c.beginPath(); p.moveTo(cx + sx * ex - er * 1.8, cy + ey + er * 3.4)
            p.curveTo(cx + sx * ex - er, cy + ey + er * 4.6, cx + sx * ex + er, cy + ey + er * 4.6,
                      cx + sx * ex + er * 1.8, cy + ey + er * 3.4)
            c.drawPath(p, stroke=1, fill=0)
        c.setFillColor(INK); c.ellipse(cx - r * 0.14, cy - r * 0.55, cx + r * 0.14, cy - r * 0.2, stroke=0, fill=1)
    else:
        for sx in (-1, 1):
            c.circle(cx + sx * ex, cy + ey, er * 1.15, stroke=0, fill=1)
        if kind == "HAPPY":
            mouth(-r * 0.22, r * 0.42)
            c.setFillColor(HexColor("#fb923c"))
            for sx in (-1, 1):
                c.circle(cx + sx * r * 0.58, cy - r * 0.18, r * 0.1, stroke=0, fill=1)
        elif kind == "SAD":
            mouth(-r * 0.52, -r * 0.24, 0.32)
            for sx in (-1, 1):   # brows high in the middle
                c.line(cx + sx * (ex - er * 2.2), cy + ey + er * 2.4, cx + sx * (ex + er * 1.8), cy + ey + er * 1.6)
            c.setFillColor(HexColor("#2563eb"))
            tx, ty = cx + ex + er * 0.3, cy + ey - er * 3.2
            p = c.beginPath(); p.moveTo(tx, ty + er * 1.8)
            p.curveTo(tx + er * 1.2, ty, tx + er * 0.8, ty - er * 1.1, tx, ty - er * 1.1)
            p.curveTo(tx - er * 0.8, ty - er * 1.1, tx - er * 1.2, ty, tx, ty + er * 1.8)
            c.drawPath(p, stroke=0, fill=1)
        elif kind == "MAD":
            mouth(-r * 0.5, -r * 0.16, 0.34)
            c.setLineWidth(lw * 1.6)
            for sx in (-1, 1):   # brows pulled down in the middle
                c.line(cx + sx * (ex - er * 2.0), cy + ey + er * 1.4, cx + sx * (ex + er * 2.0), cy + ey + er * 3.2)
    c.setLineCap(0); c.setLineWidth(1); c.setFillColor(INK); c.setStrokeColor(INK)


def build_feelings_faces():
    def two(a, b):
        def draw(c, top):
            w, _ = c._pagesize
            h = (top - BOTTOM - 14) / 2
            for i, kind in enumerate((a, b)):
                x, y = MARGIN + 0.5 * inch, top - (i + 1) * h - i * 14
                cw = w - 2 * MARGIN - 1.0 * inch
                cut_box(c, x, y, cw, h, 14)
                r = min(cw, h - 60) / 2 - 8
                feeling_face(c, kind, x + cw / 2, y + 56 + r, r)
                label(c, kind, x + cw / 2, y + 16, 30)
        return draw

    def strip(c, top):
        w, _ = c._pagesize
        sh = (top - BOTTOM - 30) / 2
        for r in range(2):
            y = top - (r + 1) * sh - r * 30
            cut_box(c, MARGIN, y, w - 2 * MARGIN, sh, 14)
            cell = (w - 2 * MARGIN) / 4
            fr = min(cell, sh - 50) / 2 - 10
            for k, (kind, _) in enumerate(FEELINGS):
                cx = MARGIN + cell * (k + 0.5)
                feeling_face(c, kind, cx, y + 44 + fr + 6, fr)
                label(c, kind, cx, y + 14, 20)

    return [Page("Happy and Sad", "One feeling word for each of units 1 to 4: happy, then sad, mad, "
                 "scared. Show a face and make it together in a mirror: Show me happy. Name it in a book too: "
                 "How does she feel?", two("HAPPY", "SAD")),
            Page("Mad and Scared", "All feelings are OK; what we do with them matters. When your child "
                 "says mad or scared, name it for them (You look mad) and offer a breath or a hug.",
                 two("MAD", "SCARED")),
            Page("Feelings Check-In Strips", "The 10-second check-in at the start of every lesson: How do you feel "
                 "today? Your child points or clips a clothespin on a face. Every answer is fine. Sad or mad gets a "
                 "breath or: Tell your grown-up. Two strips: one for the table, one for the fridge.", strip,
                 land=True)]


def turtle_shell(c, cx, cy, w):
    """A turtle tucked into its shell: a green dome, no head or legs showing."""
    h = w * 0.55
    c.setFillColor(HexColor("#4ade80")); c.setStrokeColor(INK); c.setLineWidth(max(2, w / 40))
    p = c.beginPath(); p.moveTo(cx - w / 2, cy)
    p.curveTo(cx - w / 2, cy + h * 1.3, cx + w / 2, cy + h * 1.3, cx + w / 2, cy); p.close()
    c.drawPath(p, stroke=1, fill=1)
    c.setFillColor(HexColor("#15803d"))
    for dx, dy in ((-0.22, 0.32), (0.22, 0.32), (0, 0.62), (-0.36, 0.08), (0.36, 0.08), (0, 0.22)):
        c.circle(cx + dx * w, cy + dy * h, w * 0.07, stroke=0, fill=1)
    c.setFillColor(HexColor("#a3a3a3"))
    c.roundRect(cx - w * 0.55, cy - w * 0.06, w * 1.1, w * 0.08, w * 0.04, stroke=0, fill=1)
    c.setFillColor(INK); c.setLineWidth(1)


def thought_bubble(c, cx, cy, r):
    c.setFillColor(white); c.setStrokeColor(INK); c.setLineWidth(2)
    c.circle(cx, cy, r, stroke=1, fill=1)
    c.circle(cx - r * 0.9, cy - r * 1.05, r * 0.22, stroke=1, fill=1)
    c.circle(cx - r * 1.25, cy - r * 1.45, r * 0.13, stroke=1, fill=1)
    c.setLineWidth(1)


TURTLE_STEPS = ["I FEEL IT", "STOP", "TUCK AND BREATHE", "COME OUT AND THINK"]
TURTLE_HOW = ["Notice: I feel mad.", "Stop my body.", "Tuck in and take 3 breaths.", "Come out and think."]


def turtle_step(c, i, x, y, w, h, small=False):
    """Picture for Turtle step i (0-3) in the box x, y, w, h."""
    cx, cy = x + w / 2, y + h / 2
    s = min(w, h)
    if i == 0:
        feeling_face(c, "MAD", cx, cy, s * 0.4)
    elif i == 1:
        c.setFillColor(COLORS["red"]); c.setStrokeColor(INK); c.setLineWidth(3)
        c.circle(cx, cy, s * 0.42, stroke=1, fill=1); c.setLineWidth(1)
        big_char(c, "STOP", cx, cy, fit_font("STOP", "Child-Bold", s * 0.3, s * 0.68), color=white)
    elif i == 2:
        turtle_shell(c, cx, cy - s * 0.2, s * 0.8)
        # the 3 breath numerals stay at the K1 minimum (24 pt) even on the small fridge strip
        fs = max(24, s * 0.12)
        r = max(s * 0.09, fs * 0.6)
        gap = max(s * 0.3, 2 * r + 6)
        by = y + h - r - 1 if small else cy + s * 0.32
        for k in range(3):
            c.setFillColor(HexColor("#bfdbfe")); c.setStrokeColor(SOFT)
            c.circle(cx + (k - 1) * gap, by, r, stroke=1, fill=1)
            big_char(c, str(k + 1), cx + (k - 1) * gap, by, fs)
    else:
        pic(c, "turtle", cx - s * 0.45, cy - s * 0.45, s * 0.6)
        thought_bubble(c, cx + s * 0.25, cy + s * 0.25, s * 0.2)
        from reportlab.lib.utils import ImageReader
        path = emoji_png("\U0001F4A1")      # light bulb: an idea
        b = s * 0.24
        c.drawImage(path, cx + s * 0.25 - b / 2, cy + s * 0.25 - b / 2, b, b, mask="auto")


def build_calm_cards():
    I = inch

    def breathing(c, top):
        w, _ = c._pagesize
        ch = 4.0 * I
        x, y, cw = MARGIN, top - ch, w - 2 * MARGIN
        cut_box(c, x, y, cw, ch, 14)
        half = cw / 2
        for k, (nm, word, how) in enumerate((("flower", "SMELL THE FLOWER", "Breathe in slowly through your nose"),
                                             ("candle", "BLOW THE CANDLE", "Blow out slowly, a long soft puff"))):
            hx = x + k * half
            pic(c, nm, hx + half / 2 - 1.1 * I, y + 1.05 * I, 2.2 * I)
            label(c, word, hx + half / 2, y + 0.6 * I, fit_font(word, "Child-Bold", 22, half - 20))
            label(c, how, hx + half / 2, y + 0.3 * I, 10, SOFT, "K1")
        arrow(c, x + half - 0.5 * I, y + ch / 2 + 0.2 * I, x + half + 0.5 * I, y + ch / 2 + 0.2 * I, color=SOFT)
        # the fridge strip: all 4 turtle steps small, in order
        sh = 3.1 * I
        sy = y - 0.35 * I - sh
        if sy < BOTTOM:
            WARN.append("calm cards strip runs off the page")
        cut_box(c, x, sy, cw, sh, 12)
        cell = cw / 4
        for i in range(4):
            # step number badge in the top corner (24 pt, as on the big cards), picture below it
            turtle_step(c, i, x + i * cell + 0.2 * I, sy + 0.6 * I, cell - 0.4 * I, sh - 0.6 * I - 54, small=True)
            c.setFillColor(HexColor("#e5e7eb")); c.circle(x + i * cell + 26, sy + sh - 24, 17, stroke=0, fill=1)
            big_char(c, str(i + 1), x + i * cell + 26, sy + sh - 24, 24)
            label(c, TURTLE_STEPS[i], x + i * cell + cell / 2, sy + 0.25 * I,
                  fit_font(TURTLE_STEPS[i], "Child-Bold", 13, cell - 12))

    def steps(c, top):
        for i, cell in enumerate(card_grid(c, top, "big")):
            x, y, w, h = cell
            cut_box(c, x, y, w, h)
            turtle_step(c, i, x + 0.3 * I, y + 0.95 * I, w - 0.6 * I, h - 1.4 * I)
            c.setFillColor(HexColor("#e5e7eb")); c.circle(x + 26, y + h - 26, 17, stroke=0, fill=1)
            big_char(c, str(i + 1), x + 26, y + h - 26, 24)
            label(c, TURTLE_STEPS[i], x + w / 2, y + 0.45 * I, fit_font(TURTLE_STEPS[i], "Child-Bold", 20, w - 20))
            label(c, TURTLE_HOW[i], x + w / 2, y + 0.2 * I, 10, SOFT, "K1")

    return [Page("Calm Cards: Breathing", "Units 1 and 2: smell the flower (breathe in through the nose), blow "
                 "the candle (breathe out slowly). Practice once a day while your child is calm, not in the middle of a "
                 "meltdown. The strip below is the Turtle, from unit 3: cut it out for the fridge.", breathing),
            Page("Calm Cards: The Turtle", "From unit 3. Tell the turtle story, then act out the 4 steps once a day "
                 "while your child is calm, under a minute. When your child is upset later, show step 1 and do it with them.",
                 steps)]


def build_dialogic_prompt_card():
    I = inch

    def card(c, x, y, w, h, fill=None):
        cut_box(c, x, y, w, h, 10)
        ink = HexColor("#1d4ed8")
        fill = fill or {}
        rows = [("book", "Book of the week:", None),
                ("words", "Target words: say it, explain it, show it, use it today", None),
                ("w1", "1.", None), ("w2", "2.", None), ("w3", "3.", None),
                ("comp", "Finish my line (completion):", "stop before a last word your child knows"),
                ("o1", "Open-ended 1:", "Tell me about this page."),
                ("o2", "Open-ended 2:", "What is happening here?"),
                ("q1", "Who, what or where 1:", "Who is this?"),
                ("q2", "Who, what or where 2:", "Where are they going?")]
        # a blank row with an example prompt gets room for it on its own line under the writing line
        hint_fs, hint_h = 10, 13
        shows = [bool(hint) and key not in fill for key, _, hint in rows]
        below = 0.3 * I + (17 if shows[-1] else 4)
        lead = (h - 0.3 * I - below - hint_h * sum(shows[:-1])) / (len(rows) - 1)
        yy = y + h - 0.3 * I
        lx, line_end = x + 0.2 * I, x + w * 0.64
        for key, text, hint in rows:
            f = "K1-Bold" if key in ("book", "words") else "K1"
            ind = 0.2 * I if key in ("w1", "w2", "w3") else 0
            fs = fit_font(text, f, 9.5, line_end - lx - ind)
            c.setFont(f, fs); c.setFillColor(INK)
            c.drawString(lx + ind, yy, text)
            if key != "words":
                tx = lx + ind + pdfmetrics.stringWidth(text, f, fs) + 8
                if key in fill:
                    c.setFont("K1", fit_font(fill[key], "K1", 9.5, line_end - tx)); c.setFillColor(ink)
                    c.drawString(tx, yy, fill[key]); c.setFillColor(INK)
                else:
                    c.setStrokeColor(LIGHT); c.line(tx, yy - 3, line_end, yy - 3)
                    if hint:
                        hx = lx + 0.2 * I
                        c.setFont("K1", fit_font("e.g. " + hint, "K1", hint_fs, line_end - hx))
                        c.setFillColor(SOFT); c.drawString(hx, yy - 14, "e.g. " + hint)
                        c.setFillColor(INK)
            yy -= lead + (hint_h if hint and key not in fill else 0)
        # PEER box on the right
        bx, bw = x + w * 0.67, w * 0.31
        by, bh = y + 0.2 * I, h - 0.4 * I
        c.setFillColor(HexColor("#f6f6f6")); c.setStrokeColor(LIGHT)
        c.roundRect(bx, by, bw, bh, 8, stroke=1, fill=1)
        c.setFillColor(INK); c.setFont("K1-Bold", 11); c.drawString(bx + 10, by + bh - 20, "PEER, every prompt")
        peer = [("P", "Prompt:", "ask one prompt."), ("E", "Evaluate:", "\"Yes!\" or gently give the word."),
                ("E", "Expand:", "say it back with a little more."), ("R", "Repeat:", "your child says the bigger version.")]
        from reportlab.lib.utils import simpleSplit
        ty = by + bh - 44
        step = min(52, (bh - 122) / 3)   # leaves room for the small lines at the bottom of the box
        for letter, head, body in peer:
            c.setFont("K1-Bold", 16); c.drawString(bx + 10, ty - 4, letter)
            c.setFont("K1-Bold", 9); c.drawString(bx + 30, ty, head)
            c.setFont("K1", 9)
            for j, ln in enumerate(simpleSplit(body, "K1", 9, bw - 40)):
                c.drawString(bx + 30, ty - 12 - 11 * j, ln)
            ty -= step
        c.setFont("K1", 8); c.setFillColor(SOFT)
        for j, ln in enumerate(simpleSplit("Read it 3 times this week. Wait 5 seconds for an answer. "
                                           "Follow your child's lead; stop while it is fun.", "K1", 8, bw - 20)):
            c.drawString(bx + 10, by + 40 - 10 * j, ln)
        c.setFillColor(INK)

    EXAMPLE = {"book": "Goldilocks and the Three Bears (traditional tale)",
               "w1": "porridge: warm, soft breakfast, like oatmeal",
               "w2": "tiny: very, very small", "w3": "just right: not too much, not too little",
               "comp": "Someone's been eating my ___ (porridge)",
               "o1": "What is happening in this picture?", "o2": "What do you think Goldilocks will do?",
               "q1": "Who lives in this house?", "q2": "Where is Baby Bear's chair?"}

    def page(fills):
        def draw(c, top):
            w, _ = c._pagesize
            h = (top - BOTTOM - 14) / 2
            for i, f in enumerate(fills):
                card(c, MARGIN, top - (i + 1) * h - i * 14, w - 2 * MARGIN, h, f)
        return draw

    return [Page("Book Prompt Cards", "One card for each book of the week. Fill it in before the first read and "
                 "tuck it in the book. Pre-K 3 uses only these prompts: finish my line, open-ended, and who, what, "
                 "where. Recall and life-link questions wait for Pre-K 4.", page([None, None])),
            Page("Example Prompt Card", "A filled-in example for a traditional tale, and one more blank. "
                 "Ask one prompt every page or two, not every line. Your child's words count, even one word.",
                 page([EXAMPLE, None]))]


BUILDERS = {
    "name-cards": build_name_cards, "letter-cards": build_letter_cards, "letter-tiles": build_letter_tiles,
    "playdough-mats": build_playdough_mats, "stroke-cards": build_stroke_cards, "sound-cards": build_sound_cards,
    "rhyme-cards": build_rhyme_cards, "syllable-cards": build_syllable_cards,
    "sequence-cards": build_sequence_cards, "story-props": build_story_props, "dot-cards": build_dot_cards,
    "numeral-cards": build_numeral_cards, "counters": build_counters, "counting-mats": build_counting_mats,
    "number-road": build_number_road, "more-fewer-cards": build_more_fewer_cards,
    "shape-cards": build_shape_cards, "shape-pieces": build_shape_pieces,
    "color-sort-mats": build_color_sort_mats, "same-different-cards": build_same_different_cards,
    "big-little-cards": build_big_little_cards, "long-short-strips": build_long_short_strips,
    "heavy-light-cards": build_heavy_light_cards, "position-cards": build_position_cards,
    "pattern-strips": build_pattern_strips,
    "picture-schedule": build_picture_schedule, "stop-go-cards": build_stop_go_cards,
    "pose-cards": build_pose_cards, "feelings-faces": build_feelings_faces, "calm-cards": build_calm_cards,
    "dialogic-prompt-card": build_dialogic_prompt_card,
}


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--name", help="your child's name; also writes name-cards-personal.pdf")
    ap.add_argument("--only", help="comma-separated ids to build")
    ap.add_argument("--personal-dir", help="folder for name-cards-personal.pdf (default: the manipulatives folder)")
    a = ap.parse_args(argv)
    ids = a.only.split(",") if a.only else list(BUILDERS)
    for mid in ids:
        if mid not in BUILDERS:
            sys.exit(f"unknown id: {mid}")
        WARN.clear()
        path, n = write(mid, BUILDERS[mid]())
        print(f"{mid}: {n} pages -> {path}")
        for wmsg in dict.fromkeys(WARN):
            print("   WARNING", wmsg)
    if a.name:
        WARN.clear()
        path, n = write("name-cards", build_name_cards(a.name), name="name-cards-personal", outdir=a.personal_dir)
        print(f"name-cards (personal): {n} pages -> {path}")
        for wmsg in dict.fromkeys(WARN):
            print("   WARNING", wmsg)


if __name__ == "__main__":
    main()
