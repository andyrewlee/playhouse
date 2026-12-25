"""Shared helpers for every K1 printable (lesson pages and manipulatives).

Pictures are Noto Color Emoji glyphs rendered to PNG and cached, using the
same picture names as the shared library in ../../../k2/assets/picture-library.json
plus K1 extras in pictures-k1.json. Every PDF is US Letter, portrait unless noted.

Usage:
    from k1print import *
    c = new_pdf("out.pdf", title="Big and Little")
    page_header(c, "Big and Little", "k1-u03-m2", parent_note="Point to each pair...")
    footer(c, "k1-u03-m2")
    picture(c, "elephant", x, y, size)
    c.showPage(); c.save()
"""
import json, os, hashlib
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor, black, white

HERE = os.path.dirname(os.path.abspath(__file__))
K1 = os.path.abspath(os.path.join(HERE, "..", ".."))
CACHE = os.path.join("/tmp", "k1-emoji-cache")
# Where the fonts are on this computer: set K1_FONTS to a folder with NotoColorEmoji.ttf, DejaVuSans.ttf and DejaVuSans-Bold.ttf.
_FONTS = os.environ.get("K1_FONTS")
_DEJAVU = _FONTS or "/usr/share/fonts/truetype/dejavu"
EMOJI_FONT = os.path.join(_FONTS or "/usr/share/fonts/truetype/noto", "NotoColorEmoji.ttf")

PAGE_W, PAGE_H = letter
MARGIN = 0.5 * inch
FOOT_Y = 32   # footer baseline in pt; keeps footer ink above the 0.4 in printer margin

# Fonts: DejaVu Sans is clear, has a single-storey-friendly shape and is installed.
pdfmetrics.registerFont(TTFont("K1", os.path.join(_DEJAVU, "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("K1-Bold", os.path.join(_DEJAVU, "DejaVuSans-Bold.ttf")))
# Child-facing letters and numerals use Andika (OFL, shared with K2) so all levels model the same letter shapes.
_ANDIKA = os.path.abspath(os.path.join(HERE, "..", "..", "..", "k2", "tools", "fonts"))
if os.path.exists(os.path.join(_ANDIKA, "Andika-Bold.ttf")):
    pdfmetrics.registerFont(TTFont("Child", os.path.join(_ANDIKA, "Andika-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("Child-Bold", os.path.join(_ANDIKA, "Andika-Bold.ttf")))
else:
    pdfmetrics.registerFont(TTFont("Child", os.path.join(_DEJAVU, "DejaVuSans.ttf")))
    pdfmetrics.registerFont(TTFont("Child-Bold", os.path.join(_DEJAVU, "DejaVuSans-Bold.ttf")))

INK = HexColor("#2b2b2b")
SOFT = HexColor("#8a8a8a")
LIGHT = HexColor("#d9d9d9")
COLORS = {
    "red": HexColor("#e74c3c"), "blue": HexColor("#3b82f6"), "yellow": HexColor("#facc15"),
    "green": HexColor("#22c55e"), "orange": HexColor("#fb923c"), "purple": HexColor("#a855f7"),
    "pink": HexColor("#f472b6"), "brown": HexColor("#a16207"), "gray": HexColor("#9ca3af"),
}


def _load_library():
    lib = {}
    shared = os.path.join(K1, "..", "k2", "assets", "picture-library.json")
    for p in (shared, os.path.join(HERE, "pictures-k1.json")):
        if os.path.exists(p):
            with open(p) as f:
                lib.update(json.load(f))
    seen = {}
    for k, g in lib.items():
        if os.environ.get("K1_PICTURE_WARN") and g in seen and seen[g] != k:
            import sys
            print(f"WARN picture library: '{k}' and '{seen[g]}' share a picture", file=sys.stderr)
        seen.setdefault(g, k)
    return lib


PICTURES = _load_library()


def emoji_png(glyph):
    """Render one emoji glyph to a cached transparent PNG and return its path."""
    from PIL import Image, ImageDraw, ImageFont
    os.makedirs(CACHE, exist_ok=True)
    key = hashlib.md5(glyph.encode()).hexdigest()
    path = os.path.join(CACHE, key + ".png")
    if not os.path.exists(path):
        font = ImageFont.truetype(EMOJI_FONT, 109)
        im = Image.new("RGBA", (160, 160), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((8, 8), glyph, font=font, embedded_color=True)
        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)
        im.save(path)
    return path


def new_pdf(path, title="Pre-K 3", landscape_mode=False):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    size = landscape(letter) if landscape_mode else letter
    c = rl_canvas.Canvas(path, pagesize=size)
    c.setTitle(title)
    c.setAuthor("Home learning program, Pre-K 3")
    return c


def page_size(c):
    return c._pagesize


def page_header(c, title, lesson_id, parent_note=None, child_line=None):
    """Big friendly title, small parent note box. Returns y below header. Draw the footer with footer()."""
    w, h = page_size(c)
    c.setFillColor(INK)
    c.setFont("K1-Bold", 26)
    c.drawString(MARGIN, h - MARGIN - 26, title)
    if child_line:
        c.setFont("K1", 13)
        c.drawString(MARGIN, h - MARGIN - 46, child_line)
    y = h - MARGIN - (56 if child_line else 40)
    if parent_note:
        y = parent_box(c, parent_note, y)
    return y - 10


def parent_box(c, text, top_y):
    """A light box labelled 'For you' with wrapped parent instructions. Returns y below it."""
    w, h = page_size(c)
    from reportlab.lib.utils import simpleSplit
    lines = simpleSplit(text, "K1", 10.5, w - 2 * MARGIN - 75)
    bh = 16 + 13 * len(lines)
    c.setStrokeColor(LIGHT); c.setFillColor(HexColor("#f6f6f6"))
    c.roundRect(MARGIN, top_y - bh, w - 2 * MARGIN, bh, 6, stroke=1, fill=1)
    c.setFillColor(SOFT); c.setFont("K1-Bold", 9)
    c.drawString(MARGIN + 10, top_y - 12, "FOR YOU")
    c.setFillColor(INK); c.setFont("K1", 10.5)
    for i, ln in enumerate(lines):
        c.drawString(MARGIN + 60, top_y - 12 - 13 * i, ln)
    return top_y - bh - 6


SKILL_WORDS = {   # what the footer calls each skill: a parent never reads an id
    "abc-letter-names-upper": "Names capital letters",
    "atl-imaginative-play": "Plays pretend",
    "cc-cardinality": "Last number said is how many",
    "cc-compare-groups": "Tells which group has more",
    "cc-count-out": "Counts out a number of things",
    "cc-how-many": "Counts to say how many",
    "cc-numeral-recognize": "Reads numbers",
    "cc-one-more": "Knows one more",
    "cc-one-to-one": "Counts each thing once",
    "cc-rote-count": "Counts out loud in order",
    "cc-subitize": "Sees how many without counting",
    "cs-debug-steps": "Finds the step that is wrong",
    "cs-next-word": "Guesses the next word",
    "cs-steps-in-order": "Puts steps in order",
    "cs-teach-robot": "Sorts by a rule they can say",
    "geo-compose-shapes": "Makes pictures from shapes",
    "geo-position-words": "Says where things are",
    "geo-shape-attributes": "Tells what makes a shape",
    "geo-shapes-2d-name": "Names shapes",
    "geo-shapes-in-world": "Finds shapes around them",
    "geo-spatial-puzzles": "Fits pieces together",
    "lv-categories": "Sorts things that go together",
    "lv-prepositions": "Uses in, on and under",
    "lv-real-life-words": "Uses new words in real life",
    "lv-vocabulary-growth": "Learns new words",
    "md-attributes-describe": "Says big, little, heavy, light",
    "md-compare-direct": "Compares two things side by side",
    "md-data-represent": "Shows which kind has more",
    "md-order-objects": "Puts sizes in order",
    "md-sort-classify": "Sorts things into groups",
    "oa-add-subtract-meaning": "Adds one, takes one away",
    "oa-fair-share": "Shares fairly",
    "pa-rhyme-produce": "Finishes a rhyme",
    "pa-rhyme-recognize": "Hears words that rhyme",
    "pa-syllable-count": "Claps the parts of a word",
    "pa-word-awareness": "Hears each word in a sentence",
    "pat-create": "Makes their own pattern",
    "pat-extend": "Says what comes next",
    "pat-recognize-copy": "Copies a pattern",
    "ph-emergent-reading": "Pretends to read",
    "ph-letter-sound-concept": "Knows letters stand for sounds",
    "pmp-fine-motor": "Uses fingers and hands well",
    "print-book-handling": "Holds a book the right way",
    "print-directionality": "Follows print left to right",
    "print-meaning": "Knows print says something",
    "print-own-name": "Finds their own name",
    "rc-ask-answer-details": "Answers about a story",
    "rc-engage-read-aloud": "Joins in when you read",
    "rc-retell": "Tells a story back",
    "rc-story-elements": "Tells who is in a story",
    "rc-unknown-words": "Asks about new words",
    "sl-add-visuals": "Draws to add to their words",
    "sl-listen-comprehend": "Listens and understands",
    "sl-storytelling": "Tells a story",
    "wr-dictate": "Tells you words to write",
    "wr-grip-posture": "Holds a crayon well",
    "wr-informative": "Draws and tells about a topic",
    "wr-marks-with-meaning": "Makes marks that mean something",
    "wr-own-name": "Writes their name their way",
}


def foot_label(lesson_id):
    if lesson_id.startswith("manipulatives/"):
        return "Pre-K 3 · " + lesson_id.split("/")[1].replace("-", " ").capitalize()
    return f"Pre-K 3 · {lesson_id}"


def tally_x(lesson_id):
    """Where the skill tally starts, clear of the lesson id."""
    return MARGIN + max(90, pdfmetrics.stringWidth(foot_label(lesson_id), "K1", 8) + 12)


def footer(c, lesson_id, text=None, skill_ids=None):
    """Footer with lesson id; with skill_ids, also a small 3-box tally per skill."""
    w, h = page_size(c)
    c.setFont("K1", 8); c.setFillColor(SOFT)
    c.drawString(MARGIN, FOOT_Y, foot_label(lesson_id))
    if skill_ids:
        x = tally_x(lesson_id)
        for sid in skill_ids[:2]:
            sid = SKILL_WORDS.get(sid, sid)
            c.drawString(x, FOOT_Y, sid)
            x += pdfmetrics.stringWidth(sid, "K1", 8) + 6
            for lab in ("on their own", "a little help", "not yet"):
                c.setStrokeColor(SOFT); c.rect(x, FOOT_Y - 1, 7, 7)
                c.drawString(x + 9, FOOT_Y, lab)
                x += 13 + pdfmetrics.stringWidth(lab, "K1", 8)
            x += 10
    if text:
        c.drawRightString(w - MARGIN, FOOT_Y, text)
    c.setFillColor(INK)


def picture(c, name, x, y, size, label=False):
    """Draw picture `name` with its lower-left corner at (x, y), fitting a size x size box.
    Falls back to a labelled rounded box if the name is not in the library."""
    glyph = PICTURES.get(name)
    if glyph:
        from reportlab.lib.utils import ImageReader
        path = emoji_png(glyph)
        img = ImageReader(path)
        iw, ih = img.getSize()
        s = size / max(iw, ih)
        dw, dh = iw * s, ih * s
        c.drawImage(path, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh, mask="auto")
    else:
        c.setStrokeColor(SOFT); c.setDash(3, 3)
        c.roundRect(x, y, size, size, 8)
        c.setDash()
        c.setFont("K1", max(9, size / 6)); c.setFillColor(INK)
        c.drawCentredString(x + size / 2, y + size / 2 - 4, name)
    if label:
        c.setFont("Child-Bold", max(14, size / 7)); c.setFillColor(INK)
        c.drawCentredString(x + size / 2, y - max(11, size / 7), name)


def cut_box(c, x, y, w, h, radius=10):
    """Dashed cut line rectangle."""
    c.setStrokeColor(SOFT); c.setLineWidth(1); c.setDash(6, 4)
    c.roundRect(x, y, w, h, radius)
    c.setDash(); c.setStrokeColor(INK)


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


def scissors_note(c, y=None):
    w, h = page_size(c)
    c.setFont("K1", 9); c.setFillColor(SOFT)
    c.drawRightString(w - MARGIN, (y or h - MARGIN - 12), "✂ Grown-up cuts on the dashed lines")
    c.setFillColor(INK)


def dashed_line(c, x1, y1, x2, y2, width=3, color=None):
    """Light dashed line for tracing strokes."""
    c.setStrokeColor(color or LIGHT); c.setLineWidth(width); c.setDash(8, 6)
    c.line(x1, y1, x2, y2); c.setDash(); c.setLineWidth(1); c.setStrokeColor(INK)


def start_dot(c, x, y, r=6, color=None):
    """Green 'start here' dot for strokes."""
    c.setFillColor(color or COLORS["green"]); c.circle(x, y, r, stroke=0, fill=1); c.setFillColor(INK)


def big_char(c, ch, x, y, size, outline=False, color=None):
    """Centered big letter or numeral; x,y is the center of the box."""
    c.setFont("Child-Bold", size)
    if outline:
        t = c.beginText(); t.setTextRenderMode(1); t.setFont("Child-Bold", size)
        c.setStrokeColor(color or INK); c.setLineWidth(2)
        tw = pdfmetrics.stringWidth(ch, "Child-Bold", size)
        t.setTextOrigin(x - tw / 2, y - size * 0.36); t.textOut(ch); c.drawText(t)
        c.setLineWidth(1)
    else:
        c.setFillColor(color or INK)
        c.drawCentredString(x, y - size * 0.36, ch)
        c.setFillColor(INK)


def dots(c, n, cx, cy, size, arrangement="dice", r=None, color=None):
    """Draw n dots (1-10) in a box of `size` centered at (cx, cy).
    arrangement: 'dice' (standard), 'line', 'scatter'."""
    import random
    r = r or size * 0.09
    s = size * 0.3
    layouts = {
        1: [(0, 0)], 2: [(-s, s), (s, -s)], 3: [(-s, s), (0, 0), (s, -s)],
        4: [(-s, s), (s, s), (-s, -s), (s, -s)], 5: [(-s, s), (s, s), (0, 0), (-s, -s), (s, -s)],
        6: [(-s, s), (s, s), (-s, 0), (s, 0), (-s, -s), (s, -s)],
    }
    c.setFillColor(color or INK)
    if arrangement == "dice" and n in layouts:
        pts = layouts[n]
    elif arrangement == "line":
        step = size / (n + 1)
        pts = [(-size / 2 + step * (i + 1), 0) for i in range(n)]
    else:
        rnd = random.Random(n * 7 + int(size))
        pts = []
        while len(pts) < n:
            p = (rnd.uniform(-size * 0.38, size * 0.38), rnd.uniform(-size * 0.38, size * 0.38))
            if all((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 > (2.6 * r) ** 2 for q in pts):
                pts.append(p)
    for dx, dy in pts:
        c.circle(cx + dx, cy + dy, r, stroke=0, fill=1)
    c.setFillColor(INK)


def shape(c, kind, cx, cy, size, fill=None, stroke=True, rotate=0, width=3):
    """circle | square | triangle | rectangle | star | heart(-ish via circles) centered at (cx, cy)."""
    c.saveState()
    c.translate(cx, cy); c.rotate(rotate)
    c.setLineWidth(width); c.setStrokeColor(INK)
    if fill:
        c.setFillColor(COLORS.get(fill, fill) if isinstance(fill, str) else fill)
    f = 1 if fill else 0
    hs = size / 2
    if kind == "circle":
        c.circle(0, 0, hs, stroke=int(stroke), fill=f)
    elif kind == "square":
        c.rect(-hs, -hs, size, size, stroke=int(stroke), fill=f)
    elif kind == "rectangle":
        c.rect(-hs, -hs * 0.55, size, size * 0.55, stroke=int(stroke), fill=f)
    elif kind == "triangle":
        p = c.beginPath(); p.moveTo(-hs, -hs * 0.85); p.lineTo(hs, -hs * 0.85); p.lineTo(0, hs * 0.9); p.close()
        c.drawPath(p, stroke=int(stroke), fill=f)
    elif kind == "star":
        import math
        p = c.beginPath()
        for i in range(10):
            rr = hs if i % 2 == 0 else hs * 0.45
            a = math.pi / 2 + i * math.pi / 5
            (p.moveTo if i == 0 else p.lineTo)(rr * math.cos(a), rr * math.sin(a))
        p.close(); c.drawPath(p, stroke=int(stroke), fill=f)
    c.restoreState()


def grid_cells(c, cols, rows, top_y, bottom_y=None, gap=12):
    """Return list of (x, y, w, h) cells filling the page width between top_y and bottom_y."""
    w, h = page_size(c)
    bottom_y = bottom_y if bottom_y is not None else MARGIN + 14
    cw = (w - 2 * MARGIN - gap * (cols - 1)) / cols
    ch = (top_y - bottom_y - gap * (rows - 1)) / rows
    cells = []
    for r in range(rows):
        for col in range(cols):
            cells.append((MARGIN + col * (cw + gap), top_y - (r + 1) * ch - r * gap, cw, ch))
    return cells
