#!/usr/bin/env python3
"""Build every K3 printable manipulative as a print-ready PDF (US Letter).

    python3 -I tools/make_printables.py            # build everything + printables/README.md
    python3 -I tools/make_printables.py <id> ...   # build only these ids (catalog ids or k3-book-fXX)

Writes printables/pdf/<id>.pdf for every id in printables/catalog.json, one PDF per decodable
book found in books/k3-book-f*.json (plus the combined k3-pr-decodable-books.pdf), and
printables/README.md. Picture emoji are rendered once with Pillow + Noto Color Emoji and cached
in assets/pictures/<key>.png. Output is deterministic (reportlab invariant mode), so running it
again gives the same files.

Lettering: child-facing letters use DejaVu Sans, whose g is already single-story; the
double-story a is swapped for the single-story U+0251 glyph so every "a" she sees is the
handwriting a. Handwriting pages use stroke-drawn ball-and-stick letters (defined below), not a font.
"""
import glob
import json
import math
import os
import random
import re
import sys

from PIL import Image, ImageDraw, ImageFont
from PIL.PngImagePlugin import PngInfo
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
PDF_DIR = os.path.join(ROOT, "printables", "pdf")
PIC_DIR = os.path.join(ROOT, "assets", "pictures")
BOOK_DIR = os.path.join(ROOT, "books")
# On a machine without these fonts in the usual place, K3_FONTS names a folder laid out the same way.
FONT_DIR = os.environ.get("K3_FONTS", "/usr/share/fonts/truetype") + "/"
EMOJI_FONT = FONT_DIR + "noto/NotoColorEmoji.ttf"

CATALOG = json.load(open(os.path.join(ROOT, "printables", "catalog.json")))["printables"]
CAT = {p["id"]: p for p in CATALOG}
PICS = json.load(open(os.path.join(ROOT, "assets", "picture-words.json")))["pictures"]
# A few printable-only pictures (not lesson picture keys); cached with a "pr-" prefix.
EXTRA_PICS = {
    "pr-thinking": "\U0001F914", "pr-eyes": "\U0001F440", "pr-fly": "\U0001FAB0",
    "pr-cricket-bat": "\U0001F3CF", "pr-sunny": "\U0001F31E", "pr-flag": "\U0001F3C1",
    "pr-trophy": "\U0001F3C6", "pr-pencil": "✏️", "pr-feather": "\U0001FAB6",
    "pr-question": "❓", "pr-person": "\U0001F9D1", "pr-sparkles": "✨",
    "pr-tree-deciduous": "\U0001F333", "pr-car-blue": "\U0001F699", "pr-hand-point": "\U0001F449",
    "pr-snowman": "☃️", "pr-ice-cream": "\U0001F366", "pr-magnifier": "\U0001F50D",
    "pr-ear": "\U0001F442", "pr-down": "\u2B07\uFE0F", "pr-books": "\U0001F4DA", "pr-world": "\U0001F30E", "pr-page": "\U0001F4C4",
}

# ---------------------------------------------------------------------------- fonts
pdfmetrics.registerFont(TTFont("Kid", FONT_DIR + "dejavu/DejaVuSans.ttf"))
pdfmetrics.registerFont(TTFont("KidB", FONT_DIR + "dejavu/DejaVuSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("Txt", FONT_DIR + "liberation/LiberationSans-Regular.ttf"))
pdfmetrics.registerFont(TTFont("TxtB", FONT_DIR + "liberation/LiberationSans-Bold.ttf"))
pdfmetrics.registerFont(TTFont("TxtI", FONT_DIR + "liberation/LiberationSans-Italic.ttf"))


def kid(s):
    """Child-facing text: single-story a (DejaVu Sans g is already single-story)."""
    return s.replace("a", "ɑ")


# ---------------------------------------------------------------------------- palette (calm)
INK = HexColor("#2E3440")
SOFT = HexColor("#5E6773")
HINT = HexColor("#9AA3AE")
CUT = HexColor("#8A939E")
LINE = HexColor("#C3CAD3")
PALE = HexColor("#EEF1F4")
BLUE = HexColor("#4F7CAC")
BLUE_D = HexColor("#365C85")
BLUE_L = HexColor("#DDE8F3")
TEAL = HexColor("#3A9188")
TEAL_L = HexColor("#D7EEEA")
GOLD = HexColor("#E3B23C")
GOLD_L = HexColor("#FBF0D3")
RED = HexColor("#D1495B")          # vowels
RED_L = HexColor("#F7DADF")
GREEN = HexColor("#6A9F58")
GREEN_L = HexColor("#E2F0DC")
PLUM = HexColor("#8E6BAF")
PLUM_L = HexColor("#ECE4F4")
ORANGE = HexColor("#E07A3F")
ORANGE_L = HexColor("#FBE3D3")
BROWN = HexColor("#9C6B43")
SKY = HexColor("#E6F1FA")
GRASS = HexColor("#CFE6C1")
COUNTER_RED = HexColor("#D64550")
COUNTER_YEL = HexColor("#F2C230")
VOWELS = set("aeiou")
CARD_COLORS = [BLUE, TEAL, PLUM, ORANGE, GREEN, GOLD]

IN = inch
M = 0.5 * IN  # page margin
EDGE = 0.4 * IN  # no text closer than this to any page edge (home printers clip near the edge)
FOOT_Y = 0.47 * IN  # footer baseline


class Box:
    def __init__(self, x0, y0, x1, y1):
        self.x0, self.y0, self.x1, self.y1 = x0, y0, x1, y1

    @property
    def w(self):
        return self.x1 - self.x0

    @property
    def h(self):
        return self.y1 - self.y0

    @property
    def cx(self):
        return (self.x0 + self.x1) / 2

    @property
    def cy(self):
        return (self.y0 + self.y1) / 2

    def inset(self, d):
        return Box(self.x0 + d, self.y0 + d, self.x1 - d, self.y1 - d)


# ---------------------------------------------------------------------------- text helpers
def sw(s, font, size):
    return pdfmetrics.stringWidth(s, font, size)


def fit(s, font, size, maxw, minsize=6):
    while size > minsize and sw(s, font, size) > maxw:
        size -= 0.5
    return size


def wrap(s, font, size, maxw):
    lines, cur = [], ""
    for word in s.split():
        t = (cur + " " + word).strip()
        if sw(t, font, size) <= maxw or not cur:
            cur = t
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def para(c, s, x, ytop, w, font="Txt", size=10, color=None, leading=None, align="left"):
    """Draw wrapped text starting with its first baseline below ytop; return y below the block."""
    leading = leading or size * 1.25
    c.setFillColor(color or SOFT)
    c.setFont(font, size)
    y = ytop - size
    for line in wrap(s, font, size, w):
        if align == "center":
            c.drawCentredString(x + w / 2, y, line)
        else:
            c.drawString(x, y, line)
        y -= leading
    return y + leading - size * 0.3


def ctext(c, s, x, y, font, size, color=INK):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawCentredString(x, y, s)


def ltext(c, s, x, y, font, size, color=INK):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, y, s)


def cap_h(font, size):
    """Approximate cap height for vertical centering."""
    return size * (0.73 if font.startswith("Kid") else 0.72)


def mid_text(c, s, cx, cy, font, size, color=INK):
    """Center text on (cx, cy) using cap height."""
    ctext(c, s, cx, cy - cap_h(font, size) / 2, font, size, color)


def kid_word(c, word, cx, cy, size, font="KidB", vowel_color=None, color=INK, maxw=None):
    """Draw a child-facing word centered at (cx, cy); optionally color its vowels."""
    t = kid(word)
    if maxw:
        size = fit(t, font, size, maxw)
    total = sw(t, font, size)
    x = cx - total / 2
    y = cy - size * 0.36
    c.setFont(font, size)
    for orig, ch in zip(word, t):
        col = vowel_color if (vowel_color is not None and orig.lower() in VOWELS) else color
        c.setFillColor(col)
        c.drawString(x, y, ch)
        x += sw(ch, font, size)
    return size


def kid_lines(c, text, cx, cy, size, maxw, font="KidB", color=INK, min_size=18):
    """Child-facing words centered on (cx, cy): wrap onto two lines rather than shrink below min_size."""
    t = kid(text)
    if sw(t, font, size) <= maxw:
        return kid_word(c, text, cx, cy, size, font, color=color)
    size = max(min_size, fit(t, font, size, maxw, min_size))
    if sw(t, font, size) <= maxw:
        return kid_word(c, text, cx, cy, size, font, color=color)
    words = text.split()
    best = None
    for k in range(1, len(words)):
        a, b = " ".join(words[:k]), " ".join(words[k:])
        wmax = max(sw(kid(a), font, size), sw(kid(b), font, size))
        if best is None or wmax < best[0]:
            best = (wmax, a, b)
    if best is None:
        return kid_word(c, text, cx, cy, size, font, color=color)
    lead = size * 1.1
    kid_word(c, best[1], cx, cy + lead / 2, size, font, color=color)
    kid_word(c, best[2], cx, cy - lead / 2, size, font, color=color)
    return size


# ---------------------------------------------------------------------------- pictures
_reader_cache = {}


def pic_path(key):
    e = PICS.get(key) or EXTRA_PICS.get(key)
    if e is None:
        raise KeyError(f"no picture key {key!r}")
    os.makedirs(PIC_DIR, exist_ok=True)
    p = os.path.join(PIC_DIR, re.sub(r"[^a-z0-9_-]", "_", key.lower()) + ".png")
    if os.path.exists(p):
        try:
            if Image.open(p).text.get("emoji") == e:
                return p
        except Exception:
            pass
    font = ImageFont.truetype(EMOJI_FONT, 109)
    img = Image.new("RGBA", (420, 220), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((20, 20), e, font=font, embedded_color=True)
    bb = img.getbbox()
    if bb:
        img = img.crop(bb)
    pad = 4
    out = Image.new("RGBA", (img.width + 2 * pad, img.height + 2 * pad), (0, 0, 0, 0))
    out.paste(img, (pad, pad))
    info = PngInfo()
    info.add_text("emoji", e)
    out.save(p, pnginfo=info, optimize=True)
    return p


def pic(c, key, cx, cy, size):
    """Draw picture `key` centered at (cx, cy), fitting in a size x size square."""
    if key not in _reader_cache:
        p = pic_path(key)
        _reader_cache[key] = (ImageReader(p), Image.open(p).size)
    rd, (w, h) = _reader_cache[key]
    s = size / max(w, h)
    c.drawImage(rd, cx - w * s / 2, cy - h * s / 2, w * s, h * s, mask="auto")


def has_pic(key):
    return key in PICS or key in EXTRA_PICS


# ---------------------------------------------------------------------------- drawing helpers
def rrect(c, x, y, w, h, r=8, stroke=INK, fill=None, lw=2):
    c.setLineWidth(lw)
    if stroke is not None:
        c.setStrokeColor(stroke)
    if fill is not None:
        c.setFillColor(fill)
    c.roundRect(x, y, w, h, r, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)


def circle(c, x, y, r, stroke=INK, fill=None, lw=2):
    c.setLineWidth(lw)
    if stroke is not None:
        c.setStrokeColor(stroke)
    if fill is not None:
        c.setFillColor(fill)
    c.circle(x, y, r, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)


def poly(c, pts, stroke=INK, fill=None, lw=2, close=True, dash=None):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    if close:
        p.close()
    c.setLineWidth(lw)
    c.setLineJoin(1)
    if dash:
        c.setDash(*dash)
    if stroke is not None:
        c.setStrokeColor(stroke)
    if fill is not None:
        c.setFillColor(fill)
    c.drawPath(p, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)
    if dash:
        c.setDash()


def dashed(c, x1, y1, x2, y2, color=CUT, lw=0.9, dash=(6, 4)):
    c.setStrokeColor(color)
    c.setLineWidth(lw)
    c.setDash(*dash)
    c.line(x1, y1, x2, y2)
    c.setDash()


def scissors(c, x, y, angle=0, size=15):
    """Scissors mark centered on a cut line at (x, y)."""
    c.saveState()
    c.translate(x, y)
    c.rotate(angle)
    c.setFillColor(white)
    c.rect(-size * 0.75, -size * 0.45, size * 1.5, size * 0.9, stroke=0, fill=1)
    # drawn as lines rather than a font glyph: it is an icon, not text to read
    c.setStrokeColor(SOFT)
    c.setLineCap(1)
    c.setLineWidth(size * 0.09)
    for sgn in (1, -1):
        c.circle(-size * 0.47, sgn * size * 0.2, size * 0.15, stroke=1, fill=0)
    c.setLineWidth(size * 0.11)
    c.line(-size * 0.34, size * 0.13, size * 0.62, -size * 0.12)
    c.line(-size * 0.34, -size * 0.13, size * 0.62, size * 0.12)
    c.setFillColor(SOFT)
    c.circle(size * 0.04, 0, size * 0.05, stroke=0, fill=1)
    c.restoreState()


def cut_rect(c, x, y, w, h, mark=True):
    c.setStrokeColor(CUT)
    c.setLineWidth(0.9)
    c.setDash(6, 4)
    c.rect(x, y, w, h, stroke=1, fill=0)
    c.setDash()
    if mark:
        scissors(c, x + 22, y + h)


def cut_grid(c, x, y, cols, rows, cw, ch, mark=True):
    """Dashed cut lines for a grid of cards; one scissors mark on the top edge."""
    for i in range(cols + 1):
        dashed(c, x + i * cw, y, x + i * cw, y + rows * ch)
    for j in range(rows + 1):
        dashed(c, x, y + j * ch, x + cols * cw, y + j * ch)
    if mark:
        scissors(c, x + 22, y + rows * ch)


def card_face(c, b, color=BLUE, fill=None, lw=2.2, inset=6, r=10):
    """Rounded colored border inside a cut cell. Returns the inner box."""
    rrect(c, b.x0 + inset, b.y0 + inset, b.w - 2 * inset, b.h - 2 * inset, r=r, stroke=color, fill=fill, lw=lw)
    return b.inset(inset + 4)


def grid_cells(x, ytop, cols, rows, cw, ch):
    """Cells left-to-right, top-to-bottom as Boxes."""
    out = []
    for j in range(rows):
        for i in range(cols):
            out.append(Box(x + i * cw, ytop - (j + 1) * ch, x + (i + 1) * cw, ytop - j * ch))
    return out


def arrow_head(c, x, y, ang, size, color):
    a = math.radians(ang)
    pts = [(x + size * math.cos(a), y + size * math.sin(a)),
           (x + size * 0.6 * math.cos(a + 2.5), y + size * 0.6 * math.sin(a + 2.5)),
           (x + size * 0.6 * math.cos(a - 2.5), y + size * 0.6 * math.sin(a - 2.5))]
    poly(c, pts, stroke=None, fill=color)


def star_pts(cx, cy, r, inner=0.45, n=5, rot=90):
    pts = []
    for i in range(2 * n):
        rr = r if i % 2 == 0 else r * inner
        a = math.radians(rot + i * 180 / n)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


def ten_frame(c, x, y, cell, rows=2, cols=5, filled=0, dot=RED, lw=2.5, fill_bg=white, dot2=None, split=None):
    """Frame with lower-left corner (x, y). Fills `filled` cells row by row from the top-left.
    Cells after index `split` use color dot2 (two-color)."""
    w, h = cols * cell, rows * cell
    c.setFillColor(fill_bg)
    c.setStrokeColor(INK)
    c.setLineWidth(lw)
    c.roundRect(x, y, w, h, min(10, cell * 0.18), stroke=1, fill=1)
    c.setLineWidth(lw * 0.7)
    for i in range(1, cols):
        c.line(x + i * cell, y, x + i * cell, y + h)
    for j in range(1, rows):
        c.line(x, y + j * cell, x + w, y + j * cell)
    for k in range(filled):
        r_, col = divmod(k, cols)
        cx = x + (col + 0.5) * cell
        cy = y + h - (r_ + 0.5) * cell
        colr = dot2 if (dot2 is not None and split is not None and k >= split) else dot
        circle(c, cx, cy, cell * 0.33, stroke=None, fill=colr)


# ---------------------------------------------------------------------------- document
class Doc:
    def __init__(self, pid, title, path=None, footer_title=None):
        self.pid, self.title = pid, title
        self.footer_title = footer_title or title
        self.path = path or os.path.join(PDF_DIR, pid + ".pdf")
        self.tmp = self.path + ".tmp"
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        self.c = rl_canvas.Canvas(self.tmp, pagesize=letter, invariant=1, pageCompression=1)
        self.c.setTitle(title)
        self.c.setAuthor("Kindergarten home learning program")
        self.c.setSubject("Kindergarten printable: " + title)
        self.n = 0
        self.open = False
        self.W, self.H = letter

    def new_page(self, heading=None, note=None, land=False, footer=True):
        c = self.c
        if self.open:
            c.showPage()
        self.W, self.H = landscape(letter) if land else letter
        c.setPageSize((self.W, self.H))
        self.n += 1
        self.open = True
        c.setLineCap(0)
        c.setLineJoin(0)
        if footer:
            self.footer()
        top = self.H - M
        if heading:
            circle(c, M + 7, top - 11, 6.5, stroke=None, fill=TEAL)
            hsize = fit(heading, "TxtB", 20, self.W - 2 * M - 22)
            ltext(c, heading, M + 21, top - 18, "TxtB", hsize, INK)
            top -= 28
        if note:
            top = para(c, note, M, top - 2, self.W - 2 * M, "Txt", 10, SOFT) - 8
        elif heading:
            top -= 8
        return Box(M, M + 16, self.W - M, top)

    def footer(self):
        c = self.c
        c.setStrokeColor(LINE)
        c.setLineWidth(0.6)
        # footer text sits 0.47 in up from the bottom edge, so no text is within 0.4 in of it
        c.line(M, FOOT_Y + 11, self.W - M, FOOT_Y + 11)
        ltext(c, f"{self.footer_title}  ·  Kindergarten  ·  Print at full size (100%), on one side of the paper", M, FOOT_Y, "Txt", 8, SOFT)
        c.setFont("Txt", 8)
        c.drawRightString(self.W - M, FOOT_Y, f"page {self.n}")

    def save(self):
        if self.open:
            self.c.showPage()
        self.c.save()
        os.replace(self.tmp, self.path)
        return self.n


# ============================================================================ stroke letters
# Ball-and-stick manuscript letters. Units: baseline y=0, midline y=1, top line y=2,
# descender line y=-1. Each glyph: (width, [strokes]); a stroke is a list of points or a dot.

def _arc(cx, cy, rx, ry, a0, sweep):
    n = max(10, int(abs(sweep) / 5))
    return [(cx + rx * math.cos(math.radians(a0 + sweep * i / n)),
             cy + ry * math.sin(math.radians(a0 + sweep * i / n))) for i in range(n + 1)]


def _bez(p0, p1, p2, p3, n=24):
    out = []
    for i in range(n + 1):
        t = i / n
        a, b, c_, d = (1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3
        out.append((a * p0[0] + b * p1[0] + c_ * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c_ * p2[1] + d * p3[1]))
    return out


def _s(*parts):
    pts = []
    for part in parts:
        for p in part:
            if not pts or abs(pts[-1][0] - p[0]) > 1e-6 or abs(pts[-1][1] - p[1]) > 1e-6:
                pts.append(p)
    return pts


def _dot(x, y):
    return ("dot", x, y)


def _L(*pts):
    return list(pts)


def _build_glyphs():
    g = {}
    O = lambda a0=45, cx=0.5: _arc(cx, 0.5, 0.5, 0.5, a0, 360)  # noqa: E731
    # lowercase
    g["a"] = (1.0, [O(), _L((1, 1), (1, 0))])
    g["b"] = (1.0, [_L((0, 2), (0, 0)), _arc(0.5, 0.5, 0.5, 0.5, 180, -360)])
    g["c"] = (1.0, [_arc(0.5, 0.5, 0.5, 0.5, 45, 270)])
    g["d"] = (1.0, [O(), _L((1, 2), (1, 0))])
    g["e"] = (1.0, [_s(_L((0.02, 0.5), (1, 0.5)), _arc(0.5, 0.5, 0.5, 0.5, 0, 315))])
    g["f"] = (0.8, [_s(_arc(0.6, 1.65, 0.3, 0.3, 40, 140), _L((0.3, 1.65), (0.3, 0))), _L((0, 1), (0.65, 1))])
    g["g"] = (1.0, [O(), _s(_L((1, 1), (1, -0.6)), _arc(0.6, -0.6, 0.4, 0.4, 0, -180))])
    g["h"] = (1.0, [_L((0, 2), (0, 0)), _s(_arc(0.5, 0.5, 0.5, 0.5, 180, -180), _L((1, 0.5), (1, 0)))])
    g["i"] = (0.0, [_L((0, 1), (0, 0)), _dot(0, 1.5)])
    g["j"] = (0.8, [_s(_L((0.8, 1), (0.8, -0.6)), _arc(0.4, -0.6, 0.4, 0.4, 0, -180)), _dot(0.8, 1.5)])
    g["k"] = (0.9, [_L((0, 2), (0, 0)), _L((0.9, 1), (0.02, 0.42), (0.9, 0))])
    g["l"] = (0.0, [_L((0, 2), (0, 0))])
    g["m"] = (1.4, [_L((0, 1), (0, 0)),
                    _s(_arc(0.35, 0.65, 0.35, 0.35, 180, -180), _L((0.7, 0.65), (0.7, 0))),
                    _s(_arc(1.05, 0.65, 0.35, 0.35, 180, -180), _L((1.4, 0.65), (1.4, 0)))])
    g["n"] = (1.0, [_L((0, 1), (0, 0)), _s(_arc(0.5, 0.5, 0.5, 0.5, 180, -180), _L((1, 0.5), (1, 0)))])
    g["o"] = (1.0, [O(60)])
    g["p"] = (1.0, [_L((0, 1), (0, -1)), _arc(0.5, 0.5, 0.5, 0.5, 180, -360)])
    g["q"] = (1.0, [O(), _L((1, 1), (1, -1))])
    g["r"] = (0.85, [_L((0, 1), (0, 0)), _arc(0.5, 0.5, 0.5, 0.5, 180, -130)])
    g["s"] = (0.95, [_s(_arc(0.48, 0.75, 0.45, 0.25, 30, 240), _arc(0.48, 0.25, 0.47, 0.25, 90, -240))])
    g["t"] = (0.8, [_L((0.4, 1.7), (0.4, 0)), _L((0, 1), (0.8, 1))])
    g["u"] = (1.0, [_s(_L((0, 1), (0, 0.5)), _arc(0.5, 0.5, 0.5, 0.5, 180, 180), _L((1, 0.5), (1, 1))),
                    _L((1, 1), (1, 0))])
    g["v"] = (1.0, [_L((0, 1), (0.5, 0), (1, 1))])
    g["w"] = (1.4, [_L((0, 1), (0.35, 0), (0.7, 1), (1.05, 0), (1.4, 1))])
    g["x"] = (1.0, [_L((0, 1), (1, 0)), _L((1, 1), (0, 0))])
    g["y"] = (1.0, [_L((0, 1), (0.5, 0)), _L((1, 1), (0, -1))])
    g["z"] = (1.0, [_L((0, 1), (1, 1), (0, 0), (1, 0))])
    # uppercase
    g["A"] = (1.4, [_L((0.7, 2), (0, 0)), _L((0.7, 2), (1.4, 0)), _L((0.25, 0.7), (1.15, 0.7))])
    g["B"] = (1.2, [_L((0, 2), (0, 0)),
                    _s(_L((0, 2), (0.65, 2)), _arc(0.65, 1.5, 0.5, 0.5, 90, -180), _L((0.65, 1), (0, 1))),
                    _s(_L((0, 1), (0.7, 1)), _arc(0.7, 0.5, 0.5, 0.5, 90, -180), _L((0.7, 0), (0, 0)))])
    g["C"] = (1.6, [_arc(0.8, 1, 0.8, 1, 45, 270)])
    g["D"] = (1.3, [_L((0, 2), (0, 0)), _s(_L((0, 2), (0.4, 2)), _arc(0.4, 1, 0.9, 1, 90, -180), _L((0.4, 0), (0, 0)))])
    g["E"] = (1.1, [_L((0, 2), (0, 0)), _L((0, 2), (1.1, 2)), _L((0, 1), (0.9, 1)), _L((0, 0), (1.1, 0))])
    g["F"] = (1.1, [_L((0, 2), (0, 0)), _L((0, 2), (1.1, 2)), _L((0, 1), (0.9, 1))])
    g["G"] = (1.7, [_s(_arc(0.85, 1, 0.85, 1, 45, 315)), _L((1.7, 1), (1.05, 1))])
    g["H"] = (1.2, [_L((0, 2), (0, 0)), _L((1.2, 2), (1.2, 0)), _L((0, 1), (1.2, 1))])
    g["I"] = (1.0, [_L((0.5, 2), (0.5, 0)), _L((0, 2), (1, 2)), _L((0, 0), (1, 0))])
    g["J"] = (1.0, [_s(_L((1, 2), (1, 0.5)), _arc(0.5, 0.5, 0.5, 0.5, 0, -180))])
    g["K"] = (1.2, [_L((0, 2), (0, 0)), _L((1.2, 2), (0.02, 0.9), (1.2, 0))])
    g["L"] = (1.0, [_L((0, 2), (0, 0), (1, 0))])
    g["M"] = (1.5, [_L((0, 2), (0, 0)), _L((0, 2), (0.75, 0.6), (1.5, 2), (1.5, 0))])
    g["N"] = (1.2, [_L((0, 2), (0, 0)), _L((0, 2), (1.2, 0), (1.2, 2))])
    g["O"] = (1.8, [_arc(0.9, 1, 0.9, 1, 80, 360)])
    g["P"] = (1.1, [_L((0, 2), (0, 0)), _s(_L((0, 2), (0.6, 2)), _arc(0.6, 1.5, 0.5, 0.5, 90, -180), _L((0.6, 1), (0, 1)))])
    g["Q"] = (1.8, [_arc(0.9, 1, 0.9, 1, 80, 360), _L((1.05, 0.45), (1.75, -0.1))])
    g["R"] = (1.2, [_L((0, 2), (0, 0)), _s(_L((0, 2), (0.6, 2)), _arc(0.6, 1.5, 0.5, 0.5, 90, -180), _L((0.6, 1), (0, 1))),
                    _L((0.5, 1), (1.2, 0))])
    g["S"] = (1.2, [_s(_arc(0.6, 1.5, 0.55, 0.5, 30, 240), _arc(0.6, 0.5, 0.6, 0.5, 90, -240))])
    g["T"] = (1.2, [_L((0.6, 2), (0.6, 0)), _L((0, 2), (1.2, 2))])
    g["U"] = (1.2, [_s(_L((0, 2), (0, 0.6)), _arc(0.6, 0.6, 0.6, 0.6, 180, 180), _L((1.2, 0.6), (1.2, 2)))])
    g["V"] = (1.4, [_L((0, 2), (0.7, 0), (1.4, 2))])
    g["W"] = (1.8, [_L((0, 2), (0.45, 0), (0.9, 2), (1.35, 0), (1.8, 2))])
    g["X"] = (1.3, [_L((0, 2), (1.3, 0)), _L((1.3, 2), (0, 0))])
    g["Y"] = (1.3, [_L((0, 2), (0.65, 1)), _L((1.3, 2), (0.65, 1)), _L((0.65, 1), (0.65, 0))])
    g["Z"] = (1.2, [_L((0, 2), (1.2, 2), (0, 0), (1.2, 0))])
    # numerals
    g["0"] = (1.2, [_arc(0.6, 1, 0.6, 1, 90, 360)])
    g["1"] = (0.6, [_L((0.05, 1.6), (0.5, 2), (0.5, 0))])
    g["2"] = (1.2, [_s(_arc(0.6, 1.45, 0.55, 0.55, 160, -205), _L((0.02, 0)), _L((1.2, 0)))])
    g["3"] = (1.1, [_s(_arc(0.55, 1.5, 0.5, 0.5, 150, -240), _arc(0.55, 0.5, 0.55, 0.5, 90, -240))])
    g["4"] = (1.2, [_L((0.85, 2), (0, 0.7), (1.2, 0.7)), _L((0.9, 2), (0.9, 0))])
    g["5"] = (1.15, [_s(_L((0.15, 2), (0.1, 1.05)), _arc(0.55, 0.6, 0.55, 0.6, 140, -290)), _L((0.15, 2), (1.05, 2))])
    g["6"] = (1.15, [_s(_bez((0.95, 2), (0.45, 1.85), (0.05, 1.35), (0.05, 0.55)), _arc(0.6, 0.55, 0.55, 0.55, 180, 360))])
    g["7"] = (1.1, [_L((0, 2), (1.1, 2), (0.35, 0))])
    g["8"] = (1.1, [_s(_arc(0.55, 1.5, 0.45, 0.5, 30, 240), _arc(0.55, 0.5, 0.55, 0.5, 90, -360),
                       _arc(0.55, 1.5, 0.45, 0.5, 270, 120))])
    g["9"] = (1.1, [_arc(0.55, 1.45, 0.5, 0.5, 30, 360), _L((1.05, 1.45), (1.05, 0))])
    return g


GLYPHS = _build_glyphs()


def glyph_width(ch):
    return GLYPHS[ch][0]


def text_width_u(s, gap=0.55):
    """Width in units of a string of stroke glyphs."""
    w = 0
    for i, ch in enumerate(s):
        if ch == " ":
            w += 0.9
            continue
        w += glyph_width(ch) + (gap if i < len(s) - 1 else 0)
    return w


def _stroke_len(pts):
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))


def draw_glyph(c, ch, x, base, u, mode="trace", start_dot=True):
    """Draw stroke glyph ch with its left edge at x and baseline at base; u = midline height.
    mode: 'model' (solid, green start dots and direction arrows) or 'trace' (dotted gray)."""
    w, strokes = GLYPHS[ch]
    tx = lambda p: (x + p[0] * u, base + p[1] * u)  # noqa: E731
    c.saveState()
    c.setLineCap(1)
    c.setLineJoin(1)
    for k, st in enumerate(strokes):
        if isinstance(st, tuple) and st[0] == "dot":
            px, py = tx(st[1:])
            if mode == "model":
                circle(c, px, py, u * 0.09, stroke=None, fill=BLUE_D)
            else:
                circle(c, px, py, u * 0.075, stroke=None, fill=HexColor("#B4BCC6"))
            continue
        pts = [tx(p) for p in st]
        path = c.beginPath()
        path.moveTo(*pts[0])
        for p in pts[1:]:
            path.lineTo(*p)
        if mode == "model":
            c.setStrokeColor(BLUE_D)
            c.setLineWidth(u * 0.14)
            c.setDash()
        else:
            c.setStrokeColor(HexColor("#A7B0BB"))
            c.setLineWidth(u * 0.10)
            c.setDash([0.1, u * 0.2])
        c.drawPath(path, stroke=1, fill=0)
        c.setDash()
    # start dots and arrows on top
    placed = []
    for k, st in enumerate(strokes):
        if isinstance(st, tuple):
            continue
        pts = [tx(p) for p in st]
        if mode == "model":
            # arrow part way along the stroke
            total = _stroke_len(pts)
            target = min(total * 0.45, total - 1)
            acc = 0
            for i in range(len(pts) - 1):
                seg = math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
                if acc + seg >= target and seg > 0:
                    t = (target - acc) / seg
                    ax = pts[i][0] + t * (pts[i + 1][0] - pts[i][0])
                    ay = pts[i][1] + t * (pts[i + 1][1] - pts[i][1])
                    ang = math.degrees(math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]))
                    arrow_head(c, ax, ay, ang, u * 0.26, ORANGE)
                    break
                acc += seg
            r = u * 0.15
            dx, dy = pts[0]
            if any(math.hypot(dx - qx, dy - qy) < r * 2 for qx, qy in placed):
                # another stroke starts here too: slide this dot a little way along its stroke
                acc = 0
                for i in range(len(pts) - 1):
                    seg = math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
                    if acc + seg >= r * 2.3 and seg > 0:
                        t = (r * 2.3 - acc) / seg
                        dx = pts[i][0] + t * (pts[i + 1][0] - pts[i][0])
                        dy = pts[i][1] + t * (pts[i + 1][1] - pts[i][1])
                        break
                    acc += seg
            placed.append((dx, dy))
            # No stroke numbers inside the dots: at this size they would be unreadably small.
            # The first stroke starts at a solid green dot; a later stroke starts at a green ring.
            if not placed[:-1]:
                circle(c, dx, dy, r, stroke=white, fill=GREEN, lw=1)
            else:
                circle(c, dx, dy, r * 0.8, stroke=GREEN, fill=white, lw=max(1.2, r * 0.4))
        elif start_dot and k == 0:
            circle(c, pts[0][0], pts[0][1], u * 0.1, stroke=None, fill=GREEN)
    c.restoreState()


def draw_glyph_string(c, s, x, base, u, mode="trace", gap=0.55, start_dot=True):
    for ch in s:
        if ch == " ":
            x += 0.9 * u
            continue
        draw_glyph(c, ch, x, base, u, mode, start_dot)
        x += (glyph_width(ch) + gap) * u
    return x


def primary_lines(c, x0, x1, base, u, desc=True):
    """Top line (sky), dotted midline (fence), baseline (grass), optional descender guide."""
    c.saveState()
    c.setLineCap(1)
    c.setStrokeColor(HexColor("#7FA6CC"))
    c.setLineWidth(1.6)
    c.line(x0, base + 2 * u, x1, base + 2 * u)
    c.setStrokeColor(HexColor("#9DBAD6"))
    c.setLineWidth(1.3)
    c.setDash(6, 5)
    c.line(x0, base + u, x1, base + u)
    c.setDash()
    c.setStrokeColor(HexColor("#6A9F58"))
    c.setLineWidth(2.2)
    c.line(x0, base, x1, base)
    if desc:
        c.setStrokeColor(HexColor("#D5DAE0"))
        c.setLineWidth(0.8)
        c.setDash(2, 4)
        c.line(x0, base - u, x1, base - u)
        c.setDash()
    c.restoreState()


# ============================================================================ builders
BUILDERS = {}
README = {}


def builder(pid, how):
    def deco(fn):
        BUILDERS[pid] = fn
        README[pid] = how
        return fn
    return deco


# --- shared word data --------------------------------------------------------------------
ALPHA_KEYS = {
    "a": "apple", "b": "ball", "c": "cat", "d": "dog", "e": "egg", "f": "fish", "g": "goat",
    "h": "hat", "i": "insect", "j": "jam", "k": "kite", "l": "lion", "m": "moon", "n": "nest",
    "o": "octopus", "p": "pig", "q": "queen", "r": "rabbit", "s": "sun", "t": "tiger",
    "u": "umbrella", "v": "van", "w": "watch", "x": "fox", "y": "yarn", "z": "zebra",
}
ALPHA_WORD = dict(ALPHA_KEYS)
ALPHA_WORD["x"] = "fox"  # x is heard at the end: fox

SIGHT_WORDS = ["I", "a", "the", "see", "like", "is", "to", "and", "go", "can", "we", "my",
               "you", "said", "look", "have", "me", "here", "for", "come", "play", "little",
               "down", "was", "she", "they", "are", "what", "where", "do", "one", "two",
               "three", "with"]
# What people read on a card or a book for a unit, in place of its code.
PHONICS_NAME = {"F03": "Short a", "F04": "Short i", "F05": "Short o", "F06": "Short u", "F07": "Short e",
                "F08": "Changing Sounds", "F09": "Long Vowels", "F10": "Ready Readers"}
SIGHT_UNIT = {}
for _u, _ws in [("F03", "I a the see"), ("F04", "like is to and"), ("F05", "go can we my"),
                ("F06", "you said look have"), ("F07", "me here for come"),
                ("F08", "play little down was"), ("F09", "she they are what"),
                ("F10", "where do one two three with")]:
    for _w in _ws.split():
        SIGHT_UNIT[_w] = _u

# Picture words whose emoji clearly shows the word, grouped for picture cards.
PIC_GROUPS = [
    ("Short a", RED, "cat hat bat rat bag map pan fan van can jam ham cap nap man ax ant apple alligator yak"),
    ("Short i", ORANGE, "pig pin fin lips kid hill kit mitt zip insect ink"),
    ("Short o", BLUE, "dog log pot mop box fox sock rock ox octopus frog lock clock doll hot"),
    ("Short u", TEAL, "bug cup sun bus nut hut mug pup tub duck gum drum umbrella up run cub jug plug truck"),
    ("Short e", PLUM, "bed hen pen net jet web egg ten leg vet red elephant elf bell sled tent nest"),
    ("Long vowels (silent e and more)", GREEN, "cake kite bike rose cube bone nose home vase cape lake dime pine slide rope cone globe mule bee tree"),
    ("sh, ch, th", GOLD, "ship fish shell shoe sheep shark brush dish chair cheese chick cherry lunch thumb three bath teeth math path"),
]
RHYME_FAMILIES = [
    ("-at", "cat hat bat rat"), ("-an", "pan fan van can"), ("-ap", "map cap nap"), ("-am", "jam ham ram"),
    ("-ag", "bag tag"), ("-in", "pin fin"), ("-og", "dog log frog"),
    ("-ox", "box fox ox"), ("-ock", "sock rock lock clock"), ("-ot", "pot hot"), ("-ug", "bug mug jug plug"),
    ("-ub", "tub cub"), ("-un", "sun run"), ("-ut", "nut hut"), ("-et", "net jet vet"),
    ("-en", "hen pen ten"), ("-ed", "bed red sled"), ("-ell", "bell shell"), ("-ake", "cake lake snake"),
    ("-one", "bone cone"), ("-ose", "rose nose"), ("-ee", "bee tree"), ("-ish", "fish dish"),
]
# ===== BUILDERS =====


# ---------------------------------------------------------------------------- handwriting
def _hw_row(c, x0, x1, base, u, text, n_model=1, n_trace=None, gap_units=1.0, desc=True):
    """One primary-lines row: model glyph(s) with arrows, then dotted traces, then space to write."""
    primary_lines(c, x0, x1, base, u, desc)
    x = x0 + 0.25 * u
    w = text_width_u(text) * u
    step = w + gap_units * u
    for _ in range(n_model):
        draw_glyph_string(c, text, x, base, u, "model")
        x += step
    avail = x1 - x
    if n_trace is None:
        n_trace = max(0, int(avail // step))
    for _ in range(n_trace):
        if x + w > x1 - 0.1 * u:
            break
        draw_glyph_string(c, text, x, base, u, "trace")
        x += step
    return x


def hw_intro(doc, what):
    b = doc.new_page("How to use these pages",
                     "Read this page yourself; it is for the grown-up.")
    c = doc.c
    y = b.y1 - 6
    tips = [
        ("Sit well, hold well.", "Feet flat, paper slightly tilted, the other hand holds the paper. Pinch the pencil near the tip with thumb and pointer finger, resting on the middle finger."),
        ("Three lines, three names.", "The top line is the sky line, the dotted middle line is the fence line, and the green bottom line is the grass line. Tall letters touch the sky, short letters touch the fence, and tails dip below the grass to the worm line."),
        ("Green dot = start.", "On the dark blue model letters, the solid green dot is where the pencil starts; follow the orange arrow. If the letter has another stroke, it starts at the green ring. Most letters start at the top."),
        ("Say it while you write it.", "Talk them through each stroke out loud (for b: “start at the sky, pull down to the grass, push up, circle forward”) and say the letter's sound when they finish."),
        ("Trace, then try.", "They trace the dotted gray letters, then write their own in the empty part of the line. Three careful letters are better than a page of rushed ones; stop while it is still fun."),
        ("Praise the right thing.", "Point to their best one and ask them which they like best. Fix only one thing at a time, usually the starting point."),
    ]
    for head, body in tips:
        circle(c, b.x0 + 9, y - 7, 6, stroke=None, fill=GREEN)
        ltext(c, head, b.x0 + 24, y - 12, "TxtB", 13, INK)
        y = para(c, body, b.x0 + 24, y - 16, b.w - 30, "Txt", 11.5, SOFT, 15) - 12
    # example lines
    u = 0.5 * IN
    base = y - 2.6 * u
    primary_lines(c, b.x0, b.x1, base, u)
    ex = "Bb" if what == "letters" else "25"
    x = draw_glyph_string(c, ex, b.x0 + 0.4 * u, base, u, "model", gap=0.8)
    draw_glyph_string(c, ex, x + 0.9 * u, base, u, "trace", gap=0.8)
    lab = [("sky line", base + 2 * u), ("fence line", base + u), ("grass line", base), ("worm line", base - u)]
    for t, yy in lab:
        c.setFillColor(HINT)
        c.setFont("TxtI", 9)
        c.drawRightString(b.x1, yy + 3, t)


@builder("k3-pr-handwriting",
         "No cutting. Print one letter page at a time as it is taught (pages 2 to 27 are A to Z), or slip a page into a plastic sleeve and trace with a dry-erase marker to reuse it.")
def build_handwriting(doc):
    hw_intro(doc, "letters")
    c = doc.c
    u = 0.40 * IN
    for L in "abcdefghijklmnopqrstuvwxyz":
        U = L.upper()
        key = ALPHA_KEYS[L]
        b = doc.new_page(None)
        # header: big model letters + picture
        hb = Box(b.x0, b.y1 - 1.35 * IN, b.x1, b.y1)
        rrect(c, hb.x0, hb.y0, hb.w, hb.h, r=14, stroke=None, fill=BLUE_L if L not in VOWELS else RED_L)
        hu = 0.42 * IN
        hbase = hb.y0 + 0.22 * IN
        x = draw_glyph_string(c, U + L, hb.x0 + 0.3 * IN, hbase + 0.12 * IN, hu, "model", gap=0.9)
        pic(c, key, hb.x1 - 0.85 * IN, hb.cy, 1.0 * IN)
        word = ALPHA_WORD[L]
        sound = f"{L} is for {word}" if L != "x" else "x is at the end of fox"
        ltext(c, sound, x + 0.4 * IN, hb.cy + 4, "TxtB", 18, INK)
        ltext(c, "Start at the green dot. Follow the arrows.", x + 0.4 * IN, hb.cy - 16, "Txt", 10.5, SOFT)
        # rows
        rows_top = hb.y0 - 0.35 * IN
        row_h = (rows_top - b.y0) / 5
        for i in range(5):
            base = rows_top - i * row_h - 2.15 * u
            if i == 0:
                _hw_row(c, b.x0, b.x1, base, u, U, 1)
            elif i == 1:
                _hw_row(c, b.x0, b.x1, base, u, U, 0, 2)
            elif i == 2:
                _hw_row(c, b.x0, b.x1, base, u, L, 1)
            elif i == 3:
                _hw_row(c, b.x0, b.x1, base, u, L, 0, 2)
            else:
                pair = U + L + " " + L
                w = word if text_width_u(word) * u < b.w * 0.5 else L * 2
                primary_lines(c, b.x0, b.x1, base, u)
                xx = draw_glyph_string(c, w, b.x0 + 0.25 * u, base, u, "trace")
                xx = draw_glyph_string(c, w, xx + 1.2 * u, base, u, "trace") if (text_width_u(w) * 2 + 1.5) * u < b.w * 0.62 else xx
                del pair


@builder("k3-pr-number-writing",
         "No cutting. Use one row a day as each numeral is taught; a plastic sleeve and dry-erase marker make it reusable.")
def build_number_writing(doc):
    hw_intro(doc, "numerals")
    c = doc.c
    u = 0.40 * IN
    nums = [str(n) for n in range(21)]
    per = 7
    for pg in range(0, len(nums), per):
        chunk = nums[pg:pg + per]
        b = doc.new_page(f"Writing numerals {chunk[0]} to {chunk[-1]}",
                         "Count the dots together, then they trace the dark model with their finger, trace the gray numerals with a pencil, and write their own at the end of the line.")
        row_h = b.h / per
        for i, s in enumerate(chunk):
            top = b.y1 - i * row_h
            base = top - row_h + 0.35 * u + 0.25 * IN
            n = int(s)
            # quantity tag
            tag = Box(b.x0, base - 0.1 * IN, b.x0 + 1.05 * IN, base + 2 * u + 0.1 * IN)
            rrect(c, tag.x0, tag.y0, tag.w, tag.h, r=8, stroke=None, fill=GOLD_L)
            cell = 0.16 * IN
            fx = tag.x0 + (tag.w - 5 * cell) / 2
            if n <= 10:
                ten_frame(c, fx, tag.cy - cell, cell, filled=n, lw=1, dot=RED)
            else:
                ten_frame(c, fx, tag.cy + 0.03 * IN, cell, filled=10, lw=1, dot=RED)
                ten_frame(c, fx, tag.cy - 2 * cell - 0.03 * IN, cell, filled=n - 10, lw=1, dot=BLUE)
            _hw_row(c, tag.x1 + 0.15 * IN, b.x1, base, u, s, 1, 3 if len(s) == 1 else 2,
                    gap_units=1.3 if len(s) == 1 else 1.0, desc=False)


@builder("k3-pr-writing-paper",
         "No cutting. Print as many copies as you need; page 1 has a picture box, pages 2 and 3 are lines only (page 3 has extra-large lines for early writers).")
def build_writing_paper(doc):
    c = doc.c
    # page 1: picture box + lines
    b = doc.new_page(None)
    ltext(c, "Name: ____________________", b.x0, b.y1 - 16, "Txt", 13, SOFT)
    c.setFont("Txt", 13)
    c.drawRightString(b.x1, b.y1 - 16, "Date: ______________")
    pb = Box(b.x0, b.y1 - 4.6 * IN, b.x1, b.y1 - 0.4 * IN)
    rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2.5)
    ltext(c, "Draw your picture here.", pb.x0 + 12, pb.y1 - 20, "TxtI", 10, HINT)
    u = 0.38 * IN
    y = pb.y0 - 0.45 * IN - 2 * u
    while y - u > b.y0:
        primary_lines(c, b.x0, b.x1, y, u)
        y -= 3.4 * u
    # page 2: lines only
    b = doc.new_page(None)
    ltext(c, "Name: ____________________", b.x0, b.y1 - 16, "Txt", 13, SOFT)
    y = b.y1 - 0.55 * IN - 2 * u
    while y - u > b.y0:
        primary_lines(c, b.x0, b.x1, y, u)
        y -= 3.4 * u
    # page 3: extra large lines
    b = doc.new_page(None)
    ltext(c, "Name: ____________________", b.x0, b.y1 - 16, "Txt", 13, SOFT)
    u = 0.55 * IN
    y = b.y1 - 0.6 * IN - 2 * u
    while y - u > b.y0:
        primary_lines(c, b.x0, b.x1, y, u)
        y -= 3.5 * u


# ---------------------------------------------------------------------------- math: frames and counters
NUM_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
             "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen",
             "nineteen", "twenty"]


@builder("k3-pr-ten-frame",
         "No cutting. Use as a mat with counters, beans or small toys. Slide it into a plastic sleeve to write on it with a dry-erase marker.")
def build_ten_frame(doc):
    c = doc.c
    b = doc.new_page("Ten frame mats",
                     "Fill the top row first, left to right, then the bottom row. Ask: How many? How many more to make 10?")
    cell = 1.4 * IN
    fw = 5 * cell
    x = b.cx - fw / 2
    y = b.y1 - 0.1 * IN - 2 * cell
    ten_frame(c, x, y, cell, lw=3.5)
    y2 = y - 0.45 * IN - 2 * cell
    ten_frame(c, x, y2, cell, lw=3.5)
    y3 = y2 - 0.65 * IN - cell
    ten_frame(c, x, y3, cell, rows=1, lw=3.5)
    ltext(c, "five frame", x, y3 + cell + 6, "TxtI", 10, HINT)
    # page 2: ten frame + how many box
    b = doc.new_page("Ten frame: how many?",
                     "Build a number on the frame. They count and write how many in the box (use a sleeve and dry-erase marker).")
    for i in range(2):
        top = b.y1 - i * (b.h / 2) - 0.15 * IN
        ten_frame(c, x, top - 2 * cell, cell, lw=3.5)
        bx = Box(b.cx - 1.4 * IN, top - 2 * cell - 1.35 * IN, b.cx + 1.4 * IN, top - 2 * cell - 0.25 * IN)
        ltext(c, kid("How many?"), bx.x0 - 1.75 * IN, bx.cy - 8, "KidB", 20, SOFT)
        rrect(c, bx.x0 + 0.7 * IN, bx.y0, 1.4 * IN, bx.h, r=12, stroke=INK, lw=3)


@builder("k3-pr-double-ten-frame",
         "No cutting. Use as a mat with counters. Fill the top ten frame completely before starting the bottom one.")
def build_double_ten(doc):
    c = doc.c
    b = doc.new_page("Double ten frame (numbers to 20)",
                     "Fill the top frame first: that is one ten. The extra ones go in the bottom frame. 14 is ten and four more.")
    cell = 1.25 * IN
    x = b.cx - 2.5 * cell
    y = b.y1 - 0.2 * IN - 2 * cell
    ten_frame(c, x, y, cell, lw=3.5, fill_bg=BLUE_L)
    c.setFont("KidB", 26)
    c.setFillColor(BLUE)
    c.drawRightString(x - 8, y + cell - 10, "10")
    y2 = y - 0.35 * IN - 2 * cell
    ten_frame(c, x, y2, cell, lw=3.5)
    yy = y2 - 1.2 * IN
    s = kid("10 and ____ make ____")
    ctext(c, s, b.cx, yy, "KidB", 28, INK)


@builder("k3-pr-counters",
         "Cardstock. For two-color counters glue the red page and the yellow page back to back (line up the edges, glue stick all over), let it dry, then cut on the dashed grid. Or skip it and use beans painted on one side.")
def build_counters(doc):
    c = doc.c
    for name, col in [("red", COUNTER_RED), ("yellow", COUNTER_YEL)]:
        b = doc.new_page(f"Two-color counters ({name})",
                         "Cut on the dashed lines (square counters are easier to cut than circles). For two-sided counters, glue this page to the other color first.")
        cell = 1.0 * IN
        cols, rows = 7, int(b.h // cell)
        x = b.cx - cols * cell / 2
        ytop = b.y1
        cut_grid(c, x, ytop - rows * cell, cols, rows, cell, cell)
        for cb in grid_cells(x, ytop, cols, rows, cell, cell):
            circle(c, cb.cx, cb.cy, cell * 0.38, stroke=None, fill=col)
            circle(c, cb.cx, cb.cy, cell * 0.30, stroke=white, fill=None, lw=1.2)


@builder("k3-pr-number-cards-0-20",
         "Cardstock. Cut on the dashed lines (6 cards per page). Use for ordering, matching to counters, comparing and number games.")
def build_number_cards(doc):
    c = doc.c
    cols, rows = 2, 3
    for start in range(0, 21, 6):
        b = doc.new_page(None)
        cw, ch = b.w / cols, b.h / rows
        nums = list(range(start, min(start + 6, 21)))
        used = (len(nums) + cols - 1) // cols
        cut_grid(c, b.x0, b.y1 - used * ch, cols, used, cw, ch)
        cells = grid_cells(b.x0, b.y1, cols, rows, cw, ch)
        for k, n in enumerate(nums):
            col = CARD_COLORS[n % len(CARD_COLORS)] if n <= 10 else BLUE
            inner = card_face(c, cells[k], col)
            mid_text(c, str(n), inner.cx, inner.y1 - inner.h * 0.33, "KidB", 105, INK)
            c.setFont("Txt", 11)
            c.setFillColor(HINT)
            c.drawRightString(inner.x1 - 4, inner.y1 - 14, NUM_WORDS[n])
            cell = 0.29 * IN
            if n <= 10:
                ten_frame(c, inner.cx - 2.5 * cell, inner.y0 + 0.25 * IN, cell, filled=n, lw=1.6, dot=RED)
            else:
                g = 0.12 * IN
                cell = 0.26 * IN
                ten_frame(c, inner.cx - 5 * cell - g / 2, inner.y0 + 0.25 * IN, cell, filled=10, lw=1.6, dot=RED)
                ten_frame(c, inner.cx + g / 2, inner.y0 + 0.25 * IN, cell, filled=n - 10, lw=1.6, dot=BLUE)


def dice_pattern(n):
    P = {"tl": (0.2, 0.8), "tr": (0.8, 0.8), "ml": (0.2, 0.5), "mr": (0.8, 0.5), "c": (0.5, 0.5),
         "bl": (0.2, 0.2), "br": (0.8, 0.2), "tc": (0.5, 0.8), "bc": (0.5, 0.2)}
    m = {1: "c", 2: "tl br", 3: "tl c br", 4: "tl tr bl br", 5: "tl tr bl br c", 6: "tl tr ml mr bl br",
         7: "tl tr ml mr bl br c", 8: "tl tr ml mr bl br tc bc", 9: "tl tr ml mr bl br tc bc c"}
    return [P[k] for k in m[n].split()]


def draw_hand(c, x, y, s, up, mirror=False):
    """Simple hand with `up` raised fingers (index, middle, ring, pinky, then thumb). (x, y) = palm bottom-left."""
    skin, edge = HexColor("#F4CFA8"), HexColor("#C98E5E")
    c.saveState()
    c.translate(x, y)
    if mirror:
        c.translate(s, 0)
        c.scale(-1, 1)
    fw = s * 0.2
    lengths = [0.45, 0.55, 0.6, 0.55]  # pinky, ring, middle, index (thumb is on the right)
    for i in range(4):
        fx = s * 0.06 + i * (fw + s * 0.015)
        L = lengths[i] * s if up > 3 - i else 0.26 * s
        rrect(c, fx, s * 0.55, fw, L + s * 0.1, r=fw / 2, stroke=edge, fill=skin, lw=1.3)
    # palm
    rrect(c, 0, 0, s * 0.92, s * 0.75, r=s * 0.18, stroke=edge, fill=skin, lw=1.3)
    # thumb
    c.saveState()
    c.translate(s * 0.86, s * 0.3)
    c.rotate(-35 if up >= 5 else 20)
    L = 0.45 * s if up >= 5 else 0.2 * s
    rrect(c, -fw / 2, 0, fw * 1.05, L, r=fw / 2, stroke=edge, fill=skin, lw=1.3)
    c.restoreState()
    c.restoreState()


@builder("k3-pr-dot-cards",
         "Cardstock. Cut on the dashed lines: 40 cards (four ways to show each number 1 to 10). Flash a card for 2 seconds and ask how many they saw and how they saw it.")
def build_dot_cards(doc):
    c = doc.c
    cols, rows = 4, 5
    kinds = [("dice", BLUE), ("ten frame", TEAL), ("scattered", PLUM), ("fingers", ORANGE)]
    for start in (1, 6):
        b = doc.new_page(f"Dot cards {start} to {start + 4} (quick looks)",
                         "Each row is one number shown four ways. Cut apart and shuffle. The cards have no numerals on purpose: they see or count the amount, and you count together to check.")
        cw, ch = b.w / cols, b.h / rows
        cut_grid(c, b.x0, b.y1 - rows * ch, cols, rows, cw, ch)
        cells = grid_cells(b.x0, b.y1, cols, rows, cw, ch)
        for r_ in range(rows):
            n = start + r_
            for k, (kind, col) in enumerate(kinds):
                cb = cells[r_ * cols + k]
                inner = card_face(c, cb, col, lw=1.8)
                sq = min(inner.w, inner.h) * 0.86
                if kind == "dice":
                    if n <= 9:
                        ox, oy = inner.cx - sq / 2, inner.cy - sq / 2
                        for px, py in dice_pattern(n):
                            circle(c, ox + px * sq, oy + py * sq, sq * 0.09, stroke=None, fill=col)
                    else:
                        s2 = sq * 0.55
                        for side in (-1, 1):
                            ox = inner.cx + side * (s2 / 2 + 3) - s2 / 2
                            oy = inner.cy - s2 / 2
                            rrect(c, ox, oy, s2, s2, r=6, stroke=LINE, lw=1)
                            for px, py in dice_pattern(5):
                                circle(c, ox + px * s2, oy + py * s2, s2 * 0.1, stroke=None, fill=col)
                elif kind == "ten frame":
                    cell = inner.w / 5.6
                    ten_frame(c, inner.cx - 2.5 * cell, inner.cy - cell, cell, filled=n, lw=1.5, dot=col)
                elif kind == "scattered":
                    rnd = random.Random(1000 + n)
                    pts = []
                    rr = sq * 0.085
                    tries = 0
                    while len(pts) < n and tries < 5000:
                        tries += 1
                        px = rnd.uniform(inner.x0 + rr * 1.5, inner.x1 - rr * 1.5)
                        py = rnd.uniform(inner.y0 + rr * 1.5, inner.y1 - rr * 1.5)
                        if all(math.hypot(px - qx, py - qy) > rr * 2.9 for qx, qy in pts):
                            pts.append((px, py))
                    for px, py in pts:
                        circle(c, px, py, rr, stroke=None, fill=col)
                else:
                    hs = inner.h * 0.62
                    if n <= 5:
                        draw_hand(c, inner.cx - hs * 0.46, inner.y0 + inner.h * 0.08, hs, n)
                    else:
                        hs = min(hs, inner.w * 0.47)
                        draw_hand(c, inner.cx - hs * 1.02, inner.y0 + inner.h * 0.08, hs, 5, mirror=True)
                        draw_hand(c, inner.cx + hs * 0.06, inner.y0 + inner.h * 0.08, hs, n - 5)


def draw_line_ticks(c, xs, y, labels, size=26, color=INK, label_color=None):
    for tx, lab in zip(xs, labels):
        c.setStrokeColor(color)
        c.setLineWidth(3)
        c.line(tx, y - 12, tx, y + 12)
        circle(c, tx, y + 26, 4, stroke=None, fill=LINE)
        ctext(c, kid(str(lab)), tx, y - 12 - size - 2, "KidB", size, label_color or INK)


def hline_arrows(c, x0, x1, y, color=INK, left=True, right=True):
    c.setStrokeColor(color)
    c.setLineWidth(3.5)
    c.setLineCap(1)
    c.line(x0, y, x1, y)
    if right:
        arrow_head(c, x1 + 6, y, 0, 15, color)
    if left:
        arrow_head(c, x0 - 6, y, 180, 15, color)


@builder("k3-pr-number-line-0-10",
         "Plain paper is fine. Cut out the two strips on the dashed lines. They hop a finger or a small toy from number to number; draw the hops above the line.")
def build_number_line_10(doc):
    c = doc.c
    b = doc.new_page("Number line 0 to 10", "Two strips per page. Start on 0. Each hop is one more.", land=True)
    sh = (b.h - 0.3 * IN) / 2
    for i in range(2):
        sy = b.y1 - (i + 1) * sh - i * 0.3 * IN
        cut_rect(c, b.x0, sy, b.w, sh, mark=True)
        sp = (b.w - 1.3 * IN) / 10
        xs = [b.x0 + 0.65 * IN + k * sp for k in range(11)]
        y = sy + sh * 0.55
        hline_arrows(c, b.x0 + 0.3 * IN, b.x1 - 0.3 * IN, y)
        draw_line_ticks(c, xs, y, range(11), size=34)
        circle(c, xs[0], y + 26, 5, stroke=None, fill=GREEN)


@builder("k3-pr-number-line-0-20",
         "Plain paper. Cut out part A and part B. Glue or tape part B onto the gray tab at the end of part A so its left edge touches the tab line; the hops stay even.")
def build_number_line_20(doc):
    c = doc.c
    b = doc.new_page("Number line 0 to 20", "Cut out both parts. Lay part B on the gray tab of part A, left edge on the line, and tape. Now it goes from 0 to 20.", land=True)
    sp = 0.78 * IN
    sh = 2.0 * IN
    # part A
    ay = b.y1 - sh - 0.1 * IN
    tab = 0.9 * IN
    aw = 0.5 * IN + 10 * sp + sp / 2
    ax0 = b.x0
    cut_rect(c, ax0, ay, aw + tab, sh)
    c.setFillColor(PALE)
    c.rect(ax0 + aw, ay, tab, sh, stroke=0, fill=1)
    dashed(c, ax0 + aw, ay, ax0 + aw, ay + sh, color=SOFT, dash=(2, 2))
    c.saveState()
    c.translate(ax0 + aw + tab / 2 + 4, ay + sh / 2)
    c.rotate(90)
    ctext(c, "glue part B here", 0, 0, "TxtI", 10, SOFT)
    c.restoreState()
    xs = [ax0 + 0.5 * IN + k * sp for k in range(11)]
    y = ay + sh * 0.55
    hline_arrows(c, ax0 + 0.2 * IN, ax0 + aw, y, right=False)
    draw_line_ticks(c, xs, y, range(11), size=28)
    circle(c, xs[0], y + 26, 5, stroke=None, fill=GREEN)
    ltext(c, "A", ax0 + 6, ay + sh - 18, "TxtB", 12, HINT)
    # part B
    by = ay - sh - 0.5 * IN
    bw = sp / 2 + 9 * sp + 0.6 * IN
    bx0 = b.x0
    cut_rect(c, bx0, by, bw, sh)
    xs = [bx0 + sp / 2 + k * sp for k in range(10)]
    y = by + sh * 0.55
    hline_arrows(c, bx0, bx0 + bw - 0.3 * IN, y, left=False)
    draw_line_ticks(c, xs, y, range(11, 21), size=28)
    ltext(c, "B", bx0 + 6, by + sh - 18, "TxtB", 12, HINT)


def spinner(c, cx, cy, r, labels, colors, title=None, font_size=None):
    n = len(labels)
    for i, lab in enumerate(labels):
        a0 = 90 - i * 360 / n
        c.setFillColor(colors[i % len(colors)])
        c.setStrokeColor(INK)
        c.setLineWidth(2)
        p = c.beginPath()
        p.moveTo(cx, cy)
        p.arcTo(cx - r, cy - r, cx + r, cy + r, a0 - 360 / n, 360 / n)
        p.close()
        c.drawPath(p, stroke=1, fill=1)
    circle(c, cx, cy, r, stroke=INK, lw=3.5)
    fs = font_size or (r * 0.38 if n <= 5 else r * 0.24)
    for i, lab in enumerate(labels):
        am = math.radians(90 - (i + 0.5) * 360 / n)
        mid_text(c, kid(str(lab)), cx + r * 0.64 * math.cos(am), cy + r * 0.64 * math.sin(am), "KidB", fs, INK)
    circle(c, cx, cy, 6, stroke=None, fill=INK)
    if title:
        ctext(c, title, cx, cy - r - 24, "TxtB", 13, SOFT)


SPIN_COLORS = [BLUE_L, GOLD_L, TEAL_L, RED_L, PLUM_L, GREEN_L, ORANGE_L]


@builder("k3-pr-spinners",
         "Cardstock if you have it. No cutting needed: put a pencil point through a paper clip on the center dot and flick the clip.")
def build_spinners(doc):
    c = doc.c
    howto = "Hold a pencil upright with its point on the center dot, inside the loop of a paper clip. Flick the clip and read the number it points to."
    sets = [[("1 to 3", [1, 2, 3]), ("1 to 5", [1, 2, 3, 4, 5])],
            [("0 to 10", list(range(11))), ("add or take away", ["+", "−", "+", "−"])]]
    for pg in sets:
        b = doc.new_page("Spinners", howto)
        r = 1.75 * IN
        for i, (t, labels) in enumerate(pg):
            cy = b.y1 - r - 0.2 * IN - i * (b.h / 2)
            spinner(c, b.cx, cy, r, labels, SPIN_COLORS, title=t,
                    font_size=r * 0.5 if labels[0] == "+" else None)


@builder("k3-pr-number-path-game",
         "Cardstock. Pages 1 and 2 are the boards (no cutting). On page 3 cut out the pawns, fold each on the middle line so the picture shows on both sides and tape the bottom tabs together so it stands; use the spinners with a pencil and paper clip.")
def build_number_path(doc):
    c = doc.c
    # board 1-10
    b = doc.new_page("Race to 10", "Spin 1 to 3, say the number, and hop your pawn that many squares, counting each square out loud. First to 10 wins.", land=True)
    n = 10
    sw_ = (b.w - 1.9 * IN) / n
    shh = 3.0 * IN
    y = b.cy - shh / 2
    x0 = b.x0 + 0.95 * IN
    rrect(c, b.x0, y, 0.85 * IN, shh, r=14, stroke=GREEN, fill=GREEN_L, lw=3)
    c.saveState()
    c.translate(b.x0 + 0.425 * IN, y + shh / 2)
    c.rotate(90)
    mid_text(c, "START", 0, 0, "TxtB", 18, GREEN)
    c.restoreState()
    for i in range(n):
        col = SPIN_COLORS[i % 4]
        rrect(c, x0 + i * sw_ + 2, y, sw_ - 4, shh, r=10, stroke=INK, fill=col, lw=2.5)
        mid_text(c, kid(str(i + 1)), x0 + i * sw_ + sw_ / 2, y + shh * 0.7, "KidB", 38 if i < 9 else 30, INK)
        circle(c, x0 + i * sw_ + sw_ / 2, y + shh * 0.28, sw_ * 0.3, stroke=LINE, fill=white, lw=1.5)
    pic(c, "pr-trophy", b.x1 - 0.42 * IN, b.cy + 0.2 * IN, 0.8 * IN)
    ctext(c, "FINISH", b.x1 - 0.475 * IN, b.cy - 0.5 * IN, "TxtB", 18, GOLD)
    # board 1-20 two rows
    b = doc.new_page("Race to 20", "Spin 1 to 5 and hop. Follow the arrow at the end of the top row down to 11. First to 20 wins.", land=True)
    n = 10
    sw_ = (b.w - 1.9 * IN) / n
    shh = 2.2 * IN
    rows_y = [b.y1 - 0.2 * IN - shh, b.y1 - 0.2 * IN - 2 * shh - 1.1 * IN]
    x0 = b.x0 + 0.95 * IN
    rrect(c, b.x0, rows_y[0], 0.85 * IN, shh, r=14, stroke=GREEN, fill=GREEN_L, lw=3)
    c.saveState()
    c.translate(b.x0 + 0.425 * IN, rows_y[0] + shh / 2)
    c.rotate(90)
    mid_text(c, "START", 0, 0, "TxtB", 18, GREEN)
    c.restoreState()
    for r_ in range(2):
        for i in range(n):
            num = r_ * 10 + i + 1
            col = SPIN_COLORS[(num - 1) % 4]
            rrect(c, x0 + i * sw_ + 2, rows_y[r_], sw_ - 4, shh, r=10, stroke=INK, fill=col, lw=2.5)
            mid_text(c, kid(str(num)), x0 + i * sw_ + sw_ / 2, rows_y[r_] + shh * 0.68, "KidB", 38 if num < 10 else 30, INK)
            circle(c, x0 + i * sw_ + sw_ / 2, rows_y[r_] + shh * 0.27, sw_ * 0.3, stroke=LINE, fill=white, lw=1.5)
    # connector arrow from 10 down to 11 (row 2 continues left to right)
    xa = x0 + 9.5 * sw_
    c.setStrokeColor(SOFT)
    c.setLineWidth(3)
    c.setDash(6, 5)
    p = c.beginPath()
    p.moveTo(xa, rows_y[0] - 6)
    p.curveTo(xa, rows_y[0] - 0.6 * IN, x0 + 0.5 * sw_, rows_y[1] + shh + 0.6 * IN, x0 + 0.5 * sw_, rows_y[1] + shh + 12)
    c.drawPath(p, stroke=1, fill=0)
    c.setDash()
    arrow_head(c, x0 + 0.5 * sw_, rows_y[1] + shh + 8, -90, 14, SOFT)
    pic(c, "pr-trophy", b.x1 - 0.42 * IN, rows_y[1] + shh / 2 + 0.2 * IN, 0.8 * IN)
    ctext(c, "FINISH", b.x1 - 0.475 * IN, rows_y[1] + shh / 2 - 0.5 * IN, "TxtB", 18, GOLD)
    # pawns and spinners
    b = doc.new_page("Pawns and spinners", "Cut out each pawn, fold on the dotted middle line, and tape the two bottom tabs together so it stands up.")
    pw, ph = 1.3 * IN, 3.2 * IN
    animals = ["cat", "dog", "frog", "rabbit"]
    for i, a in enumerate(animals):
        x = b.x0 + 0.1 * IN + i * (pw + 0.55 * IN)
        y = b.y1 - ph - 0.1 * IN
        cut_rect(c, x, y, pw, ph, mark=(i == 0))
        dashed(c, x, y + ph / 2, x + pw, y + ph / 2, color=SOFT, dash=(1.5, 3))
        rrect(c, x + 6, y + ph / 2 + 6, pw - 12, ph / 2 - 0.45 * IN, r=10, stroke=CARD_COLORS[i], lw=2)
        pic(c, a, x + pw / 2, y + ph * 0.68, pw * 0.7)
        c.saveState()
        c.translate(x + pw / 2, y + ph * 0.32)
        c.rotate(180)
        rrect(c, -pw / 2 + 6, -ph * 0.18 + 6 - 0.13 * IN, pw - 12, ph / 2 - 0.45 * IN, r=10, stroke=CARD_COLORS[i], lw=2)
        pic(c, a, 0, -0.02 * IN, pw * 0.7)
        c.restoreState()
        c.setFillColor(PALE)
        c.rect(x, y, pw, 0.35 * IN, stroke=0, fill=1)
        c.rect(x, y + ph - 0.35 * IN, pw, 0.35 * IN, stroke=0, fill=1)
        ctext(c, "tab", x + pw / 2, y + 0.12 * IN, "TxtI", 8, SOFT)
        ctext(c, "tab", x + pw / 2, y + ph - 0.24 * IN, "TxtI", 8, SOFT)
    r = 1.45 * IN
    cy = b.y0 + r + 0.45 * IN
    spinner(c, b.x0 + b.w * 0.27, cy, r, [1, 2, 3], SPIN_COLORS, "for Race to 10")
    spinner(c, b.x0 + b.w * 0.73, cy, r, [1, 2, 3, 4, 5], SPIN_COLORS, "for Race to 20")


@builder("k3-pr-hundred-chart",
         "No cutting. Page 1 is the full 1 to 100 chart, page 2 is blank for them to fill, page 3 has missing numbers to find. A plastic sleeve makes pages 2 and 3 reusable.")
def build_hundred(doc):
    c = doc.c
    rnd = random.Random(100)
    hidden = set(rnd.sample(range(2, 101), 30))
    for mode, title, note in [("full", "Hundred chart", "Count by ones along each row, and by tens down the last column. Point to each number as you say it."),
                              ("blank", "Hundred chart: fill it in", "They write numbers as they count. Start with 1 to 20; the tens column is shaded to help."),
                              ("missing", "Hundred chart: missing numbers", "Some numbers are hiding. They say the number before and after, then write the missing one.")]:
        b = doc.new_page(title, note)
        cell = min(b.w, b.h - 0.1 * IN) / 10
        x0 = b.cx - 5 * cell
        ytop = b.y1 - 0.05 * IN
        for k in range(100):
            r_, col = divmod(k, 10)
            n = k + 1
            x = x0 + col * cell
            y = ytop - (r_ + 1) * cell
            bg = white
            if col == 9:
                bg = BLUE_L
            elif col == 4:
                bg = GOLD_L
            c.setFillColor(bg)
            c.setStrokeColor(INK)
            c.setLineWidth(1.4)
            c.rect(x, y, cell, cell, stroke=1, fill=1)
            show = mode == "full" or (mode == "missing" and n not in hidden)
            if show:
                mid_text(c, str(n), x + cell / 2, y + cell / 2, "KidB", 21 if n < 100 else 18, INK)
            elif mode == "blank" and n == 1:
                mid_text(c, "1", x + cell / 2, y + cell / 2, "KidB", 21, HINT)
        c.setLineWidth(3)
        c.setStrokeColor(INK)
        c.rect(x0, ytop - 10 * cell, 10 * cell, 10 * cell, stroke=1, fill=0)


@builder("k3-pr-number-bond-mat",
         "Cardstock for pages 1 and 2 (mats, no cutting). Page 3 is write-on practice: use as is, or in a plastic sleeve with a dry-erase marker.")
def build_number_bond(doc):
    c = doc.c
    b = doc.new_page("Number bond mat", "Put all the counters in the WHOLE circle. Then move some to each PART circle. The parts together make the whole.")
    R = 1.55 * IN
    r = 1.3 * IN
    wc = (b.cx, b.y1 - R - 0.2 * IN)
    p1 = (b.cx - 1.9 * IN, b.y0 + r + 0.9 * IN)
    p2 = (b.cx + 1.9 * IN, b.y0 + r + 0.9 * IN)
    c.setStrokeColor(INK)
    c.setLineWidth(5)
    for p in (p1, p2):
        c.line(wc[0], wc[1], p[0], p[1])
    circle(c, *wc, R, stroke=INK, fill=BLUE_L, lw=4)
    circle(c, *p1, r, stroke=INK, fill=GOLD_L, lw=4)
    circle(c, *p2, r, stroke=INK, fill=TEAL_L, lw=4)
    ctext(c, "whole", wc[0], wc[1] + R - 26, "TxtB", 15, BLUE)
    ctext(c, "part", p1[0], p1[1] - r + 14, "TxtB", 15, GOLD)
    ctext(c, "part", p2[0], p2[1] - r + 14, "TxtB", 15, TEAL)
    # page 2: part-part-whole rectangle
    b = doc.new_page("Part-part-whole mat", "Fill the WHOLE bar with counters, then split them into the two PART boxes below. Say: 5 is 3 and 2.")
    wb = Box(b.x0 + 0.2 * IN, b.y1 - 2.6 * IN, b.x1 - 0.2 * IN, b.y1 - 0.2 * IN)
    rrect(c, wb.x0, wb.y0, wb.w, wb.h, r=14, stroke=INK, fill=BLUE_L, lw=4)
    ltext(c, "whole", wb.x0 + 14, wb.y1 - 24, "TxtB", 15, BLUE)
    pb_y1 = wb.y0 - 0.35 * IN
    pb_y0 = pb_y1 - 2.6 * IN
    half = (wb.w - 0.3 * IN) / 2
    for i, (col, fillc) in enumerate([(GOLD, GOLD_L), (TEAL, TEAL_L)]):
        x = wb.x0 + i * (half + 0.3 * IN)
        rrect(c, x, pb_y0, half, pb_y1 - pb_y0, r=14, stroke=INK, fill=fillc, lw=4)
        ltext(c, "part", x + 14, pb_y1 - 24, "TxtB", 15, col)
    ctext(c, kid("____ and ____ make ____"), b.cx, pb_y0 - 0.9 * IN, "KidB", 30, INK)
    # page 3: write-on bonds
    b = doc.new_page("Number bonds: write the numbers", "You fill in two numbers; they find the missing one with counters, then write it.")
    rows = 3
    rh = b.h / rows
    for j in range(rows):
        for i in range(2):
            cx = b.x0 + b.w * (0.25 + 0.5 * i)
            top = b.y1 - j * rh - 0.15 * IN
            R = 0.55 * IN
            wcp = (cx, top - R)
            a = (cx - 0.95 * IN, top - rh + R + 0.45 * IN)
            bb = (cx + 0.95 * IN, top - rh + R + 0.45 * IN)
            c.setStrokeColor(INK)
            c.setLineWidth(3)
            c.line(*wcp, *a)
            c.line(*wcp, *bb)
            circle(c, *wcp, R, stroke=INK, fill=white, lw=3)
            circle(c, *a, R * 0.9, stroke=INK, fill=white, lw=3)
            circle(c, *bb, R * 0.9, stroke=INK, fill=white, lw=3)


@builder("k3-pr-equation-cards",
         "Cardstock. Cut on the dashed lines. Pages 1 and 2 are two sets of number cards 0 to 10 (two sets so they can build 3 + 3 = 6); page 3 has the +, − and = cards.")
def build_equation_cards(doc):
    c = doc.c
    cols, rows = 3, 4
    for setn, col in [(1, BLUE), (2, TEAL)]:
        b = doc.new_page(None)
        cw, ch = b.w / cols, b.h / rows
        cut_grid(c, b.x0, b.y1 - rows * ch, cols, rows, cw, ch)
        for k, cb in enumerate(grid_cells(b.x0, b.y1, cols, rows, cw, ch)):
            inner = card_face(c, cb, col)
            if k <= 10:
                mid_text(c, str(k), inner.cx, inner.cy, "KidB", 88, INK)
            else:
                ctext(c, "spare card", inner.cx, inner.cy - 4, "TxtI", 10, HINT)
    b = doc.new_page(None)
    cw, ch = b.w / cols, b.h / rows
    cut_grid(c, b.x0, b.y1 - rows * ch, cols, rows, cw, ch)
    syms = ["+", "−", "="] * 4
    colors = {"+": GREEN, "−": RED, "=": PLUM}
    for k, cb in enumerate(grid_cells(b.x0, b.y1, cols, rows, cw, ch)):
        s = syms[k]
        inner = card_face(c, cb, colors[s])
        mid_text(c, s, inner.cx, inner.cy + 6, "KidB", 110, colors[s])


@builder("k3-pr-ten-sticks",
         "Cardstock. Page 1: cut out the ten sticks along the long dashed lines (do not cut between the ten squares). Page 2: cut the ones apart into single squares.")
def build_ten_sticks(doc):
    c = doc.c
    b = doc.new_page("Ten sticks", "Each stick is ten ones stuck together. Count the squares on one stick with them once: 1, 2, 3 ... 10.")
    sq = 0.62 * IN
    n = int((b.h - 0.1 * IN) // (sq + 0.08 * IN))
    x0 = b.cx - 5 * sq
    for i in range(n):
        y = b.y1 - (i + 1) * (sq + 0.08 * IN)
        for k in range(10):
            c.setFillColor(BLUE_L)
            c.setStrokeColor(BLUE)
            c.setLineWidth(1.5)
            c.rect(x0 + k * sq, y, sq, sq, stroke=1, fill=1)
        cut_rect(c, x0, y, 10 * sq, sq, mark=(i == 0))
    b = doc.new_page("Ones", "Cut these apart into single squares. Ten ones make one ten stick.")
    cols = 10
    rows = int((b.h - 0.1 * IN) // sq)
    cut_grid(c, x0, b.y1 - rows * sq, cols, rows, sq, sq)
    for cb in grid_cells(x0, b.y1, cols, rows, sq, sq):
        c.setFillColor(GOLD_L)
        c.rect(cb.x0 + 4, cb.y0 + 4, cb.w - 8, cb.h - 8, stroke=0, fill=1)


@builder("k3-pr-teen-cards",
         "Cardstock. Cut out each card exactly on the dashed lines (the 10 cards are twice as wide). To show 14, lay the small 4 card on top of the 0 of a 10 card: you see 14, and the dots show ten and four more.")
def build_teen_cards(doc):
    c = doc.c
    b = doc.new_page("Teen number hide-zero cards", "Lay a small card on top of the 0 on a 10 card. 10 and 4 make 14. Lift the small card to see the ten again.")
    uw = 1.75 * IN
    uh = 2.22 * IN
    layout = [["10", 1, 2], ["10", 3, 4], ["10", 5, 6], [7, 8, 9]]
    first = True
    for j, row in enumerate(layout):
        x = b.cx - 2 * uw
        y = b.y1 - (j + 1) * uh - j * 0.05 * IN
        for item in row:
            w = 2 * uw if item == "10" else uw
            cut_rect(c, x, y, w, uh, mark=first)
            first = False
            if item == "10":
                rrect(c, x + 5, y + 5, w - 10, uh - 10, r=10, stroke=BLUE, fill=BLUE_L, lw=2)
                mid_text(c, "1", x + uw - 0.56 * IN, y + uh * 0.6, "KidB", 78, INK)
                mid_text(c, "0", x + uw + 0.56 * IN, y + uh * 0.6, "KidB", 78, INK)
                cell = 0.27 * IN
                ten_frame(c, x + uw / 2 - 2.5 * cell + 0.05 * IN, y + 0.16 * IN, cell, filled=10, lw=1.4, dot=RED)
            else:
                rrect(c, x + 5, y + 5, w - 10, uh - 10, r=10, stroke=GOLD, fill=GOLD_L, lw=2)
                mid_text(c, str(item), x + 0.56 * IN, y + uh * 0.6, "KidB", 78, INK)
                cell = 0.27 * IN
                # n dots in a 2 x 5 arrangement, drawn as dots only (no frame) so they read as extra ones
                for k in range(item):
                    rr_, cc_ = divmod(k, 5)
                    px = x + uw / 2 - 2.5 * cell + (cc_ + 0.5) * cell
                    py = y + 0.16 * IN + 2 * cell - (rr_ + 0.5) * cell
                    circle(c, px, py, cell * 0.33, stroke=None, fill=BLUE)
            x += w


# ---------------------------------------------------------------------------- letters and words
def letter_text(c, s, cx, cy, size, font="KidB", color=INK, vowel=True, maxw=None):
    """Letters with vowels in red (single-story a)."""
    return kid_word(c, s, cx, cy, size, font, vowel_color=RED if vowel else None, color=color, maxw=maxw)


@builder("k3-pr-alphabet-chart",
         "No cutting. Hang it at their eye level. Point and chant: “A, apple, /a/”. Vowels are red.")
def build_alphabet_chart(doc):
    c = doc.c
    b = doc.new_page("Alphabet and sound chart",
                     "Point to each box and say the letter name, the picture, then the sound: “B, ball, /b/”. Vowels (a, e, i, o, u) are red.")
    cols, rows = 4, 7
    cw, ch = b.w / cols, b.h / rows
    letters = "abcdefghijklmnopqrstuvwxyz"
    for k, L in enumerate(letters):
        r_, col = divmod(k, cols)
        if r_ == 6:  # center the last two
            x = b.x0 + (col + 1) * cw
        else:
            x = b.x0 + col * cw
        y = b.y1 - (r_ + 1) * ch
        cb = Box(x, y, x + cw, y + ch)
        isv = L in VOWELS
        rrect(c, cb.x0 + 3, cb.y0 + 3, cb.w - 6, cb.h - 6, r=10, stroke=RED if isv else BLUE, fill=RED_L if isv else BLUE_L, lw=1.6)
        col_ = RED if isv else INK
        ltext(c, kid(L.upper() + L), cb.x0 + 11, cb.cy - 5, "KidB", 30, col_)
        pic(c, ALPHA_KEYS[L], cb.x1 - 0.4 * IN, cb.cy + 6, 0.56 * IN)
        word = ALPHA_WORD[L]
        ctext(c, kid(word), cb.x1 - 0.42 * IN, cb.y0 + 8, "Kid", 9, SOFT)


@builder("k3-pr-letter-cards",
         "Cardstock. Cut on the dashed lines: 26 uppercase cards (blue corner) and 26 lowercase cards (green corner). Use for naming, matching big to small, and memory games.")
def build_letter_cards(doc):
    c = doc.c
    cards = [(L, "upper") for L in "ABCDEFGHIJKLMNOPQRSTUVWXYZ"] + [(L, "lower") for L in "abcdefghijklmnopqrstuvwxyz"]
    cols, rows = 4, 5
    per = cols * rows
    for start in range(0, len(cards), per):
        chunk = cards[start:start + per]
        b = doc.new_page(None)
        cw, ch = b.w / cols, b.h / rows
        used = (len(chunk) + cols - 1) // cols
        cut_grid(c, b.x0, b.y1 - used * ch, cols, used, cw, ch)
        for cb, (L, kind) in zip(grid_cells(b.x0, b.y1, cols, rows, cw, ch), chunk):
            col = BLUE if kind == "upper" else TEAL
            inner = card_face(c, cb, col)
            circle(c, inner.x0 + 4, inner.y1 - 4, 5, stroke=None, fill=col)
            isv = L.lower() in VOWELS
            mid_text(c, kid(L), inner.cx, inner.cy + (0 if kind == "upper" else 8), "KidB", 92, RED if isv else INK)


@builder("k3-pr-letter-tiles",
         "Cardstock. Cut on the dashed grid into square tiles. Keep them in a zip bag or an egg carton. Vowels are red; the sh, ch and th tiles stay together as one tile because they make one sound.")
def build_letter_tiles(doc):
    c = doc.c
    tiles = []
    for L in "abcdefghijklmnopqrstuvwxyz":
        n = 4 if L in VOWELS else (3 if L in "stmnpdcbgrfhl" else (1 if L in "qxzjvwky" else 2))
        tiles += [L] * n
    tiles += ["sh", "ch", "th"] * 3
    cols = 6
    cell = 1.2 * IN
    rows_pp = 7
    per = cols * rows_pp
    for start in range(0, len(tiles), per):
        chunk = tiles[start:start + per]
        b = doc.new_page("Letter tiles", "Vowels are red. Lay out only the tiles you need for today's words.")
        x0 = b.cx - cols * cell / 2
        used = (len(chunk) + cols - 1) // cols
        cut_grid(c, x0, b.y1 - used * cell, cols, used, cell, cell)
        for cb, t in zip(grid_cells(x0, b.y1, cols, rows_pp, cell, cell), chunk):
            isv = t in VOWELS
            dg = len(t) > 1
            fill = RED_L if isv else (GOLD_L if dg else PALE)
            rrect(c, cb.x0 + 5, cb.y0 + 5, cb.w - 10, cb.h - 10, r=9, stroke=None, fill=fill)
            mid_text(c, kid(t), cb.cx, cb.cy + 4, "KidB", 56 if not dg else 46, RED if isv else INK)
            c.setStrokeColor(LINE)
            c.setLineWidth(1.2)
            c.line(cb.cx - 10, cb.y0 + 12, cb.cx + 10, cb.y0 + 12)  # bottom mark so tiles go right way up


@builder("k3-pr-sound-boxes",
         "Cardstock (or slip into a sleeve). No cutting. Put a picture card in the picture square, say the word slowly, and push one counter into a box for each sound, left to right.")
def build_sound_boxes(doc):
    c = doc.c
    for nbox in (2, 3, 4):
        b = doc.new_page(f"Sound boxes: {nbox} sounds",
                         "Say the word slowly. Push one counter (or letter tile) into a box for each sound, starting at the green dot. Then slide your finger under the boxes to say the whole word.")
        half = b.h / 2
        for i in range(2):
            top = b.y1 - i * half
            bs = min(1.6 * IN, (b.w - 0.4 * IN) / nbox)
            ps = 1.5 * IN
            pcx = b.cx
            pcy = top - 0.15 * IN - ps / 2
            rrect(c, pcx - ps / 2, pcy - ps / 2, ps, ps, r=12, stroke=CUT, lw=1.5)
            c.setDash()
            ctext(c, "picture", pcx, pcy - 4, "TxtI", 10, HINT)
            y = pcy - ps / 2 - 0.3 * IN - bs
            x0 = b.cx - nbox * bs / 2
            for k in range(nbox):
                rrect(c, x0 + k * bs + 3, y, bs - 6, bs, r=10, stroke=INK, fill=white, lw=3.5)
                circle(c, x0 + k * bs + bs / 2, y - 0.3 * IN, 7, stroke=None, fill=GREEN if k == 0 else LINE)
            # arrow under dots
            ay = y - 0.55 * IN
            c.setStrokeColor(SOFT)
            c.setLineWidth(2.5)
            c.line(x0 + bs * 0.3, ay, x0 + nbox * bs - bs * 0.3, ay)
            arrow_head(c, x0 + nbox * bs - bs * 0.3 + 6, ay, 0, 13, SOFT)
            if i == 0:
                dashed(c, b.x0, top - half, b.x1, top - half, color=LINE, dash=(2, 4))


def card_sheet(doc, items, cols, rows, draw, heading=None, note=None):
    """Lay items onto pages of cut cards; draw(c, cell_box, item)."""
    c = doc.c
    per = cols * rows
    for start in range(0, len(items), per):
        chunk = items[start:start + per]
        b = doc.new_page(heading, note)
        cw, ch = b.w / cols, b.h / rows
        used = (len(chunk) + cols - 1) // cols
        cut_grid(c, b.x0, b.y1 - used * ch, cols, used, cw, ch)
        for cb, it in zip(grid_cells(b.x0, b.y1, cols, rows, cw, ch), chunk):
            draw(c, cb, it)


def picture_card(c, cb, key, color, label=True, label_text=None):
    inner = card_face(c, cb, color, lw=2)
    sz = min(inner.w, inner.h) * (0.72 if label else 0.85)
    pic(c, key, inner.cx, inner.cy + (8 if label else 0), sz)
    if label:
        t = kid(label_text or key.replace("-", " "))
        ctext(c, t, inner.cx, inner.y0 + 1, "Kid", fit(t, "Kid", 12, inner.w), SOFT)
    return inner


@builder("k3-pr-picture-cards",
         "Cardstock. Cut on the dashed lines. Pages are grouped by vowel sound, then by rhyming family (the first card in each rhyme row is the family card). Store each group in its own envelope.")
def build_picture_cards(doc):
    for title, col, words in PIC_GROUPS:
        keys = [w for w in words.split() if has_pic(w)]
        card_sheet(doc, keys, 4, 5, lambda c, cb, k, col=col: picture_card(c, cb, k, col),
                   f"Picture cards: {title}",
                   "Say each picture name slowly. Listen for the vowel sound in the middle. Small labels are for you; cover them if they use them instead of listening.")
    # rhyme families: rows of [family card + pictures]
    c = doc.c
    fams = [(f, [w for w in ws.split() if has_pic(w)]) for f, ws in RHYME_FAMILIES]
    rows_per = 5
    for start in range(0, len(fams), rows_per):
        b = doc.new_page("Picture cards: rhyming families",
                         "Each row rhymes. The colored card shows the word ending. Mix them up and sort them back into rhyming rows.")
        cols = 5
        cw, ch = b.w / cols, b.h / rows_per
        chunk = fams[start:start + rows_per]
        for j, (fam, keys) in enumerate(chunk):
            y = b.y1 - (j + 1) * ch
            n = 1 + len(keys)
            cut_grid(c, b.x0, y, n, 1, cw, ch, mark=(j == 0))
            col = CARD_COLORS[(start + j) % len(CARD_COLORS)]
            fb = Box(b.x0, y, b.x0 + cw, y + ch)
            inner = card_face(c, fb, col, fill=GOLD_L, lw=2)
            letter_text(c, fam, inner.cx, inner.cy, 38, maxw=inner.w - 6)
            for i, k in enumerate(keys):
                picture_card(c, Box(b.x0 + (i + 1) * cw, y, b.x0 + (i + 2) * cw, y + ch), k, col)


WORD_UNITS = [
    ("F03", "Short a", "cat hat bat rat mat sat pat fan can man pan van ran tan cap map nap tap lap sap bag tag wag rag ham jam ram yam dad mad sad had pad"),
    ("F04", "Short i", "pig wig dig big fig pin fin win bin tin sit kit hit bit pit lid kid hid did rid zip lip hip dip rip six mix fix"),
    ("F05", "Short o", "dog log fog hog jog pot cot hot dot got not lot mop top hop pop box fox ox rod nod sob job"),
    ("F06", "Short u", "bug rug mug jug hug dug tug sun run bun fun cup pup up tub cub rub nut hut cut gum hum bus mud bud"),
    ("F07", "Short e", "bed red fed led hen pen ten men net jet vet wet pet get let web leg beg peg yes"),
    ("F09", "Long vowels: silent e", "cake game gate make lake bake name same tape cape kite bike hive dime pine ride time five like rose bone nose home rope cone hole note cube mule tube cute"),
    ("F09", "Long vowels: open syllables", "me he we be go no so hi"),
    ("F10", "sh, ch, th", "ship fish shell dish wish shop shed shut chin chip chop chat much rich such thin that this then them with math bath path"),
    ("F10", "Words with -s", "cats dogs pigs hats bugs pens cups maps bats fans"),
]
FAMILY_UNIT = [("-at", "cat hat bat mat"), ("-an", "can fan man pan"), ("-ap", "cap map nap tap"),
               ("-ig", "pig wig dig big"), ("-in", "pin fin win bin"), ("-it", "sit kit hit bit"),
               ("-og", "dog log fog hog"), ("-ot", "pot hot dot not"), ("-op", "mop top hop pop"),
               ("-ug", "bug rug mug hug"), ("-un", "sun run bun fun"), ("-ut", "nut hut cut but"),
               ("-et", "net jet wet pet"), ("-en", "hen pen ten men"), ("-ed", "bed red fed led")]


def word_card(c, cb, word, color, tag=None, vowels=True, size=44):
    inner = card_face(c, cb, color, lw=2)
    kid_word(c, word, inner.cx, inner.cy, size, "KidB", vowel_color=RED if vowels else None, maxw=inner.w - 8)
    if tag:
        # unit tag for the grown-up (when to add the card to their pile)
        c.setFont("Txt", 9)
        c.setFillColor(SOFT)
        c.drawRightString(inner.x1, inner.y0 + 1, PHONICS_NAME[tag])


@builder("k3-pr-word-cards",
         "Cardstock. Cut on the dashed lines. Each page is one phonics unit (the unit is printed in the corner of every card); add a unit's cards to their reading pile only after that unit is taught.")
def build_word_cards(doc):
    for i, (unit, title, words) in enumerate(WORD_UNITS[:5]):
        card_sheet(doc, words.split(), 3, 6,
                   lambda c, cb, w, col=CARD_COLORS[i], unit=unit: word_card(c, cb, w, col, unit),
                   f"Word cards: {title}",
                   "They read each word by touching each letter, saying each sound, then sliding their finger under the word to blend it. Vowels are red.")
    # word families (F08)
    c = doc.c
    rows_per = 8
    for start in range(0, len(FAMILY_UNIT), rows_per):
        b = doc.new_page("Word cards: word families",
                         "Each row is a word family. The gold card is the family ending. Change only the first sound to make a new word.")
        cols = 5
        cw, ch = b.w / cols, b.h / rows_per
        for j, (fam, ws) in enumerate(FAMILY_UNIT[start:start + rows_per]):
            y = b.y1 - (j + 1) * ch
            cut_grid(c, b.x0, y, cols, 1, cw, ch, mark=(j == 0))
            fb = Box(b.x0, y, b.x0 + cw, y + ch)
            inner = card_face(c, fb, GOLD, fill=GOLD_L, lw=2)
            letter_text(c, fam, inner.cx, inner.cy, 34, maxw=inner.w - 6)
            for k, w in enumerate(ws.split()):
                word_card(c, Box(b.x0 + (k + 1) * cw, y, b.x0 + (k + 2) * cw, y + ch), w, TEAL, "F08", size=34)
    notes = {
        "Long vowels: silent e": "Silent e: the e at the end is quiet, but it makes the vowel say its name (cap, cape; kit, kite). Vowels are red.",
        "Long vowels: open syllables": "When a short word ends with its vowel, the vowel says its name: me, go, hi.",
        "sh, ch, th": "sh, ch and th are two letters that work together to make one sound. Point to them together with one finger.",
        "Words with -s": "Cover the s with a finger, read the word, then uncover it: cat, cats. The s means more than one.",
    }
    for i, (unit, title, words) in enumerate(WORD_UNITS[5:]):
        card_sheet(doc, words.split(), 3, 6,
                   lambda c, cb, w, col=CARD_COLORS[(i + 2) % 6], unit=unit: word_card(c, cb, w, col, unit),
                   f"Word cards: {title}", notes[title])


def bingo_board(c, b, words, title, seed):
    rnd = random.Random(seed)
    ws = list(words)
    rnd.shuffle(ws)
    ws = ws[:24]
    n = 5
    cell = min(b.w, b.h - 1.0 * IN) / n
    x0 = b.cx - n * cell / 2
    ytop = b.y1 - 0.9 * IN
    # B I N G O header
    for i, L in enumerate("BINGO"):
        rrect(c, x0 + i * cell + 3, ytop + 6, cell - 6, 0.75 * IN, r=10, stroke=None, fill=CARD_COLORS[i])
        mid_text(c, L, x0 + i * cell + cell / 2, ytop + 6 + 0.375 * IN, "KidB", 34, white)
    k = 0
    for r_ in range(n):
        for col in range(n):
            x = x0 + col * cell
            y = ytop - (r_ + 1) * cell
            c.setStrokeColor(INK)
            c.setLineWidth(2)
            c.setFillColor(white)
            c.rect(x, y, cell, cell, stroke=1, fill=1)
            if r_ == 2 and col == 2:
                pic(c, "star", x + cell / 2, y + cell / 2 + 6, cell * 0.5)
                ctext(c, "FREE", x + cell / 2, y + 8, "TxtB", 11, GOLD)
            else:
                kid_word(c, ws[k], x + cell / 2, y + cell / 2, 32, "KidB", maxw=cell - 12)
                k += 1
    c.setLineWidth(3.5)
    c.rect(x0, ytop - n * cell, n * cell, n * cell, stroke=1, fill=0)


@builder("k3-pr-sight-word-cards",
         "Cardstock. Cut the word cards on the dashed lines (the unit when each word is taught is in the corner). Pages 4 and 5 are two different bingo boards; no cutting. Use the word cards as calling cards and beans as markers.")
def build_sight_words(doc):
    unit_cols = {"F03": BLUE, "F04": TEAL, "F05": PLUM, "F06": ORANGE, "F07": GREEN, "F08": GOLD, "F09": BLUE_D, "F10": RED}
    card_sheet(doc, SIGHT_WORDS, 3, 4,
               lambda c, cb, w: word_card(c, cb, w, unit_cols[SIGHT_UNIT[w]], SIGHT_UNIT[w], vowels=False, size=54),
               "Sight word cards",
               "These 34 words are learned by heart. Add each card to their pile in the unit printed in its corner. Say it, spell it, say it again.")
    for i, seed in enumerate((7, 11)):
        b = doc.new_page(f"Sight word bingo, board {i + 1}",
                         "Call a word (or hold up a word card). They find it, read it aloud, and cover it with a bean. Five in a row is BINGO. Use only words they have learned and cover the rest before starting.")
        bingo_board(doc.c, b, SIGHT_WORDS, "", seed)


SYLLABLE_SETS = [
    (1, "cat dog sun fish"),
    (2, "apple rabbit pencil zebra"),
    (3, "banana butterfly elephant tomato"),
    (4, "alligator watermelon caterpillar helicopter"),
]
RHYME_PAIRS = [("cat", "hat"), ("dog", "log"), ("bug", "mug"), ("goat", "boat"), ("bee", "tree"),
               ("cake", "snake"), ("fox", "box"), ("mouse", "house"), ("bear", "pear"), ("star", "car")]


@builder("k3-pr-syllable-rhyme-cards",
         "Cardstock. Cut on the dashed lines. Page 1: clap-count cards (the top row are sorting headers). Page 2: rhyming pairs to play match or memory.")
def build_syllable_rhyme(doc):
    c = doc.c
    b = doc.new_page("Syllable cards: clap the parts",
                     "Say the picture name and clap each part (ba-na-na = 3 claps). They color or tap one circle per clap, then sort the card under the matching header.")
    cols, rows = 4, 5
    cw, ch = b.w / cols, b.h / rows
    cut_grid(c, b.x0, b.y1 - rows * ch, cols, rows, cw, ch)
    cells = grid_cells(b.x0, b.y1, cols, rows, cw, ch)
    for i in range(4):
        inner = card_face(c, cells[i], CARD_COLORS[i], fill=GOLD_L)
        n = i + 1
        pic(c, "clap", inner.cx, inner.y1 - 0.45 * IN, 0.6 * IN)
        ctext(c, kid(f"{n} clap" + ("s" if n > 1 else "")), inner.cx, inner.y0 + 0.5 * IN, "KidB", 18, INK)
        for k in range(n):
            circle(c, inner.cx + (k - (n - 1) / 2) * 0.3 * IN, inner.y0 + 0.25 * IN, 0.1 * IN, stroke=None, fill=CARD_COLORS[i])
    items = []
    for n, ws in SYLLABLE_SETS:
        items += [(n, w) for w in ws.split()]
    for cb, (n, w) in zip(cells[4:], items):
        inner = card_face(c, cb, LINE, lw=2)
        pic(c, w, inner.cx, inner.cy + 0.18 * IN, inner.h * 0.6)
        ctext(c, kid(w), inner.cx, inner.y0 + 0.27 * IN, "Kid", 11, SOFT)
        for k in range(4):
            circle(c, inner.cx + (k - 1.5) * 0.26 * IN, inner.y0 + 0.08 * IN, 0.075 * IN, stroke=SOFT, fill=white, lw=1.2)
    items = []
    for a, bb in RHYME_PAIRS:
        items += [a, bb]
    card_sheet(doc, items, 4, 5, lambda c, cb, k: picture_card(c, cb, k, PLUM),
               "Rhyming pairs", "Each picture has one rhyming partner. Lay them face down for a memory game; a pair only counts if both words rhyme.")


# ---------------------------------------------------------------------------- shapes
def reg_poly(cx, cy, r, n, rot=90):
    return [(cx + r * math.cos(math.radians(rot + i * 360 / n)), cy + r * math.sin(math.radians(rot + i * 360 / n))) for i in range(n)]


def rot_pts(pts, cx, cy, ang):
    a = math.radians(ang)
    ca, sa = math.cos(a), math.sin(a)
    return [(cx + (x - cx) * ca - (y - cy) * sa, cy + (x - cx) * sa + (y - cy) * ca) for x, y in pts]


def shape_pts(kind, cx, cy, s, rot=0):
    """Polygon points for a 2D shape that fits roughly in an s x s box."""
    h = s / 2
    if kind == "square":
        pts = [(cx - h * 0.8, cy - h * 0.8), (cx + h * 0.8, cy - h * 0.8), (cx + h * 0.8, cy + h * 0.8), (cx - h * 0.8, cy + h * 0.8)]
    elif kind == "rectangle":
        pts = [(cx - h, cy - h * 0.5), (cx + h, cy - h * 0.5), (cx + h, cy + h * 0.5), (cx - h, cy + h * 0.5)]
    elif kind == "rectangle-thin":
        pts = [(cx - h, cy - h * 0.22), (cx + h, cy - h * 0.22), (cx + h, cy + h * 0.22), (cx - h, cy + h * 0.22)]
    elif kind == "triangle":
        pts = reg_poly(cx, cy - h * 0.2, h * 1.05, 3)
    elif kind == "triangle-right":
        pts = [(cx - h * 0.8, cy - h * 0.7), (cx + h * 0.8, cy - h * 0.7), (cx - h * 0.8, cy + h * 0.8)]
    elif kind == "triangle-tall":
        pts = [(cx - h * 0.4, cy - h), (cx + h * 0.4, cy - h), (cx, cy + h)]
    elif kind == "triangle-wide":
        pts = [(cx - h, cy - h * 0.35), (cx + h, cy - h * 0.35), (cx - h * 0.3, cy + h * 0.4)]
    elif kind == "hexagon":
        pts = reg_poly(cx, cy, h * 0.95, 6, 0)
    elif kind == "hexagon-long":
        pts = [(cx - h, cy), (cx - h * 0.55, cy + h * 0.5), (cx + h * 0.55, cy + h * 0.5), (cx + h, cy), (cx + h * 0.55, cy - h * 0.5), (cx - h * 0.55, cy - h * 0.5)]
    elif kind == "pentagon":
        pts = reg_poly(cx, cy, h * 0.95, 5)
    elif kind == "heptagon":
        pts = reg_poly(cx, cy, h * 0.95, 7)
    elif kind == "parallelogram":
        pts = [(cx - h, cy - h * 0.45), (cx + h * 0.5, cy - h * 0.45), (cx + h, cy + h * 0.45), (cx - h * 0.5, cy + h * 0.45)]
    elif kind == "rhombus":
        pts = [(cx, cy - h * 0.95), (cx + h * 0.6, cy), (cx, cy + h * 0.95), (cx - h * 0.6, cy)]
    elif kind == "trapezoid":
        pts = [(cx - h, cy - h * 0.45), (cx + h, cy - h * 0.45), (cx + h * 0.5, cy + h * 0.45), (cx - h * 0.5, cy + h * 0.45)]
    else:
        raise ValueError(kind)
    return rot_pts(pts, cx, cy, rot)


def draw_shape(c, kind, cx, cy, s, rot=0, fill=BLUE_L, stroke=INK, lw=3):
    if kind == "circle":
        circle(c, cx, cy, s * 0.45, stroke=stroke, fill=fill, lw=lw)
    elif kind == "oval":
        c.setFillColor(fill)
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
        c.saveState()
        c.translate(cx, cy)
        c.rotate(rot)
        c.ellipse(-s * 0.5, -s * 0.28, s * 0.5, s * 0.28, stroke=1, fill=1)
        c.restoreState()
    elif kind == "open-triangle":
        pts = reg_poly(cx, cy - s * 0.1, s * 0.52, 3)
        poly(c, pts, stroke=None, fill=fill)
        a, b, d = pts
        gap = 0.18
        p1 = (a[0] + (d[0] - a[0]) * gap, a[1] + (d[1] - a[1]) * gap)
        poly(c, [p1, d, b, a], stroke=None, fill=None, close=False)
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
        c.setLineCap(1)
        pth = c.beginPath()
        pth.moveTo(*p1)
        pth.lineTo(*d)
        pth.lineTo(*b)
        pth.lineTo(*a)
        c.drawPath(pth, stroke=1, fill=0)
        c.setLineCap(0)
    elif kind == "curvy-triangle":
        pts = reg_poly(cx, cy - s * 0.1, s * 0.52, 3)
        a, b, d = pts
        pth = c.beginPath()
        pth.moveTo(*a)
        pth.curveTo(a[0] - s * 0.35, a[1] - s * 0.1, b[0] - s * 0.1, b[1] + s * 0.25, *b)
        pth.lineTo(*d)
        pth.close()
        c.setFillColor(fill)
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
        c.drawPath(pth, stroke=1, fill=1)
    elif kind == "heart":
        pth = c.beginPath()
        pth.moveTo(cx, cy - s * 0.42)
        pth.curveTo(cx - s * 0.6, cy + s * 0.05, cx - s * 0.25, cy + s * 0.55, cx, cy + s * 0.22)
        pth.curveTo(cx + s * 0.25, cy + s * 0.55, cx + s * 0.6, cy + s * 0.05, cx, cy - s * 0.42)
        c.setFillColor(fill)
        c.setStrokeColor(stroke)
        c.setLineWidth(lw)
        c.drawPath(pth, stroke=1, fill=1)
    elif kind == "round-corner-square":
        c.saveState()
        c.translate(cx, cy)
        c.rotate(rot)
        rrect(c, -s * 0.4, -s * 0.4, s * 0.8, s * 0.8, r=s * 0.2, stroke=stroke, fill=fill, lw=lw)
        c.restoreState()
    else:
        poly(c, shape_pts(kind, cx, cy, s, rot), stroke=stroke, fill=fill, lw=lw)


SHAPE_FILLS = [BLUE_L, GOLD_L, TEAL_L, RED_L, PLUM_L, GREEN_L, ORANGE_L]


@builder("k3-pr-shape-cards",
         "Cardstock. Cut on the dashed lines. Colors are mixed on purpose, so they sort by the number of sides and corners, not by color. Page 3 holds the tricky non-examples. The small gray name on each card is for you.")
def build_shape_cards(doc):
    ex1 = [("circle", 0, 1.0, "circle"), ("circle", 0, 0.55, "circle"), ("square", 0, 0.95, "square"),
           ("square", 45, 0.9, "square (turned)"), ("square", 0, 0.5, "square"), ("triangle", 0, 1.0, "triangle"),
           ("triangle", 180, 0.9, "triangle (upside down)"), ("triangle-right", 0, 0.9, "triangle"), ("triangle-tall", 15, 0.95, "triangle"),
           ("triangle-wide", 0, 1.0, "triangle"), ("rectangle", 0, 1.0, "rectangle"), ("circle", 0, 0.8, "circle")]
    ex2 = [("rectangle-thin", 0, 1.0, "rectangle"), ("rectangle", 90, 0.95, "rectangle (standing)"), ("rectangle", 30, 0.9, "rectangle (tilted)"),
           ("rectangle", 0, 0.55, "rectangle"), ("hexagon", 0, 1.0, "hexagon"), ("hexagon", 30, 0.9, "hexagon (turned)"),
           ("hexagon", 0, 0.55, "hexagon"), ("hexagon-long", 0, 1.0, "hexagon (stretched)"), ("triangle", 30, 0.75, "triangle (tilted)"),
           ("square", 20, 0.7, "square (tilted)"), ("circle", 0, 0.35, "circle"), ("hexagon-long", 90, 0.9, "hexagon (stretched)")]
    non = [("oval", 0, 1.0, "NOT a circle: it is stretched"), ("open-triangle", 0, 1.0, "NOT a triangle: it is open"),
           ("curvy-triangle", 0, 1.0, "NOT a triangle: one side curves"), ("pentagon", 0, 1.0, "NOT a hexagon: 5 sides"),
           ("heptagon", 0, 1.0, "NOT a hexagon: 7 sides"), ("parallelogram", 0, 1.0, "NOT a rectangle: slanted corners"),
           ("rectangle", 0, 1.0, "NOT a square: sides not equal"), ("round-corner-square", 0, 0.95, "NOT a square: round corners"),
           ("heart", 0, 1.0, "NOT a circle: it has a point"), ("oval", 90, 0.9, "NOT a circle"),
           ("rhombus", 0, 1.0, "NOT a square: slanted corners"), ("trapezoid", 0, 1.0, "NOT a rectangle")]
    pages = [("2D shape cards", "Name each shape. Count its sides and corners together. Turn the card around: it is still the same shape.", ex1),
             ("2D shape cards (more sizes and turns)", "Big, small, tilted or stretched, it keeps its name if it has the same number of straight sides and corners.", ex2),
             ("Shape non-examples", "Tricky cards: they look close, but are not the shape. Ask: Is it closed? Are the sides straight? How many sides?", non)]
    for pi, (title, note, items) in enumerate(pages):
        def draw(c, cb, it, pi=pi):
            kind, rot, sc, name = it
            k = items.index(it)
            inner = card_face(c, cb, LINE if pi < 2 else RED, lw=2)
            s = min(inner.w, inner.h - 14) * 0.85 * sc
            draw_shape(c, kind, inner.cx, inner.cy + 7, s, rot, fill=SHAPE_FILLS[(k + pi) % len(SHAPE_FILLS)])
            ctext(c, name, inner.cx, inner.y0 + 1, "Txt", fit(name, "Txt", 8.5, inner.w), HINT)
        card_sheet(doc, items, 3, 4, draw, title, note)


def draw_solid(c, kind, cx, cy, s, col=BLUE, light=BLUE_L):
    c.saveState()
    c.setLineJoin(1)
    lw = 2.5
    if kind == "sphere":
        r = s * 0.45
        p = c.beginPath()
        p.circle(cx, cy, r)
        c.clipPath(p, stroke=0, fill=0)
        c.radialGradient(cx - r * 0.35, cy + r * 0.35, r * 1.5, [white, light, col], [0, 0.35, 1], extend=True)
        c.restoreState()
        c.saveState()
        circle(c, cx, cy, r, stroke=INK, lw=lw)
    elif kind in ("cube", "box"):
        w = s * (0.55 if kind == "cube" else 0.75)
        h = s * (0.55 if kind == "cube" else 0.42)
        d = s * 0.28
        x0, y0 = cx - (w + d * 0.7) / 2, cy - (h + d * 0.6) / 2
        front = [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
        top = [(x0, y0 + h), (x0 + w, y0 + h), (x0 + w + d * 0.7, y0 + h + d * 0.6), (x0 + d * 0.7, y0 + h + d * 0.6)]
        side = [(x0 + w, y0), (x0 + w + d * 0.7, y0 + d * 0.6), (x0 + w + d * 0.7, y0 + h + d * 0.6), (x0 + w, y0 + h)]
        poly(c, front, stroke=INK, fill=light, lw=lw)
        poly(c, top, stroke=INK, fill=white, lw=lw)
        poly(c, side, stroke=INK, fill=col, lw=lw)
    elif kind == "cylinder":
        w, h, e = s * 0.5, s * 0.6, s * 0.1
        x0, y0 = cx - w / 2, cy - h / 2
        c.setFillColor(light)
        c.rect(x0, y0, w, h, stroke=0, fill=1)
        c.ellipse(x0, y0 - e, x0 + w, y0 + e, stroke=0, fill=1)
        c.setStrokeColor(INK)
        c.setLineWidth(lw)
        c.line(x0, y0, x0, y0 + h)
        c.line(x0 + w, y0, x0 + w, y0 + h)
        p = c.beginPath()
        p.arc(x0, y0 - e, x0 + w, y0 + e, 180, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.setFillColor(white)
        c.ellipse(x0, y0 + h - e, x0 + w, y0 + h + e, stroke=1, fill=1)
    elif kind == "cone":
        w, h, e = s * 0.56, s * 0.7, s * 0.1
        x0, y0 = cx - w / 2, cy - h / 2
        poly(c, [(x0, y0), (cx, y0 + h), (x0 + w, y0)], stroke=None, fill=light)
        c.setFillColor(light)
        c.ellipse(x0, y0 - e, x0 + w, y0 + e, stroke=0, fill=1)
        c.setStrokeColor(INK)
        c.setLineWidth(lw)
        c.line(x0, y0, cx, y0 + h)
        c.line(x0 + w, y0, cx, y0 + h)
        p = c.beginPath()
        p.arc(x0, y0 - e, x0 + w, y0 + e, 180, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.setDash(3, 3)
        c.setLineWidth(1.2)
        p = c.beginPath()
        p.arc(x0, y0 - e, x0 + w, y0 + e, 0, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.setDash()
    c.restoreState()


def tab_poly(c, p1, p2, depth=0.32 * IN, inset=None):
    """Glue tab on the outside of edge p1->p2, for edges walked counter-clockwise (outside = right side)."""
    dx, dy = p2[0] - p1[0], p2[1] - p1[1]
    L = math.hypot(dx, dy)
    ux, uy = dx / L, dy / L
    nx, ny = uy, -ux
    k = min(depth * 0.8, L * 0.3)
    a = (p1[0] + nx * depth + ux * k, p1[1] + ny * depth + uy * k)
    b = (p2[0] + nx * depth - ux * k, p2[1] + ny * depth - uy * k)
    poly(c, [p1, a, b, p2], stroke=INK, fill=PALE, lw=1.5)
    if L > 0.6 * IN:
        mx, my = (a[0] + b[0]) / 2 - nx * depth * 0.5, (a[1] + b[1]) / 2 - ny * depth * 0.5
        c.saveState()
        c.translate(mx, my)
        ang = math.degrees(math.atan2(dy, dx))
        if 90 < ang % 360 < 270:
            ang += 180
        c.rotate(ang)
        ctext(c, "glue", 0, -3, "TxtI", 9, SOFT)
        c.restoreState()


def net_faces(c, faces, color, light):
    for f in faces:
        x, y, w, h = f
        c.setFillColor(light)
        c.setStrokeColor(color)
        c.setLineWidth(1.5)
        c.setDash(2, 3)
        c.rect(x, y, w, h, stroke=1, fill=1)
        c.setDash()


def outline_rects(c, faces):
    """Solid outer cut line around a union of axis-aligned rectangles (draw edges not shared)."""
    edges = {}
    for x, y, w, h in faces:
        for e in [((x, y), (x + w, y)), ((x + w, y), (x + w, y + h)), ((x + w, y + h), (x, y + h)), ((x, y + h), (x, y))]:
            key = tuple(sorted([tuple(round(v, 2) for v in e[0]), tuple(round(v, 2) for v in e[1])]))
            edges[key] = edges.get(key, 0) + 1
    c.setStrokeColor(INK)
    c.setLineWidth(2)
    for (p, q), n in edges.items():
        if n == 1:
            c.line(p[0], p[1], q[0], q[1])


def cross_net(c, b, wL, wW, hH, color, light, label):
    """Box net: columns [W, L, W]; rows top->bottom [W(top), H(front), W(bottom), H(back)]."""
    totw = wW * 2 + wL
    toth = wW * 2 + hH * 2
    x0 = b.cx - totw / 2
    ytop = b.cy + toth / 2
    cx0 = x0 + wW
    top = (cx0, ytop - wW, wL, wW)
    front = (cx0, ytop - wW - hH, wL, hH)
    bottom = (cx0, ytop - 2 * wW - hH, wL, wW)
    back = (cx0, ytop - 2 * wW - 2 * hH, wL, hH)
    left = (x0, ytop - wW - hH, wW, hH)
    right = (cx0 + wL, ytop - wW - hH, wW, hH)
    faces = [top, front, bottom, back, left, right]
    # tabs (outside edges, counter-clockwise direction so outside is on the left)
    lx, ly, lw_, lh = left
    rx, ry, rw, rh = right
    bx, by, bw, bh = back
    tab_poly(c, (lx + lw_, ly + lh), (lx, ly + lh))      # left side, top edge
    tab_poly(c, (lx, ly), (lx + lw_, ly))                # left side, bottom edge
    tab_poly(c, (lx, ly + lh), (lx, ly))                 # left side, outer edge
    tab_poly(c, (rx + rw, ry + rh), (rx, ry + rh))       # right side, top
    tab_poly(c, (rx, ry), (rx + rw, ry))                 # right side, bottom
    tab_poly(c, (rx + rw, ry), (rx + rw, ry + rh))       # right side, outer
    tab_poly(c, (bx, by), (bx + bw, by))                 # back, bottom edge -> glues under the top
    net_faces(c, faces, color, light)
    outline_rects(c, faces)
    ctext(c, label, front[0] + wL / 2, front[1] + hH / 2 - 6, "TxtB", 16, color)


@builder("k3-pr-shape-nets",
         "Cardstock. Cut along the solid outside lines (tabs included), fold on every dotted line, and glue or tape the gray tabs inside. A grown-up does the cutting; they can fold and press. Page 5 has 3D picture cards to cut apart.")
def build_shape_nets(doc):
    c = doc.c
    note = "Cut on the solid outline (keep the gray tabs). Fold on all dotted lines. Glue the tabs on the inside."
    b = doc.new_page("Cube net", note)
    cross_net(c, b, 1.95 * IN, 1.95 * IN, 1.95 * IN, BLUE, BLUE_L, "cube")
    b = doc.new_page("Rectangular box net", note)
    cross_net(c, b, 2.5 * IN, 1.5 * IN, 1.9 * IN, PLUM, PLUM_L, "box")
    # cylinder
    b = doc.new_page("Cylinder net", "Cut the rectangle and both circles. Roll the rectangle into a tube and glue the side tab. Fold the little tabs in and glue a circle on each end.")
    r = 0.85 * IN
    W = 2 * math.pi * r
    H = 3.0 * IN
    x0 = b.cx - W / 2
    y0 = b.y1 - 0.5 * IN - H
    tab_poly(c, (x0 + W, y0), (x0 + W, y0 + H))
    n = 10
    for k in range(n):
        tab_poly(c, (x0 + (k + 1) * W / n, y0 + H), (x0 + k * W / n, y0 + H), depth=0.25 * IN)
        tab_poly(c, (x0 + k * W / n, y0), (x0 + (k + 1) * W / n, y0), depth=0.25 * IN)
    c.setFillColor(TEAL_L)
    c.setStrokeColor(INK)
    c.setLineWidth(2)
    c.rect(x0, y0, W, H, stroke=1, fill=1)
    ctext(c, "cylinder", b.cx, y0 + H / 2 - 6, "TxtB", 16, TEAL)
    for i in (-1, 1):
        circle(c, b.cx + i * 1.3 * IN, y0 - 0.6 * IN - r, r, stroke=INK, fill=TEAL_L, lw=2)
    # cone
    b = doc.new_page("Cone net", "Cut out the fan shape. Curl it around until the two straight edges meet, glue the tab inside: a party-hat cone. The circle can be glued on as a base.")
    s = 3.7 * IN
    rb = 1.35 * IN
    ang = 360 * rb / s
    ax, ay = b.cx, b.y1 - 0.4 * IN
    a0 = 270 - ang / 2
    e1 = (ax + s * math.cos(math.radians(a0)), ay + s * math.sin(math.radians(a0)))
    tab_poly(c, (ax, ay), e1)
    p = c.beginPath()
    p.moveTo(ax, ay)
    p.arcTo(ax - s, ay - s, ax + s, ay + s, a0, ang)
    p.close()
    c.setFillColor(GOLD_L)
    c.setStrokeColor(INK)
    c.setLineWidth(2)
    c.drawPath(p, stroke=1, fill=1)
    ctext(c, "cone", ax, ay - s * 0.6, "TxtB", 16, GOLD)
    circle(c, b.cx, b.y0 + rb + 0.2 * IN, rb, stroke=INK, fill=GOLD_L, lw=2)
    # 3D picture cards
    solids = [("sphere", "ball", "sphere", BLUE, BLUE_L), ("cube", "dice", "cube", ORANGE, ORANGE_L),
              ("cylinder", "can", "cylinder", TEAL, TEAL_L), ("cone", "pr-ice-cream", "cone", GOLD, GOLD_L),
              ("box", "gift", "rectangular prism (box)", PLUM, PLUM_L)]
    items = []
    for kind, key, name, col, light in solids:
        items += [("solid", kind, name, col, light), ("pic", key, name, col, light)]

    def draw(c, cb, it):
        t, k, name, col, light = it
        inner = card_face(c, cb, col, lw=2)
        if t == "solid":
            draw_solid(c, k, inner.cx, inner.cy + 8, min(inner.w, inner.h) * 0.85, col, light)
        else:
            pic(c, k, inner.cx, inner.cy + 8, min(inner.w, inner.h) * 0.7)
        ctext(c, name, inner.cx, inner.y0 + 1, "TxtB", 11, SOFT)
    card_sheet(doc, items, 2, 5, draw, "3D shape cards",
               "Match each solid shape to a real thing with the same shape. Solid shapes can roll, stack or slide; ask them which ones do which.")


# ---------------------------------------------------------------------------- pattern blocks
PB = {"hexagon": (HexColor("#F2C230"), "yellow"), "trapezoid": (HexColor("#D64550"), "red"),
      "rhombus": (HexColor("#4F7CAC"), "blue"), "triangle": (HexColor("#6A9F58"), "green"),
      "square": (HexColor("#E07A3F"), "orange"), "thin": (HexColor("#D9C29A"), "tan")}
S3 = math.sqrt(3) / 2


def pb_poly(kind, x, y, s, rot=0):
    """Pattern block with side s, (x, y) = lower-left reference."""
    if kind == "hexagon":
        pts = [(x + s * 0.5, y), (x + s * 1.5, y), (x + 2 * s, y + S3 * s), (x + s * 1.5, y + 2 * S3 * s), (x + s * 0.5, y + 2 * S3 * s), (x, y + S3 * s)]
    elif kind == "trapezoid":
        pts = [(x, y), (x + 2 * s, y), (x + 1.5 * s, y + S3 * s), (x + 0.5 * s, y + S3 * s)]
    elif kind == "rhombus":
        pts = [(x, y), (x + s, y), (x + 1.5 * s, y + S3 * s), (x + 0.5 * s, y + S3 * s)]
    elif kind == "triangle":
        pts = [(x, y), (x + s, y), (x + 0.5 * s, y + S3 * s)]
    elif kind == "square":
        pts = [(x, y), (x + s, y), (x + s, y + s), (x, y + s)]
    elif kind == "thin":
        a = math.radians(30)
        pts = [(x, y), (x + s, y), (x + s + s * math.cos(a), y + s * math.sin(a)), (x + s * math.cos(a), y + s * math.sin(a))]
    cx = sum(p[0] for p in pts) / len(pts)
    cy = sum(p[1] for p in pts) / len(pts)
    return rot_pts(pts, cx, cy, rot)


def draw_pb(c, kind, x, y, s, rot=0):
    poly(c, pb_poly(kind, x, y, s, rot), stroke=INK, fill=PB[kind][0], lw=1.4)


@builder("k3-pr-pattern-blocks",
         "Cardstock, printed at 100% so the pieces fit the puzzles. Cut out each colored piece along its outline (a grown-up job). Pages 3 and 4 are puzzle mats: no cutting.")
def build_pattern_blocks(doc):
    c = doc.c
    s = 1.0 * IN
    g = 0.14 * IN
    b = doc.new_page("Pattern blocks: hexagons and trapezoids", "Cut on the black outline of each piece. Every side is the same length (1 inch), so the pieces fit together.")
    y = b.y1 - 2 * S3 * s
    for row in range(2):
        for i in range(3):
            draw_pb(c, "hexagon", b.x0 + 0.2 * IN + i * (2 * s + g + 0.2 * IN), y, s)
        y -= 2 * S3 * s + g
    for row in range(3):
        for i in range(3):
            draw_pb(c, "trapezoid", b.x0 + 0.2 * IN + i * (2 * s + g + 0.2 * IN), y + S3 * s - 0.05 * IN, s)
        y -= S3 * s + g
    scissors(c, b.x0 + 10, b.y1 + 2)
    b = doc.new_page("Pattern blocks: rhombuses, triangles and squares", "Cut on the black outline of each piece.")
    y = b.y1 - S3 * s
    for row in range(3):
        for i in range(5):
            draw_pb(c, "triangle", b.x0 + 0.1 * IN + i * (s + g + 0.3 * IN), y, s)
        y -= S3 * s + g
    for row in range(2):
        for i in range(4):
            draw_pb(c, "rhombus", b.x0 + 0.1 * IN + i * (1.5 * s + g + 0.2 * IN), y, s)
        y -= S3 * s + g
    y -= s - S3 * s
    for row in range(2):
        for i in range(5):
            draw_pb(c, "square", b.x0 + 0.1 * IN + i * (s + g + 0.3 * IN), y, s)
        y -= s + g
    y += s - 0.5 * s
    for row in range(2):
        for i in range(3):
            draw_pb(c, "thin", b.x0 + 0.1 * IN + i * (1.866 * s + g + 0.3 * IN), y - 0.1 * IN, s)
        y -= 0.5 * s + g + 0.05 * IN
    scissors(c, b.x0 + 10, b.y1 + 2)

    def puzzle(c, outline, inner, ox, oy, lines=True, color=GOLD_L, title=None):
        pts = [(ox + x * s, oy + y * s) for x, y in outline]
        poly(c, pts, stroke=INK, fill=color, lw=3)
        if lines:
            for (x1, y1), (x2, y2) in inner:
                dashed(c, ox + x1 * s, oy + y1 * s, ox + x2 * s, oy + y2 * s, color=SOFT, lw=1.2, dash=(3, 3))
        if title:
            xs = [p[0] for p in pts]
            ctext(c, title, (min(xs) + max(xs)) / 2, min(p[1] for p in pts) - 16, "TxtB", 11, SOFT)

    hexo = [(1, 0), (0.5, S3), (-0.5, S3), (-1, 0), (-0.5, -S3), (0.5, -S3)]
    hex_trap = [((-1, 0), (1, 0))]
    hex_rh = [((0, 0), (1, 0)), ((0, 0), (-0.5, S3)), ((0, 0), (-0.5, -S3))]
    hex_tri = [((0, 0), p) for p in hexo]
    house = [(0, 0), (2, 0), (2, 2), (1.5, 2 + S3), (1, 2 + 2 * S3), (0.5, 2 + S3), (0, 2)]
    house_in = [((1, 0), (1, 2)), ((0, 1), (2, 1)), ((0, 2), (2, 2)), ((0.5, 2 + S3), (1.5, 2 + S3))]
    rocket = [(0, 0), (1, 0), (1 + S3, 0.5), (1, 1), (1, 3), (0.5, 3 + S3), (0, 3), (0, 1), (-S3, 0.5)]
    rocket_in = [((0, 0), (0, 1)), ((1, 0), (1, 1)), ((0, 1), (1, 1)), ((0, 2), (1, 2)), ((0, 3), (1, 3))]
    star = []
    for i in range(6):
        v1 = hexo[i]
        v2 = hexo[(i + 1) % 6]
        mx, my = (v1[0] + v2[0]) / 2, (v1[1] + v2[1]) / 2
        L = math.hypot(mx, my)
        star += [v1, (mx + mx / L * S3, my + my / L * S3)]
    star_in = [(hexo[i], hexo[(i + 1) % 6]) for i in range(6)]
    fish = [(1, 0), (0.5, S3), (-0.5, S3), (-1, 0), (-1 - S3, 0.5), (-1 - S3, -0.5), (-1, 0), (-0.5, -S3), (0.5, -S3)]
    fish_in = [((-1, 0), (1, 0))]

    b = doc.new_page("Pattern block puzzles (with helper lines)",
                     "Fill each shape with the pieces shown by the dotted lines. Then try to fill the same hexagon a different way.")
    top = b.y1 - 0.2 * IN
    for i, (lines, t) in enumerate([(hex_trap, "2 red trapezoids"), (hex_rh, "3 blue rhombuses"), (hex_tri, "6 green triangles")]):
        puzzle(c, hexo, lines, b.x0 + 1.15 * IN + i * 2.55 * IN, top - S3 * s, True, title=t)
    puzzle(c, house, house_in, b.x0 + 0.5 * IN, b.y0 + 0.5 * IN, True, GREEN_L, "house")
    puzzle(c, rocket, rocket_in, b.x0 + 4.3 * IN, b.y0 + 0.6 * IN, True, BLUE_L, "rocket")
    b = doc.new_page("Pattern block puzzles (challenge)",
                     "No helper lines on the house and hexagon: they figure out which pieces fit. Many answers are right.")
    puzzle(c, star, star_in, b.x0 + 2.0 * IN, b.y1 - 2.0 * IN, True, GOLD_L, "star (1 hexagon + 6 triangles)")
    puzzle(c, fish, fish_in, b.x0 + 5.6 * IN, b.y1 - 2.0 * IN, True, TEAL_L, "fish")
    puzzle(c, house, house_in, b.x0 + 0.5 * IN, b.y0 + 0.5 * IN, False, GREEN_L, "house: your way")
    puzzle(c, hexo, [], b.x0 + 5.5 * IN, b.y0 + 2.0 * IN, False, PLUM_L, "hexagon: your way")


# ---------------------------------------------------------------------------- position, measure, sort, graph
def draw_box3d(c, x, y, w, h, front=True, inside=None):
    """A box. `inside` opens the top: it is called to draw what stands in the box, before the near sides hide its feet."""
    d = w * 0.25
    if front:
        poly(c, [(x, y + h), (x + w, y + h), (x + w + d, y + h + d * 0.6), (x + d, y + h + d * 0.6)], stroke=INK,
             fill=HexColor("#6B4A2E" if inside else "#C89A6A"), lw=2)
        if inside:
            inside()
        poly(c, [(x + w, y), (x + w + d, y + d * 0.6), (x + w + d, y + h + d * 0.6), (x + w, y + h)], stroke=INK, fill=HexColor("#B5875A"), lw=2)
        rrect(c, x, y, w, h, r=2, stroke=INK, fill=HexColor("#DDB07F"), lw=2)


def draw_table(c, x, y, w, h):
    rrect(c, x, y + h - 10, w, 12, r=4, stroke=INK, fill=HexColor("#C89A6A"), lw=2)
    for lx in (x + 10, x + w - 22):
        rrect(c, lx, y, 12, h - 10, r=3, stroke=INK, fill=HexColor("#B5875A"), lw=2)


def motion_lines(c, x, y, n=3, ang=200, L=18):
    c.setStrokeColor(SOFT)
    c.setLineWidth(2)
    c.setLineCap(1)
    for i in range(n):
        a = math.radians(ang)
        ox = x + i * 7 * math.sin(a)
        oy = y + i * 7
        c.line(ox, oy, ox + L * math.cos(a), oy + L * math.sin(a))
    c.setLineCap(0)


@builder("k3-pr-position-cards",
         "Cardstock. Cut on the dashed lines (10 cards). They say where the cat is, then act it out with a toy and a box or cup.")
def build_position_cards(doc):
    words = ["above", "below", "beside", "next to", "in front of", "behind", "in", "on", "off", "out"]

    def draw(c, cb, w):
        inner = card_face(c, cb, TEAL, lw=2)
        g = inner.y0 + 0.75 * IN  # ground line
        c.setStrokeColor(LINE)
        c.setLineWidth(1.5)
        c.line(inner.x0 + 10, g, inner.x1 - 10, g)
        bw, bh = 1.1 * IN, 0.8 * IN
        bx = inner.cx - bw / 2 - 0.1 * IN
        cs = 0.8 * IN
        if w == "above":
            draw_box3d(c, bx, g, bw, bh)
            pic(c, "bird", bx + bw / 2 + 0.1 * IN, inner.y1 - 0.4 * IN, cs * 0.8)
        elif w == "below":
            draw_table(c, inner.cx - 0.9 * IN, g, 1.8 * IN, 1.3 * IN)
            pic(c, "cat", inner.cx, g + cs * 0.45, cs * 0.85)
        elif w == "beside":
            draw_box3d(c, bx - 0.3 * IN, g, bw, bh)
            pic(c, "cat", bx + bw + 0.35 * IN, g + cs / 2, cs)
        elif w == "next to":
            pic(c, "dog", inner.cx - 0.55 * IN, g + cs / 2, cs)
            pic(c, "cat", inner.cx + 0.45 * IN, g + cs / 2, cs)
        elif w == "in front of":
            draw_box3d(c, bx, g + 0.12 * IN, bw, bh * 1.2)
            pic(c, "cat", bx + bw / 2, g + cs * 0.42, cs)
        elif w == "behind":
            pic(c, "cat", bx + bw / 2 + 0.1 * IN, g + bh + cs * 0.22, cs)
            draw_box3d(c, bx, g, bw, bh)
        elif w == "in":
            draw_box3d(c, bx, g, bw, bh, inside=lambda: pic(c, "cat", bx + bw / 2 + 0.08 * IN, g + bh + 0.16 * IN, cs * 0.9))
        elif w == "on":
            draw_box3d(c, bx, g, bw, bh)
            pic(c, "cat", bx + bw / 2 + 0.1 * IN, g + bh + 0.16 * IN + cs / 2, cs)
        elif w == "off":
            draw_box3d(c, bx - 0.35 * IN, g, bw, bh)
            pic(c, "cat", bx + bw + 0.45 * IN, g + bh * 0.9, cs * 0.9)
            motion_lines(c, bx + bw + 0.05 * IN, g + bh + 0.25 * IN, ang=150)
        elif w == "out":
            draw_box3d(c, bx - 0.3 * IN, g, bw, bh, inside=lambda: None)
            pic(c, "cat", bx + bw * 0.75, g + bh + 0.55 * IN, cs * 0.85)
            c.setStrokeColor(SOFT)
            c.setLineWidth(2)
            c.setDash(3, 3)
            p = c.beginPath()
            p.moveTo(bx + bw * 0.2, g + bh + 0.2 * IN)
            p.curveTo(bx + bw * 0.25, g + bh + 0.6 * IN, bx + bw * 0.45, g + bh + 0.75 * IN, bx + bw * 0.55, g + bh + 0.7 * IN)
            c.drawPath(p, stroke=1, fill=0)
            c.setDash()
        kid_word(c, w, inner.cx, inner.y0 + 0.32 * IN, 30, "KidB", maxw=inner.w - 10)
    card_sheet(doc, words, 2, 3, draw, "Position word cards",
               "Ask: Where is the cat? They answer with the position word: The cat is ON the box.")


def draw_pencil(c, x, y, L, h=0.32 * IN, col=GOLD):
    rrect(c, x, y, h * 0.6, h, r=3, stroke=INK, fill=HexColor("#E89AA5"), lw=1.5)
    c.setFillColor(HexColor("#BFC5CC"))
    c.rect(x + h * 0.6, y, h * 0.35, h, stroke=1, fill=1)
    c.setFillColor(col)
    c.rect(x + h * 0.95, y, L - h * 1.9, h, stroke=1, fill=1)
    poly(c, [(x + L - h * 0.95, y), (x + L, y + h / 2), (x + L - h * 0.95, y + h)], stroke=INK, fill=HexColor("#F2D7B5"), lw=1.5)
    poly(c, [(x + L - h * 0.3, y + h * 0.34), (x + L, y + h / 2), (x + L - h * 0.3, y + h * 0.66)], stroke=None, fill=INK)


def draw_balance(c, cx, base_y, w, heavy_left, left_key, right_key, size_l, size_r):
    tilt = 10 if heavy_left else -10
    poly(c, [(cx - 0.35 * IN, base_y), (cx + 0.35 * IN, base_y), (cx, base_y + 0.55 * IN)], stroke=INK, fill=LINE, lw=2)
    a = math.radians(tilt)
    py = base_y + 0.55 * IN
    lx, ly = cx - w / 2 * math.cos(a), py + w / 2 * math.sin(-a) * -1 * -1
    # beam from (cx - w/2, py - w/2*sin) to (cx + w/2, py + w/2*sin): heavy side lower
    dy = w / 2 * math.sin(a)
    left = (cx - w / 2 * math.cos(a), py - dy)
    right = (cx + w / 2 * math.cos(a), py + dy)
    c.setStrokeColor(INK)
    c.setLineWidth(4)
    c.setLineCap(1)
    c.line(*left, *right)
    c.setLineCap(0)
    for (x, y), k, sz in [(left, left_key, size_l), (right, right_key, size_r)]:
        c.setLineWidth(2)
        c.line(x - 0.35 * IN, y + 2, x + 0.35 * IN, y + 2)
        pic(c, k, x, y + 4 + sz / 2, sz)
    del lx, ly


@builder("k3-pr-measure-cards",
         "Cardstock. Page 1: cut out the strips; line up the left ends (on the start line of a table edge) to compare lengths. Page 2: cut apart the 8 compare cards.")
def build_measure_cards(doc):
    c = doc.c
    b = doc.new_page("Measuring strips", "Cut out the strips. To compare two things, line up their ends first. Then ask: Which is longer? Which is shorter? Use a strip to measure a spoon, a shoe, a book.")
    lengths = [7, 2, 5, 3, 6, 4, 6.5, 2.5, 4.5, 1.5]
    cols = [BLUE, GOLD, TEAL, RED, PLUM, GREEN, ORANGE, BLUE, TEAL, GOLD]
    sh = 0.62 * IN
    for i, L in enumerate(lengths):
        y = b.y1 - (i + 1) * (sh + 0.18 * IN)
        if y < b.y0:
            break
        x = b.x0 + 0.1 * IN
        cut_rect(c, x, y, L * IN, sh, mark=(i == 0))
        rrect(c, x + 3, y + 3, L * IN - 6, sh - 6, r=6, stroke=None, fill=cols[i], lw=0)
        circle(c, x + 0.25 * IN, y + sh / 2, 6, stroke=None, fill=white)
    cards = [("Which is longer?", "pencils", None), ("Which is shorter?", "pencils2", None),
             ("Which is taller?", ("giraffe", 1.2), ("mouse", 0.45)), ("Which is taller?", ("tree", 1.2), ("flower", 0.5)),
             ("Which is heavier?", "bal1", None), ("Which is lighter?", "bal2", None),
             ("Which holds more?", ("bucket", 1.15), ("cup-tea", 0.6)), ("Which holds less?", ("bath", 1.2), ("spoon", 0.65))]

    def draw(c, cb, it):
        q, a, bb = it
        inner = card_face(c, cb, ORANGE, lw=2)
        ctext(c, kid(q), inner.cx, inner.y1 - 24, "KidB", fit(kid(q), "KidB", 20, inner.w - 8, 18), INK)
        g = inner.y0 + 0.25 * IN
        if a in ("pencils", "pencils2"):
            draw_pencil(c, inner.x0 + 0.3 * IN, inner.cy + 0.1 * IN, inner.w - 0.6 * IN, col=BLUE if a == "pencils" else GOLD)
            draw_pencil(c, inner.x0 + 0.3 * IN, inner.cy - 0.5 * IN, inner.w * 0.4, col=TEAL if a == "pencils" else RED)
        elif a == "bal1":
            draw_balance(c, inner.cx, g - 0.12 * IN, inner.w * 0.7, True, "elephant", "pr-feather", 0.7 * IN, 0.4 * IN)
        elif a == "bal2":
            draw_balance(c, inner.cx, g - 0.12 * IN, inner.w * 0.7, False, "balloon", "watermelon", 0.44 * IN, 0.7 * IN)
        else:
            (k1, s1), (k2, s2) = a, bb
            pic(c, k1, inner.cx - inner.w * 0.22, g + s1 * IN / 2, s1 * IN)
            pic(c, k2, inner.cx + inner.w * 0.22, g + s2 * IN / 2, s2 * IN)
            c.setStrokeColor(LINE)
            c.setLineWidth(1.5)
            c.line(inner.x0 + 12, g, inner.x1 - 12, g)
    card_sheet(doc, cards, 2, 4, draw, "Compare cards",
               "They point to the answer and say a full sentence: The giraffe is taller than the mouse.")


SORT_CARDS = [("apple", "red"), ("strawberry", "red"), ("tomato", "red"), ("cherry", "red"), ("car", "red"),
              ("banana", "yellow"), ("lemon", "yellow"), ("star", "yellow"), ("chick", "yellow"), ("sun", "yellow"),
              ("frog", "green"), ("tree", "green"), ("cactus", "green"), ("turtle", "green"), ("apple-green", "green"),
              ("whale", "blue"), ("pr-car-blue", "blue"), ("pants", "blue"), ("water", "blue"), ("dolphin", "blue")]


@builder("k3-pr-sorting-mats",
         "Cardstock. Pages 1 and 2 are mats (no cutting): write or draw the sorting rule on each label. Pages 3 and 4: cut the cards apart. Sort the same cards more than one way (color, kind, shape, size).")
def build_sorting_mats(doc):
    c = doc.c
    for n, title in [(2, "Sorting mat: two groups"), (3, "Sorting mat: three groups")]:
        b = doc.new_page(title, "Decide the rule together (red / not red, animals / food / things that go). Write or draw it on each label, then sort.")
        gap = 0.25 * IN
        w = (b.w - (n - 1) * gap) / n
        for i in range(n):
            x = b.x0 + i * (w + gap)
            rrect(c, x, b.y0, w, b.h - 0.1 * IN, r=18, stroke=CARD_COLORS[i], fill=[BLUE_L, TEAL_L, PLUM_L][i], lw=4)
            rrect(c, x + 0.2 * IN, b.y1 - 1.2 * IN, w - 0.4 * IN, 0.9 * IN, r=10, stroke=CARD_COLORS[i], fill=white, lw=2)
            ctext(c, "label", x + w / 2, b.y1 - 0.8 * IN, "TxtI", 9, HINT)
    card_sheet(doc, SORT_CARDS, 4, 5, lambda c, cb, it: picture_card(c, cb, it[0], LINE, label_text=it[0].replace("pr-car-blue", "car").replace("apple-green", "apple").replace("-", " ")),
               "Sorting cards: pictures", "Sort by color, then mix them up and sort by kind (animals, food, things that go, other).")
    items = [(k, col, sz) for sz in ("big", "small") for col in ("red", "blue", "yellow") for k in ("circle", "square", "triangle")]
    fills = {"red": COUNTER_RED, "blue": BLUE, "yellow": COUNTER_YEL}

    def draw(c, cb, it):
        k, col, sz = it
        inner = card_face(c, cb, LINE, lw=2)
        s = min(inner.w, inner.h) * (0.85 if sz == "big" else 0.42)
        draw_shape(c, k, inner.cx, inner.cy, s, fill=fills[col], lw=2.5)
    card_sheet(doc, items, 3, 6, draw, "Sorting cards: shapes",
               "Sort by shape, then by color, then by size. Ask: What is your rule? Can you sort them a different way?")


@builder("k3-pr-graph-mat",
         "No cutting. Use as a mat with picture cards or blocks, or color one square for each thing. Write how many in the box under each column.")
def build_graph_mat(doc):
    c = doc.c
    for ncol in (3, 4):
        b = doc.new_page(f"Picture graph ({ncol} columns)", "Put one picture or block in each square, starting at the bottom. Then count each column and write how many. Which has the most? The fewest?")
        ltext(c, kid("Our graph: ______________________"), b.x0, b.y1 - 22, "KidB", 18, INK)
        rows = 10
        cell = min(1.75 * IN, (b.w - 1.0 * IN) / ncol)
        rh = (b.h - 0.5 * IN - 1.25 * IN - 1.0 * IN) / rows
        x0 = b.cx - ncol * cell / 2 + 0.3 * IN
        ytop = b.y1 - 0.5 * IN
        for i in range(ncol):
            for j in range(rows):
                c.setFillColor(white if j % 2 else PALE)
                c.setStrokeColor(INK)
                c.setLineWidth(1.5)
                c.rect(x0 + i * cell + 6, ytop - (j + 1) * rh, cell - 12, rh, stroke=1, fill=1)
            py = ytop - rows * rh - 0.15 * IN - 1.1 * IN
            rrect(c, x0 + i * cell + 6, py, cell - 12, 1.1 * IN, r=10, stroke=CARD_COLORS[i], fill=[BLUE_L, TEAL_L, PLUM_L, ORANGE_L][i], lw=2.5)
            ctext(c, "picture or name", x0 + i * cell + cell / 2, py + 7, "TxtI", 9, SOFT)
            rrect(c, x0 + i * cell + cell / 2 - 0.4 * IN, py - 0.95 * IN, 0.8 * IN, 0.8 * IN, r=8, stroke=INK, fill=white, lw=2.5)
        ltext(c, "how many?", x0 - 0.05 * IN - sw("how many?", "TxtI", 10), py - 0.6 * IN, "TxtI", 10, SOFT)
        for j in range(rows):
            # row numbers they count up: child-sized (18 pt)
            c.setFont("KidB", 18)
            c.setFillColor(SOFT)
            c.drawRightString(x0 - 2, ytop - (rows - j) * rh + rh / 2 - 6.5, str(j + 1))


# ---------------------------------------------------------------------------- story mats
def sky_ground(c, b, horizon, sky=SKY, ground=GRASS):
    c.setFillColor(sky)
    c.rect(b.x0, horizon, b.w, b.y1 - horizon, stroke=0, fill=1)
    c.setFillColor(ground)
    c.rect(b.x0, b.y0, b.w, horizon - b.y0, stroke=0, fill=1)


def cloud(c, x, y, s):
    c.setFillColor(white)
    for dx, dy, r in [(0, 0, 0.5), (0.45, 0.15, 0.6), (0.95, 0, 0.45), (0.45, -0.15, 0.5)]:
        c.circle(x + dx * s, y + dy * s, r * s, stroke=0, fill=1)


@builder("k3-pr-story-mats",
         "Cardstock. No cutting for the five scene mats (landscape). Page 6: cut apart the little picture counters, or use beans and cereal. Act out each story problem on a mat.")
def build_story_mats(doc):
    c = doc.c
    note = "Tell a story and act it out with counters: 3 frogs sit on the lily pads. 2 more hop on. How many frogs now?"
    # pond
    b = doc.new_page("Story mat: pond", note, land=True)
    hz = b.y0 + b.h * 0.62
    sky_ground(c, b, hz)
    cloud(c, b.x0 + 1.2 * IN, b.y1 - 0.6 * IN, 0.45 * IN)
    cloud(c, b.x1 - 2.2 * IN, b.y1 - 0.8 * IN, 0.35 * IN)
    c.setFillColor(HexColor("#9CC8E8"))
    c.setStrokeColor(BLUE)
    c.setLineWidth(3)
    c.ellipse(b.x0 + 0.5 * IN, b.y0 + 0.3 * IN, b.x1 - 2.3 * IN, hz + 0.3 * IN, stroke=1, fill=1)
    for i, (px, py) in enumerate([(1.6, 1.2), (3.2, 0.8), (4.6, 1.6), (6.0, 1.0), (3.0, 2.6), (5.4, 2.8)]):
        x, y = b.x0 + px * IN + 0.3 * IN, b.y0 + py * IN + 0.4 * IN
        c.setFillColor(HexColor("#7DB86A"))
        c.setStrokeColor(HexColor("#4E8A3E"))
        c.setLineWidth(1.5)
        p = c.beginPath()
        p.moveTo(x, y)
        p.arcTo(x - 0.45 * IN, y - 0.28 * IN, x + 0.45 * IN, y + 0.28 * IN, 20, 320)
        p.close()
        c.drawPath(p, stroke=1, fill=1)
    for rx in (b.x1 - 1.6 * IN, b.x1 - 1.3 * IN, b.x1 - 1.0 * IN):
        c.setStrokeColor(HexColor("#4E8A3E"))
        c.setLineWidth(4)
        c.line(rx, b.y0 + 0.4 * IN, rx + 0.1 * IN, b.y0 + 2.2 * IN)
        c.setFillColor(BROWN)
        c.ellipse(rx + 0.03 * IN, b.y0 + 1.7 * IN, rx + 0.17 * IN, b.y0 + 2.2 * IN, stroke=0, fill=1)
    # farm
    b = doc.new_page("Story mat: farm", "Animals go in and out of the pen: 6 pigs are in the pen. 2 go into the barn. How many are still in the pen?", land=True)
    hz = b.y0 + b.h * 0.62
    sky_ground(c, b, hz)
    circle(c, b.x1 - 0.8 * IN, b.y1 - 0.7 * IN, 0.4 * IN, stroke=None, fill=GOLD)
    bx, by, bw, bh = b.x0 + 0.4 * IN, hz - 1.2 * IN, 2.4 * IN, 2.2 * IN
    poly(c, [(bx - 0.15 * IN, by + bh), (bx + bw / 2, by + bh + 1.1 * IN), (bx + bw + 0.15 * IN, by + bh)], stroke=INK, fill=HexColor("#9E3B3B"), lw=2.5)
    rrect(c, bx, by, bw, bh, r=4, stroke=INK, fill=HexColor("#C25B4E"), lw=2.5)
    rrect(c, bx + bw * 0.28, by, bw * 0.44, bh * 0.6, r=3, stroke=white, fill=HexColor("#9E3B3B"), lw=3)
    c.setStrokeColor(white)
    c.line(bx + bw * 0.28, by, bx + bw * 0.72, by + bh * 0.6)
    c.line(bx + bw * 0.72, by, bx + bw * 0.28, by + bh * 0.6)
    px0, py0, px1, py1 = b.x0 + 3.6 * IN, b.y0 + 0.4 * IN, b.x1 - 0.4 * IN, hz - 0.2 * IN
    c.setStrokeColor(BROWN)
    c.setLineWidth(5)
    for yy in (py0 + 0.25 * IN, py0 + 0.6 * IN):
        c.line(px0, yy, px1, yy)
        c.line(px0, yy + (py1 - py0) - 0.85 * IN, px1, yy + (py1 - py0) - 0.85 * IN)
    for yy in (py0, py1):
        pass
    for xx in [px0 + i * (px1 - px0) / 8 for i in range(9)]:
        rrect(c, xx - 5, py0, 10, 0.85 * IN, r=2, stroke=None, fill=BROWN)
        rrect(c, xx - 5, py1 - 0.85 * IN, 10, 0.85 * IN, r=2, stroke=None, fill=BROWN)
    for yy in (py0, py1 - 0.85 * IN):
        pass
    c.setLineWidth(5)
    c.line(px0, py0, px0, py1)
    c.line(px1, py0, px1, py1)
    ctext(c, "pen", (px0 + px1) / 2, py0 + 1.0 * IN, "TxtI", 12, SOFT)
    # tree
    b = doc.new_page("Story mat: apple tree", "Apples on the tree and apples on the ground: 7 apples are on the tree. 3 fall down. How many are left on the tree?", land=True)
    hz = b.y0 + 1.5 * IN
    sky_ground(c, b, hz)
    tx = b.cx
    f = (b.y1 - hz) / (5.4 * IN)
    rrect(c, tx - 0.45 * IN, hz - 0.3 * IN, 0.9 * IN, 2.4 * IN * f, r=8, stroke=INK, fill=BROWN, lw=2.5)
    blobs = [(0, 3.6, 1.6), (-1.9, 3.0, 1.3), (1.9, 3.0, 1.3), (-1.0, 2.2, 1.3), (1.0, 2.2, 1.3), (-2.9, 2.1, 0.9), (2.9, 2.1, 0.9)]
    c.setFillColor(HexColor("#8CC47A"))
    c.setStrokeColor(HexColor("#4E8A3E"))
    c.setLineWidth(3)
    for dx, dy, r in blobs:
        c.circle(tx + dx * IN * f, hz + dy * IN * f, r * IN * f, stroke=1, fill=1)
    for dx, dy, r in blobs:
        c.circle(tx + dx * IN * f, hz + dy * IN * f, r * IN * f - 2.5, stroke=0, fill=1)
    # parking lot
    b = doc.new_page("Story mat: parking lot", "Ten parking spaces: 2 rows of 5, just like a ten frame. 4 cars are parked. 3 more come. How many cars? How many empty spaces?", land=True)
    c.setFillColor(HexColor("#6B7280"))
    rrect(c, b.x0, b.y0, b.w, b.h - 0.1 * IN, r=16, stroke=None, fill=HexColor("#7A818B"))
    sw_ = (b.w - 1.4 * IN) / 5
    sh_ = (b.h - 1.6 * IN) / 2
    x0 = b.x0 + 0.7 * IN
    c.setStrokeColor(white)
    c.setLineWidth(5)
    for row in range(2):
        y0 = b.y0 + 0.3 * IN + row * (sh_ + 0.9 * IN)
        for i in range(6):
            c.line(x0 + i * sw_, y0, x0 + i * sw_, y0 + sh_)
        if row == 0:
            c.line(x0, y0, x0 + 5 * sw_, y0)
        else:
            c.line(x0, y0 + sh_, x0 + 5 * sw_, y0 + sh_)
    c.setDash(14, 10)
    c.setStrokeColor(GOLD)
    c.line(b.x0 + 0.3 * IN, b.cy, b.x1 - 0.3 * IN, b.cy)
    c.setDash()
    # bus
    b = doc.new_page("Story mat: bus", "10 seats by 10 windows. 5 children ride the bus. At the stop, 2 get off. How many are still on the bus?", land=True)
    hz = b.y0 + 1.0 * IN
    sky_ground(c, b, hz, ground=HexColor("#C9CDD3"))
    bx0, bx1 = b.x0 + 0.3 * IN, b.x1 - 0.3 * IN
    by0, by1 = hz + 0.35 * IN, b.y1 - 0.6 * IN
    rrect(c, bx0, by0, bx1 - bx0, by1 - by0, r=30, stroke=INK, fill=COUNTER_YEL, lw=3.5)
    c.setFillColor(INK)
    c.rect(bx0 + 4, by0 + 0.9 * IN, bx1 - bx0 - 8, 0.12 * IN, stroke=0, fill=1)
    ww = (bx1 - bx0 - 1.6 * IN) / 10
    for i in range(10):
        wx = bx0 + 1.3 * IN + i * ww
        rrect(c, wx + 4, by1 - 0.4 * IN - 2.4 * IN, ww - 8, 2.4 * IN, r=8, stroke=INK, fill=HexColor("#D8ECF8"), lw=2)
    rrect(c, bx0 + 0.25 * IN, by0 + 0.2 * IN, 0.85 * IN, by1 - by0 - 0.6 * IN, r=8, stroke=INK, fill=HexColor("#D8ECF8"), lw=2)
    for wxx in (bx0 + 1.6 * IN, bx1 - 1.8 * IN):
        circle(c, wxx, by0, 0.5 * IN, stroke=INK, fill=HexColor("#3B4048"), lw=2)
        circle(c, wxx, by0, 0.2 * IN, stroke=None, fill=LINE)
    # counters page
    b = doc.new_page("Story mat counters", "Cut apart. Use the frogs on the pond, pigs and cows on the farm, apples on the tree, cars in the parking lot and children on the bus.")
    keys = ["frog", "duck", "pig", "cow", "apple", "car", "kid", "bird"]
    cell = 0.9 * IN
    cols = 8
    rows = int(b.h // cell)
    x0 = b.cx - cols * cell / 2
    cut_grid(c, x0, b.y1 - rows * cell, cols, rows, cell, cell)
    for k, cb in enumerate(grid_cells(x0, b.y1, cols, rows, cell, cell)):
        r_, col = divmod(k, cols)
        pic(c, keys[r_ % len(keys)], cb.cx, cb.cy, cell * 0.72)


# ---------------------------------------------------------------------------- reading and writing
def starter_line(c, x0, x1, base, u, starter=None, color=HexColor("#9AA3AE")):
    """Primary lines with an optional gray sentence starter to trace/read."""
    primary_lines(c, x0, x1, base, u)
    if starter:
        size = u / 0.547  # x-height on the midline
        ltext(c, kid(starter), x0 + 0.15 * IN, base + 1, "Kid", size, color)


SB_WORDS = ["I", "see", "a", "the", "can", "like", "my", "we", "go", "is", "to", "and", "look", "at",
            "cat", "dog", "pig", "sun", "hat", "bed", "big", "red", "hot", "run", "hop", "sit", "mom", "dad"]
SB_CAPS = ["The", "A", "We", "My", "Can", "Look", "See", "Go", "Like", "Is", "Here", "Come", "You", "She", "Mom", "Dad"]


@builder("k3-pr-sentence-builder",
         "Cardstock. Cut the word cards (page 1) and the capital and punctuation cards (page 2) on the dashed lines. Page 3 is the sentence strip mat: no cutting.")
def build_sentence_builder(doc):
    def wc(c, cb, w, col):
        inner = card_face(c, cb, col, lw=2)
        kid_word(c, w, inner.cx, inner.cy, 30, "KidB", maxw=inner.w - 8)
    card_sheet(doc, SB_WORDS, 4, 7, lambda c, cb, w: wc(c, cb, w, BLUE if w in SIGHT_WORDS else TEAL),
               "Sentence builder: word cards", "Blue cards are sight words; green cards are sound-it-out words. Build a sentence, read it, then change one word.")
    items = [("cap", w) for w in SB_CAPS] + [("p", p) for p in ".?!" * 4]

    def draw2(c, cb, it):
        kind, t = it
        if kind == "cap":
            inner = card_face(c, cb, GREEN, lw=2)
            kid_word(c, t, inner.cx, inner.cy, 30, "KidB", maxw=inner.w - 8)
            circle(c, inner.x0 + 5, inner.y1 - 5, 5, stroke=None, fill=GREEN)
        else:
            col = {".": RED, "?": PLUM, "!": ORANGE}[t]
            inner = card_face(c, cb, col, lw=2)
            mid_text(c, t, inner.cx, inner.cy, "KidB", 54, col)
    card_sheet(doc, items, 4, 7, draw2, "Capital and punctuation cards",
               "A sentence starts with a capital letter (green dot = go) and ends with a stop: a period, a question mark or an exclamation mark.")
    c = doc.c
    b = doc.new_page("Sentence strip mat", "Lay word cards on the strip from the green dot to the red dot. Leave a finger space between words. Read it back, pointing to each word.")
    for i in range(3):
        y = b.y1 - (i + 1) * 1.75 * IN
        rrect(c, b.x0, y, b.w, 1.35 * IN, r=16, stroke=INK, fill=white, lw=3)
        circle(c, b.x0 + 0.35 * IN, y + 0.675 * IN, 0.17 * IN, stroke=None, fill=GREEN)
        circle(c, b.x1 - 0.35 * IN, y + 0.675 * IN, 0.17 * IN, stroke=None, fill=RED)
        c.setStrokeColor(LINE)
        c.setLineWidth(1.5)
        c.line(b.x0 + 0.65 * IN, y + 0.3 * IN, b.x1 - 0.65 * IN, y + 0.3 * IN)
    ry = b.y1 - 3 * 1.75 * IN - 0.35 * IN
    rrect(c, b.x0, b.y0 + 0.1 * IN, b.w, ry - b.y0 - 0.1 * IN, r=16, stroke=None, fill=GOLD_L)
    ltext(c, "A sentence checklist", b.x0 + 0.25 * IN, ry - 0.45 * IN, "TxtB", 16, INK)
    checks = [("Aa", "starts with a capital letter"), ("_ _", "has finger spaces between words"), (". ? !", "ends with a period, question mark or exclamation mark"), ("✓", "makes sense when you read it")]
    for k, (sym, t) in enumerate(checks):
        yy = ry - 0.95 * IN - k * 0.55 * IN
        rrect(c, b.x0 + 0.25 * IN, yy - 0.12 * IN, 0.75 * IN, 0.42 * IN, r=8, stroke=None, fill=white)
        ctext(c, kid(sym), b.x0 + 0.625 * IN, yy - 0.03 * IN, "KidB", 20, INK)
        ltext(c, t, b.x0 + 1.2 * IN, yy, "Txt", 14, INK)


@builder("k3-pr-story-map",
         "Plain paper. Page 1 is the story map to draw or write on (copy it for each book). Page 2: the five-finger retell hand and five cue cards to cut apart.")
def build_story_map(doc):
    c = doc.c
    b = doc.new_page("Story map", "After reading, they draw (and label) each part. Ask: Who was in the story? Where did it happen? What happened first, next, last?")
    ltext(c, kid("Title: ______________________________"), b.x0, b.y1 - 20, "KidB", 17, INK)
    y1 = b.y1 - 0.5 * IN
    hgt = 2.6 * IN
    half = (b.w - 0.25 * IN) / 2
    for i, (t, key, col, light) in enumerate([("Characters", "family", BLUE, BLUE_L), ("Setting", "house", TEAL, TEAL_L)]):
        x = b.x0 + i * (half + 0.25 * IN)
        rrect(c, x, y1 - hgt, half, hgt, r=14, stroke=col, fill=None, lw=3)
        rrect(c, x, y1 - 0.5 * IN, half, 0.5 * IN, r=14, stroke=None, fill=light)
        pic(c, key, x + 0.3 * IN, y1 - 0.25 * IN, 0.36 * IN)
        ltext(c, t, x + 0.6 * IN, y1 - 0.33 * IN, "TxtB", 15, col)
        ctext(c, "who?" if i == 0 else "where? when?", x + half - 0.6 * IN, y1 - 0.33 * IN, "TxtI", 10, SOFT)
    y2 = y1 - hgt - 0.3 * IN
    bh = (y2 - b.y0 - 0.1 * IN) / 3 - 0.2 * IN
    for k, (t, col, light) in enumerate([("Beginning", GREEN, GREEN_L), ("Middle", GOLD, GOLD_L), ("End", RED, RED_L)]):
        yt = y2 - k * (bh + 0.2 * IN)
        rrect(c, b.x0, yt - bh, b.w, bh, r=14, stroke=col, fill=None, lw=3)
        rrect(c, b.x0, yt - bh, 1.3 * IN, bh, r=14, stroke=None, fill=light)
        circle(c, b.x0 + 0.65 * IN, yt - bh / 2 + 0.2 * IN, 0.25 * IN, stroke=None, fill=col)
        mid_text(c, str(k + 1), b.x0 + 0.65 * IN, yt - bh / 2 + 0.2 * IN, "KidB", 20, white)
        ctext(c, t, b.x0 + 0.65 * IN, yt - bh / 2 - 0.3 * IN, "TxtB", 12, col)
        starter_line(c, b.x0 + 1.5 * IN, b.x1 - 0.15 * IN, yt - bh + 0.3 * IN, 0.2 * IN)
    # retell hand
    b = doc.new_page("Five-finger retell", "They hold up one finger for each part as they retell the story in their own words. Cut out the cue cards to lay in order.")
    s = 4.0 * IN
    hx = b.cx - s * 0.55
    hy = b.y1 - 0.75 * IN - s * 1.25
    draw_hand(c, hx, hy, s, 5)
    labels = [("Characters", "who?"), ("Setting", "where?"), ("Beginning", "first"), ("Middle", "next"), ("End", "last")]
    fw = s * 0.2
    lens = [0.45, 0.55, 0.6, 0.55]
    tip = lambda i: (hx + s * 0.06 + i * (fw + s * 0.015) + fw / 2, hy + s * 0.55 + lens[i] * s + s * 0.1)  # noqa: E731
    thumb = (hx + s * 1.12, hy + s * 0.68)
    # finger for each label: thumb, index(3), middle(2), ring(1), pinky(0)
    targets = [thumb, tip(3), tip(2), tip(1), tip(0)]
    label_x = [b.x1 - 0.75 * IN, b.x0 + 4.75 * IN, b.x0 + 3.2 * IN, b.x0 + 1.65 * IN, b.x0 + 0.6 * IN]
    for k, ((t, q), tp) in enumerate(zip(labels, targets)):
        col = CARD_COLORS[k]
        px = label_x[k]
        py = thumb[1] + 0.9 * IN if k == 0 else b.y1 - 0.45 * IN
        c.setStrokeColor(col)
        c.setLineWidth(1.8)
        c.line(px, py - 6, tp[0], tp[1])
        circle(c, tp[0], tp[1], 3.5, stroke=None, fill=col)
        w = sw(t, "TxtB", 14) + 20
        rrect(c, px - w / 2, py - 6, w, 0.42 * IN, r=10, stroke=None, fill=col)
        ctext(c, t, px, py + 5, "TxtB", 14, white)
        ctext(c, q, px, py - 19, "TxtI", 10, SOFT)
    cy0 = b.y0 + 0.1 * IN
    cw = b.w / 5
    ch = 1.6 * IN
    cut_grid(c, b.x0, cy0, 5, 1, cw, ch)
    icons = ["family", "house", "1", "2", "3"]
    for k, (t, q) in enumerate(labels):
        cb = Box(b.x0 + k * cw, cy0, b.x0 + (k + 1) * cw, cy0 + ch)
        inner = card_face(c, cb, CARD_COLORS[k], lw=2)
        if icons[k].isdigit():
            circle(c, inner.cx, inner.cy + 10, 0.3 * IN, stroke=None, fill=CARD_COLORS[k])
            mid_text(c, icons[k], inner.cx, inner.cy + 10, "KidB", 26, white)
        else:
            pic(c, icons[k], inner.cx, inner.cy + 10, 0.6 * IN)
        ctext(c, t, inner.cx, inner.y0 + 2, "TxtB", fit(t, "TxtB", 12, inner.w), INK)


def draw_book(c, x, y, w, h):
    # back cover (offset), spine, front cover
    rrect(c, x + 0.25 * IN, y - 0.15 * IN, w, h, r=6, stroke=INK, fill=HexColor("#9DBAD6"), lw=2)
    rrect(c, x, y, w, h, r=6, stroke=INK, fill=HexColor("#BFD6EC"), lw=2.5)
    rrect(c, x - 0.35 * IN, y, 0.45 * IN, h, r=4, stroke=INK, fill=HexColor("#4F7CAC"), lw=2.5)


@builder("k3-pr-book-parts",
         "Plain paper. Page 1: cut out the labels and tape them onto a real picture book (sticky tack lets you reuse them). Page 2 is a matching page: they draw a line from each label to the part.")
def build_book_parts(doc):
    c = doc.c
    labels = [("front cover", "book"), ("back cover", "book"), ("spine", "pr-books"), ("title", "pr-pencil"),
              ("title page", "pr-page"), ("author", "write"), ("illustrator", "paint")]
    b = doc.new_page("Parts of a book labels", "Cut out the labels. Read each one to them and have them stick it on the right part of a real book. The author writes the words; the illustrator makes the pictures.")
    cols, rows = 2, 7
    cw, ch = b.w / cols, b.h / rows
    cut_grid(c, b.x0, b.y1 - rows * ch, cols, rows, cw, ch)
    for k, cb in enumerate(grid_cells(b.x0, b.y1, cols, rows, cw, ch)):
        t, key = labels[k // 2]
        inner = card_face(c, cb, CARD_COLORS[(k // 2) % 6], lw=2)
        pic(c, key, inner.x0 + 0.45 * IN, inner.cy, 0.6 * IN)
        kid_word(c, t, inner.cx + 0.35 * IN, inner.cy, 30, "KidB", maxw=inner.w - 1.0 * IN)
    b = doc.new_page("Parts of a book: match", "Read each word with them. They draw a line from the word to that part of the book.")
    bw, bh = 3.2 * IN, 4.4 * IN
    bx, by = b.cx - bw / 2 + 0.6 * IN, b.cy - bh / 2
    draw_book(c, bx, by, bw, bh)
    ctext(c, kid("Sam and the Cat"), bx + bw / 2, by + bh - 0.7 * IN, "KidB", 20, INK)
    pic(c, "cat", bx + bw / 2, by + bh / 2, 1.5 * IN)
    ctext(c, kid("by Ann Lee"), bx + bw / 2, by + 0.75 * IN, "Kid", 13, INK)
    ctext(c, kid("pictures by Tom Day"), bx + bw / 2, by + 0.45 * IN, "Kid", 11, INK)
    words = ["front cover", "spine", "title", "author", "illustrator"]
    for i, w in enumerate(words):
        y = b.y1 - 0.4 * IN - i * (b.h - 0.6 * IN) / 5
        rrect(c, b.x0, y - 0.5 * IN, 1.9 * IN, 0.6 * IN, r=10, stroke=CARD_COLORS[i], fill=white, lw=2.5)
        kid_word(c, w, b.x0 + 0.95 * IN, y - 0.2 * IN, 20, "KidB", maxw=1.7 * IN)
        circle(c, b.x0 + 2.05 * IN, y - 0.2 * IN, 5, stroke=None, fill=CARD_COLORS[i])


@builder("k3-pr-writing-frames",
         "Plain paper, no cutting. Print the page you need: page 1 opinion, pages 2 and 3 an all-about (informative) book (copy page 3 for more facts, stack and staple), page 4 narrative (first, next, last). They draw first, then write; gray words are starters to trace or read.")
def build_writing_frames(doc):
    c = doc.c
    u = 0.3 * IN
    # opinion
    b = doc.new_page("Opinion writing", "They say their opinion and a reason out loud first. Then they draw it and write (or you write as they tell you, and they copy a word or two).")
    ltext(c, kid("My opinion"), b.x0, b.y1 - 24, "KidB", 22, PLUM)
    pb = Box(b.x0, b.y1 - 4.4 * IN, b.x1, b.y1 - 0.45 * IN)
    rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2.5)
    y = pb.y0 - 0.5 * IN - 2 * u
    for st in ["I like", "", "because", ""]:
        starter_line(c, b.x0, b.x1, y, u, st or None)
        y -= 3.4 * u
    # informative cover
    b = doc.new_page("All about book: cover", "An all-about book teaches what they know. Pick a topic they know a lot about (cats, the park, our family).")
    rrect(c, b.x0, b.y0, b.w, b.h, r=18, stroke=TEAL, lw=4)
    ltext(c, kid("All About"), b.x0 + 0.4 * IN, b.y1 - 0.9 * IN, "KidB", 40, TEAL)
    starter_line(c, b.x0 + 0.4 * IN, b.x1 - 0.4 * IN, b.y1 - 2.0 * IN, 0.38 * IN)
    pb = Box(b.x0 + 0.4 * IN, b.y0 + 1.7 * IN, b.x1 - 0.4 * IN, b.y1 - 2.6 * IN)
    rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2.5)
    ltext(c, kid("by"), b.x0 + 0.4 * IN, b.y0 + 0.75 * IN, "KidB", 26, INK)
    starter_line(c, b.x0 + 1.0 * IN, b.x1 - 0.4 * IN, b.y0 + 0.6 * IN, 0.3 * IN)
    # informative facts
    b = doc.new_page("All about book: facts", "One fact on each half. Copy this page for more facts. Cut on the middle line or keep it whole.")
    half = b.h / 2
    for i, st in enumerate(["It has", "It can"]):
        top = b.y1 - i * half
        pb = Box(b.x0, top - 2.45 * IN, b.x1, top - 0.1 * IN)
        rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2.5)
        starter_line(c, b.x0, b.x1, pb.y0 - 0.25 * IN - 2 * u, u, st)
        starter_line(c, b.x0, b.x1, pb.y0 - 0.25 * IN - 5.4 * u, u)
        if i == 0:
            dashed(c, b.x0, top - half + 0.05 * IN, b.x1, top - half + 0.05 * IN, color=LINE, dash=(2, 4))
    # narrative
    b = doc.new_page("My story: first, next, last", "They tell you something that happened to them, in order. Draw each part in a box, then write a sentence for each.")
    ph = (b.h - 0.2 * IN) / 3
    for k, (st, col) in enumerate([("First,", GREEN), ("Next,", GOLD), ("Last,", RED)]):
        top = b.y1 - k * ph
        pbw = 2.7 * IN
        rrect(c, b.x0, top - ph + 0.2 * IN, pbw, ph - 0.3 * IN, r=14, stroke=col, lw=3)
        circle(c, b.x0 + 0.3 * IN, top - 0.35 * IN, 0.21 * IN, stroke=None, fill=col)
        mid_text(c, str(k + 1), b.x0 + 0.3 * IN, top - 0.35 * IN, "KidB", 18, white)
        lx = b.x0 + pbw + 0.2 * IN
        starter_line(c, lx, b.x1, top - 0.35 * IN - 2 * u, u, st)
        starter_line(c, lx, b.x1, top - 0.35 * IN - 5.4 * u, u)


@builder("k3-pr-research-organizer",
         "Plain paper, no cutting. Use one page per question. You write the question with them; they draw and label what you found together.")
def build_research(doc):
    c = doc.c
    b = doc.new_page("Our research", "Choose a question together. Find the answer in a book, on a video, by asking someone or by looking outside. They draw what you found; you help write a word or two.")
    q = Box(b.x0, b.y1 - 1.9 * IN, b.x1, b.y1)
    rrect(c, q.x0, q.y0, q.w, q.h, r=14, stroke=PLUM, fill=None, lw=3)
    pic(c, "pr-question", q.x0 + 0.45 * IN, q.y1 - 0.45 * IN, 0.5 * IN)
    ltext(c, kid("Our question:"), q.x0 + 0.85 * IN, q.y1 - 0.55 * IN, "KidB", 20, PLUM)
    starter_line(c, q.x0 + 0.2 * IN, q.x1 - 0.2 * IN, q.y0 + 0.35 * IN, 0.26 * IN)
    ltext(c, kid("What we found:"), b.x0, q.y0 - 0.45 * IN, "KidB", 20, TEAL)
    half = (b.w - 0.25 * IN) / 2
    fy1 = q.y0 - 0.65 * IN
    fy0 = fy1 - 4.0 * IN
    for i in range(2):
        x = b.x0 + i * (half + 0.25 * IN)
        rrect(c, x, fy0, half, fy1 - fy0, r=14, stroke=TEAL, lw=3)
        starter_line(c, x + 0.15 * IN, x + half - 0.15 * IN, fy0 + 0.3 * IN, 0.22 * IN)
    ltext(c, kid("Where we found it:"), b.x0, fy0 - 0.5 * IN, "KidB", 20, ORANGE)
    srcs = [("pr-books", "a book"), ("computer", "a video or website"), ("pr-person", "we asked someone"), ("pr-magnifier", "we looked")]
    w4 = b.w / 4
    for k, (key, t) in enumerate(srcs):
        x = b.x0 + k * w4
        y = fy0 - 1.75 * IN
        rrect(c, x + 0.08 * IN, y, w4 - 0.16 * IN, 1.1 * IN, r=12, stroke=ORANGE, fill=ORANGE_L, lw=2)
        pic(c, key, x + w4 / 2, y + 0.65 * IN, 0.55 * IN)
        ctext(c, t, x + w4 / 2, y + 0.12 * IN, "Txt", fit(t, "Txt", 10.5, w4 - 0.3 * IN), INK)
        rrect(c, x + 0.16 * IN, y + 0.82 * IN, 0.2 * IN, 0.2 * IN, r=3, stroke=INK, fill=white, lw=1.5)


@builder("k3-pr-question-word-cards",
         "Cardstock. Cut on the dashed lines (6 cards). Hold one up before or after reading and ask that kind of question together.")
def build_question_words(doc):
    items = [("who", "family", "a person or animal"), ("what", "gift", "a thing or what happened"),
             ("where", "map", "a place"), ("when", "clock-alarm", "a time"), ("why", "pr-thinking", "a reason"),
             ("how", "hammer", "the way it is done")]

    def draw(c, cb, it):
        w, key, hint = it
        k = items.index(it)
        inner = card_face(c, cb, CARD_COLORS[k], lw=2.5)
        pic(c, key, inner.cx, inner.y1 - 0.85 * IN, 1.2 * IN)
        kid_word(c, w.capitalize() + "?", inner.cx, inner.cy - 0.45 * IN, 58, "KidB", color=CARD_COLORS[k], maxw=inner.w - 16)
        ctext(c, hint, inner.cx, inner.y0 + 6, "TxtI", 12, SOFT)
    card_sheet(doc, items, 2, 3, draw, "Question word cards",
               "Each question word asks for a different kind of answer (shown at the bottom of the card).")


@builder("k3-pr-word-meaning-cards",
         "Cardstock. Cut on the dashed lines. Five sets: opposites, category sort (gold header cards), shades of meaning (act them out from softest to strongest), multiple-meaning words, and naming words vs action words.")
def build_word_meaning(doc):
    opp = [("big-elephant", "big"), ("small-mouse", "small"), ("hot-face", "hot"), ("cold", "cold"),
           ("happy", "happy"), ("sad", "sad"), ("fast-cheetah", "fast"), ("slow-snail", "slow"),
           ("pr-sunny", "day"), ("night", "night"), ("up", "up"), ("pr-down", "down")]
    card_sheet(doc, opp, 3, 4, lambda c, cb, it: picture_card(c, cb, it[0], ORANGE, label_text=it[1]),
               "Opposites", "Find the pair: big and small. Play memory with them face down, or hand them one and ask for its opposite.")
    cats = [("Animals", None), ("Food", None), ("Clothes", None), ("Things that go", None)]
    groups = [["cow", "lion", "owl", "fish"], ["pizza", "bread", "carrot", "cheese"],
              ["shirt", "dress", "scarf", "sock"], ["bus", "truck", "airplane", "bicycle"]]
    items = [("h", t) for t, _ in cats]
    for i in range(4):
        for g in groups:
            items.append(("p", g[i]))

    def draw_cat(c, cb, it):
        kind, t = it
        if kind == "h":
            inner = card_face(c, cb, GOLD, fill=GOLD_L, lw=2)
            kid_lines(c, t, inner.cx, inner.cy, 24, inner.w - 8)
        else:
            picture_card(c, cb, t, LINE)
    card_sheet(doc, items, 4, 5, draw_cat, "Category sort", "Lay out the gold cards. They sort each picture under its group and tell you why it belongs.")
    shades = [("tiny", ("ball", 0.25)), ("small", ("ball", 0.45)), ("big", ("ball", 0.7)), ("huge", ("ball", 1.0)),
              ("stroll", ("walk", 0.5)), ("walk", ("walk", 0.5)), ("jog", ("run", 0.5)), ("run", ("run", 0.5)),
              ("whisper", None), ("talk", None), ("call", None), ("shout", None),
              ("glance", ("pr-eyes", 0.4)), ("peek", ("pr-eyes", 0.4)), ("look", ("pr-eyes", 0.4)), ("stare", ("pr-eyes", 0.4)),
              ("nibble", None), ("bite", None), ("eat", None), ("gobble", None)]

    def draw_shade(c, cb, it):
        w, p = it
        k = shades.index(it)
        inner = card_face(c, cb, CARD_COLORS[k // 4], lw=2)
        if p:
            pic(c, p[0], inner.cx, inner.y1 - inner.h * 0.3, inner.h * 0.55 * p[1])
            kid_word(c, w, inner.cx, inner.y0 + inner.h * 0.22, 26, "KidB", maxw=inner.w - 8)
        else:
            kid_word(c, w, inner.cx, inner.cy, 30, "KidB", maxw=inner.w - 8)
        for d in range(4):
            circle(c, inner.x1 - 8 - d * 9, inner.y0 + 6, 3, stroke=None, fill=CARD_COLORS[k // 4] if d <= k % 4 else LINE)
    card_sheet(doc, shades, 4, 5, draw_shade, "Shades of meaning: action cards",
               "Each row goes from softest to strongest (the dots in the corner show the order). Read a card and they act it out: tiptoe a stroll, then a jog. Mix up a row and put it back in order.")
    multi = [("bat", "bat", "an animal that flies at night"), ("bat", "pr-cricket-bat", "you hit a ball with it"),
             ("ring", "ring", "you wear it on a finger"), ("ring", "bell-ring", "the sound a bell makes"),
             ("watch", "watch", "it tells the time"), ("watch", "pr-eyes", "to look at something"),
             ("fly", "pr-fly", "a small bug"), ("fly", "airplane", "to move through the air"),
             ("seal", "seal", "an animal that swims"), ("seal", "letter", "to close an envelope")]

    def draw_multi(c, cb, it):
        w, key, meaning = it
        inner = card_face(c, cb, TEAL, lw=2)
        pic(c, key, inner.x0 + 0.65 * IN, inner.cy, inner.h * 0.75)
        kid_word(c, w, inner.cx + 0.55 * IN, inner.cy + 8, 34, "KidB")
        ctext(c, meaning, inner.cx + 0.55 * IN, inner.y0 + 2, "TxtI", fit(meaning, "TxtI", 10.5, inner.w - 1.4 * IN), SOFT)
    card_sheet(doc, multi, 2, 5, draw_multi, "Multiple-meaning words",
               "Same word, two meanings. Each row is one word. Use each meaning in a sentence: The bat flew. I hit the ball with a bat.")
    nv = [("h", "naming word (noun)"), ("h", "action word (verb)")]
    for n, v in zip(["dog", "ball", "car", "apple", "book", "tree", "house"], ["jump", "swim", "read", "kick", "clap", "climb", "wave"]):
        nv += [("n", n), ("v", v)]

    def draw_nv(c, cb, it):
        kind, w = it
        if kind == "h":
            inner = card_face(c, cb, GOLD, fill=GOLD_L, lw=2)
            lines = w.split(" (")
            kid_lines(c, lines[0], inner.cx, inner.cy + 12, 20, inner.w - 8)
            ctext(c, "(" + lines[1], inner.cx, inner.cy - 34, "TxtI", 12, SOFT)
        else:
            picture_card(c, cb, w, BLUE if kind == "n" else GREEN)
    card_sheet(doc, nv, 4, 4, draw_nv, "Naming words and action words",
               "Naming words (nouns) name a person, animal, place or thing. Action words (verbs) tell what someone does. Sort the cards under the two gold cards.")


# ---------------------------------------------------------------------------- the course's units and lessons
STRAND_OF = {"m": "math", "f": "foundations", "r": "reading-writing", "s": "science", "h": "history", "c": "computing"}
# The math, reading and computing units name their subject as the theme; a science or history unit's theme is a
# sentence about that unit.
SUBJECT = {"science": "Science", "history": "History"}


def load_scope():
    """Strands (named by SUBJECT or their units' theme), units in course order and lesson titles, read from
    units/<unit>/unit.json and units/<unit>/lessons/*.json (docs/content-format.md)."""
    units, lessons, strands = [], {}, {}
    for f in glob.glob(os.path.join(ROOT, "units", "*", "unit.json")):
        with open(f, encoding="utf-8") as fh:
            u = json.load(fh)
        code = u["id"].replace("k3-", "").upper()
        strand = STRAND_OF[code[0].lower()]
        units.append({"id": u["id"], "code": code, "strand": strand, "title": u["title"],
                      "number": u["number"], "lessons": u["lessons"]})
        strands.setdefault(strand, {"name": SUBJECT.get(strand, u["theme"])})
        for lf in glob.glob(os.path.join(os.path.dirname(f), "lessons", "*.json")):
            with open(lf, encoding="utf-8") as fh:
                l = json.load(fh)
            lessons[l["id"]] = {"id": l["id"], "title": l["title"]}
    units.sort(key=lambda u: u["number"])
    order = list(STRAND_OF.values())
    return {"strands": {k: strands[k] for k in sorted(strands, key=order.index)}, "units": units, "lessons": lessons}


# ---------------------------------------------------------------------------- "I can" record pages
@builder("k3-pr-things-i-can-do",
         "Plain paper, no cutting. 'Things I can do' record pages for each subject (math; phonics and word reading; reading and writing; science; history), one circle per lesson skill. Color a circle only once they can do that skill on their own on two different days. There are no stars, stickers or prizes: it is a calm record of what they can do, to look back on together.")
def build_sticker_chart(doc):
    """Calm 'Things I can do' pages: one row per lesson skill, grouped by unit, two columns.
    No stars, badges, numbers to count up or end-of-unit prize circle."""
    c = doc.c
    scope = load_scope()
    lessons = scope["lessons"]
    note = ("For the grown-up: color a circle only after they have shown that skill on their own on two "
            "different days. Nothing here is earned or counted toward anything; it is simply a record "
            "of what they can do, to look back on together.")
    row_h, head_h, col_gap = 0.33 * IN, 0.42 * IN, 0.35 * IN
    for strand, sdat in scope["strands"].items():
        units = [u for u in scope["units"] if u["strand"] == strand]
        blocks = []
        for i, u in enumerate(units):
            titles = [lessons[l]["title"] if l in lessons else l for l in u["lessons"]]
            blocks.append((u, titles, CARD_COLORS[i % len(CARD_COLORS)]))
        page_no = 0
        k = 0
        while k < len(blocks):
            page_no += 1
            head = f"Things I can do: {sdat['name']}" + ("" if page_no == 1 else " (continued)")
            b = doc.new_page(head, note if page_no == 1 else None)
            colw = (b.w - col_gap) / 2
            for col in range(2):
                x = b.x0 + col * (colw + col_gap)
                y = b.y1 - 4
                while k < len(blocks):
                    u, titles, ucol = blocks[k]
                    need = head_h + len(titles) * row_h
                    if y - need < b.y0:
                        break
                    ut = u["title"]
                    ltext(c, ut, x, y - 15, "TxtB", fit(ut, "TxtB", 12.5, colw), ucol)
                    c.setStrokeColor(LINE)
                    c.setLineWidth(0.8)
                    c.line(x, y - head_h + 7, x + colw, y - head_h + 7)
                    y -= head_h
                    for t in titles:
                        cy = y - row_h / 2
                        circle(c, x + 10, cy, 8, stroke=ucol, fill=white, lw=1.6)
                        ltext(c, t, x + 26, cy - 4, "Txt", fit(t, "Txt", 11, colw - 28, 9), INK)
                        y -= row_h
                    y -= 0.1 * IN
                    k += 1


# ---------------------------------------------------------------------------- decodable mini-books
BOOK_TITLES = {}
BOOK_HOW = ("Plain paper, printed one-sided. Cut each sheet in half on the dashed line, stack the halves in page "
            "order (cover on top, page numbers in the corner), and staple twice on the left edge at the marks.")


def load_books():
    books = []
    for f in sorted(glob.glob(os.path.join(BOOK_DIR, "k3-book-f*.json"))):
        try:
            d = json.load(open(f))
        except Exception as e:  # a writer may be mid-save; skip it this run
            print(f"WARNING: skipping {os.path.basename(f)}: not valid JSON ({e})")
            continue
        miss = [k for k in ("id", "title", "pages") if k not in d]
        if miss or not isinstance(d.get("pages"), list) or not d["pages"]:
            print(f"WARNING: skipping {os.path.basename(f)}: missing {', '.join(miss) or 'pages'}")
            continue
        if not re.fullmatch(r"k3-book-f[0-9]{2}", str(d["id"])):
            print(f"WARNING: skipping {os.path.basename(f)}: bad id {d['id']!r}")
            continue
        books.append(d)
        BOOK_TITLES[d["id"]] = d["title"]
    return books


def _half_boxes(doc):
    """Top and bottom half-page boxes of the current portrait sheet."""
    W, H = doc.W, doc.H
    return [Box(0, H / 2, W, H), Box(0, 0, W, H / 2)]


def _book_half(doc, hb, kind, book, page=None, num=None):
    c = doc.c
    # Every side keeps at least 0.4 in clear of the sheet edge (home printers clip there). The left
    # side is wider for the staples; the bottom band holds the page number (and, on the lower half,
    # the sheet footer).
    inner = Box(hb.x0 + 0.75 * IN, hb.y0 + 0.85 * IN, hb.x1 - 0.5 * IN, hb.y1 - 0.5 * IN)
    # staple marks on the left edge (short lines only, 0.42 in in from the edge)
    for f in (0.25, 0.75):
        y = hb.y0 + hb.h * f
        c.setStrokeColor(HINT)
        c.setLineWidth(1)
        c.line(hb.x0 + 0.42 * IN, y, hb.x0 + 0.6 * IN, y)

    def page_num():
        # the page number they use to put the pages in order: big enough to read (18 pt)
        cx, cy = inner.x1 - 0.22 * IN, hb.y0 + 0.62 * IN
        circle(c, cx, cy, 0.2 * IN, stroke=None, fill=TEAL_L)
        mid_text(c, str(num), cx, cy, "KidB", 18, INK)
    unit = book.get("unit", "")
    if kind == "cover":
        rrect(c, inner.x0, inner.y0, inner.w, inner.h, r=16, stroke=TEAL, lw=3.5)
        title = kid(book["title"])
        size = 34
        lines = wrap(title, "KidB", size, inner.w - 0.6 * IN)
        while len(lines) > 2 and size > 20:
            size -= 2
            lines = wrap(title, "KidB", size, inner.w - 0.6 * IN)
        y = inner.y1 - 0.35 * IN - size * 0.8
        for ln in lines:
            ctext(c, ln, inner.cx, y, "KidB", size, INK)
            y -= size * 1.15
        pb = Box(inner.x0 + 1.3 * IN, inner.y0 + 0.75 * IN, inner.x1 - 1.3 * IN, y + size * 0.3)
        if pb.h > 0.6 * IN:
            rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=12, stroke=LINE, lw=1.5)
            ctext(c, "Draw the cover picture here.", pb.cx, pb.y0 + 8, "TxtI", 12, SOFT)
        ltext(c, kid("by"), inner.x0 + 0.3 * IN, inner.y0 + 0.3 * IN, "KidB", 18, INK)
        c.setStrokeColor(INK)
        c.setLineWidth(1.5)
        c.line(inner.x0 + 0.75 * IN, inner.y0 + 0.28 * IN, inner.x0 + 4.2 * IN, inner.y0 + 0.28 * IN)
        c.setFont("Txt", 10)
        c.setFillColor(SOFT)
        tag = f"Phonics unit: {PHONICS_NAME[unit.upper().replace('K3-', '')]}" if unit else ""
        c.drawRightString(inner.x1 - 0.2 * IN, inner.y0 + 0.3 * IN, tag)
    elif kind == "page":
        text = kid(page.get("text", ""))
        size = 34
        lines = wrap(text, "Kid", size, inner.w - 0.2 * IN)
        while len(lines) > 2 and size > 18:
            size -= 2
            lines = wrap(text, "Kid", size, inner.w - 0.2 * IN)
        text_h = len(lines) * size * 1.2 + 0.1 * IN
        pb = Box(inner.x0, inner.y0 + text_h + 0.1 * IN, inner.x1, inner.y1)
        rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2)
        idea = page.get("picture_idea", "")
        hint_x = pb.x0 + 10
        key = page.get("picture")
        if key and has_pic(key):
            pic(c, key, pb.x0 + 0.3 * IN, pb.y1 - 0.3 * IN, 0.36 * IN)
            hint_x = pb.x0 + 0.6 * IN
        if idea:
            # the drawing idea is read aloud by the grown-up: 12 pt, dark gray italic, so it is easy
            # to read but plainly quieter than the 18 to 34 pt story text
            hy = pb.y1 - 17
            for ln in wrap("Draw: " + idea, "TxtI", 12, pb.x1 - hint_x - 12)[:3]:
                ltext(c, ln, hint_x, hy, "TxtI", 12, SOFT)
                hy -= 14.5
        y = pb.y0 - 0.1 * IN - size
        for ln in lines:
            ltext(c, ln, inner.x0 + 0.1 * IN, y, "Kid", size, INK)
            y -= size * 1.2
        page_num()
    elif kind == "favorite":
        pb = Box(inner.x0, inner.y0 + 0.9 * IN, inner.x1, inner.y1)
        rrect(c, pb.x0, pb.y0, pb.w, pb.h, r=14, stroke=INK, lw=2)
        ltext(c, "Draw: your favorite part of the book.", pb.x0 + 12, pb.y1 - 17, "TxtI", 12, SOFT)
        starter_line(c, inner.x0, inner.x1, inner.y0 + 0.2 * IN, 0.22 * IN)
        page_num()
    else:  # back cover: for the grown-up
        rrect(c, inner.x0, inner.y0, inner.w, inner.h, r=16, stroke=None, fill=GOLD_L)
        x = inner.x0 + 0.25 * IN
        y = inner.y1 - 0.4 * IN
        ltext(c, "I read this book!", x, y, "TxtB", 16, INK)
        y -= 0.35 * IN
        ltext(c, "Reread it often, to you, to a toy, to a grandparent. Rereading the same book builds speed and confidence.", x, y, "Txt", 10, SOFT)
        y -= 0.35 * IN
        qs = book.get("questions") or []
        if qs:
            ltext(c, "Talk about it", x, y, "TxtB", 12, INK)
            y -= 0.05 * IN
            for q in qs[:3]:
                y = para(c, "• " + q, x, y, inner.w - 0.5 * IN, "Txt", 10, INK, 12.5) - 4
            y -= 0.1 * IN
        sw_ = book.get("sight_words") or []
        if sw_:
            y = para(c, "Sight words in this book: " + ", ".join(sw_), x, y, inner.w - 0.5 * IN, "Txt", 10.5, SOFT, 13) - 2
        pats = book.get("decodable_patterns") or []
        if pats:
            y = para(c, "Sounds they practice: " + "; ".join(pats), x, y, inner.w - 0.5 * IN, "Txt", 10.5, SOFT, 13) - 2
        para(c, "Before reading: point to each sight word and read it together. While reading: they point under each word; if they are stuck, say “Sound it out” and slide your finger under the word.",
             x, max(y, inner.y0 + 0.75 * IN), inner.w - 0.5 * IN, "TxtI", 10, SOFT, 12.5)


def render_book(doc, book):
    halves = [("cover", None)] + [("page", p) for p in book["pages"]]
    if (len(halves) + 1) % 2:
        halves.append(("favorite", None))
    halves.append(("back", None))
    num = 0
    for i in range(0, len(halves), 2):
        doc.new_page(None, footer=False)
        c = doc.c
        hbs = _half_boxes(doc)
        dashed(c, 0.42 * IN, doc.H / 2, doc.W - 0.42 * IN, doc.H / 2, color=CUT)
        scissors(c, 0.8 * IN, doc.H / 2)
        for hb, (kind, page) in zip(hbs, halves[i:i + 2]):
            if kind in ("page", "favorite"):
                num += 1
            _book_half(doc, hb, kind, book, page, num)
        c.setFont("Txt", 8)
        c.setFillColor(SOFT)
        c.drawString(0.75 * IN, FOOT_Y, f"{book['title']}  \u00b7  Kindergarten  \u00b7  sheet {i // 2 + 1} of {(len(halves) + 1) // 2}")


def build_single_book(bid):
    books = {b["id"]: b for b in load_books()}
    if bid not in books:
        print(f"no readable book {bid} in {BOOK_DIR}")
        return 0
    book = books[bid]
    doc = Doc(bid, f"Decodable mini-book: {book['title']}", footer_title=book["title"])
    render_book(doc, book)
    return doc.save()


@builder("k3-pr-decodable-books", BOOK_HOW + " This file holds every book; each book is also its own file (k3-book-fXX.pdf) so you can print just the one you need.")
def build_decodable_books(doc):
    books = load_books()
    c = doc.c
    b = doc.new_page("Decodable mini-books",
                     "Each book uses only the letter sounds and sight words taught up to its unit, so they can read every word themselves. They illustrate each page in the box; the gray italic “Draw:” line at the top of the box is an idea you can read to them.")
    y = b.y1 - 6
    steps = ["Print one-sided on plain paper.", "Cut each sheet in half on the dashed line.",
             "Stack the halves in order: cover on top, then pages 1, 2, 3 (numbers in the corner), back cover last.",
             "Staple twice on the left edge at the little marks.",
             "First read: you read the title, they read the pages. They draw the pictures afterwards, not before, so the words do the work.",
             "Keep finished books in a basket and reread them often."]
    for k, st in enumerate(steps):
        circle(c, b.x0 + 10, y - 9, 9, stroke=None, fill=TEAL)
        ctext(c, str(k + 1), b.x0 + 10, y - 13, "TxtB", 10, white)
        y = para(c, st, b.x0 + 28, y - 2, b.w - 30, "Txt", 12, INK, 15) - 10
    y -= 10
    ltext(c, "Books in this file", b.x0, y - 14, "TxtB", 14, INK)
    y -= 26
    if not books:
        para(c, "No books have been written yet. Run tools/make_printables.py again after books/k3-book-f*.json files are added and they will appear here.",
             b.x0, y, b.w, "TxtI", 11, SOFT)
    for bk in books:
        ltext(c, f"{bk['id'].replace('k3-book-', '').upper()}   {bk['title']}   ({len(bk['pages'])} pages)", b.x0 + 10, y - 12, "Txt", 11.5, INK)
        y -= 18
    # one file per book, and remove files for books that no longer exist
    keep = set()
    for bk in books:
        d = Doc(bk["id"], f"Decodable mini-book: {bk['title']}", footer_title=bk["title"])
        render_book(d, bk)
        d.save()
        keep.add(bk["id"] + ".pdf")
        render_book(doc, bk)
    if os.path.abspath(doc.path).startswith(os.path.abspath(PDF_DIR)):
        for f in glob.glob(os.path.join(PDF_DIR, "k3-book-f*.pdf")):
            if os.path.basename(f) not in keep:
                os.remove(f)


# ===== MAIN =====
def count_pages(path):
    try:
        data = open(path, "rb").read()
    except OSError:
        return 0
    return len(re.findall(rb"/Type\s*/Page(?![s\w])", data))


def write_readme():
    lines = [
        "# K3 printables",
        "",
        "Print-ready manipulatives for K3 (Common Core Kindergarten). Every file is US Letter.",
        "Print at **100% / Actual size** (not \"fit to page\") so pieces such as pattern blocks, teen",
        "cards and number lines line up. \"Cardstock\" means heavier paper (65 to 110 lb) makes the pieces",
        "last; plain paper works too. Dashed lines with a scissors mark are cut lines.",
        "",
        "Rebuild everything from the `k3` folder with `python3 -I tools/make_printables.py`",
        "(or one file: `python3 -I tools/make_printables.py k3-pr-ten-frame`). Decodable mini-books are",
        "rebuilt from whatever `books/k3-book-f*.json` files exist each time it runs.",
        "",
        "Lettering note: the child-facing letters use DejaVu Sans with a single-story a (the way they",
        "writes it); its g is already single-story. Handwriting pages use drawn ball-and-stick letters",
        "with green start dots (solid dot = first stroke, green ring = next stroke) and orange direction arrows.",
        "",
        "| File | What it is | Pages | Cardstock? | How to cut and assemble |",
        "|---|---|---|---|---|",
    ]
    for p in CATALOG:
        pid = p["id"]
        n = count_pages(os.path.join(PDF_DIR, pid + ".pdf"))
        how = README.get(pid, "")
        lines.append(f"| `pdf/{pid}.pdf` | **{p['title']}**. {p['desc']} | {n} | {'Yes' if p.get('cardstock') else 'No'} | {how} |")
    books = sorted(glob.glob(os.path.join(PDF_DIR, "k3-book-f*.pdf")))
    if books:
        lines += ["", "## Decodable mini-books, one file per book", "",
                  "| File | Book | Pages | Cardstock? | How to assemble |", "|---|---|---|---|---|"]
        for bp in books:
            bid = os.path.basename(bp)[:-4]
            title = BOOK_TITLES.get(bid, "")
            lines.append(f"| `pdf/{bid}.pdf` | {title} | {count_pages(bp)} | No | {BOOK_HOW} |")
    lines.append("")
    open(os.path.join(ROOT, "printables", "README.md"), "w").write("\n".join(lines))


def main(argv):
    global BOOK_DIR, PDF_DIR
    # testing hooks: --books DIR reads books from DIR, --out DIR writes PDFs (and no README) to DIR
    argv = list(argv)
    out_override = False
    for flag in ("--books", "--out"):
        if flag in argv:
            i = argv.index(flag)
            val = os.path.abspath(argv[i + 1])
            del argv[i:i + 2]
            if flag == "--books":
                BOOK_DIR = val
            else:
                PDF_DIR = val
                out_override = True
    os.makedirs(PDF_DIR, exist_ok=True)
    missing = [p["id"] for p in CATALOG if p["id"] not in BUILDERS]
    if missing:
        print("WARNING: no builder for", ", ".join(missing))
    targets = argv or [p["id"] for p in CATALOG]
    for t in targets:
        if t.startswith("k3-book-f"):
            n = build_single_book(t)
            print(f"{t}: {n} pages")
            continue
        if t not in BUILDERS:
            print(f"unknown id {t}; known ids: " + ", ".join(BUILDERS))
            return 2
        meta = CAT[t]
        doc = Doc(t, meta["title"], path=os.path.join(PDF_DIR, t + ".pdf"))
        BUILDERS[t](doc)
        n = doc.save()
        print(f"{t}: {n} pages")
    if not out_override:
        if not BOOK_TITLES:
            load_books()
        write_readme()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
