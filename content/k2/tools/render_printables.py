#!/usr/bin/env python3
"""Render K2 printable student pages (US Letter PDF) from lesson files.

Each lesson's JSON file k2/units/uNN-*/lessons/k2-uNN-lNN-*.json holds its
student page under "printableSpec", an object with a "sections" key (see
k2/FORMAT.md and docs/content-format.md). This script draws it to
k2/printables/uNN/<lesson id>.pdf.

Usage:
  python3 -I render_printables.py                 # every lesson in k2/units
  python3 -I render_printables.py <file|folder>   # just these
  python3 -I render_printables.py --sample        # built-in spec using every
                                                  # section type, written to
                                                  # k2/printables/_samples/

Exit code 1 if any lesson has an error (unknown section type, picture key not
in assets/picture-library.json, missing or bad fields, or a section too tall
to fit on a page). Sections flow onto a second page when page 1 is full.
"""
import argparse
import hashlib
import io
import json
import math
import os
import random
import re
import sys
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFont, features
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import Paragraph

# ----------------------------------------------------------------------------
# Paths and resources
# ----------------------------------------------------------------------------
TOOLS = os.path.dirname(os.path.abspath(__file__))
K2 = os.path.dirname(TOOLS)
UNITS = os.path.join(K2, "units")
OUT = os.path.join(K2, "printables")
FONT_REG = os.path.join(TOOLS, "fonts", "Andika-Regular.ttf")
FONT_BOLD = os.path.join(TOOLS, "fonts", "Andika-Bold.ttf")
EMOJI_FONT = os.environ.get("K2_EMOJI_FONT", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf")
PICS = json.load(open(os.path.join(K2, "assets", "picture-library.json"), encoding="utf-8"))
DRAWN = os.path.join(K2, "assets", "pictures")  # <key>.png, used where the emoji shows something else

pdfmetrics.registerFont(TTFont("Andika", FONT_REG))
pdfmetrics.registerFont(TTFont("Andika-Bold", FONT_BOLD))
F, FB = "Andika", "Andika-Bold"

# ----------------------------------------------------------------------------
# Page geometry (points; 72 pt = 1 inch)
# ----------------------------------------------------------------------------
PAGE_W, PAGE_H = letter
M = 36                      # 0.5 in margins
CW = PAGE_W - 2 * M         # content width, 7.5 in
GAP = 18                    # space between sections
FOOTER_Y = 31
CONTENT_BOTTOM = 64         # leaves room for answer key + footer (bottom margin >= 0.4 in)

# Colors: cheerful, but each has a distinct gray value so pages work on a
# gray-scale printer.
INK = HexColor("#1F2328")
SOFT = HexColor("#6B7280")
LIGHT = HexColor("#D1D5DB")
BADGES = [HexColor(h) for h in ("#D9480F", "#1971C2", "#2B8A3E", "#7048E8", "#C2255C", "#E67700")]
GROWNUP_FILL, GROWNUP_LINE = HexColor("#FFF4D1"), HexColor("#E8B931")
MODEL_FILL = HexColor("#FFF8E1")
LINE_TOP, LINE_MID, LINE_BASE = HexColor("#5B8FD0"), HexColor("#7FA6DA"), HexColor("#E0604E")
START_GREEN = HexColor("#1E9E4A")
ARROW = HexColor("#F08C00")
COUNTER = HexColor("#E03131")
DOT = HexColor("#1D3A8A")
CUT = HexColor("#868E96")
TILE_FILL = HexColor("#F1F3F5")

COLORS = {  # pattern token colors (gray value in comment)
    "red": HexColor("#E53935"),      # ~0.42
    "blue": HexColor("#1E5BC6"),     # ~0.33 + stripes
    "yellow": HexColor("#FFD23F"),   # ~0.82
    "green": HexColor("#2E9E4F"),    # ~0.45 + dots
    "orange": HexColor("#FF8C1A"),   # ~0.63
    "purple": HexColor("#7E3FB0"),   # ~0.37 + cross-hatch
}
TEXTURE = {"blue": "stripes", "green": "dots", "purple": "hatch"}
TOKEN_SHAPES = ["circle", "square", "triangle", "star", "heart"]
FIND_SHAPES = ["circle", "square", "triangle", "rectangle", "hexagon", "oval", "rhombus"]
ALL_SHAPES = set(TOKEN_SHAPES) | set(FIND_SHAPES)
TOKEN_RE = re.compile(r"^(circle|square|triangle|star|heart)-(red|blue|yellow|green|orange|purple)$")

SECTION_TYPES = ["text", "trace_letter", "trace_numeral", "trace_name", "picture_choice_row",
                 "picture_match", "count_and_circle", "count_and_write", "ten_frame", "dot_card_row",
                 "pattern_strip", "shape_find", "compare_groups", "size_compare", "sort_mat",
                 "sequence_cards", "draw_box", "letter_find", "number_line"]


class SpecError(Exception):
    pass


# ----------------------------------------------------------------------------
# Pictures (emoji -> transparent PNG, cropped, cached)
# ----------------------------------------------------------------------------
_emoji_font = None
_pic_cache = {}


def joined(glyph):
    """A picture made of several joined emoji (a teacher is a person and a school), taken straight from the
    font. Pillow draws those as separate pictures, side by side, unless it was built with raqm."""
    try:
        from fontTools.ttLib import TTFont
    except ImportError:
        raise SpecError(f"{glyph} is several emoji joined, which needs fonttools (or a Pillow with raqm)")
    font = TTFont(EMOJI_FONT)
    cmap = font.getBestCmap()
    names = [cmap[ord(ch)] for ch in glyph if ord(ch) in cmap and ch != "\ufe0f"]
    for lookup in font["GSUB"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, "ExtSubTable", sub)
            for lig in getattr(sub, "ligatures", {}).get(names[0], []):
                if [n for n in lig.Component if n != cmap.get(0xFE0F)] == names[1:]:
                    return Image.open(io.BytesIO(font["CBDT"].strikeData[0][lig.LigGlyph].imageData)).convert("RGBA")
    raise SpecError(f"the emoji font has no single picture for {glyph}")


def pic(key):
    """Return (ImageReader, w, h) for a picture key."""
    if key in _pic_cache:
        return _pic_cache[key]
    global _emoji_font
    if key not in PICS:
        raise SpecError(f"picture '{key}' is not in assets/picture-library.json")
    drawn = os.path.join(DRAWN, key + ".png")
    if os.path.exists(drawn):
        im = Image.open(drawn).convert("RGBA")
        _pic_cache[key] = (ImageReader(im), im.width, im.height)
        return _pic_cache[key]
    if _emoji_font is None:
        _emoji_font = ImageFont.truetype(EMOJI_FONT, 109)
    if len(PICS[key].replace("\ufe0f", "")) > 1 and not features.check("raqm"):
        im = joined(PICS[key])
    else:
        im = Image.new("RGBA", (260, 260), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((50, 50), PICS[key], font=_emoji_font, embedded_color=True)
    bb = im.getchannel("A").getbbox()
    if not bb:
        raise SpecError(f"picture '{key}' ({PICS[key]}) could not be drawn by the emoji font")
    im = im.crop(bb)
    _pic_cache[key] = (ImageReader(im), im.width, im.height)
    return _pic_cache[key]


def draw_pic(c, key, cx, cy, size):
    ir, w, h = pic(key)
    s = size / max(w, h)
    c.drawImage(ir, cx - w * s / 2, cy - h * s / 2, w * s, h * s, mask="auto")


def draw_pic_bottom(c, key, cx, y0, size):
    """Draw a picture whose bottom sits on y0 (for size comparisons)."""
    ir, w, h = pic(key)
    s = size / max(w, h)
    c.drawImage(ir, cx - w * s / 2, y0, w * s, h * s, mask="auto")


# ----------------------------------------------------------------------------
# Glyph metrics for handwriting rows (Andika)
# ----------------------------------------------------------------------------
_pil_andika = ImageFont.truetype(FONT_REG, 1000)
_ink_cache = {}
ASC, CAP, XH = 782.0, 713.0, 499.0   # measured from Andika at 1000 units
MID = XH / ASC                         # midline height as a fraction of the top line


def ink_box(ch):
    """Ink left/right of a glyph in 1/1000 em, relative to the pen origin."""
    if ch not in _ink_cache:
        im = Image.new("L", (1600, 1500), 0)
        ImageDraw.Draw(im).text((300, 1100), ch, font=_pil_andika, anchor="ls", fill=255)
        bb = im.getbbox()
        _ink_cache[ch] = (bb[0] - 300, bb[2] - 300) if bb else (0, 500)
    return _ink_cache[ch]


# Start dot (x as fraction of ink width, y as fraction of top-line height where
# 1.0 = top line and MID = dashed midline) and first-stroke direction (degrees,
# 0 = right, 90 = up, 270 = down). Approximates common US school handwriting.
START = {
    "a": (0.72, 0.55, 165), "b": (0.10, 1.0, 270), "c": (0.86, 0.54, 150), "d": (0.66, 0.55, 165),
    "e": (0.10, 0.33, 0), "f": (0.88, 0.92, 160), "g": (0.70, 0.55, 165), "h": (0.10, 1.0, 270),
    "i": (0.50, MID, 270), "j": (0.80, MID, 270), "k": (0.10, 1.0, 270), "l": (0.30, 1.0, 270),
    "m": (0.07, MID, 270), "n": (0.09, MID, 270), "o": (0.55, MID, 180), "p": (0.09, MID, 270),
    "q": (0.66, 0.55, 165), "r": (0.12, MID, 270), "s": (0.84, 0.54, 150), "t": (0.40, 0.84, 270),
    "u": (0.09, MID, 270), "v": (0.04, MID, 295), "w": (0.03, MID, 285), "x": (0.06, MID, 305),
    "y": (0.05, MID, 295), "z": (0.06, MID, 0),
    "A": (0.50, 1.0, 245), "B": (0.08, 1.0, 270), "C": (0.88, 0.84, 150), "D": (0.08, 1.0, 270),
    "E": (0.08, 1.0, 270), "F": (0.08, 1.0, 270), "G": (0.88, 0.84, 150), "H": (0.07, 1.0, 270),
    "I": (0.50, 1.0, 270), "J": (0.78, 1.0, 270), "K": (0.08, 1.0, 270), "L": (0.10, 1.0, 270),
    "M": (0.06, 1.0, 270), "N": (0.08, 1.0, 270), "O": (0.52, 1.0, 180), "P": (0.08, 1.0, 270),
    "Q": (0.52, 1.0, 180), "R": (0.08, 1.0, 270), "S": (0.84, 0.86, 150), "T": (0.50, 1.0, 270),
    "U": (0.07, 1.0, 270), "V": (0.03, 1.0, 290), "W": (0.03, 1.0, 285), "X": (0.05, 1.0, 305),
    "Y": (0.05, 1.0, 305), "Z": (0.06, 1.0, 0),
    "0": (0.52, 1.0, 180), "1": (0.50, 1.0, 270), "2": (0.10, 0.80, 60), "3": (0.10, 0.84, 30),
    "4": (0.62, 1.0, 245), "5": (0.18, 1.0, 270), "6": (0.75, 1.0, 230), "7": (0.06, 1.0, 0),
    "8": (0.82, 0.84, 150), "9": (0.82, 0.76, 170),
}


def glyph_font_size(ch, H):
    """Font size that makes this glyph reach the top line of a row H tall."""
    if ch.islower():
        return H * 1000.0 / ASC
    return H * 1000.0 / CAP


def draw_hw_lines(c, x, base, width, H):
    """Primary-style handwriting lines: top, dashed midline, baseline."""
    c.saveState()
    c.setStrokeColor(LINE_TOP)
    c.setLineWidth(1.1)
    c.line(x, base + H, x + width, base + H)
    c.setStrokeColor(LINE_MID)
    c.setLineWidth(0.9)
    c.setDash(5, 4)
    c.line(x, base + MID * H, x + width, base + MID * H)
    c.setDash()
    c.setStrokeColor(LINE_BASE)
    c.setLineWidth(1.6)
    c.line(x, base, x + width, base)
    c.restoreState()


def draw_arrow(c, x, y, ang, length, color, width=2.2):
    dx, dy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
    x2, y2 = x + dx * length, y + dy * length
    c.saveState()
    for col, lw in ((white, width + 2.4), (color, width)):
        c.setStrokeColor(col)
        c.setFillColor(col)
        c.setLineWidth(lw)
        c.setLineCap(1)
        c.line(x, y, x2, y2)
        hl = 6 + (lw - width) / 2
        p = c.beginPath()
        p.moveTo(x2 + dx * 2, y2 + dy * 2)
        for a in (150, -150):
            r = math.radians(ang + a)
            p.lineTo(x2 + math.cos(r) * hl, y2 + math.sin(r) * hl)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
    c.restoreState()


def draw_glyph(c, ch, x, base, H, mode):
    """Draw one glyph at pen x, baseline base. mode: model | trace.
    Returns the advance width."""
    fs = glyph_font_size(ch, H)
    adv = pdfmetrics.stringWidth(ch, F, fs)
    c.saveState()
    t = c.beginText()
    t.setFont(F, fs)
    t.setTextOrigin(x, base)
    if mode == "model":
        c.setFillColor(INK)
        t.setTextRenderMode(0)
    else:
        c.setFillGray(0.86)
        c.setStrokeGray(0.38)
        c.setLineWidth(1.1)
        c.setDash(3, 2.4)
        t.setTextRenderMode(2)
    t.textOut(ch)
    c.drawText(t)
    c.restoreState()
    if ch in START:
        fx, fy, ang = START[ch]
        l, r = ink_box(ch)
        sx = x + (l + fx * (r - l)) * fs / 1000.0
        sy = base + fy * H
        if mode == "model":
            draw_arrow(c, sx + math.cos(math.radians(ang)) * 6, sy + math.sin(math.radians(ang)) * 6,
                       ang, H * 0.30, ARROW)
        c.setFillColor(START_GREEN)
        c.setStrokeColor(white)
        c.setLineWidth(1.2)
        c.circle(sx, sy, 4.6 if mode == "model" else 3.8, stroke=1, fill=1)
    return adv


# ----------------------------------------------------------------------------
# Shapes
# ----------------------------------------------------------------------------
def shape_path(c, kind, size):
    """Path for a shape centred on the origin, fitting in size x size."""
    p = c.beginPath()
    r = size / 2.0
    if kind == "circle":
        p.circle(0, 0, r * 0.95)
    elif kind == "oval":
        p.ellipse(-r, -r * 0.6, 2 * r, 1.2 * r)
    elif kind == "square":
        s = r * 0.82
        p.rect(-s, -s, 2 * s, 2 * s)
    elif kind == "rectangle":
        p.rect(-r, -r * 0.52, 2 * r, 1.04 * r)
    elif kind == "triangle":
        R = r * 1.08
        pts = [(R * math.cos(math.radians(a)), R * math.sin(math.radians(a)) - R * 0.12) for a in (90, 210, 330)]
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
    elif kind == "hexagon":
        pts = [(r * math.cos(math.radians(a)), r * math.sin(math.radians(a))) for a in range(0, 360, 60)]
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
    elif kind == "rhombus":
        p.moveTo(-r, 0)
        p.lineTo(0, r * 0.58)
        p.lineTo(r, 0)
        p.lineTo(0, -r * 0.58)
        p.close()
    elif kind == "star":
        pts = []
        for i in range(10):
            rr = r if i % 2 == 0 else r * 0.42
            a = math.radians(90 + i * 36)
            pts.append((rr * math.cos(a), rr * math.sin(a) - r * 0.05))
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
    elif kind == "heart":
        s = r * 0.95
        p.moveTo(0, -s * 0.85)
        p.curveTo(-s * 0.55, -s * 0.35, -s * 1.05, -s * 0.05, -s * 0.95, s * 0.35)
        p.curveTo(-s * 0.85, s * 0.85, -s * 0.2, s * 0.95, 0, s * 0.5)
        p.curveTo(s * 0.2, s * 0.95, s * 0.85, s * 0.85, s * 0.95, s * 0.35)
        p.curveTo(s * 1.05, -s * 0.05, s * 0.55, -s * 0.35, 0, -s * 0.85)
        p.close()
    else:
        raise SpecError(f"unknown shape '{kind}'")
    return p


def draw_shape(c, kind, cx, cy, size, color=None, rot=0, lw=2.4, dashed=False):
    c.saveState()
    c.translate(cx, cy)
    if rot:
        c.rotate(rot)
    p = shape_path(c, kind, size)
    if color:
        c.setFillColor(COLORS[color])
        c.drawPath(p, stroke=0, fill=1)
        tex = TEXTURE.get(color)
        if tex:
            c.saveState()
            c.clipPath(shape_path(c, kind, size), stroke=0, fill=0)
            c.setStrokeColor(white)
            c.setFillColor(white)
            c.setLineWidth(1.6)
            r = size / 2
            if tex == "stripes":
                y = -r
                while y < r:
                    c.line(-r, y, r, y)
                    y += 6
            elif tex == "hatch":
                d = -2 * r
                while d < 2 * r:
                    c.line(d, -r, d + 2 * r, r)
                    c.line(d, r, d + 2 * r, -r)
                    d += 8
            elif tex == "dots":
                yy = -r
                row = 0
                while yy < r:
                    xx = -r + (3.5 if row % 2 else 0)
                    while xx < r:
                        c.circle(xx, yy, 1.5, stroke=0, fill=1)
                        xx += 7
                    yy += 6
                    row += 1
            c.restoreState()
    c.setStrokeColor(INK)
    c.setLineWidth(lw)
    c.setLineJoin(1)
    if dashed:
        c.setDash(4, 3)
    c.drawPath(shape_path(c, kind, size), stroke=1, fill=0)
    c.restoreState()


# ----------------------------------------------------------------------------
# Small drawing helpers
# ----------------------------------------------------------------------------
def para(text, size=15, font=F, leading=None, color=INK, align=0):
    st = ParagraphStyle("p", fontName=font, fontSize=size, leading=leading or size * 1.25,
                        textColor=color, alignment=align)
    return Paragraph(text, st)


def rrect(c, x, y, w, h, r=8, stroke=INK, fill=None, lw=1.2, dash=None):
    c.saveState()
    c.setLineWidth(lw)
    if stroke is not None:
        c.setStrokeColor(stroke)
    if fill is not None:
        c.setFillColor(fill)
    if dash:
        c.setDash(*dash)
    c.roundRect(x, y, w, h, r, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)
    c.restoreState()


def centered(c, text, cx, y, font, size, color=INK):
    c.setFont(font, size)
    c.setFillColor(color)
    c.drawCentredString(cx, y, text)


def caption(c, text, cx, y, size=9):
    centered(c, text, cx, y, F, size, SOFT)


def cut_line(c, x, y, w):
    c.saveState()
    c.setStrokeColor(CUT)
    c.setLineWidth(1)
    c.setDash(6, 4)
    c.line(x + 22, y, x + w, y)
    c.restoreState()
    draw_pic(c, "scissors", x + 9, y, 18)
    c.setFont(F, 8)
    c.setFillColor(SOFT)
    c.drawRightString(x + w, y - 9, "Print this page on one side of the paper.")


def item_kind(s):
    if not isinstance(s, str):
        return None
    if s.startswith("letter:") and len(s) == 8 and s[7].isalpha():
        return "letter"
    if s.startswith("num:") and s[4:].isdigit():
        return "num"
    if TOKEN_RE.match(s):
        return "token"
    if s in PICS:
        return "pic"
    if s in ALL_SHAPES:
        return "shape"
    return None


def draw_item(c, s, cx, cy, size):
    k = item_kind(s)
    if k == "letter":
        ch = s[7]
        fs = size * 0.95
        centered(c, ch, cx, cy - fs * 0.28, F, fs)
    elif k == "num":
        n = s[4:]
        fs = size * (0.9 if len(n) == 1 else 0.72)
        centered(c, n, cx, cy - fs * 0.33, F, fs)
    elif k == "token":
        shape, color = s.split("-")
        draw_shape(c, shape, cx, cy, size * 0.85, color)
    elif k == "shape":
        draw_shape(c, s, cx, cy, size * 0.85)
    else:
        draw_pic(c, s, cx, cy, size)


def item_caption(s):
    return s if item_kind(s) == "pic" else ""


# ----------------------------------------------------------------------------
# Blocks: one per section. Each has a height and a draw(c, x, ytop, h) callback.
# ----------------------------------------------------------------------------
class Block:
    def __init__(self, h, draw, answer=None, flex=0, shrink=0, keep_with_next=False):
        self.h, self.draw, self.answer, self.keep_with_next = h, draw, answer, keep_with_next
        self.flex = flex        # may grow by this much to fill a page
        self.shrink = shrink    # may shrink by this much to fit a page
        self.extra = 0


PROMPT_W = CW - 38


def prompt_height(text):
    p = para(escape(text), 16, F, 20)
    return p.wrap(PROMPT_W, 1000)[1]


def draw_prompt(c, x, ytop, num, text):
    color = BADGES[(num - 1) % len(BADGES)]
    c.setFillColor(color)
    c.circle(x + 13, ytop - 12, 13, stroke=0, fill=1)
    centered(c, str(num), x + 13, ytop - 17.5, FB, 15, white)
    p = para(escape(text), 16, F, 20)
    _, h = p.wrap(PROMPT_W, 1000)
    p.drawOn(c, x + 36, ytop - h - 1)
    return max(h, 26) + 10


def need(sec, *keys):
    for k in keys:
        if k not in sec:
            raise SpecError(f"missing field '{k}'")


def as_int(v, name, lo, hi):
    if isinstance(v, bool) or not isinstance(v, int):
        raise SpecError(f"'{name}' must be a whole number (got {v!r})")
    if not lo <= v <= hi:
        raise SpecError(f"'{name}' must be {lo} to {hi} (got {v})")
    return v


def check_pics(keys, field, allow_tokens=False):
    for k in keys:
        kind = item_kind(k)
        ok = kind == "pic" or (allow_tokens and kind is not None)
        if not ok:
            if allow_tokens:
                raise SpecError(f"'{field}' item {k!r} is not a picture key, letter:x, num:N or shape token")
            raise SpecError(f"picture '{k}' in '{field}' is not in assets/picture-library.json")
        if kind == "pic":
            pic(k)


def rng_for(seed):
    return random.Random(int(hashlib.sha1(seed.encode()).hexdigest()[:12], 16))


def derange(items, rnd):
    """Shuffle so that (when possible) no item stays in its place."""
    idx = list(range(len(items)))
    if len(items) < 2:
        return idx
    for _ in range(200):
        rnd.shuffle(idx)
        if all(i != j for i, j in enumerate(idx)):
            return idx
    return idx[1:] + idx[:1]


# ---- text ------------------------------------------------------------------
def b_text(sec, num, seed):
    need(sec, "text")
    p = para(escape(str(sec["text"])), 20, F, 26)
    _, h = p.wrap(CW - 14, 2000)

    def draw(c, x, ytop, hh):
        c.setFillColor(BADGES[1])
        c.roundRect(x, ytop - h, 5, h, 2, stroke=0, fill=1)
        p.drawOn(c, x + 14, ytop - h)
    return Block(h, draw, keep_with_next=True)


# ---- tracing -----------------------------------------------------------------
TRACE_H = 58                 # top line to baseline (0.8 in)
TRACE_ROW = TRACE_H + 0.39 * TRACE_H + 16   # plus descender room and spacing


def trace_rows(chars):
    """Split [model, copies...] into rows that fit the content width."""
    rows, cur, w = [], [], 0
    for ch in chars:
        adv = pdfmetrics.stringWidth(ch, F, glyph_font_size(ch, TRACE_H)) + 18
        if cur and w + adv > CW - 12:
            rows.append(cur)
            cur, w = [], 0
        cur.append((ch, adv))
        w += adv
    if cur:
        rows.append(cur)
    # balance the rows (e.g. 5 + 4 rather than 8 + 1)
    flat = [g for r in rows for g in r]
    per = math.ceil(len(flat) / len(rows))
    return [flat[i:i + per] for i in range(0, len(flat), per)]


def trace_block(glyph, count, num, prompt):
    rows = trace_rows([glyph] * (count + 1))
    ph = prompt_height(prompt) + 10 if prompt else 0
    h = ph + len(rows) * TRACE_ROW

    def draw(c, x, ytop, hh):
        y = ytop
        if prompt:
            y -= draw_prompt(c, x, ytop, num, prompt)
        first = True
        for row in rows:
            base = y - TRACE_H - 8
            draw_hw_lines(c, x, base, CW, TRACE_H)
            px = x + 10
            for ch, adv in row:
                if first:
                    rrect(c, px - 7, base - 0.36 * TRACE_H, adv - 4, TRACE_H * 1.36 + 6, 8,
                          stroke=GROWNUP_LINE, fill=MODEL_FILL, lw=1)
                    draw_hw_lines(c, px - 7, base, adv - 4, TRACE_H)
                    draw_glyph(c, ch, px + 2, base, TRACE_H, "model")
                    first = False
                else:
                    draw_glyph(c, ch, px + 2, base, TRACE_H, "trace")
                px += adv
            y -= TRACE_ROW
    return Block(h, draw)


def b_trace_letter(sec, num, seed):
    need(sec, "letter")
    L = str(sec["letter"])
    if len(L) != 1 or not L.isalpha() or not L.isascii():
        raise SpecError(f"'letter' must be one letter a-z (got {L!r})")
    case = sec.get("case", "lower" if L.islower() else "upper")
    if case not in ("upper", "lower"):
        raise SpecError(f"'case' must be upper or lower (got {case!r})")
    L = L.lower() if case == "lower" else L.upper()
    count = as_int(sec.get("count", 5), "count", 1, 14)
    prompt = sec.get("prompt") or f"Trace the letter {L}. Start at the green dot."
    return trace_block(L, count, num, prompt)


def b_trace_numeral(sec, num, seed):
    need(sec, "numeral")
    n = str(sec["numeral"])
    if len(n) != 1 or not n.isdigit():
        raise SpecError(f"'numeral' must be one digit 0-9 (got {sec['numeral']!r})")
    count = as_int(sec.get("count", 5), "count", 1, 14)
    prompt = sec.get("prompt") or f"Trace the number {n}. Start at the green dot."
    return trace_block(n, count, num, prompt)


def b_trace_name(sec, num, seed):
    count = as_int(sec.get("count", 2), "count", 1, 5)
    prompt = sec.get("prompt") or "Look at your name. Now you write it!"
    H = 54
    row = H + 0.39 * H + 16
    ph = prompt_height(prompt) + 10
    h = ph + 16 + row + 8 + count * row

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, prompt)
        c.setFont(F, 9)
        c.setFillColor(SOFT)
        c.drawString(x + 4, y - 9, "Grown-up: write your child's name here, big and neat (first letter upper case, the rest lower case).")
        y -= 16
        rrect(c, x, y - row + 4, CW, row - 4, 10, stroke=GROWNUP_LINE, fill=MODEL_FILL, lw=1.4)
        draw_hw_lines(c, x + 8, y - H - 8, CW - 16, H)
        y -= row + 8
        for _ in range(count):
            base = y - H - 8
            draw_hw_lines(c, x, base, CW, H)
            c.setFillColor(START_GREEN)
            c.circle(x + 12, base + H, 4.5, stroke=0, fill=1)
            y -= row
    return Block(h, draw)


# ---- pictures ----------------------------------------------------------------
def b_picture_choice_row(sec, num, seed):
    need(sec, "prompt", "pictures")
    pics = sec["pictures"]
    if not isinstance(pics, list) or not 2 <= len(pics) <= 5:
        raise SpecError("'pictures' must list 2 to 5 picture keys")
    check_pics(pics, "pictures")
    ans = sec.get("answer", [])
    if isinstance(ans, (str, int)):
        ans = [ans]
    ans = [pics[a] if isinstance(a, int) and 0 <= a < len(pics) else a for a in ans]
    for a in ans:
        if a not in pics:
            raise SpecError(f"answer {a!r} is not one of the pictures")
    size = 92 if len(pics) <= 4 else 82
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + size + 34

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        cw = CW / len(pics)
        for i, k in enumerate(pics):
            cx = x + cw * (i + 0.5)
            draw_pic(c, k, cx, y - 10 - size / 2, size)
            caption(c, k, cx, y - size - 26)
    return Block(h, draw, answer=", ".join(ans) if ans else None)


def b_picture_match(sec, num, seed):
    need(sec, "prompt", "left", "right")
    L, R = sec["left"], sec["right"]
    if not isinstance(L, list) or not isinstance(R, list) or len(L) != len(R) or not 2 <= len(L) <= 5:
        raise SpecError("'left' and 'right' must be lists of the same length (2 to 5)")
    check_pics(L, "left", allow_tokens=True)
    check_pics(R, "right", allow_tokens=True)
    order = derange(R, rng_for(seed))
    rh = 92 if len(L) <= 4 else 84
    size = rh - 18
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + len(L) * rh

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for i in range(len(L)):
            cy = y - rh * (i + 0.5) + 4
            lx, rx = x + 80, x + CW - 80
            draw_item(c, L[i], lx, cy, size)
            r_item = R[order[i]]
            draw_item(c, r_item, rx, cy, size)
            for t, cx in ((item_caption(L[i]), lx), (item_caption(r_item), rx)):
                if t:
                    caption(c, t, cx, cy - size / 2 - 9, 8.5)
            c.setFillColor(INK)
            c.circle(lx + size / 2 + 24, cy, 6, stroke=0, fill=1)
            c.circle(rx - size / 2 - 24, cy, 6, stroke=0, fill=1)
    return Block(h, draw)


def group_layout(count):
    """(picture size, per row, rows) for a tidy group of count pictures."""
    if count <= 5:
        return 50, 5, 1
    if count <= 10:
        return 48, 5, 2
    return 38, 5, math.ceil(count / 5)


def draw_group(c, key, count, x, ytop, w, h, size, per_row):
    rrect(c, x, ytop - h, w, h, 12, stroke=LIGHT, lw=1.4)
    step = size + 8
    for i in range(count):
        r, col = divmod(i, per_row)
        cx = x + 12 + step * col + size / 2
        cy = ytop - 10 - step * r - size / 2
        draw_pic(c, key, cx, cy, size)


def count_items_block(sec, num, mode):
    need(sec, "prompt", "items")
    items = sec["items"]
    if not isinstance(items, list) or not 1 <= len(items) <= 6:
        raise SpecError("'items' must list 1 to 6 groups")
    for it in items:
        if not isinstance(it, dict):
            raise SpecError("each item must be {picture, count...}")
        need(it, "picture", "count")
        check_pics([it["picture"]], "picture")
        as_int(it["count"], "count", 0, 20)
        if mode == "circle":
            need(it, "choices")
            ch = it["choices"]
            if not isinstance(ch, list) or len(ch) != 3:
                raise SpecError("'choices' must list exactly 3 numbers")
            for v in ch:
                as_int(v, "choices", 0, 20)
            if it["count"] not in ch:
                raise SpecError(f"choices {ch} do not include the count {it['count']}")
    rows = []
    for it in items:
        size, per, nrows = group_layout(it["count"])
        gh = max(nrows, 1) * (size + 8) + 12
        rows.append((size, per, max(gh, 70)))
    slots = max(min(5, max(it["count"] for it in items)), 3)
    gw = max(24 + slots * (r[0] + 8) - 8 for r in rows)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + sum(r[2] for r in rows) + 14 * (len(rows) - 1)

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for it, (size, per, gh) in zip(items, rows):
            draw_group(c, it["picture"], it["count"], x, y, gw, gh, size, per)
            cy = y - gh / 2
            if mode == "circle":
                step = 72
                bx = x + CW - 3 * step
                for j, v in enumerate(it["choices"]):
                    cx = bx + step * (j + 0.5)
                    rrect(c, cx - 28, cy - 28, 56, 56, 12, stroke=None, fill=TILE_FILL)
                    centered(c, str(v), cx, cy - 14, F, 40)
            else:
                bx = x + CW - 100
                c.setStrokeColor(INK)
                rrect(c, bx, cy - 40, 84, 80, 12, stroke=INK, lw=2)
                draw_arrow(c, x + gw + 18, cy, 0, max(20, bx - x - gw - 40), SOFT, 1.8)
            y -= gh + 14
    ans = ", ".join(str(it["count"]) for it in items)
    return Block(h, draw, answer=ans)


def b_count_and_circle(sec, num, seed):
    return count_items_block(sec, num, "circle")


def b_count_and_write(sec, num, seed):
    return count_items_block(sec, num, "write")


# ---- frames and dots ---------------------------------------------------------
def draw_frame(c, x, ytop, size, filled, cell):
    rows = 1 if size == 5 else 2
    c.saveState()
    c.setStrokeColor(INK)
    c.setLineWidth(2.2)
    c.rect(x, ytop - rows * cell, 5 * cell, rows * cell, stroke=1, fill=0)
    c.setLineWidth(1.2)
    for i in range(1, 5):
        c.line(x + i * cell, ytop, x + i * cell, ytop - rows * cell)
    if rows == 2:
        c.line(x, ytop - cell, x + 5 * cell, ytop - cell)
    c.restoreState()
    for i in range(filled):
        r, col = divmod(i, 5)
        cx = x + cell * (col + 0.5)
        cy = ytop - cell * (r + 0.5)
        c.setFillColor(COUNTER)
        c.setStrokeColor(INK)
        c.setLineWidth(1)
        c.circle(cx, cy, cell * 0.36, stroke=1, fill=1)


def b_ten_frame(sec, num, seed):
    need(sec, "prompt", "frames")
    frames = sec["frames"]
    if not isinstance(frames, list) or not 1 <= len(frames) <= 6:
        raise SpecError("'frames' must list 1 to 6 frames")
    for f in frames:
        if not isinstance(f, dict):
            raise SpecError("each frame must be {filled, size}")
        need(f, "filled")
        sz = f.get("size", 10)
        if sz not in (5, 10):
            raise SpecError(f"frame 'size' must be 5 or 10 (got {sz!r})")
        as_int(f["filled"], "filled", 0, sz)
    cell = 50
    rows = []          # pair frames side by side
    for i in range(0, len(frames), 2):
        pair = frames[i:i + 2]
        rh = max((1 if f.get("size", 10) == 5 else 2) for f in pair) * cell
        rows.append((pair, rh))
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + sum(r[1] for r in rows) + 20 * (len(rows) - 1) + 4

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"]) - 2
        for pair, rh in rows:
            for j, f in enumerate(pair):
                fx = x + 2 + j * (5 * cell + 36)
                if len(frames) == 1:
                    fx = x + (CW - 5 * cell) / 2
                draw_frame(c, fx, y, f.get("size", 10), f["filled"], cell)
            y -= rh + 20
    return Block(h, draw, answer=", ".join(str(f["filled"]) for f in frames))


DICE = {
    0: [], 1: [(0, 0)], 2: [(-1, 1), (1, -1)], 3: [(-1, 1), (0, 0), (1, -1)],
    4: [(-1, 1), (1, 1), (-1, -1), (1, -1)], 5: [(-1, 1), (1, 1), (0, 0), (-1, -1), (1, -1)],
    6: [(-1, 1), (1, 1), (-1, 0), (1, 0), (-1, -1), (1, -1)],
}


def dot_card_w(n, s):
    return s if n <= 6 else s * 1.45


def draw_dot_card(c, n, x, ytop, s):
    w = dot_card_w(n, s)
    rrect(c, x, ytop - s, w, s, 12, stroke=INK, lw=2)
    cx, cy = x + w / 2, ytop - s / 2
    c.setFillColor(DOT)
    if n <= 6:
        d = s * 0.27
        for dx, dy in DICE[n]:
            c.circle(cx + dx * d, cy + dy * d, s * 0.085, stroke=0, fill=1)
    else:
        cell = (w - 18) / 5
        gx, gy = x + 9, cy + cell
        c.saveState()
        c.setStrokeGray(0.75)
        c.setLineWidth(0.8)
        c.rect(gx, gy - 2 * cell, 5 * cell, 2 * cell)
        for i in range(1, 5):
            c.line(gx + i * cell, gy, gx + i * cell, gy - 2 * cell)
        c.line(gx, gy - cell, gx + 5 * cell, gy - cell)
        c.restoreState()
        c.setFillColor(DOT)
        for i in range(n):
            r, col = divmod(i, 5)
            c.circle(gx + cell * (col + 0.5), gy - cell * (r + 0.5), cell * 0.36, stroke=0, fill=1)


def b_dot_card_row(sec, num, seed):
    need(sec, "prompt", "cards")
    cards = sec["cards"]
    if not isinstance(cards, list) or not 1 <= len(cards) <= 10:
        raise SpecError("'cards' must list 1 to 10 numbers")
    for v in cards:
        as_int(v, "cards", 0, 10)
    s = 98
    rows_, cur, wsum = [], [], 0
    for v in cards:
        w = dot_card_w(v, s)
        if cur and (wsum + w + 24 * len(cur) > CW or len(cur) >= 4):
            rows_.append(cur)
            cur, wsum = [], 0
        cur.append(v)
        wsum += w
    rows_.append(cur)
    nrows = len(rows_)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + nrows * (s + 18) - 18

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for row in rows_:
            tw = sum(dot_card_w(v, s) for v in row)
            gap = min(36, (CW - tw) / (len(row) + 1))
            px = x + (CW - tw - (len(row) - 1) * gap) / 2
            for v in row:
                draw_dot_card(c, v, px, y, s)
                px += dot_card_w(v, s) + gap
            y -= s + 18
    return Block(h, draw, answer=", ".join(str(v) for v in cards))


# ---- patterns and shapes -----------------------------------------------------
def pattern_answer(seq):
    for p in range(1, len(seq)):
        core = {}
        ok = True
        for i, t in enumerate(seq):
            if t == "?":
                continue
            if core.setdefault(i % p, t) != t:
                ok = False
                break
        if ok and all(i % p in core for i, t in enumerate(seq) if t == "?") and len(core) == p:
            # need at least one full repeat shown to be a real pattern
            if sum(1 for t in seq if t != "?") >= 2 * p:
                return [core[i % p] for i, t in enumerate(seq) if t == "?"]
    return None


def b_pattern_strip(sec, num, seed):
    need(sec, "prompt", "sequence")
    seq = sec["sequence"]
    if not isinstance(seq, list) or not 3 <= len(seq) <= 16:
        raise SpecError("'sequence' must list 3 to 16 tokens")
    for t in seq:
        if t == "?":
            continue
        if not (TOKEN_RE.match(str(t)) or t in PICS):
            raise SpecError(f"pattern token {t!r} must look like 'circle-red' (shape: {', '.join(TOKEN_SHAPES)}; "
                            f"color: {', '.join(COLORS)}) or be '?'")
        if t in PICS:
            pic(t)
    cell, gap = 58, 6
    if len(seq) == 9:   # one more than fits: a little smaller, so the row is not broken
        cell, gap = 53, 5
    per = int((CW - 12) // (cell + gap))
    nrows = math.ceil(len(seq) / per)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + nrows * (cell + 16) + 4

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for r in range(nrows):
            row = seq[r * per:(r + 1) * per]
            w = len(row) * (cell + gap) + 10
            rrect(c, x, y - cell - 12, w, cell + 12, 12, stroke=LIGHT, fill=HexColor("#F8F9FA"), lw=1.2)
            for j, t in enumerate(row):
                cx = x + 8 + j * (cell + gap) + cell / 2
                cy = y - 6 - cell / 2
                if t == "?":
                    rrect(c, cx - cell / 2 + 2, cy - cell / 2 + 2, cell - 4, cell - 4, 8,
                          stroke=SOFT, fill=white, lw=1.4, dash=(4, 3))
                    centered(c, "?", cx, cy - 12, F, 32, LIGHT)
                elif t in PICS:
                    draw_pic(c, t, cx, cy, cell - 8)
                else:
                    shape, color = t.split("-")
                    draw_shape(c, shape, cx, cy, cell - 10, color, lw=1.8)
            y -= cell + 16
    ans = pattern_answer(seq)
    words = [" ".join(reversed(a.split("-"))) if TOKEN_RE.match(a) else a for a in ans or []]
    return Block(h, draw, answer=", ".join(words) if words else None)


def b_shape_find(sec, num, seed):
    need(sec, "prompt", "target", "count")
    target = sec["target"]
    if target not in FIND_SHAPES:
        raise SpecError(f"'target' must be one of {', '.join(FIND_SHAPES)} (got {target!r})")
    count = as_int(sec["count"], "count", 1, 10)
    rnd = rng_for(seed)
    cols, rows = 5, 3
    ndis = min(max(4, count), cols * rows - count)
    others = [s for s in FIND_SHAPES if s != target]
    rnd.shuffle(others)
    if target in ("rhombus", "rectangle"):
        others.remove("square")     # a square is one of these too, so it can't be a wrong answer
    kinds = [target] * count + [others[i % len(others)] for i in range(ndis)]
    cells = [(i % cols, i // cols) for i in range(cols * rows)]
    rnd.shuffle(cells)
    placed = []
    for kind, (cx, cy) in zip(kinds, cells):
        size = rnd.uniform(50, 68)
        rot = 0 if kind == "circle" else rnd.choice([0, 0, 15, 30, 45, 90, 180, -20, -60]) if kind != "oval" else rnd.choice([0, 30, 90, -30])
        if kind == "square" and target == "rhombus":
            rot = rnd.choice([0, 15, -15])
        placed.append((kind, cx, cy, size, rot, rnd.uniform(-8, 8), rnd.uniform(-6, 6)))
    area_h = 270
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + area_h

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        # model on the left
        rrect(c, x, y - 112, 96, 112, 12, stroke=GROWNUP_LINE, fill=MODEL_FILL, lw=1.2)
        draw_shape(c, target, x + 48, y - 50, 64, "yellow", lw=2.2)
        caption(c, target, x + 48, y - 102, 10)
        ax, aw = x + 110, CW - 110
        rrect(c, ax, y - area_h, aw, area_h, 14, stroke=LIGHT, lw=1.4)
        cw, ch = aw / cols, area_h / rows
        for kind, gx, gy, size, rot, jx, jy in placed:
            cx = ax + cw * (gx + 0.5) + jx
            cy = y - ch * (gy + 0.5) + jy
            far = size * 0.72 + 4       # a turned shape's corners stay inside the box
            cx = min(max(cx, ax + far), ax + aw - far)
            cy = min(max(cy, y - area_h + far), y - far)
            draw_shape(c, kind, cx, cy, size, None, rot, lw=2.6)
    plural = {"rhombus": "rhombuses"}.get(target, target + "s")
    return Block(h, draw, answer=f"{count} {target if count == 1 else plural}")


def b_compare_groups(sec, num, seed):
    need(sec, "prompt", "left", "right", "ask")
    Lg, Rg = sec["left"], sec["right"]
    for side, g in (("left", Lg), ("right", Rg)):
        if not isinstance(g, dict):
            raise SpecError(f"'{side}' must be {{picture, count}}")
        need(g, "picture", "count")
        check_pics([g["picture"]], side)
        as_int(g["count"], f"{side}.count", 0, 15)
    ask = sec["ask"]
    if ask not in ("more", "fewer", "same"):
        raise SpecError(f"'ask' must be more, fewer or same (got {ask!r})")
    mx = max(Lg["count"], Rg["count"], 1)
    size = 40 if mx <= 10 else 34
    per = 5
    nrows = math.ceil(mx / per)
    bw = (CW - 30) / 2
    bh = nrows * (size + 8) + 20
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + bh

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for j, g in enumerate((Lg, Rg)):
            gx = x + j * (bw + 30)
            gw = per * (size + 8) + 16
            rrect(c, gx, y - bh, bw, bh, 14, stroke=INK, lw=1.8)
            step = size + 8
            for i in range(g["count"]):
                r, col = divmod(i, per)
                draw_pic(c, g["picture"], gx + (bw - gw) / 2 + 12 + step * col + size / 2,
                         y - 14 - step * r - size / 2, size)
    lc, rc = Lg["count"], Rg["count"]
    if ask == "same":
        ans = "same" if lc == rc else f"not the same ({lc} and {rc})"
    elif lc == rc:
        ans = f"same ({lc})"
    else:
        more_left = lc > rc
        pick_left = more_left if ask == "more" else not more_left
        ans = f"{'left' if pick_left else 'right'} ({lc if pick_left else rc})"
    return Block(h, draw, answer=ans)


def b_size_compare(sec, num, seed):
    need(sec, "prompt", "pictures", "sizes", "ask")
    pics, sizes = sec["pictures"], sec["sizes"]
    if isinstance(pics, str):
        pics = [pics] * len(sizes) if isinstance(sizes, list) else [pics]
    if not isinstance(pics, list) or not isinstance(sizes, list) or not 2 <= len(sizes) <= 5:
        raise SpecError("'sizes' must list 2 to 5 numbers")
    if len(pics) == 1:
        pics = pics * len(sizes)
    if len(pics) != len(sizes):
        raise SpecError("'pictures' and 'sizes' must have the same length")
    check_pics(pics, "pictures")
    for s in sizes:
        if not isinstance(s, (int, float)) or not 0.4 <= s <= 1.0:
            raise SpecError(f"each size must be 0.4 to 1.0 (got {s!r})")
    ask = sec["ask"]
    if ask not in ("biggest", "smallest", "longest", "shortest", "tallest"):
        raise SpecError(f"'ask' must be biggest, smallest, longest, shortest or tallest (got {ask!r})")
    maxs = 128 if len(sizes) <= 4 else 104
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + maxs + 14

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        ground = y - maxs - 6
        c.setStrokeColor(LIGHT)
        c.setLineWidth(2)
        c.line(x, ground, x + CW, ground)
        cw = CW / len(sizes)
        for i, (k, s) in enumerate(zip(pics, sizes)):
            draw_pic_bottom(c, k, x + cw * (i + 0.5), ground + 2, maxs * s)
    target = max(sizes) if ask in ("biggest", "longest", "tallest") else min(sizes)
    pos = [i + 1 for i, s in enumerate(sizes) if s == target]
    return Block(h, draw, answer="picture " + " and ".join(map(str, pos)) + " from the left")


# ---- cut and paste -----------------------------------------------------------
def b_sort_mat(sec, num, seed):
    need(sec, "prompt", "categories", "pictures")
    cats, pics = sec["categories"], sec["pictures"]
    if not isinstance(cats, list) or not 2 <= len(cats) <= 4:
        raise SpecError("'categories' must list 2 to 4 labels or pictures")
    if not isinstance(pics, list) or not 2 <= len(pics) <= 12:
        raise SpecError("'pictures' must list 2 to 12 pictures to sort")
    for cat in cats:
        if not isinstance(cat, str) or not cat.strip():
            raise SpecError("each category must be a label or picture key")
        if cat.startswith("picture:"):
            check_pics([cat[8:]], "categories")
        elif item_kind(cat) == "pic":
            pic(cat)
    check_pics(pics, "pictures", allow_tokens=True)
    order = list(range(len(pics)))
    rng_for(seed).shuffle(order)
    k = len(cats)
    colw = (CW - (k - 1) * 12) / k
    piece = 72
    per_col = max(1, int((colw - 8) // (piece + 6)))
    expect = math.ceil(len(pics) / k) + 1
    glue_h = max(110, math.ceil(expect / per_col) * (piece + 6) + 12)
    spaces = as_int(sec.get("spaces", 0), "spaces", 0, 5)     # a graph: one picture on top of another
    if spaces:
        glue_h = spaces * (piece + 2) + 8
    head_h = 70
    per = int(CW // (piece + 12))
    prow = math.ceil(len(pics) / per)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + head_h + glue_h + 30 + prow * (piece + 12)

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        for i, cat in enumerate(cats):
            cx0 = x + i * (colw + 12)
            color = BADGES[(i + 1) % len(BADGES)]
            rrect(c, cx0, y - head_h - glue_h, colw, head_h + glue_h, 14, stroke=color, lw=2.4)
            c.setStrokeColor(color)
            c.setLineWidth(1.2)
            c.line(cx0, y - head_h, cx0 + colw, y - head_h)
            for n in range(spaces):
                rrect(c, cx0 + (colw - piece) / 2, y - head_h - glue_h + 5 + n * (piece + 2), piece, piece, 4,
                      stroke=LIGHT, lw=1.1)
            key = cat[8:] if cat.startswith("picture:") else cat
            mid = cx0 + colw / 2
            if item_kind(key) in ("pic", "token", "shape", "letter", "num"):
                draw_item(c, key, mid, y - 30, 46)
                if item_kind(key) == "pic":
                    caption(c, key, mid, y - head_h + 6, 9)
            else:
                p = para("<para align=center>" + escape(key) + "</para>", 18, FB, 21)
                _, ph2 = p.wrap(colw - 12, 200)
                p.drawOn(c, cx0 + 6, y - head_h / 2 - ph2 / 2)
        yc = y - head_h - glue_h - 15
        cut_line(c, x, yc, CW)
        y2 = yc - 15
        gap = (CW - per * piece) / per
        for j, idx in enumerate(order):
            r, col = divmod(j, per)
            px = x + gap / 2 + col * (piece + gap)
            py = y2 - r * (piece + 12)
            rrect(c, px, py - piece, piece, piece, 4, stroke=CUT, lw=1.1, dash=(5, 3))
            draw_item(c, pics[idx], px + piece / 2, py - piece / 2 + 5, piece - 24)
            t = item_caption(pics[idx])
            if t:
                caption(c, t, px + piece / 2, py - piece + 4, 9)
    return Block(h, draw)


def b_sequence_cards(sec, num, seed):
    need(sec, "prompt", "steps")
    steps = sec["steps"]
    if not isinstance(steps, list) or not 2 <= len(steps) <= 4:
        raise SpecError("'steps' must list 2 to 4 steps")
    for s in steps:
        if not isinstance(s, dict):
            raise SpecError("each step must be {caption, picture}")
        need(s, "picture", "caption")
        check_pics([s["picture"]], "picture")
    k = len(steps)
    gapw = 14
    cw_ = min(150, (CW - (k - 1) * gapw) / k)
    chh = 140
    order = derange(steps, rng_for(seed))
    words = {2: ["first", "then"], 3: ["first", "next", "last"], 4: ["first", "next", "then", "last"]}[k]
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + 16 + chh + 34 + chh

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        total = k * cw_ + (k - 1) * gapw
        x0 = x + (CW - total) / 2
        for i in range(k):
            bx = x0 + i * (cw_ + gapw)
            rrect(c, bx, y - 16 - chh, cw_, chh, 10, stroke=INK, fill=HexColor("#F8F9FA"), lw=1.6)
            color = BADGES[i % len(BADGES)]
            c.setFillColor(color)
            c.circle(bx + cw_ / 2, y - 16, 14, stroke=0, fill=1)
            centered(c, str(i + 1), bx + cw_ / 2, y - 22, FB, 17, white)
            caption(c, "glue " + words[i] + " here", bx + cw_ / 2, y - 16 - chh / 2, 10)
        yc = y - 16 - chh - 17
        cut_line(c, x, yc, CW)
        yy = yc - 17
        for i, idx in enumerate(order):
            bx = x0 + i * (cw_ + gapw)
            s = steps[idx]
            rrect(c, bx + 4, yy - chh + 4, cw_ - 8, chh - 8, 6, stroke=CUT, lw=1.1, dash=(5, 3))
            draw_pic(c, s["picture"], bx + cw_ / 2, yy - 58, 78)
            p = para("<para align=center>" + escape(s["caption"]) + "</para>", 11, F, 13)
            _, ph2 = p.wrap(cw_ - 20, 100)
            p.drawOn(c, bx + 10, yy - 104 - ph2 + 8)
    return Block(h, draw, answer=" / ".join(s["caption"] for s in steps))


# ---- drawing, letters, numbers ---------------------------------------------
def b_draw_box(sec, num, seed):
    need(sec, "prompt")
    lines = as_int(sec.get("lines", 0), "lines", 0, 2)
    H = 40
    lh = H + 0.39 * H + 14
    box_h = 210
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + box_h + lines * lh + (8 if lines else 0)

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        bh = box_h + (hh - h)
        rrect(c, x, y - bh, CW, bh, 16, stroke=INK, lw=2.2)
        y -= bh + 8
        for _ in range(lines):
            draw_hw_lines(c, x, y - H - 6, CW, H)
            y -= lh
    return Block(h, draw, flex=140, shrink=110)


def b_letter_find(sec, num, seed):
    need(sec, "prompt", "target", "letters")
    t = str(sec["target"])
    if len(t) != 1 or not t.isalpha():
        raise SpecError(f"'target' must be one letter (got {t!r})")
    letters = re.sub(r"\s", "", str(sec["letters"]))
    if not 12 <= len(letters) <= 24 or not letters.isalpha():
        raise SpecError(f"'letters' must be 12 to 24 letters (got {len(letters)})")
    if t not in letters:
        raise SpecError(f"target {t!r} does not appear in 'letters'")
    per = 8
    cell = 54
    nrows = math.ceil(len(letters) / per)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + max(nrows * (cell + 6), 110)

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"])
        rrect(c, x, y - 104, 90, 104, 12, stroke=GROWNUP_LINE, fill=MODEL_FILL, lw=1.4)
        centered(c, t, x + 45, y - 72, F, 62)
        gx = x + 110
        gw = (CW - 110) / per
        for i, ch in enumerate(letters):
            r, col = divmod(i, per)
            cx = gx + gw * (col + 0.5)
            cy = y - r * (cell + 6) - cell / 2
            centered(c, ch, cx, cy - 13, F, 40)
    found = sum(1 for ch in letters if ch == t)
    return Block(h, draw, answer=f"{found} {t}")


def b_number_line(sec, num, seed):
    need(sec, "prompt", "from", "to")
    a = as_int(sec["from"], "from", 0, 100)
    b = as_int(sec["to"], "to", 0, 100)
    if b <= a or b - a + 1 > 30:
        raise SpecError("'to' must be bigger than 'from', with at most 30 numbers")
    blanks = sec.get("blanks", [])
    for v in blanks:
        as_int(v, "blanks", a, b)
    nums = list(range(a, b + 1))
    per = 11 if len(nums) == 11 else 10     # 0 to 10 on one row, not 10 alone on a second
    cell = min(50, CW / per)
    nrows = math.ceil(len(nums) / per)
    ph = prompt_height(sec["prompt"]) + 10
    h = ph + nrows * (cell + 14) - 14 + 4

    def draw(c, x, ytop, hh):
        y = ytop - draw_prompt(c, x, ytop, num, sec["prompt"]) - 2
        for r in range(nrows):
            row = nums[r * per:(r + 1) * per]
            x0 = x + (CW - per * cell) / 2
            for j, v in enumerate(row):
                bx = x0 + j * cell
                if v in blanks:
                    c.setFillColor(white)
                    c.setStrokeColor(INK)
                    c.setLineWidth(2)
                    c.rect(bx, y - cell, cell, cell, stroke=1, fill=1)
                    c.setStrokeColor(LIGHT)
                    c.setLineWidth(1)
                    c.line(bx + 10, y - cell + 9, bx + cell - 10, y - cell + 9)
                else:
                    c.setFillColor(HexColor("#E7F0FA"))
                    c.setStrokeColor(INK)
                    c.setLineWidth(2)
                    c.rect(bx, y - cell, cell, cell, stroke=1, fill=1)
                    centered(c, str(v), bx + cell / 2, y - cell / 2 - 10, F, 28 if v < 10 else 25)
            y -= cell + 14
    return Block(h, draw, answer=", ".join(str(v) for v in sorted(blanks)) if blanks else None)


BUILDERS = {name: globals()["b_" + name] for name in SECTION_TYPES}

# The fields each section type draws, beside "type", "prompt" and "key". Anything else in a lesson would be
# left off the page without a word, so it is an error.
SECTION_FIELDS = {
    "text": "text", "trace_letter": "letter case count", "trace_numeral": "numeral count", "trace_name": "count",
    "picture_choice_row": "pictures answer", "picture_match": "left right", "count_and_circle": "items",
    "count_and_write": "items", "ten_frame": "frames", "dot_card_row": "cards", "pattern_strip": "sequence",
    "shape_find": "target count", "compare_groups": "left right ask", "size_compare": "pictures sizes ask",
    "sort_mat": "categories pictures spaces", "sequence_cards": "steps", "draw_box": "lines",
    "letter_find": "target letters", "number_line": "from to blanks",
}
PART_FIELDS = {     # what each entry of a list may hold
    ("count_and_circle", "items"): "picture count choices", ("count_and_write", "items"): "picture count",
    ("ten_frame", "frames"): "filled size", ("sequence_cards", "steps"): "caption picture",
    ("compare_groups", "left"): "picture count", ("compare_groups", "right"): "picture count",
}


def check_fields(sec):
    t = sec["type"]
    extra = [k for k in sec if k not in SECTION_FIELDS[t].split() + ["type", "prompt", "key"]]
    for (kind, field), known in PART_FIELDS.items():
        if kind == t:
            parts = sec.get(field)
            for part in parts if isinstance(parts, list) else [parts]:
                extra += [f"{field}.{k}" for k in part or {} if k not in known.split()]
    if extra:
        raise SpecError(f"the page does not draw {', '.join(extra)}")


# ----------------------------------------------------------------------------
# Page assembly
# ----------------------------------------------------------------------------
def grownup_para(text):
    return para('<font name="Andika-Bold">For grown-ups:</font> ' + escape(text), 10, F, 13)


TITLE_ROOM = CW - 190


def title_lines(title, first):
    """(font size, lines) for the page title: shrink a little, then wrap to 2 lines."""
    size = 30 if first else 20
    low = 20 if first else 16
    while size > low and pdfmetrics.stringWidth(title, FB, size) > TITLE_ROOM:
        size -= 1
    if pdfmetrics.stringWidth(title, FB, size) <= TITLE_ROOM:
        return size, [title]
    return size, simpleSplit(title, FB, size, TITLE_ROOM)


def title_extra(title, first):
    size, lines = title_lines(title, first)
    return (len(lines) - 1) * (size + 3)


def header_height(first, spec):
    extra = title_extra(str(spec["page_title"]), first)
    if not first:
        return 46 + extra
    p = grownup_para(spec["instructions_for_parent"])
    _, h = p.wrap(CW - 24, 1000)
    return 50 + h + 16 + 16 + extra


def draw_header(c, spec, first, page_no, npages):
    title = str(spec["page_title"])
    size, lines = title_lines(title, first)
    extra = title_extra(title, first)
    top = PAGE_H - M
    c.setFont(FB, size)
    c.setFillColor(INK)
    for k, line in enumerate(lines):
        c.drawString(M, top - size + 2 - k * (size + 3), line)
    # name line
    c.setFont(F, 12)
    c.setFillColor(SOFT)
    nx = PAGE_W - M - 170
    c.drawString(nx, top - 22, "Name")
    c.setStrokeColor(SOFT)
    c.setLineWidth(1)
    c.line(nx + 36, top - 24, PAGE_W - M, top - 24)
    # rainbow rule
    y = top - (44 if first else 32) - extra
    seg = CW / len(BADGES)
    c.setLineWidth(3)
    for i, col in enumerate(BADGES):
        c.setStrokeColor(col)
        c.line(M + i * seg, y, M + (i + 1) * seg - 3, y)
    if first:
        p = grownup_para(spec["instructions_for_parent"])
        _, h = p.wrap(CW - 24, 1000)
        rrect(c, M, y - 10 - h - 16, CW, h + 16, 8, stroke=GROWNUP_LINE, fill=GROWNUP_FILL, lw=1)
        p.drawOn(c, M + 12, y - 10 - 8 - h)


def draw_footer(c, lesson_id, page_no, npages, answers):
    c.setFont(F, 9)
    c.setFillColor(SOFT)
    c.drawString(M, FOOTER_Y, f"{lesson_id}   ·   Pre-K 4")
    c.drawRightString(PAGE_W - M, FOOTER_Y, f"page {page_no} of {npages}")
    if answers:
        txt = "Answers for grown-ups:  " + ";   ".join(answers)
        p = para(escape(txt), 8, F, 10, SOFT)
        _, h = p.wrap(CW, 100)
        p.drawOn(c, M, FOOTER_Y + 12)


def build_blocks(spec, seed_base):
    errs = []
    if not isinstance(spec, dict):
        return None, ["printable JSON must be an object"]
    for k in ("page_title", "instructions_for_parent", "sections"):
        if k not in spec:
            errs.append(f"printable JSON is missing '{k}'")
    if errs:
        return None, errs
    if len(title_lines(str(spec["page_title"]), True)[1]) > 2:
        errs.append(f"page_title is too long for the header ({len(str(spec['page_title']))} characters); "
                    "keep it under about 60")
    if not isinstance(spec["sections"], list) or not spec["sections"]:
        return None, ["'sections' must be a non-empty list"]
    blocks = []
    num = 0
    for i, sec in enumerate(spec["sections"], 1):
        t = sec.get("type") if isinstance(sec, dict) else None
        if t not in BUILDERS:
            errs.append(f"section {i}: unknown type {t!r} (allowed: {', '.join(SECTION_TYPES)})")
            continue
        if t != "text":
            num += 1
        try:
            check_fields(sec)
            block = BUILDERS[t](sec, num, f"{seed_base}#{i}")
            if sec.get("key"):      # the lesson says the answer: "draw 3 more" is not the number printed
                block.answer = str(sec["key"])
            blocks.append((i, t, num, block))
        except SpecError as e:
            errs.append(f"section {i} ({t}): {e}")
    return blocks, errs


def paginate(blocks, spec):
    first_avail = PAGE_H - M - header_height(True, spec) - CONTENT_BOTTOM
    cont_avail = PAGE_H - M - header_height(False, spec) - CONTENT_BOTTOM
    pages, cur, used = [], [], 0
    avail = first_avail
    errs = []
    for n, (i, t, num, b) in enumerate(blocks):
        if b.h - b.shrink > cont_avail:
            errs.append(f"section {i} ({t}) is too tall for one page ({(b.h - b.shrink) / 72:.1f} in; a page "
                        f"holds {cont_avail / 72:.1f} in). Split it into two sections or use fewer items.")
            continue
        h = b.h - b.shrink
        if b.keep_with_next and n + 1 < len(blocks):
            nb = blocks[n + 1][3]
            h += GAP + nb.h - nb.shrink
        room = avail - used - (GAP if cur else 0)
        if cur and h > room:
            pages.append(cur)
            cur, used, avail = [], 0, cont_avail
            room = avail
        b.extra = -min(b.shrink, max(0, b.h - room))
        used += b.h + b.extra + (GAP if cur else 0)
        cur.append(b)
    if cur:
        pages.append(cur)
    # give leftover space to flexible blocks (drawing boxes)
    for pi, page in enumerate(pages):
        avail = first_avail if pi == 0 else cont_avail
        left = avail - sum(b.h + b.extra for b in page) - GAP * (len(page) - 1)
        for b in page:
            if b.flex and left > 0 and b.extra == 0:
                b.extra = min(b.flex, left)
                left -= b.extra
    return pages, errs


def render(spec, lesson_id, out_path, seed_base=None):
    blocks, errs = build_blocks(spec, seed_base or lesson_id)
    if errs:
        return errs, 0
    pages, errs = paginate([b for b in blocks], spec)
    if errs:
        return errs, 0
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    c = rl_canvas.Canvas(out_path, pagesize=letter)
    c.setTitle(f"{lesson_id}: {spec['page_title']}")
    c.setAuthor("Home learning program, Pre-K 4")
    c.setSubject("Printable student page")
    num_of = {id(b): num for (_, _, num, b) in blocks}
    for pi, page in enumerate(pages):
        first = pi == 0
        draw_header(c, spec, first, pi + 1, len(pages))
        y = PAGE_H - M - header_height(first, spec)
        answers = []
        for b in page:
            hh = b.h + b.extra
            b.draw(c, M, y, hh)
            y -= hh + GAP
            if b.answer:
                answers.append(f"{num_of[id(b)]}) {b.answer}")
        draw_footer(c, lesson_id, pi + 1, len(pages), answers)
        c.showPage()
    c.save()
    return [], len(pages)


# ----------------------------------------------------------------------------
# Lesson files
# ----------------------------------------------------------------------------
LESSON_RE = re.compile(r"^k2-u(\d\d)-l(\d\d)-.*\.json$")


def find_lessons(paths):
    files = []
    for p in paths:
        if os.path.isdir(p):
            for root, _, fs in os.walk(p):
                files += [os.path.join(root, f) for f in fs if LESSON_RE.match(f)]
        elif os.path.isfile(p):
            # A lesson's Markdown file stands for the lesson: read the JSON beside it.
            files.append(re.sub(r"\.md$", ".json", p))
        else:
            print(f"ERROR: {p}: no such file or folder", file=sys.stderr)
            files.append(None)
    return sorted(files, key=lambda f: f or "")


def extract_spec(path):
    try:
        with open(path, encoding="utf-8") as f:
            lesson = json.load(f)
    except json.JSONDecodeError as e:
        raise SpecError(f"the lesson file is not valid JSON: {e}")
    m = re.match(r"^k2-u(\d\d)-l(\d\d)$", str(lesson.get("id", "")))
    if not m:
        raise SpecError("the lesson has no id like k2-uNN-lNN")
    spec = lesson.get("printableSpec")
    if not isinstance(spec, dict) or "sections" not in spec:
        raise SpecError("the lesson has no printableSpec with a 'sections' key")
    return lesson["id"], m.group(1), spec


# ----------------------------------------------------------------------------
# Built-in sample using every section type
# ----------------------------------------------------------------------------
SAMPLE = {
    "page_title": "Every Section Type (sample)",
    "instructions_for_parent": "This sample shows every kind of section the renderer can draw. "
                               "Read each numbered line aloud, then let your child point, circle, trace, "
                               "count, cut or draw. Stop while it is still fun.",
    "sections": [
        {"type": "text", "text": "Hello! Let's play with letters, numbers and shapes today."},
        {"type": "trace_letter", "letter": "m", "case": "lower", "count": 5},
        {"type": "trace_letter", "letter": "S", "case": "upper", "count": 5},
        {"type": "trace_numeral", "numeral": "4", "count": 6},
        {"type": "trace_name", "count": 1},
        {"type": "picture_choice_row", "prompt": "Circle the pictures that start with /m/.",
         "pictures": ["moon", "sun", "monkey", "map"], "answer": ["moon", "monkey", "map"]},
        {"type": "picture_match", "prompt": "Draw a line from each letter to a picture that starts with its sound.",
         "left": ["letter:m", "letter:s", "letter:t"], "right": ["moon", "sun", "tiger"]},
        {"type": "count_and_circle", "prompt": "Count the pictures. Circle the number.",
         "items": [{"picture": "apple", "count": 3, "choices": [2, 3, 5]},
                   {"picture": "duck", "count": 7, "choices": [7, 4, 9]}]},
        {"type": "count_and_write", "prompt": "Count. Write the number or make that many dots in the box.",
         "items": [{"picture": "star", "count": 4}, {"picture": "fish", "count": 2}]},
        {"type": "ten_frame", "prompt": "How many counters? Point and count.",
         "frames": [{"filled": 3, "size": 5}, {"filled": 7, "size": 10}]},
        {"type": "dot_card_row", "prompt": "Quick look! How many dots?", "cards": [2, 5, 0, 8]},
        {"type": "pattern_strip", "prompt": "Say the pattern. What comes next? Draw it.",
         "sequence": ["circle-red", "square-blue", "circle-red", "square-blue", "circle-red", "?", "?"]},
        {"type": "pattern_strip", "prompt": "All the shapes and colors.",
         "sequence": ["circle-red", "square-blue", "triangle-yellow", "star-green", "heart-orange", "circle-purple", "banana", "?"]},
        {"type": "shape_find", "prompt": "Color every triangle.", "target": "triangle", "count": 5},
        {"type": "compare_groups", "prompt": "Which group has more? Circle it.",
         "left": {"picture": "cookie", "count": 4}, "right": {"picture": "cookie", "count": 6}, "ask": "more"},
        {"type": "size_compare", "prompt": "Circle the tallest tree.", "pictures": ["tree", "tree", "tree"],
         "sizes": [0.6, 1.0, 0.8], "ask": "tallest"},
        {"type": "sort_mat", "prompt": "Cut out the pictures. Glue each one where it belongs.",
         "categories": ["Animals", "Food"],
         "pictures": ["cat", "apple", "dog", "banana", "cow", "pizza", "frog", "carrot"]},
        {"type": "sequence_cards", "prompt": "Cut out the cards. Put them in order: first, next, last.",
         "steps": [{"picture": "seed", "caption": "Plant a seed."},
                   {"picture": "tulip", "caption": "It grows."},
                   {"picture": "sunflower", "caption": "A big flower!"}]},
        {"type": "draw_box", "prompt": "Draw your family. Tell a grown-up about your picture.", "lines": 1},
        {"type": "letter_find", "prompt": "Find every letter a. Circle it.", "target": "a",
         "letters": "amtsaga dbaqmsta tapa"},
        {"type": "number_line", "prompt": "Say the numbers. Write the missing ones.", "from": 1, "to": 10,
         "blanks": [3, 6, 9]},
        {"type": "sort_mat", "prompt": "Sort the shapes by color.",
         "categories": ["circle-red", "circle-blue", "circle-yellow"],
         "pictures": ["square-red", "triangle-blue", "heart-yellow", "star-red", "circle-blue", "square-yellow"]},
    ],
}


def show(path):
    return os.path.relpath(path, K2) if path.startswith(K2 + os.sep) else path


def main(argv):
    ap = argparse.ArgumentParser(description="Render K2 printable student pages to PDF.")
    ap.add_argument("paths", nargs="*", help="lesson files or folders (default: all of k2/units)")
    ap.add_argument("--sample", action="store_true",
                    help="render a built-in sample with every section type to printables/_samples/")
    ap.add_argument("--out", metavar="DIR", default=OUT,
                    help="output root instead of k2/printables (files go to DIR/uNN/<id>.pdf)")
    args = ap.parse_args(argv)
    out_root = os.path.abspath(args.out)

    if args.sample:
        out = os.path.join(out_root, "_samples", "all-section-types.pdf")
        errs, n = render(SAMPLE, "sample", out)
        if errs:
            for e in errs:
                print(f"ERROR: sample: {e}", file=sys.stderr)
            return 1
        print(f"wrote {show(out)} ({n} pages)")
        if not args.paths:
            return 0

    if not args.paths and not os.path.isdir(UNITS):
        print("No lesson files found (k2/units does not exist yet).")
        return 0
    files = find_lessons(args.paths or [UNITS])
    if not files:
        print("No lesson files found (looked for k2-uNN-lNN-*.json).")
        return 0
    bad = 0
    ok = 0
    for f in files:
        if f is None:
            bad += 1
            continue
        rel = os.path.relpath(f, K2) if f.startswith(K2) else f
        try:
            lesson_id, unit, spec = extract_spec(f)
        except (SpecError, OSError, UnicodeDecodeError) as e:
            print(f"ERROR: {rel}: {e}", file=sys.stderr)
            bad += 1
            continue
        out = os.path.join(out_root, f"u{unit}", f"{lesson_id}.pdf")
        errs, n = render(spec, lesson_id, out)
        if errs:
            for e in errs:
                print(f"ERROR: {rel}: {e}", file=sys.stderr)
            bad += 1
            continue
        ok += 1
        note = "  (note: more than 2 pages; consider trimming)" if n > 2 else ""
        print(f"wrote {show(out)} ({n} page{'s' if n != 1 else ''}){note}")
    print(f"{ok} rendered, {bad} with errors")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
