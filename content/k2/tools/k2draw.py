"""Drawing helpers for the K2 printable manipulatives.

Used by make_manipulatives.py. Pure Python 3 + reportlab + Pillow.

- Andika font (single-story a and g) registered as "Andika" / "Andika-Bold".
- Pictures: keys from k2/assets/picture-library.json, rendered from the Noto
  Color Emoji font with Pillow to transparent PNGs (cached in the system temp
  folder), then drawn into the PDF.
- Doc: a US Letter PDF with a page header, light gray dashed cut lines and a
  footer on every page: the name, how to print it, "Pre-K 4, page n of N".
"""

import json
import os
import tempfile

from PIL import Image, ImageDraw, ImageFont, features
from reportlab.lib.colors import Color, HexColor, white, black
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas

HERE = os.path.dirname(os.path.abspath(__file__))
K2 = os.path.dirname(HERE)
FONT_DIR = os.path.join(HERE, "fonts")
FONT_REG = os.path.join(FONT_DIR, "Andika-Regular.ttf")
FONT_BOLD = os.path.join(FONT_DIR, "Andika-Bold.ttf")
EMOJI_FONT = os.environ.get("K2_EMOJI_FONT", "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf")
LIBRARY = os.path.join(K2, "assets", "picture-library.json")
DRAWN = os.path.join(K2, "assets", "pictures")  # <key>.png, used where the emoji shows something else
CACHE = os.path.join(tempfile.gettempdir(), "k2-emoji-cache")

pdfmetrics.registerFont(TTFont("Andika", FONT_REG))
pdfmetrics.registerFont(TTFont("Andika-Bold", FONT_BOLD))

PORTRAIT = letter
LANDSCAPE = landscape(letter)

# Colors
CUT = HexColor("#A6A6A6")
FOLD = HexColor("#7A9CC6")
INK = HexColor("#222222")
SOFT = HexColor("#6B6B6B")
NAVY = HexColor("#1F3A68")
RED = HexColor("#C62828")
BLUE = HexColor("#1E63B5")
YELLOW = HexColor("#F2C230")
GREEN = HexColor("#2E8B3E")
ORANGE = HexColor("#EF7D1A")
PURPLE = HexColor("#7B3FA6")
LIGHTBLUE = HexColor("#E3EEFA")
LIGHTGRAY = HexColor("#EEEEEE")
LINEBLUE = HexColor("#5B8FD6")

VOWELS = set("aeiou")

with open(LIBRARY, encoding="utf-8") as fh:
    PICTURES = json.load(fh)

_emoji_font = None
_pil_fonts = {}


def pic_path(key):
    """Return a cached transparent PNG for a picture-library key."""
    if key not in PICTURES:
        raise KeyError("picture key not in picture-library.json: %r" % key)
    drawn = os.path.join(DRAWN, key + ".png")
    if os.path.exists(drawn):
        return drawn
    global _emoji_font
    os.makedirs(CACHE, exist_ok=True)
    safe = "".join(ch if ch.isalnum() else "_" for ch in key)
    out = os.path.join(CACHE, safe + "_x2.png")
    if os.path.exists(out):
        return out
    if _emoji_font is None:
        _emoji_font = ImageFont.truetype(EMOJI_FONT, 109)
    if len(PICTURES[key].replace("\ufe0f", "")) > 1 and not features.check("raqm"):
        from render_printables import joined  # the nine is a 9 and a box, which Pillow draws side by side

        im = joined(PICTURES[key])
    else:
        im = Image.new("RGBA", (360, 220), (0, 0, 0, 0))
        ImageDraw.Draw(im).text((20, 20), PICTURES[key], font=_emoji_font, embedded_color=True)
    bbox = im.getbbox()
    if bbox is None:
        raise RuntimeError("picture rendered empty: %r" % key)
    im = im.crop(bbox)
    # upscale smoothly so print is not blocky
    im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
    im.save(out)
    return out


def pic_size(key):
    with Image.open(pic_path(key)) as im:
        return im.size


def draw_pic(c, key, cx, cy, maxw, maxh):
    """Draw picture centered at (cx, cy) inside a maxw x maxh box."""
    w, h = pic_size(key)
    s = min(maxw / w, maxh / h)
    dw, dh = w * s, h * s
    c.drawImage(pic_path(key), cx - dw / 2, cy - dh / 2, dw, dh, mask="auto")
    return dw, dh


def _pil_font(bold=False):
    k = bool(bold)
    if k not in _pil_fonts:
        _pil_fonts[k] = ImageFont.truetype(FONT_BOLD if bold else FONT_REG, 1000)
    return _pil_fonts[k]


_ink_cache = {}


def ink_box(text, size, bold=False):
    """True ink bounding box of text relative to its baseline origin, in points.

    Returns (x0, y_bottom, x1, y_top) with y up (y_bottom < 0 for descenders).
    Measured by rendering at 400 px/em with Pillow.
    """
    key = (text, bool(bold))
    if key not in _ink_cache:
        f = ImageFont.truetype(FONT_BOLD if bold else FONT_REG, 400)
        w = int(400 * (len(text) + 2))
        im = Image.new("L", (w, 1000), 0)
        ImageDraw.Draw(im).text((200, 600), text, font=f, fill=255, anchor="ls")
        bb = im.getbbox()
        if bb is None:
            bb = (200, 600, 200, 600)
        _ink_cache[key] = ((bb[0] - 200) / 400.0, (600 - bb[3]) / 400.0,
                           (bb[2] - 200) / 400.0, (600 - bb[1]) / 400.0)
    x0, yb, x1, yt = _ink_cache[key]
    return (x0 * size, yb * size, x1 * size, yt * size)


def draw_ink_centered(c, text, cx, cy, size, bold=False, color=INK):
    """Draw text so that its ink box is centered on (cx, cy)."""
    x0, yb, x1, yt = ink_box(text, size, bold)
    c.setFillColor(color)
    c.setFont("Andika-Bold" if bold else "Andika", size)
    c.drawString(cx - (x0 + x1) / 2, cy - (yb + yt) / 2, text)


def fit_size(text, size, maxw, maxh=None, bold=False):
    """Shrink size until the ink box fits maxw (and maxh)."""
    x0, yb, x1, yt = ink_box(text, size, bold)
    s = size
    if x1 - x0 > maxw:
        s = min(s, size * maxw / (x1 - x0))
    if maxh is not None and yt - yb > maxh:
        s = min(s, size * maxh / (yt - yb))
    return s


def text_center(c, text, cx, y, size, bold=False, color=INK, maxw=None):
    font = "Andika-Bold" if bold else "Andika"
    if maxw:
        w = pdfmetrics.stringWidth(text, font, size)
        if w > maxw:
            size = size * maxw / w
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawCentredString(cx, y, text)


def text_left(c, text, x, y, size, bold=False, color=INK):
    c.setFillColor(color)
    c.setFont("Andika-Bold" if bold else "Andika", size)
    c.drawString(x, y, text)


def wrap(text, font, size, maxw):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        t = (cur + " " + w).strip()
        if pdfmetrics.stringWidth(t, font, size) <= maxw:
            cur = t
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


def paragraph(c, text, x, y, size, maxw, bold=False, color=INK, leading=None):
    """Draw wrapped text starting at baseline y going down. Returns next y."""
    font = "Andika-Bold" if bold else "Andika"
    leading = leading or size * 1.3
    c.setFillColor(color)
    c.setFont(font, size)
    for line in wrap(text, font, size, maxw):
        c.drawString(x, y, line)
        y -= leading
    return y


# ---------- cut and fold lines ----------

def cut_style(c):
    c.setStrokeColor(CUT)
    c.setLineWidth(0.6)
    c.setDash(4, 3)


def fold_style(c):
    c.setStrokeColor(FOLD)
    c.setLineWidth(0.7)
    c.setDash(1, 2.5)


def solid(c, color=INK, width=1.0):
    c.setDash()
    c.setStrokeColor(color)
    c.setLineWidth(width)


def cut_rect(c, x, y, w, h):
    cut_style(c)
    c.rect(x, y, w, h, stroke=1, fill=0)
    c.setDash()


def cut_grid(c, x0, y0, cols, rows, w, h):
    """Dashed cut grid: every card edge drawn once so lines line up."""
    cut_style(c)
    for i in range(cols + 1):
        x = x0 + i * w
        c.line(x, y0, x, y0 + rows * h)
    for j in range(rows + 1):
        y = y0 + j * h
        c.line(x0, y, x0 + cols * w, y)
    c.setDash()


def grid_cells(x0, y0, cols, rows, w, h):
    """Yield (index, x, y) for cells, filled left to right, top to bottom."""
    k = 0
    for r in range(rows):
        for col in range(cols):
            x = x0 + col * w
            y = y0 + (rows - 1 - r) * h
            yield k, x, y
            k += 1


# ---------- document with numbered footer ----------

# Print-safe frame: keep every mark at least 0.4 in from each paper edge.
SAFE = 0.4 * inch
FOOTER_Y = 0.46 * inch   # footer baseline; content should stay above ~0.62 in

TWO_SIDED = {"syllable-cards"}   # it has a page of backs for each page of cards


class _NumberedCanvas(rl_canvas.Canvas):
    def __init__(self, *a, **kw):
        self._doc_id = kw.pop("doc_id")
        rl_canvas.Canvas.__init__(self, *a, **kw)
        self._saved = []

    def showPage(self):
        self._saved.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        n = len(self._saved)
        for i, state in enumerate(self._saved):
            self.__dict__.update(state)
            self._footer(i + 1, n)
            rl_canvas.Canvas.showPage(self)
        rl_canvas.Canvas.save(self)

    def _footer(self, i, n):
        pw, ph = self._pagesize
        self.saveState()
        self.setDash()
        self.setFillColor(SOFT)
        self.setFont("Andika", 8)
        # baseline FOOTER_Y keeps descenders >= 0.4 in from the paper edge
        sides = "" if self._doc_id in TWO_SIDED else ", on one side of the paper"
        self.drawString(0.5 * inch, FOOTER_Y, self._doc_id.replace("-", " ").capitalize()
                        + ". Print at full size (100%)" + sides + ".")
        self.drawRightString(pw - 0.5 * inch, FOOTER_Y, "Pre-K 4, page %d of %d" % (i, n))
        self.restoreState()


class Doc:
    def __init__(self, out_dir, doc_id, title):
        self.id = doc_id
        self.title = title
        self.path = os.path.join(out_dir, doc_id + ".pdf")
        self.c = _NumberedCanvas(self.path, pagesize=PORTRAIT, doc_id=doc_id)
        self.c.setTitle("Pre-K 4 %s" % title)
        self.c.setAuthor("Home learning program, Pre-K 4")
        self.c.setSubject(doc_id)
        self.started = False
        self.size = PORTRAIT

    def page(self, size=PORTRAIT, heading=None, note=None):
        """Start a new page; returns the canvas. Header goes in the top 0.75 in."""
        c = self.c
        if self.started:
            c.showPage()
        self.started = True
        c.setPageSize(size)
        self.size = size
        pw, ph = size
        head = heading or self.title
        # header ink stays >= 0.4 in below the top edge
        text_left(c, head, 0.5 * inch, ph - 0.6 * inch, 15, bold=True, color=NAVY)
        if note:
            # shrink a long note so it never runs past the right margin
            maxw = pw - 1.0 * inch
            size = 9
            w = pdfmetrics.stringWidth(note, "Andika", size)
            if w > maxw:
                size = max(7.5, size * maxw / w)
            lines = wrap(note, "Andika", size, maxw)
            y = ph - 0.8 * inch
            for line in lines:
                text_left(c, line, 0.5 * inch, y, size, color=SOFT)
                y -= size * 1.2
        return c

    @property
    def w(self):
        return self.size[0]

    @property
    def h(self):
        return self.size[1]

    def save(self):
        self.c.showPage()
        self.c.save()
        return self.path


CUT_NOTE = "Cut on the gray dashed lines. Cardstock works best."
