#!/usr/bin/env python3
"""K3 worksheets: each lesson's printable spec -> the child's worksheet PDF, one page per worksheet.

Run from anywhere (paths are relative to the k3 folder):
    python3 -I tools/render.py                  render every lesson's worksheets
    python3 -I tools/render.py k3-m05-l02 ...   render these lessons only
Options:
    --units-dir DIR     read lessons from DIR/<unit>/lessons/*.json instead of k3/units (for testing)
    --out DIR           write outputs under DIR instead of the k3 folder (for testing)

Reads units/<unit>/unit.json and units/<unit>/lessons/<id>-<slug>.json (docs/content-format.md); the lesson's
printableSpec.worksheets is the worksheet spec (content/k3/FORMAT.md). Writes printables/lessons/<id>.pdf.
The teacher's editions are built from course.json by packages/printables (`bun run printables:pdf`).
Picture PNGs are cached in assets/pictures/<key>.png (shared cache: written atomically, never overwritten).
Files are only rewritten when their content changes, so repeated runs are idempotent.
"""
import argparse, glob, json, math, os, re, sys, tempfile, traceback

from reportlab import rl_config
rl_config.invariant = 1          # fixed dates/ids in PDFs -> byte-identical reruns
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as rl_canvas

K3 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EMOJI_FONT = "/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
PIC_CACHE = os.path.join(K3, "assets", "pictures")
PAGE_W, PAGE_H = letter

# ----------------------------------------------------------------------------------------------- fonts
# DejaVu Sans: clear, large, wide glyph coverage.
# The project's own copy, so a page comes out the same on every computer.
FONT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "packages", "printables", "assets", "fonts")
pdfmetrics.registerFont(TTFont("Sans", os.path.join(FONT_DIR, "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("Sans-Bold", os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFontFamily("Sans", normal="Sans", bold="Sans-Bold", italic="Sans", boldItalic="Sans-Bold")
CAP_H, X_H = 0.729, 0.547   # DejaVu Sans cap height and x-height as a fraction of the font size

STRAND_COLOR = {"math": colors.HexColor("#2f6db5"), "foundations": colors.HexColor("#2e8b57"),
                "reading-writing": colors.HexColor("#8a4fb0"), "computing": colors.HexColor("#b4561f")}
STRAND_LIGHT = {"math": colors.HexColor("#e8f0fa"), "foundations": colors.HexColor("#e6f4ec"),
                "reading-writing": colors.HexColor("#f2eaf7"), "computing": colors.HexColor("#fbece3")}
INK = colors.HexColor("#222222")
SOFT = colors.HexColor("#666666")
LINE_GRAY = colors.HexColor("#9a9a9a")
TITLE_BAR_W = 6     # the strand-colored bar beside each worksheet's title
SAY_BG = colors.HexColor("#fff4d1")
SAY_BAR = colors.HexColor("#e0a100")
SAY_INK = colors.HexColor("#1d3557")

# ----------------------------------------------------------------------------------------------- data
with open(os.path.join(K3, "assets", "picture-words.json"), encoding="utf-8") as _f:
    PICTURES = json.load(_f)["pictures"]
# The unit id's letter names its strand, which picks the worksheet's color.
STRAND_OF = {"m": "math", "f": "foundations", "r": "reading-writing", "c": "computing"}

STRAND_NAME = {"m": "Math", "f": "Foundations", "r": "Reading and writing", "c": "Computing"}


WARNINGS = []   # what test_render.py reads: a worksheet that warns does not pass


def warn(msg):
    WARNINGS.append(msg)
    print(f"warning: {msg}", file=sys.stderr)


# ----------------------------------------------------------------------------------------------- file writing
def write_if_changed(path, data):
    """Write bytes/str atomically; leave the file untouched if the content is the same."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    try:
        with open(path, "rb") as f:
            if f.read() == data:
                return False
    except FileNotFoundError:
        pass
    os.makedirs(os.path.dirname(path), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(path), prefix=".tmp-", suffix=os.path.basename(path))
    with os.fdopen(fd, "wb") as f:
        f.write(data)
    os.chmod(tmp, 0o644)  # mkstemp makes files only their owner can read
    os.replace(tmp, path)
    return True


def build_to_bytes(build_fn):
    """build_fn(path) writes a PDF to path; return its bytes."""
    fd, tmp = tempfile.mkstemp(suffix=".pdf")
    os.close(fd)
    try:
        build_fn(tmp)
        with open(tmp, "rb") as f:
            return f.read()
    finally:
        try:
            os.remove(tmp)
        except OSError:
            pass


# ----------------------------------------------------------------------------------------------- text helpers
def s(x):
    """Any JSON value as plain text."""
    if x is None:
        return ""
    if isinstance(x, bool):
        return "yes" if x else "no"
    if isinstance(x, (int, float)):
        return str(x)
    if isinstance(x, str):
        if x.startswith("pic:"):
            return f"{x[4:]} (picture)"
        return x.strip()
    if isinstance(x, list):
        return ", ".join(s(v) for v in x)
    if isinstance(x, dict):
        for k in ("text", "title", "name", "label", "word"):
            if k in x:
                t = s(x[k])
                if "author" in x:
                    t += f" by {s(x['author'])}"
                return t
        if "picture" in x:
            return f"{x['picture']} (picture)"
        return "; ".join(f"{k}: {s(v)}" for k, v in x.items())
    return str(x)


def lst(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


def pic_key(x):
    if isinstance(x, str):
        return x[4:] if x.startswith("pic:") else x
    return None


def plural(word, n):
    if n == 1 or not word:
        return word
    if word.endswith(("s", "x", "sh", "ch")):
        return word + "es"
    if word.endswith("y") and len(word) > 1 and word[-2] not in "aeiou":
        return word[:-1] + "ies"
    return word + "s"


def lesson_label(L):
    return f"{L['unit_code']} Lesson {L.get('order', '')}"


    return write_if_changed(path, build_to_bytes(build))


# Read aloud when an item has no prompt of its own.
WS_DEFAULT_PROMPT = {
    "trace-write": "Trace. Then write.",
    "count-circle": "How many? Circle the number.",
    "count-write": "How many? Write the number.",
    "word-boxes": "Say the word. Write one letter for each sound.",
    "missing-number": "What number is missing? Write it.",
    "read-sentence": "Read the sentence. Draw a picture of it.",
    "circle-picture": "Circle the pictures.",
    "match-lines": "Draw a line to match.",
    "cut-sort": "Cut out the cards. Glue each one in the right group.",
    "number-line": "Use the number line.",
    "shapes": "Look at the shapes.",
    "compare-numbers": "Circle the greater number.",
    "draw-box": "Draw a picture.",
    "fill-frame": "Fill the frame.",
}


# ----------------------------------------------------------------------------------------------- pictures
_emoji_font = None
_mem_pics = {}
_readers = {}


def _render_emoji(glyph):
    global _emoji_font
    from PIL import Image, ImageDraw, ImageFont
    if _emoji_font is None:
        _emoji_font = ImageFont.truetype(EMOJI_FONT, 109)
    img = Image.new("RGBA", (520, 220), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((20, 20), glyph, font=_emoji_font, embedded_color=True)
    box = img.getbbox()
    if not box:
        return None
    return img.crop(box)


def picture_path(key):
    """PNG path for a picture key (cached in assets/pictures), or None if there is no emoji for it."""
    key = pic_key(key)
    if not key:
        return None
    glyph = PICTURES.get(key)
    if not glyph:
        return None
    if re.fullmatch(r"[A-Za-z0-9_-]+", key):
        path = os.path.join(PIC_CACHE, key + ".png")
        if os.path.exists(path) and os.path.getsize(path) > 0:
            return path
        img = _render_emoji(glyph)
        if img is None:
            return None
        os.makedirs(PIC_CACHE, exist_ok=True)
        fd, tmp = tempfile.mkstemp(dir=PIC_CACHE, prefix=f".{key}-", suffix=".png.tmp")
        os.close(fd)
        try:
            img.save(tmp, "PNG")
            if os.path.exists(path):           # another writer got there first: keep theirs
                os.remove(tmp)
            else:
                os.replace(tmp, path)
        except Exception:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise
        return path
    if key not in _mem_pics:
        img = _render_emoji(glyph)
        if img is None:
            _mem_pics[key] = None
        else:
            fd, tmp = tempfile.mkstemp(suffix=".png")
            os.close(fd)
            img.save(tmp, "PNG")
            _mem_pics[key] = tmp
    return _mem_pics[key]


# ----------------------------------------------------------------------------------------------- worksheet drawing
WS_M = 40                       # page margin, left and right (0.56 in)
WS_BOTTOM = 34                  # baseline of the footer id line: its ink stays >= 0.4 in (28.8 pt) above the edge
CHILD_MIN_PT = 18               # smallest text she reads herself (letters, numbers, words, sentences)
KEY_PT, KEY_LEAD = 12, 14.5     # picture key for the grown-up
NOTE_PT, NOTE_LEAD = 9, 11.5    # "For the grown-up" note
ID_PT = 9                       # footer id line
LINE_BLUE = colors.HexColor("#6f8fbf")
MID_BLUE = colors.HexColor("#9fb6d9")
BASE_RED = colors.HexColor("#c0504d")
TRACE_FILL = colors.HexColor("#e2e2e2")
TRACE_STROKE = colors.HexColor("#8a8a8a")


def fit_font(text, font, size, max_w, min_size=8):
    while size > min_size and pdfmetrics.stringWidth(text, font, size) > max_w:
        size -= 0.5
    return max(size, min_size)


def fit_block(text, font, size, max_w, max_h, min_size=CHILD_MIN_PT, lead=1.15):
    """Largest size from `size` down to `min_size` at which `text`, wrapped on spaces, fits max_w x max_h.
    Never goes under min_size: if it still does not fit there, it returns min_size and the wrapped lines
    (the layouts give text labels enough room, so this is a last resort). Returns (size, lines)."""
    size = max(size, min_size)
    while True:
        lines = simpleSplit(text, font, size, max_w) or [""]
        widest = max(pdfmetrics.stringWidth(ln, font, size) for ln in lines)
        if (widest <= max_w and len(lines) * size * lead <= max_h) or size <= min_size:
            return size, lines
        size = max(min_size, size - 0.5)


def draw_block(c, text, cx, cy, font, size, max_w, max_h, min_size=CHILD_MIN_PT, lead=1.15):
    """Wrapped text centred on (cx, cy), never under min_size. Returns (size, number of lines)."""
    fs, lines = fit_block(text, font, size, max_w, max_h, min_size, lead)
    c.setFont(font, fs)
    y = cy + (len(lines) - 1) * fs * lead / 2 - fs * 0.36
    for ln in lines:
        c.drawCentredString(cx, y, ln)
        y -= fs * lead
    return fs, len(lines)


def says_more(card):
    """Is the text of a card with a picture more than the picture's name (a story event, a fact)?"""
    return bool(card.get("text")) and str(card["text"]).strip().lower() != str(card["picture"]).lower()


def label_text(label):
    """The words of a text label, or '' for a picture label."""
    if isinstance(label, dict):
        return "" if label.get("picture") else s(label.get("text"))
    if isinstance(label, str) and label.startswith("pic:"):
        return ""
    return s(label)


def word_w(label, size=CHILD_MIN_PT, font="Sans-Bold"):
    """Width of the widest word of a text label at `size`: what a card or column must hold."""
    return max([pdfmetrics.stringWidth(wd, font, size) for wd in label_text(label).split()] or [0])


def text_lines(label, w, size=CHILD_MIN_PT, font="Sans-Bold"):
    t = label_text(label)
    return len(simpleSplit(t, font, size, w)) if t else 0


def draw_picture(c, key, cx, cy, size):
    k = pic_key(key)
    path = picture_path(k)
    if path:
        # An ImageReader, not the path: reportlab names an image by a hash of what it is given, and a
        # path is different on every machine, so a worksheet drawn elsewhere would never match.
        if path not in _readers:
            _readers[path] = ImageReader(path)
        c.drawImage(_readers[path], cx - size / 2, cy - size / 2, size, size, mask="auto", preserveAspectRatio=True, anchor="c")
    else:
        # no emoji for this key: a labelled box so the page still works
        w = size
        c.saveState()
        c.setStrokeColor(SOFT)
        c.setDash(3, 2)
        c.roundRect(cx - w / 2, cy - size / 2, w, size, 6, stroke=1, fill=0)
        c.setDash()
        c.setFillColor(INK)
        # stands in for a picture, so the grown-up reads it: 12 pt at least, wrapped to the box
        draw_block(c, s(k), cx, cy, "Sans-Bold", max(12, size / 4), w - 6, size - 4, min_size=12)
        c.restoreState()


def primary_lines(c, x, base_y, w, h, mid=0.5):
    """Primary-ruled writing row: solid top, dashed middle, solid red baseline. h = baseline to top line."""
    c.saveState()
    c.setStrokeColor(LINE_BLUE)
    c.setLineWidth(1)
    c.line(x, base_y + h, x + w, base_y + h)
    c.setStrokeColor(MID_BLUE)
    c.setDash(5, 4)
    c.line(x, base_y + h * mid, x + w, base_y + h * mid)
    c.setDash()
    c.setStrokeColor(BASE_RED)
    c.setLineWidth(1.4)
    c.line(x, base_y, x + w, base_y)
    c.restoreState()


def trace_text(c, text, x, base_y, size):
    c.saveState()
    t = c.beginText()
    t.setTextRenderMode(2)
    t.setFont("Sans", size)
    c.setFillColor(TRACE_FILL)
    c.setStrokeColor(TRACE_STROKE)
    c.setLineWidth(max(0.6, size / 70))
    c.setDash(2.2, 1.8)
    t.setTextOrigin(x, base_y)
    t.textOut(text)
    c.drawText(t)
    c.restoreState()


def wrap_lines(text, font, size, w):
    return simpleSplit(text.replace("__", "_____"), font, size, w) if text else []


PROMPT_FONT, PROMPT_SIZE, PROMPT_LEAD = "Sans-Bold", 14, 18


BOX_W, BOX_H, BOX_LEAD = 40, 32, 38      # a box for a number inside a prompt: room for a five-year-old's numeral


def prompt_rows(text, w):
    """A prompt with `__` boxes, as rows of words and None (a box). A number sentence is never cut in two."""
    units = []
    for word in text.split():
        box = re.fullmatch(r"__([.,]?)", word)
        kind = "box" if box else ("math" if re.fullmatch(r"[\d+=-]+", word) else "word")
        tokens = ([None] + ([box[1]] if box[1] else [])) if box else [word]
        math = {"box", "math"}
        if units and kind in math and units[-1][0] in math and not (kind == "box" and units[-1][1][-1] is None):
            units[-1][1].extend(tokens)
            units[-1][0] = kind
        else:
            units.append([kind, tokens])
    space = pdfmetrics.stringWidth(" ", PROMPT_FONT, PROMPT_SIZE)

    def width(tokens):
        return sum(BOX_W if t is None else pdfmetrics.stringWidth(t, PROMPT_FONT, PROMPT_SIZE)
                   for t in tokens) + space * (len(tokens) - 1)
    rows, used = [[]], 0
    for _, tokens in units:
        wide = width(tokens)
        if rows[-1] and used + space + wide > w:
            rows.append([])
            used = 0
        used += (space if rows[-1] else 0) + wide
        rows[-1].extend(tokens)
    return rows


def has_boxes(text):
    return bool(re.search(r"(?<!_)__(?!_)", text or ""))


def draw_prompt(c, text, x, ytop, w):
    if has_boxes(text):
        y = ytop
        for row in prompt_rows(text, w):
            boxed = None in row
            lead = BOX_LEAD if boxed else PROMPT_LEAD
            base = y - (lead + PROMPT_SIZE * CAP_H) / 2 + (2 if boxed else 0) if boxed else y - PROMPT_SIZE
            cx = x
            c.setFont(PROMPT_FONT, PROMPT_SIZE)
            c.setFillColor(INK)
            for k, tok in enumerate(row):
                if k and tok not in (".", ","):
                    cx += pdfmetrics.stringWidth(" ", PROMPT_FONT, PROMPT_SIZE)
                if tok is None:
                    big_box(c, cx, y - lead + 3, BOX_W, BOX_H, lw=1.6)
                    cx += BOX_W
                else:
                    c.drawString(cx, base, tok)
                    cx += pdfmetrics.stringWidth(tok, PROMPT_FONT, PROMPT_SIZE)
            y -= lead
        return ytop - y + 6
    lines = wrap_lines(text, PROMPT_FONT, PROMPT_SIZE, w)
    c.setFont(PROMPT_FONT, PROMPT_SIZE)
    c.setFillColor(INK)
    y = ytop - PROMPT_SIZE
    for ln in lines:
        c.drawString(x, y, ln)
        y -= PROMPT_LEAD
    return len(lines) * PROMPT_LEAD + (6 if lines else 0)


def prompt_height(text, w):
    if has_boxes(text):
        return sum(BOX_LEAD if None in row else PROMPT_LEAD for row in prompt_rows(text, w)) + 6
    n = len(wrap_lines(text, PROMPT_FONT, PROMPT_SIZE, w))
    return n * PROMPT_LEAD + (6 if n else 0)


def grid_fit(n, w, h, max_size=80, gap_ratio=0.25):
    """Best (cols, rows, size) to fit n square pictures in w x h."""
    best = (n, 1, 0)
    for cols in range(1, max(1, n) + 1):
        rows = -(-n // cols)
        size = min(w / (cols + (cols - 1) * gap_ratio), h / (rows + (rows - 1) * gap_ratio), max_size)
        if size > best[2] + 0.01:
            best = (cols, rows, size)
    return best


def draw_picture_group(c, key, n, x, y, w, h, max_size=70):
    try:
        n = int(n)
    except (TypeError, ValueError):
        n = 0
    n = min(n, 30)
    if n <= 0:                  # none: an empty box, so that it is plain there is nothing in it
        size = min(h - 6, 90)
        big_box(c, x + (w - size * 1.6) / 2, y + (h - size) / 2, size * 1.6, size, lw=1.8)
        return
    # rows of 5 read best for counting; fall back to the best grid when 5 per row will not fit
    cols = 5 if n > 5 else n
    if n > 10:
        cols = 10 if w / 10 > h / 2.2 else 5
    rows = -(-n // cols)
    size = min(w / (cols * 1.22), h / (rows * 1.22), max_size)
    c2, r2, size2 = grid_fit(n, w, h, max_size)
    if size2 > size * 1.35:
        cols, rows, size = c2, r2, size2
    gx = size * 1.22
    gy = size * 1.22
    x0 = x + (w - (cols * gx - (gx - size))) / 2
    y0 = y + h - (h - (rows * gy - (gy - size))) / 2
    for i in range(n):
        r, col = divmod(i, cols)
        cx = x0 + col * gx + size / 2
        cy = y0 - r * gy - size / 2
        draw_picture(c, key, cx, cy, size)


def big_box(c, x, y, w, h, fill=None, dash=False, lw=2):
    c.saveState()
    c.setStrokeColor(INK)
    c.setLineWidth(lw)
    if dash:
        c.setDash(6, 4)
    if fill is not None:
        c.setFillColor(fill)
    c.roundRect(x, y, w, h, 8, stroke=1, fill=1 if fill is not None else 0)
    c.restoreState()


PHRASE_PT = 12       # a phrase on a card, which the grown-up reads aloud


def words_size(labels, size, max_w, max_h):
    """One size for all the words on a set of cards or in a matching, so none looks more important."""
    texts = [t for t in map(label_text, labels) if t]
    return min([fit_block(t, "Sans-Bold", min(size * (0.75 if len(t) <= 2 else 0.55), 30), max_w, max_h)[0]
                for t in texts] or [30])


def draw_label(c, label, cx, cy, size, max_w, max_h=None, fs=None):
    """Text or 'pic:key' label centred at (cx, cy). Text she reads is never under CHILD_MIN_PT: it wraps
    onto more lines instead of shrinking (the layouts size cards and columns for that)."""
    if isinstance(label, dict):
        if label.get("picture") and says_more(label):
            # an event or a fact: the grown-up reads the words, and the picture lets the child tell the card
            lines = simpleSplit(s(label["text"]), "Sans-Bold", PHRASE_PT, max_w)
            words_h = len(lines) * PHRASE_PT * 1.15
            pic = min(size, (max_h if max_h is not None else size) - words_h - 4)
            top = cy + (pic + words_h + 4) / 2
            draw_picture(c, label["picture"], cx, top - pic / 2, pic)
            c.setFillColor(INK)
            draw_block(c, s(label["text"]), cx, top - pic - 4 - words_h / 2, "Sans-Bold", PHRASE_PT, max_w, words_h + 2,
                       min_size=PHRASE_PT)
            return
        if label.get("picture"):
            draw_picture(c, label["picture"], cx, cy, size)
            return
        label = label.get("text", "")
    if isinstance(label, str) and label.startswith("pic:"):
        draw_picture(c, label, cx, cy, size)
        return
    t = s(label)
    c.setFillColor(INK)
    draw_block(c, t, cx, cy, "Sans-Bold", fs or min(size * (0.75 if len(t) <= 2 else 0.55), 30), max_w,
               max_h if max_h is not None else size)


# --- shapes
def draw_shape(c, kind, cx, cy, size, rotation=0):
    c.saveState()
    c.translate(cx, cy)
    if rotation:
        c.rotate(-float(rotation))
    c.setStrokeColor(INK)
    c.setFillColor(colors.white)
    c.setLineWidth(2.5)
    r = size / 2

    def poly(pts):
        p = c.beginPath()
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close()
        c.drawPath(p, stroke=1, fill=1)

    def hidden(x1, y1, x2, y2):
        c.saveState()
        c.setDash(4, 3)
        c.setLineWidth(1.5)
        c.line(x1, y1, x2, y2)
        c.restoreState()

    k = (kind or "").lower()
    if k == "circle":
        c.circle(0, 0, r * 0.95, stroke=1, fill=1)
    elif k == "square":
        a = r * 0.85
        poly([(-a, -a), (a, -a), (a, a), (-a, a)])
    elif k == "rectangle":
        poly([(-r, -r * 0.55), (r, -r * 0.55), (r, r * 0.55), (-r, r * 0.55)])
    elif k == "triangle":
        poly([(0, r * 0.95), (r * 0.95, -r * 0.7), (-r * 0.95, -r * 0.7)])
    elif k == "hexagon":
        import math
        poly([(r * 0.95 * math.cos(math.radians(60 * i)), r * 0.95 * math.sin(math.radians(60 * i))) for i in range(6)])
    elif k == "rhombus":
        poly([(-r * 0.95, -r * 0.45), (r * 0.25, -r * 0.45), (r * 0.95, r * 0.45), (-r * 0.25, r * 0.45)])
    elif k == "trapezoid":
        poly([(-r, -r * 0.5), (r, -r * 0.5), (r * 0.5, r * 0.5), (-r * 0.5, r * 0.5)])
    elif k in ("cube", "rectangular-prism"):
        w2 = r * 0.68 if k == "cube" else r * 0.8
        h2 = r * 0.68 if k == "cube" else r * 0.48
        d = r * 0.4
        ox, oy = -d / 2, -d / 2
        poly([(ox - w2, oy - h2), (ox + w2, oy - h2), (ox + w2, oy + h2), (ox - w2, oy + h2)])
        poly([(ox - w2, oy + h2), (ox + w2, oy + h2), (ox + w2 + d, oy + h2 + d), (ox - w2 + d, oy + h2 + d)])
        poly([(ox + w2, oy - h2), (ox + w2 + d, oy - h2 + d), (ox + w2 + d, oy + h2 + d), (ox + w2, oy + h2)])
        hidden(ox - w2 + d, oy - h2 + d, ox + w2 + d, oy - h2 + d)
        hidden(ox - w2 + d, oy - h2 + d, ox - w2 + d, oy + h2 + d)
        hidden(ox - w2, oy - h2, ox - w2 + d, oy - h2 + d)
    elif k == "cylinder":
        w2, h2, e = r * 0.62, r * 0.78, r * 0.22
        c.rect(-w2, -h2, 2 * w2, 2 * h2, stroke=0, fill=1)
        c.line(-w2, -h2, -w2, h2)
        c.line(w2, -h2, w2, h2)
        c.ellipse(-w2, h2 - e, w2, h2 + e, stroke=1, fill=1)
        p = c.beginPath()
        p.arc(-w2, -h2 - e, w2, -h2 + e, 180, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.saveState()
        c.setDash(4, 3)
        c.setLineWidth(1.5)
        p = c.beginPath()
        p.arc(-w2, -h2 - e, w2, -h2 + e, 0, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.restoreState()
    elif k == "cone":
        w2, e = r * 0.7, r * 0.22
        p = c.beginPath()
        p.moveTo(0, r * 0.95)
        p.lineTo(w2, -r * 0.65)
        p.arcTo(-w2, -r * 0.65 - e, w2, -r * 0.65 + e, 0, -180)
        p.close()
        c.drawPath(p, stroke=1, fill=1)
        c.saveState()
        c.setDash(4, 3)
        c.setLineWidth(1.5)
        p = c.beginPath()
        p.arc(-w2, -r * 0.65 - e, w2, -r * 0.65 + e, 0, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.restoreState()
    elif k == "sphere":
        c.circle(0, 0, r * 0.9, stroke=1, fill=1)
        c.saveState()
        c.setLineWidth(1.5)
        p = c.beginPath()
        p.arc(-r * 0.9, -r * 0.22, r * 0.9, r * 0.22, 180, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.setDash(4, 3)
        p = c.beginPath()
        p.arc(-r * 0.9, -r * 0.22, r * 0.9, r * 0.22, 0, 180)
        c.drawPath(p, stroke=1, fill=0)
        c.restoreState()
    else:
        c.setFillColor(INK)
        draw_block(c, s(kind), 0, 0, "Sans", CHILD_MIN_PT, size, size)
    c.restoreState()


SIZE_SCALE = {"small": 0.55, "medium": 0.78, "large": 1.0}


# --- layout of items whose words she reads (match-lines, cut-sort, number-line): sized so the words fit at CHILD_MIN_PT
LABEL_LINE = CHILD_MIN_PT * 1.15


def match_layout(it, w):
    """Column widths and the smallest row height (points) that keep match-lines words at CHILD_MIN_PT.
    Returns (two_rows, colw_left, colw_right, row_need)."""
    left, right = lst(it.get("left")), lst(it.get("right"))
    n = max(len(left), len(right), 1)
    if n >= 4:
        colw = w / n
        lines = max([text_lines(v, colw - 8) for v in left + right] or [0])
        return True, colw, colw, lines * LABEL_LINE + 2
    cols = []
    for side in (left, right):
        need = max([pdfmetrics.stringWidth(label_text(v), "Sans-Bold", CHILD_MIN_PT) for v in side] or [0]) + 10
        cols.append(min(max(w * 0.3, need), w * 0.46))
    lines = max([text_lines(v, cols[0] - 10) for v in left] + [text_lines(v, cols[1] - 10) for v in right] or [0])
    return False, cols[0], cols[1], lines * LABEL_LINE + 2


def cut_layout(it, w):
    """Cards per row, card rows, the smallest card-row height and the smallest mat heading height that keep
    cut-sort words at CHILD_MIN_PT. Returns (per, rows, row_need, head_need)."""
    cards, cats = lst(it.get("cards")), lst(it.get("categories"))
    n = len(cards)
    phrases = [cd for cd in cards if isinstance(cd, dict) and cd.get("picture") and says_more(cd)]
    per = 6 if n > 4 else max(n, 1)
    if phrases:
        per = 3 if n in (3, 5, 6) else min(per, 4)
    while per > 1 and w / per - 10 < max([word_w(cd) for cd in cards] or [0]):
        per -= 1
    rows = -(-n // per) if n else 0
    cw = w / max(len(cats), 1)
    lines = max([text_lines(cd, min(w / per, cw - 14) - 10) for cd in cards] or [0])
    row_need = lines * LABEL_LINE + 4 if lines else 0
    if phrases:
        inside = min(w / per, cw - 14) - 10
        row_need = max(len(simpleSplit(s(cd["text"]), "Sans-Bold", PHRASE_PT, inside)) for cd in phrases) \
            * PHRASE_PT * 1.15 + 4 + 40 + 6
    head_lines = max([text_lines(ct, cw - 24) for ct in cats] or [0])
    return per, rows, row_need, max(26, head_lines * LABEL_LINE + 4)


def cut_size(it, w, row_h):
    """With cards row_h tall: the width of a card and the height the whole item takes. Every box of the
    sort mat is tall enough for its share of the cards, so they can really be glued in it."""
    per, rows, row_need, head_need = cut_layout(it, w)
    cards = lst(it.get("cards"))
    k = max(len(lst(it.get("categories"))), 1)
    inside = w / k - 14
    widest = min(w / per, inside)
    if any(isinstance(cd, dict) and cd.get("picture") and says_more(cd) for cd in cards):
        row_h = max(row_h, row_need)
        return widest, head_need + -(-(-(-len(cards) // k)) // max(1, int(inside // widest))) * row_h + 36 + rows * row_h
    cwid = min(widest, max(row_h * 1.25, max([word_w(cd) for cd in cards] or [0]) + 12))
    while cwid < widest and max([text_lines(cd, cwid - 10) for cd in cards] or [0]) * LABEL_LINE + 4 > row_h:
        cwid = min(widest, cwid + 4)
    if not cards:
        return cwid, head_need + 100
    glued = -(-(-(-len(cards) // k)) // max(1, int(inside // cwid)))      # rows of cards in the fullest box
    return cwid, head_need + glued * row_h + 8 + 8 + 20 + rows * row_h


def number_line_layout(it, w):
    """(font size, staggered, height needed below the line) for a number line with CHILD_MIN_PT labels."""
    try:
        a, b = int(it.get("from", 0)), int(it.get("to", 10))
    except (TypeError, ValueError):
        a, b = 0, 10
    if b <= a:
        b = a + 10
    step = (w - 28 - 16) / (b - a)
    fs = CHILD_MIN_PT
    widest = max(pdfmetrics.stringWidth(str(v), "Sans-Bold", fs) for v in (a, b))
    stagger = widest > step - 4          # labels would touch: every other one drops to a second row
    below = 12 + fs + (fs * 1.1 if stagger else 0) + 4
    return fs, stagger, below


# --- item preferred heights (points); drawers fit into whatever height they are given
def item_pref_height(it, w):
    t = it.get("type")
    ph = prompt_height(s(it.get("prompt")) or WS_DEFAULT_PROMPT.get(t, ""), w)
    if t == "trace-write":
        rows = len(trace_rows(it, w, 46))
        return ph + rows * 62 + 4
    if t in ("count-circle", "count-write"):
        n = it.get("count") if isinstance(it.get("count"), int) else 5
        rows = 1 if n <= 5 else (2 if n <= 10 else 2)
        return ph + rows * 58 + (52 if t == "count-circle" else 0) + 14
    if t == "circle-picture":
        n = len(lst(it.get("pictures")))
        return ph + (90 if n <= 6 else 170)
    if t == "match-lines":
        n = max(len(lst(it.get("left"))), len(lst(it.get("right"))), 1)
        two, _, _, need = match_layout(it, w)
        return ph + (n * max(50, need + 8) if not two else max(170, 40 + 2 * (need + 12)))
    if t == "fill-frame":
        fr = it.get("frame", "ten")
        return ph + {"five": 64, "ten": 110, "double-ten": 110}.get(fr, 110)
    if t == "equation-blanks":
        return 80 + (ph if it.get("prompt") else 0)
    if t == "draw-box":
        lines = it.get("lines", 0) if isinstance(it.get("lines"), int) else 0
        return ph + (170 if not it.get("start_dots") else 0) + lines * 56
    if t == "word-boxes":
        return ph + 90
    if t == "cut-sort":
        row = max(82, cut_layout(it, w)[2])
        return ph + max(cut_size(it, w, row)[1], 140 + 26 + row)
    if t == "number-line":
        return ph + max(86, 14 + number_line_layout(it, w)[2])
    if t == "read-sentence":
        sent = s(it.get("sentence"))
        nl = len(simpleSplit(sent, "Sans", 30, w)) or 1
        return ph + nl * 54 + (64 if it.get("stars") else 160)
    if t == "shapes":
        return ph + 100
    if t == "compare-numbers":
        return ph + 96
    if t == "missing-number":
        return ph + 76
    if t == "free-text":
        return free_text_height(it, w)
    return ph + 60


def item_min_height(it, w, pref):
    """Smallest height at which the item is still comfortable for a 5-year-old. Items give up space
    toward this (stretchy ones like drawing boxes first) so that a worksheet stays on one page."""
    t = it.get("type")
    ph = prompt_height(s(it.get("prompt")) or WS_DEFAULT_PROMPT.get(t, ""), w)
    if t == "draw-box":
        lines = it.get("lines", 0) if isinstance(it.get("lines"), int) else 0
        m = ph + (90 + min(lines, 3) * 48 if not it.get("start_dots") else lines * 48)
    elif t == "read-sentence":
        nl = len(simpleSplit(s(it.get("sentence")), "Sans", 26, w)) or 1
        m = ph + nl * 44 + (48 if it.get("stars") else 100)
    elif t == "cut-sort":
        m = ph + cut_size(it, w, max(60, cut_layout(it, w)[2]))[1]
    elif t == "match-lines":
        n = max(len(lst(it.get("left"))), len(lst(it.get("right"))), 1)
        two, _, _, need = match_layout(it, w)
        m = ph + (n * max(38, need) if not two else max(130, 40 + 2 * need))
    elif t in ("count-circle", "count-write"):
        try:
            n = int(it.get("count"))
        except (TypeError, ValueError):
            n = 5
        rows = 1 if n <= 10 else 2
        m = ph + rows * 44 + (40 if t == "count-circle" else 8)
    elif t == "trace-write":
        m = ph + len(trace_rows(it, w, 46)) * 50
    elif t == "fill-frame":
        m = ph + {"five": 42, "ten": 78, "double-ten": 78}.get(it.get("frame", "ten"), 78)
    elif t == "equation-blanks":
        m = 58 + (ph if it.get("prompt") else 0)
    elif t == "word-boxes":
        m = ph + 64
    elif t == "number-line":
        m = ph + max(66, 12 + number_line_layout(it, w)[2])
    elif t in ("shapes", "compare-numbers"):
        m = ph + 66
    elif t == "missing-number":
        m = ph + 56
    elif t == "circle-picture":
        m = ph + (66 if len(lst(it.get("pictures"))) <= 6 else 124)
    else:
        m = pref
    return min(pref, m)


READ_MIN = 23      # a sentence the child reads alone is never smaller than this
LINE_MIN = 44      # a writing row under a drawing box: 30 points from line to line, and room for tails
DRAW_MIN = 72      # a box to draw in is never shorter than this (points): five-year-olds draw big


def item_floor_height(it, w, mn):
    """Hard floor: below this the item would be too small for her to use, so the worksheet
    continues on a second page instead."""
    t = it.get("type")
    ph = prompt_height(s(it.get("prompt")) or WS_DEFAULT_PROMPT.get(t, ""), w)
    if t == "trace-write":
        f = ph + len(trace_rows(it, w, 46)) * 38
    elif t == "read-sentence":
        nl = len(simpleSplit(s(it.get("sentence")), "Sans", READ_MIN, w - 10)) or 1
        f = ph + nl * READ_MIN * 1.8 + 8 + (36 if it.get("stars") else DRAW_MIN)
    elif t == "draw-box":
        lines = it.get("lines", 0) if isinstance(it.get("lines"), int) else 0
        f = ph + (DRAW_MIN if not it.get("start_dots") else 0) + min(lines, 3) * LINE_MIN
    elif t == "free-text":
        f = mn
    elif t == "number-line":
        f = ph + 10 + number_line_layout(it, w)[2]
    elif t == "match-lines":
        # her words stay at CHILD_MIN_PT, so a row never gets shorter than its words
        n = max(len(lst(it.get("left"))), len(lst(it.get("right"))), 1)
        two, _, _, need = match_layout(it, w)
        f = ph + (n * max(need, 36) if not two else 40 + 2 * max(need, 36))
    elif t == "cut-sort":
        f = ph + cut_size(it, w, max(44, cut_layout(it, w)[2]))[1]
    elif t in ("count-circle", "count-write", "circle-picture", "word-boxes", "equation-blanks", "missing-number"):
        f = ph + (mn - ph) * 0.8       # things to count, circle or write in stay large
    else:
        f = ph + (mn - ph) * 0.7
    return min(mn, f)


def item_room(it, w, pref):
    """How much more than its preferred height an item can use, when the page has room to spare: a
    larger box to draw in, or one more row to write on."""
    t = it.get("type")
    if t == "draw-box" and not it.get("start_dots"):
        return 130
    if t == "read-sentence" and not it.get("stars"):
        return 90
    if t == "trace-write":
        return 62
    return 0


FREE_PT, FREE_LEAD, READ_PT = 15, 20, 26
CHECK_LEAD = 26


def read_tokens(line):
    """A line the child reads: words, `pic:key` pictures, and None for a `__` box. Two spaces in the
    text keep a wide gap (to color, or to put a mark in)."""
    return [[None if tok == "__" else tok for tok in part.split()] for part in re.split(r" {2,}", line.strip())]


def read_width(tok, fs):
    if tok is None:
        return fs * 1.5
    if tok.startswith("pic:"):
        return fs * 1.7
    return pdfmetrics.stringWidth(tok, "Sans", fs)


def read_line_width(line, fs):
    return sum(sum(read_width(tok, fs) for tok in part) + fs * 0.32 * (len(part) - 1) for part in line) \
        + fs * 1.05 * (len(line) - 1)


def free_layout(it, w):
    """(lines of the direction, lines to read, their size, their lead)."""
    w -= 20 if it.get("grown_up") else 0
    said = [] if it.get("read") else simpleSplit(s(it.get("text")), "Sans", FREE_PT, w)
    read = [read_tokens(ln) for ln in it["read"].split("\n")] if it.get("read") else []
    fs = READ_PT
    while read and fs > CHILD_MIN_PT and max(read_line_width(ln, fs) for ln in read) > w:
        fs -= 0.5
    if read and max(read_line_width(ln, fs) for ln in read) > w:
        warn(f"a line to read is too long at {CHILD_MIN_PT} pt: {it.get('read')!r}")
    return said, read, fs, fs * 1.75


def free_text_height(it, w):
    said, read, fs, lead = free_layout(it, w)
    return ((prompt_height(s(it.get("text")), w) if read else len(said) * FREE_LEAD) + 8 + len(read) * lead + len(lst(it.get("checks"))) * CHECK_LEAD
            + (4 if it.get("checks") else 0)
            + (it.get("lines") or 0) * 50 + (36 if it.get("choices") else 0))


def draw_free_text(c, it, x, ytop, w, h):
    said, read, fs, lead = free_layout(it, w)
    if it.get("grown_up"):       # a job for the grown-up, on a tint so it is not taken for the child's
        c.setFillColor(colors.HexColor("#f1f1f1"))
        c.roundRect(x - 2, ytop - h, w + 2, h, 6, stroke=0, fill=1)
        x, w = x + 8, w - 20
        ytop -= 3
    c.setFillColor(INK)
    y = ytop - (draw_prompt(c, s(it.get("text")), x, ytop, w) if read else 0) - FREE_PT
    for ln in said:
        c.setFont("Sans", FREE_PT)
        c.drawString(x, y, ln)
        y -= FREE_LEAD
    for ln in read:
        base = y + FREE_PT - lead + fs * 0.5
        cx = x + 4
        for part in ln:
            for tok in part:
                wide = read_width(tok, fs)
                if tok is None:
                    big_box(c, cx, base - fs * 0.3, wide, fs * 1.35, lw=1.8)
                elif tok.startswith("pic:"):
                    draw_picture(c, tok, cx + wide / 2, base + fs * 0.36, wide)
                else:
                    c.setFont("Sans", fs)
                    c.setFillColor(INK)
                    c.drawString(cx, base, tok)
                cx += wide + fs * 0.32
            cx += fs * 0.73
        y -= lead
    for ln in lst(it.get("checks")):
        c.setStrokeColor(INK)
        c.setLineWidth(1.6)
        c.rect(x + 2, y - 7, 17, 17, stroke=1, fill=0)
        c.setFillColor(INK)
        c.setFont("Sans", FREE_PT)
        c.drawString(x + 28, y - 4, s(ln))
        y -= CHECK_LEAD
    choices = lst(it.get("choices"))
    for i, ch in enumerate(choices):     # words to circle, big and well apart
        c.setFont("Sans-Bold", CHILD_MIN_PT)
        c.drawCentredString(x + w * (i + 0.5) / len(choices), y - 6, s(ch))
    for i in range(it.get("lines") or 0):
        primary_lines(c, x, y - 34 - i * 50 - (36 if choices else 0), w, 31)


def trace_rows(it, w, cap):
    """Split glyphs into rows that fit width w; each row keeps ~35% blank space for her own writing."""
    size = cap / CAP_H
    glyphs = [s(g) for g in lst(it.get("glyphs"))] or [""]
    gap = size * 0.55
    rows, cur, cur_w = [], [], 0
    limit = w * 0.68
    for g in glyphs:
        gw = pdfmetrics.stringWidth(g, "Sans", size)
        if cur and cur_w + gap + gw > limit:
            rows.append(cur)
            cur, cur_w = [], 0
        cur_w += (gap if cur else 0) + gw
        cur.append(g)
    if cur:
        rows.append(cur)
    return rows


def draw_item(c, it, x, ytop, w, h, color):
    t = it.get("type")
    prompt = s(it.get("prompt")) or WS_DEFAULT_PROMPT.get(t, "")
    if t == "free-text":
        draw_free_text(c, it, x, ytop, w, h)
        return
    if t == "equation-blanks" and not it.get("prompt"):
        ph = 0
    else:
        ph = draw_prompt(c, prompt, x, ytop, w)
    top = ytop - ph
    avail = h - ph
    fn = DRAWERS.get(t)
    if fn:
        fn(c, it, x, top, w, avail, color)
    else:
        warn(f"worksheet item type {t!r} is not one the renderer knows; only its prompt was printed")


def d_trace_write(c, it, x, top, w, h, color):
    rows_n = len(trace_rows(it, w, 46))
    spare = h - rows_n * 62 >= 56             # room for one empty row to write on
    row_h = h / max(rows_n + spare, 1)
    cap = max(18, min(46, row_h * 0.74))
    size = cap / CAP_H
    rows = trace_rows(it, w, cap)
    row_h = h / max(len(rows) + spare, 1)
    if spare:
        primary_lines(c, x, top - len(rows) * row_h - (row_h - cap) * 0.3 - cap, w, cap, mid=X_H / CAP_H)
    gap = size * 0.55
    for i, row in enumerate(rows):
        base = top - i * row_h - (row_h - cap) * 0.3 - cap
        primary_lines(c, x, base, w, cap, mid=X_H / CAP_H)
        gx = x + size * 0.2
        for g in row:
            trace_text(c, g, gx, base, size)
            gx += pdfmetrics.stringWidth(g, "Sans", size) + gap


def _count_area(c, it, x, top, w, h):
    draw_picture_group(c, it.get("picture"), it.get("count", 0), x, top - h, w, h, max_size=64)


def d_count_circle(c, it, x, top, w, h, color):
    choice_h = max(CHILD_MIN_PT + 8, min(52, h * 0.3))
    _count_area(c, it, x, top, w, h - choice_h - 6)
    choices = lst(it.get("choices"))
    if not choices:
        return
    fs = max(CHILD_MIN_PT, min(34, choice_h * 0.75))
    span = min(w, len(choices) * 110)
    x0 = x + (w - span) / 2
    step = span / len(choices)
    c.setFont("Sans-Bold", fs)
    c.setFillColor(INK)
    for i, ch in enumerate(choices):
        c.drawCentredString(x0 + step * (i + 0.5), top - h + (choice_h - fs) / 2 + fs * 0.15, s(ch))


def d_count_write(c, it, x, top, w, h, color):
    box_w = min(150, w * 0.28)
    _count_area(c, it, x, top, w - box_w - 20, h - 4)
    cap = min(56, h * 0.55)
    bx = x + w - box_w
    by = top - h / 2 - cap / 2
    big_box(c, bx, by - 14, box_w, cap + 28, lw=1.5)
    primary_lines(c, bx + 10, by, box_w - 20, cap)


def d_circle_picture(c, it, x, top, w, h, color):
    pics = lst(it.get("pictures"))
    n = len(pics)
    if not n:
        return
    cols = n if n <= 6 else -(-n // 2)
    rows = -(-n // cols)
    size = min(80, w / (cols * 1.35), h / (rows * 1.15))
    gx = w / cols
    for i, p in enumerate(pics):
        r, col = divmod(i, cols)
        cx = x + gx * (col + 0.5)
        cy = top - (h / rows) * (r + 0.5)
        draw_picture(c, p, cx, cy, size)


def d_match_lines(c, it, x, top, w, h, color):
    left, right = lst(it.get("left")), lst(it.get("right"))
    n = max(len(left), len(right), 1)
    two, colw_l, colw_r, need = match_layout(it, w)
    if two:
        # four or more pairs: two rows (top and bottom) so she draws lines downward; much more compact
        colw = w / n
        size = min(56, colw * 0.8, (h - 40) / 2 * 0.95)
        size = max(size, need - 4)       # her words keep CHILD_MIN_PT
        fs = words_size(left + right, size, colw - 8, size)
        for row, items in ((0, left), (1, right)):
            for i, lab in enumerate(items):
                cx = x + colw * (i + 0.5)
                cy = top - size / 2 - 2 if row == 0 else top - h + size / 2 + 2
                draw_label(c, lab, cx, cy, size, colw - 8, fs=fs)
                dy = cy - size / 2 - 9 if row == 0 else cy + size / 2 + 9
                c.setFillColor(INK)
                c.circle(cx, dy, 4.5, stroke=0, fill=1)
        return
    row_h = h / n
    size = min(62, row_h * 0.9)
    for side, items in ((0, left), (1, right)):
        colw = colw_l if side == 0 else colw_r
        fs = words_size(items, size, colw - 10, row_h - 4)
        for i, lab in enumerate(items):
            cy = top - row_h * (i + 0.5)
            cx = x + colw / 2 if side == 0 else x + w - colw / 2
            draw_label(c, lab, cx, cy, size, colw - 10, max_h=row_h - 4, fs=fs)
            dx = x + colw + 8 if side == 0 else x + w - colw - 8
            c.setFillColor(INK)
            c.circle(dx, cy, 4.5, stroke=0, fill=1)


def d_fill_frame(c, it, x, top, w, h, color):
    fr = it.get("frame", "ten")
    num = it.get("number")
    # Dots to colour are printed when the prompt asks her to colour, or when the page's instructions
    # talk about colouring dots and the number fills the frame exactly (e.g. 5 on a five frame).
    cap = {"five": 5, "ten": 10, "double-ten": 20}.get(fr, 10)
    color_dots = bool(re.search(r"\bcolou?r", s(it.get("prompt")), re.I)) or (
        bool(re.search(r"\bcolou?r", s(it.get("_note")), re.I)) and num == cap)
    label_w = 70
    fw = w - label_w - 10
    if fr == "five":
        grids, rows, cols = 1, 1, 5
    elif fr == "double-ten":
        grids, rows, cols = 2, 2, 5
    else:
        grids, rows, cols = 1, 2, 5
    side_by_side = grids == 2
    cell = min(fw / (cols * grids + (1.4 if side_by_side else 0)), h / rows, 60)
    gw = cols * cell
    total_w = gw * grids + (cell * 1.4 if side_by_side else 0)
    gx0 = x + label_w + 10 + (fw - total_w) / 2
    gy0 = top - (h - rows * cell) / 2
    # target number
    if num is not None:
        c.setFillColor(STRAND_LIGHT.get("math"))
        c.setStrokeColor(color)
        c.setLineWidth(2)
        c.circle(x + label_w / 2, top - h / 2, min(30, h / 2 - 2), stroke=1, fill=1)
        c.setFillColor(INK)
        fs = max(CHILD_MIN_PT, min(32, h * 0.5))
        c.setFont("Sans-Bold", fs)
        c.drawCentredString(x + label_w / 2, top - h / 2 - fs * 0.36, s(num))
    k = 0
    n_dots = num if (color_dots and isinstance(num, int)) else 0
    for g in range(grids):
        ox = gx0 + g * (gw + cell * 1.4)
        c.setStrokeColor(INK)
        c.setLineWidth(2.5)
        c.rect(ox, gy0 - rows * cell, gw, rows * cell, stroke=1, fill=0)
        c.setLineWidth(1.2)
        for r in range(1, rows):
            c.line(ox, gy0 - r * cell, ox + gw, gy0 - r * cell)
        for col in range(1, cols):
            c.line(ox + col * cell, gy0, ox + col * cell, gy0 - rows * cell)
        for r in range(rows):
            for col in range(cols):
                if k < n_dots:
                    c.setLineWidth(1.6)
                    c.circle(ox + (col + 0.5) * cell, gy0 - (r + 0.5) * cell, cell * 0.33, stroke=1, fill=0)
                k += 1


def d_equation_blanks(c, it, x, top, w, h, color):
    expr = s(it.get("expression"))
    tokens = [tk for tk in re.split(r"\s+", expr.replace("?", " __ ")) if tk]
    pic = it.get("picture")
    pic_w = 0
    if pic:
        pic_w = min(64, h * 0.85)
        draw_picture(c, pic, x + pic_w / 2, top - h / 2, pic_w)
        pic_w += 20
    fs = min(42, h * 0.6)
    blank_w = fs * 1.5
    widths = [blank_w if re.fullmatch(r"_+", tk) else pdfmetrics.stringWidth(tk, "Sans-Bold", fs) for tk in tokens]
    gap = fs * 0.35
    total = sum(widths) + gap * (len(tokens) - 1)
    if total > w - pic_w:
        k = (w - pic_w) / total
        fs *= k
        blank_w *= k
        gap *= k
        widths = [wd * k for wd in widths]
        total = w - pic_w
    if fs < CHILD_MIN_PT:
        warn(f"equation {expr!r} is too long for the line at {CHILD_MIN_PT} pt; printed at {CHILD_MIN_PT} pt")
        k = CHILD_MIN_PT / fs
        fs, blank_w, gap, widths = CHILD_MIN_PT, blank_w * k, gap * k, [wd * k for wd in widths]
        total = sum(widths) + gap * (len(tokens) - 1)
    cx = x + pic_w + (w - pic_w - total) / 2
    base = top - h / 2 - fs * 0.36
    c.setFont("Sans-Bold", fs)
    c.setFillColor(INK)
    for tk, wd in zip(tokens, widths):
        if re.fullmatch(r"_+", tk):
            big_box(c, cx, base - fs * 0.28, wd, fs * 1.3, lw=2)
        else:
            c.drawString(cx, base, tk)
        cx += wd + gap


def d_draw_box(c, it, x, top, w, h, color):
    lines = it.get("lines", 0) if isinstance(it.get("lines"), int) else 0
    lines = max(0, min(lines, 3))
    line_h = max(min(52, h * 0.25), LINE_MIN) if lines else 0
    dots = it.get("start_dots")
    if dots:                    # only rows to draw along, each with a green dot where it starts
        line_h, box_h = h / max(lines, 1), -6
    else:
        box_h = h - lines * line_h - (6 if lines else 0)
        big_box(c, x, top - box_h, w, box_h, lw=1.8)
    cap = min(line_h * 0.69, 38)
    for i in range(lines):
        base = top - box_h - 6 - (i + 1) * line_h + (line_h - cap) * 0.45
        primary_lines(c, x, base, w, cap)
        if dots:
            c.setFillColor(colors.HexColor("#2e8b57"))
            c.circle(x + 7, base + cap / 2, 6, stroke=0, fill=1)


def d_word_boxes(c, it, x, top, w, h, color):
    pic = it.get("picture")
    size = min(80, h * 0.9)
    draw_picture(c, pic, x + size / 2 + 4, top - h / 2, size)
    n = it.get("boxes", 3) if isinstance(it.get("boxes"), int) else 3
    n = max(1, min(n, 6))
    bw = min(78, (w - size - 50) / n, h * 0.92)
    bx0 = x + size + 40
    by = top - h / 2 - bw / 2
    for i in range(n):
        bx = bx0 + i * bw
        c.setStrokeColor(INK)
        c.setLineWidth(2.2)
        c.rect(bx, by, bw, bw, stroke=1, fill=0)
        cap = bw * 0.58
        c.saveState()
        c.setStrokeColor(MID_BLUE)
        c.setDash(4, 3)
        c.setLineWidth(0.8)
        c.line(bx + 6, by + bw * 0.2 + cap / 2, bx + bw - 6, by + bw * 0.2 + cap / 2)
        c.setDash()
        c.setStrokeColor(BASE_RED)
        c.setLineWidth(1.2)
        c.line(bx + 6, by + bw * 0.2, bx + bw - 6, by + bw * 0.2)
        c.restoreState()


def d_cut_sort(c, it, x, top, w, h, color):
    cats = lst(it.get("categories"))
    cards = lst(it.get("cards"))
    n = len(cards)
    per, crow, row_need, head_need = cut_layout(it, w)
    # the sort mat and the cards share the space: the tallest cards that still fit in their boxes
    row_h = max(82, row_need)
    while row_h > max(30, row_need) and cut_size(it, w, row_h)[1] > h:
        row_h -= 1
    cwid = cut_size(it, w, row_h)[0]
    mat_h = h - 8 - 20 - crow * row_h if n else h - 8
    k = max(len(cats), 1)
    cw = w / k
    head_h = min(max(head_need, min(46, max(26, mat_h * 0.3))), max(mat_h - 12, 26))
    for i, cat in enumerate(cats):
        bx = x + i * cw + 4
        big_box(c, bx, top - mat_h, cw - 8, mat_h, lw=1.8)
        c.setStrokeColor(INK)
        c.setLineWidth(1)
        c.line(bx, top - head_h, bx + cw - 8, top - head_h)
        if isinstance(cat, str) and not cat.startswith("pic:"):
            c.setFillColor(INK)
            draw_block(c, cat, bx + (cw - 8) / 2, top - head_h / 2, "Sans-Bold", CHILD_MIN_PT, cw - 24, head_h - 4)
        else:
            draw_label(c, cat, bx + (cw - 8) / 2, top - head_h / 2, head_h * 0.85, cw - 20)
    if not n:
        return
    ytop = top - mat_h - 8
    c.saveState()
    c.setFont("Sans", 10)
    c.setFillColor(SOFT)
    c.drawString(x, ytop - 12, "✂  Cut out the cards on the dashed lines.")
    c.restoreState()
    rows_top = ytop - 20
    x0 = x + (w - cwid * min(per, n)) / 2
    fs = words_size(cards, min(cwid, row_h) * 0.72, cwid - 10, row_h - 6)
    for i, card in enumerate(cards):
        r, col = divmod(i, per)
        bx = x0 + col * cwid
        by = rows_top - (r + 1) * row_h
        c.saveState()
        c.setStrokeColor(SOFT)
        c.setDash(5, 3)
        c.setLineWidth(1)
        c.rect(bx, by, cwid, row_h, stroke=1, fill=0)
        c.restoreState()
        draw_label(c, card, bx + cwid / 2, by + row_h / 2, min(cwid, row_h) * 0.72, cwid - 10, max_h=row_h - 6, fs=fs)


def d_number_line(c, it, x, top, w, h, color):
    a = it.get("from", 0)
    b = it.get("to", 10)
    try:
        a, b = int(a), int(b)
    except Exception:
        a, b = 0, 10
    if b <= a:
        b = a + 10
    n = b - a
    fs, stagger, below = number_line_layout(it, w)
    # line a little above the middle, but always with room under it for her CHILD_MIN_PT numbers
    y = top - max(12, min(h * 0.55, h - below))
    x0, x1 = x + 14, x + w - 14
    c.setStrokeColor(INK)
    c.setLineWidth(2.2)
    c.line(x0 - 8, y, x1 + 8, y)
    for ax, d in ((x0 - 10, 1), (x1 + 10, -1)):
        p = c.beginPath()
        p.moveTo(ax, y)
        p.lineTo(ax + d * 10, y + 6)
        p.lineTo(ax + d * 10, y - 6)
        p.close()
        c.setFillColor(INK)
        c.drawPath(p, stroke=0, fill=1)
    step = (x1 - x0 - 16) / n
    c.setFont("Sans-Bold", fs)
    for i in range(n + 1):
        tx = x0 + 8 + i * step
        c.setLineWidth(2)
        c.line(tx, y - 9, tx, y + 9)
        drop = fs * 1.1 if (stagger and i % 2) else 0
        if drop:
            c.setLineWidth(0.8)
            c.line(tx, y - 11, tx, y - 10 - drop)    # thin leader to the dropped number
        c.drawCentredString(tx, y - 12 - fs - drop, str(a + i))


def draw_star(c, cx, cy, r):
    p = c.beginPath()
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        q = r * (1 if i % 2 == 0 else 0.45)
        (p.moveTo if i == 0 else p.lineTo)(cx + q * math.cos(a), cy + q * math.sin(a))
    p.close()
    c.setStrokeColor(INK)
    c.setLineWidth(1.4)
    c.drawPath(p, stroke=1, fill=0)


def d_read_sentence(c, it, x, top, w, h, color):
    sent = s(it.get("sentence"))
    fs = 30
    while True:
        lines = simpleSplit(sent, "Sans", fs, w - 10) or [""]
        if fs <= READ_MIN or len(lines) * fs * 1.8 <= max(h - 90, h * 0.5) \
                and (it.get("stars") or h - len(lines) * fs * 1.8 - 8 >= DRAW_MIN):
            break
        fs -= 1
    line_h = fs * 1.8
    y = top
    for ln in lines:
        base = y - line_h + fs * 0.5
        primary_lines(c, x, base, w, fs * CAP_H, mid=X_H / CAP_H)
        c.setFont("Sans", fs)
        c.setFillColor(INK)
        c.drawString(x + 8, base, ln)
        y -= line_h
    box_h = h - (top - y) - 8
    if it.get("stars"):                  # one to color for each time she reads it
        size = min(40, box_h)
        for i in range(int(it["stars"])):
            draw_star(c, x + 8 + size / 2 + i * size * 1.35, y - 6 - box_h / 2, size / 2)
        return
    if box_h > 24:
        big_box(c, x, y - 8 - box_h, w, box_h, lw=1.8)


def d_shapes(c, it, x, top, w, h, color):
    shapes = lst(it.get("shapes"))
    n = len(shapes)
    if not n:
        return
    cell = min(w / n, h, 110)
    x0 = x + (w - cell * n) / 2
    for i, shp in enumerate(shapes):
        if not isinstance(shp, dict):
            shp = {"shape": s(shp)}
        sc = SIZE_SCALE.get(shp.get("size", "medium"), 0.78)
        draw_shape(c, shp.get("shape"), x0 + cell * (i + 0.5), top - h / 2, cell * 0.86 * sc, shp.get("rotation", 0) or 0)


def _num_box(c, val, cx, cy, size, empty=False):
    big_box(c, cx - size / 2, cy - size / 2, size, size, fill=colors.HexColor("#fffbe8") if empty else None, lw=2.6 if empty else 1.8)
    if not empty:
        t = s(val)
        fs = fit_font(t, "Sans-Bold", size * 0.58, size - 8, min_size=CHILD_MIN_PT)
        c.setFont("Sans-Bold", fs)
        c.setFillColor(INK)
        c.drawCentredString(cx, cy - fs * 0.36, t)


def d_compare_numbers(c, it, x, top, w, h, color):
    size = min(86, h * 0.92)
    cy = top - h / 2
    _num_box(c, it.get("left"), x + w * 0.3, cy, size)
    _num_box(c, it.get("right"), x + w * 0.7, cy, size)


def d_missing_number(c, it, x, top, w, h, color):
    seq = lst(it.get("sequence"))
    n = len(seq)
    if not n:
        return
    size = min(68, h * 0.9, w / (n * 1.25))
    gx = size * 1.25
    x0 = x + (w - gx * n + (gx - size)) / 2
    for i, v in enumerate(seq):
        _num_box(c, v, x0 + i * gx + size / 2, top - h / 2, size, empty=v is None)


DRAWERS = {
    "trace-write": d_trace_write, "count-circle": d_count_circle, "count-write": d_count_write,
    "circle-picture": d_circle_picture, "match-lines": d_match_lines, "fill-frame": d_fill_frame,
    "equation-blanks": d_equation_blanks, "draw-box": d_draw_box, "word-boxes": d_word_boxes,
    "cut-sort": d_cut_sort, "number-line": d_number_line, "read-sentence": d_read_sentence,
    "shapes": d_shapes, "compare-numbers": d_compare_numbers, "missing-number": d_missing_number,
}


def item_pictures(it):
    keys = []
    for k in ("picture",):
        if it.get(k):
            keys.append(pic_key(it[k]))
    for p in lst(it.get("pictures")):
        keys.append(pic_key(p))
    for side in ("left", "right", "categories"):
        for v in lst(it.get(side)):
            if isinstance(v, str) and v.startswith("pic:"):
                keys.append(v[4:])
    keys += re.findall(r"pic:([\w-]+)", it.get("read") or "")
    for cd in lst(it.get("cards")):
        if isinstance(cd, dict) and cd.get("picture"):
            keys.append(pic_key(cd["picture"]))
        elif isinstance(cd, str) and cd.startswith("pic:"):
            keys.append(cd[4:])
    out = []
    for k in keys:
        if k and k not in out:
            out.append(k)
    return out



# ------------------------------------------------------------------------------- what a spec may say
# The fields each item type draws. Anything else in a spec would be left off the page, so it is a warning.
ITEM_FIELDS = {
    "trace-write": "glyphs", "count-circle": "picture count choices", "count-write": "picture count",
    "circle-picture": "pictures", "match-lines": "left right", "fill-frame": "number frame",
    "equation-blanks": "expression picture", "draw-box": "lines start_dots", "word-boxes": "picture boxes",
    "cut-sort": "categories cards", "number-line": "from to", "read-sentence": "sentence stars",
    "shapes": "shapes", "compare-numbers": "left right", "missing-number": "sequence",
    "free-text": "text read checks choices lines grown_up",
}
OPTIONAL = {"picture": ("equation-blanks",), "lines": ("draw-box", "free-text"), "choices": ("free-text",),
            "stars": ("read-sentence",), "start_dots": ("draw-box",), "read": ("free-text",), "checks": ("free-text",),
            "grown_up": ("free-text",)}
FRAME_SIZE = {"five": 5, "ten": 10, "double-ten": 20}
SHAPE_NAMES = {"circle", "square", "rectangle", "triangle", "hexagon", "rhombus", "trapezoid", "cube", "sphere",
               "cylinder", "cone", "rectangular-prism"}
POINTS_AT = re.compile(r"\b(this|these|the) (shapes?|pictures?|graph|chart|ten frame|number line)\b", re.I)


def item_faults(it):
    """What a child would miss on the page if this item were printed as it is."""
    t = it.get("type")
    if t not in ITEM_FIELDS:
        return [f"item type {t!r} is not one the renderer draws"]
    fields = ITEM_FIELDS[t].split()
    out = [f"{t} does not print the field {k!r}" for k in it if k not in fields and k not in ("type", "prompt")]
    out += [f"{t} needs {k!r}" for k in fields if it.get(k) in (None, "", []) and t not in OPTIONAL.get(k, ())]
    out += [f"there is no picture for {k!r}, so its name would print instead" for k in item_pictures(it) if k not in PICTURES]
    for shp in lst(it.get("shapes")):
        shp = shp if isinstance(shp, dict) else {"shape": shp}
        if shp.get("shape") not in SHAPE_NAMES:
            out.append(f"there is no drawing for the shape {shp.get('shape')!r}")
        if shp.get("size", "medium") not in SIZE_SCALE:
            out.append(f"shape size {shp.get('size')!r} is not small, medium or large")
    if t == "fill-frame":
        size = FRAME_SIZE.get(it.get("frame"))
        if not size:
            out.append(f"there is no frame called {it.get('frame')!r}")
        elif not isinstance(it.get("number"), int) or not 0 <= it["number"] <= size:
            out.append(f"{it.get('number')!r} does not fit a frame of {size}")
    if t in ("count-circle", "count-write") and not (isinstance(it.get("count"), int) and 0 <= it["count"] <= 30):
        out.append(f"count {it.get('count')!r} is not a number of pictures from 0 to 30")
    if t == "count-circle" and it.get("count") not in lst(it.get("choices")):
        out.append(f"the count {it.get('count')!r} is not one of the choices")
    if t == "word-boxes" and it.get("boxes") not in range(1, 7):
        out.append(f"{it.get('boxes')!r} sound boxes: 1 to 6 print")
    if t == "draw-box" and it.get("lines", 0) not in range(4):
        out.append(f"{it.get('lines')!r} writing lines: 0 to 3 print")
    if t == "missing-number" and None not in lst(it.get("sequence")):
        out.append("no number is missing")
    if t == "equation-blanks" and "__" not in s(it.get("expression")):
        out.append("the equation has no blank")
    # a prompt that points at a drawing, on an item that only prints words or an empty box
    words = f"{s(it.get('prompt'))} {s(it.get('text'))}"
    points = POINTS_AT.search(words) if t in ("free-text", "draw-box", "read-sentence", "trace-write") else None
    if points and not re.search(r"\b(draw|make|publish)", words, re.I):
        out.append(f"it says {points.group(0)!r} but nothing is drawn")
    return out


def check_spec(L):
    for ws in lst((L.get("printable") or {}).get("worksheets")):
        for i, it in enumerate(lst(ws.get("items")), 1):
            for fault in item_faults(it):
                warn(f"{L.get('id')}: worksheet item {i}: {fault}")


def _footer_parts(ws, items, numbers, W):
    """Lines of the grown-up's note and of the picture key for one page."""
    note = s(ws.get("instructions_parent"))
    note_lines = simpleSplit("For the grown-up: " + note, "Sans", NOTE_PT, W) if note else []
    keys = []
    for i, it in zip(numbers, items):
        ks = item_pictures(it)
        if it.get("count") == 0 or any(isinstance(cd, dict) and cd.get("picture") and says_more(cd) for cd in lst(it.get("cards"))):
            continue             # nothing is shown, or the words are on the card
        if ks:
            keys.append(f"{i}. " + ", ".join(ks))
    key_lines = simpleSplit("Pictures: " + "   ".join(keys), "Sans", KEY_PT, W) if keys else []
    return note_lines, key_lines


def _footer_height(note_lines, key_lines):
    """Top of the footer band (points above the page edge). The id line sits at WS_BOTTOM, so every
    footer line, and the items above it, stay at least 0.4 in from the bottom edge."""
    return (WS_BOTTOM + 10 + len(note_lines) * NOTE_LEAD + len(key_lines) * KEY_LEAD
            + (KEY_PT - NOTE_PT if key_lines else 0))


def _ws_footer(c, L, ws, items, numbers, x0, x1):
    note_lines, key_lines = _footer_parts(ws, items, numbers, x1 - x0)
    foot_h = _footer_height(note_lines, key_lines)
    c.setStrokeColor(colors.HexColor("#bbbbbb"))
    c.setLineWidth(0.6)
    c.line(x0, foot_h + 4, x1, foot_h + 4)
    yy = foot_h - 8
    c.setFont("Sans", NOTE_PT)
    c.setFillColor(SOFT)
    for ln in note_lines:
        c.drawString(x0, yy, ln)
        yy -= NOTE_LEAD
    if key_lines:
        yy -= KEY_PT - NOTE_PT
    c.setFont("Sans", KEY_PT)
    for ln in key_lines:
        c.drawString(x0, yy, ln)
        yy -= KEY_LEAD
    c.setFont("Sans", ID_PT)
    c.drawString(x0, WS_BOTTOM, f"Kindergarten · {STRAND_NAME[s(L.get('id'))[3:4]]} · {lesson_label(L)} · {s(L.get('title'))}")
    c.drawRightString(x1, WS_BOTTOM, s(L.get("id")))
    return foot_h


def _ws_header(c, L, ws, color, x0, x1, cont=False):
    """The shared worksheet header (same look as grades 1 to 8): gray Name and Date lines, then the
    title, left-aligned in ink beside a short bar in the strand's color."""
    c.setFont("Sans", 13)
    c.setFillColor(SOFT)
    y = PAGE_H - 44
    c.drawString(x0, y, "Name")
    c.setLineWidth(1)
    c.setStrokeColor(LINE_GRAY)
    c.line(x0 + 44, y - 2, x0 + 330, y - 2)
    c.drawString(x0 + 352, y, "Date")
    c.line(x0 + 388, y - 2, x1, y - 2)
    title = (s(ws.get("title")) or s(L.get("title"))) + (" (continued)" if cont else "")
    tx = x0 + TITLE_BAR_W + 10
    fs = fit_font(title, "Sans-Bold", 26, x1 - tx, min_size=13 if cont else CHILD_MIN_PT)
    base = PAGE_H - 82
    c.setFillColor(color)
    c.roundRect(x0, base - 2, TITLE_BAR_W, fs * CAP_H + 4, TITLE_BAR_W / 2, stroke=0, fill=1)
    c.setFont("Sans-Bold", fs)
    c.setFillColor(INK)
    c.drawString(tx, base, title)


SPLIT_BELOW = 1.0    # if items would have to go below their hard floor, continue on a second page


def _use_room(items, w, heights, gap, avail, usual_gap=22):
    """A page with room to spare gives it to what the child draws and writes, before the gaps."""
    spare = avail - sum(heights) - usual_gap * max(len(heights) - 1, 0)
    room = [item_room(it, w, hgt) for it, hgt in zip(items, heights)]
    for k, it in enumerate(items):       # a whole row to write on, or none
        if it.get("type") == "trace-write":
            if spare >= room[k]:
                heights[k] += room[k]
                spare -= room[k]
            room[k] = 0
    total = sum(room)
    if spare > 0 and total:
        heights = [hgt + rm * min(1, spare / total) for hgt, rm in zip(heights, room)]
    left = (avail - sum(heights)) / max(len(heights) - 1, 1)
    return heights, max(10, min(58, left)) if len(heights) > 1 else gap


def _fit_heights(prefs, mins, floors, avail, min_gap=10):
    """Heights and gap for the items of one page. Items shrink from their preferred size toward their
    comfortable minimum (stretchy ones like drawing boxes first), then toward their hard floor.
    Returns (heights, gap, fits)."""
    n = len(prefs)
    room = avail - min_gap * max(n - 1, 0)
    total = sum(prefs) + min_gap * max(n - 1, 0)
    if total <= avail or not prefs:
        gap = min_gap + (min(48, (avail - total) / max(n - 1, 1)) if n > 1 else 0)
        return list(prefs), gap, True
    if sum(mins) <= room:
        over = sum(prefs) - room
        give = [p - m for p, m in zip(prefs, mins)]
        tg = sum(give)
        return [p - g * over / tg for p, g in zip(prefs, give)], min_gap, True
    if sum(floors) <= room:
        span = sum(mins) - sum(floors)
        t = (room - sum(floors)) / span if span > 0 else 1
        return [f + (m - f) * t for m, f in zip(mins, floors)], min_gap, True
    k = room / max(sum(floors), 1)
    return [f * k for f in floors], min_gap, k >= SPLIT_BELOW


def draw_worksheet(c, L, ws):
    """Draw one worksheet: one page, or two if its items would otherwise have to shrink too far."""
    strand = L.get("strand", "math")
    color = STRAND_COLOR.get(strand, STRAND_COLOR["math"])
    x0, x1 = WS_M, PAGE_W - WS_M
    items = [it for it in lst(ws.get("items")) if isinstance(it, dict)]
    ix = x0 + 34
    iw = x1 - ix
    prefs = [item_pref_height(it, iw) for it in items]
    mins = [item_min_height(it, iw, p) for it, p in zip(items, prefs)]
    floors = [item_floor_height(it, iw, m) for it, m in zip(items, mins)]
    top = PAGE_H - 96
    # footer height depends on the page's items; use the footer for all items for the split decision
    est_avail = top - 10 - _footer_height(*_footer_parts(ws, items, range(1, len(items) + 1), x1 - x0))
    pages = [list(range(len(items)))]
    if not _fit_heights(prefs, mins, floors, est_avail)[2]:
        n = len(items)
        if n >= 2 and all(_fit_heights(prefs[a:b], mins[a:b], floors[a:b], est_avail)[2]
                          for a, b in ((0, n // 2), (n // 2, n))):
            # two pages, split where the two halves are most even, and never between a story and its question
            def leads_on(it):
                return it.get("type") == "free-text" and bool(re.match(r"(Story|Before)\b", s(it.get("text"))))
            best = min(range(1, n), key=lambda i: (leads_on(items[i - 1]), max(sum(mins[:i]), sum(mins[i:]))))
            pages = [list(range(best)), list(range(best, n))]
        else:
            pages, cur, used = [], [], 0
            for i, m in enumerate(floors):
                if cur and used + m + 10 > est_avail:
                    pages.append(cur)
                    cur, used = [], 0
                cur.append(i)
                used += m + 10
            if cur:
                pages.append(cur)
    for pno, idx in enumerate(pages):
        if pno:
            c.showPage()
        _ws_header(c, L, ws, color, x0, x1, cont=pno > 0)
        foot_h = _ws_footer(c, L, ws, [items[i] for i in idx], [i + 1 for i in idx], x0, x1)
        avail = top - (foot_h + 10)
        heights, gap, _ = _fit_heights([prefs[i] for i in idx], [mins[i] for i in idx], [floors[i] for i in idx], avail)
        heights, gap = _use_room([items[i] for i in idx], iw, heights, gap, avail)
        y = top
        for j, (i, hgt) in enumerate(zip(idx, heights)):
            it = items[i]
            c.setFillColor(color)
            c.circle(x0 + 12, y - 11, 11, stroke=0, fill=1)
            c.setFillColor(colors.white)
            c.setFont("Sans-Bold", 14)
            c.drawCentredString(x0 + 12, y - 16, str(i + 1))
            c.saveState()
            try:
                draw_item(c, dict(it, _note=s(ws.get("instructions_parent"))), ix, y, iw, hgt, color)
            except Exception as e:
                warn(f"{L.get('id')}: worksheet item {i + 1} ({it.get('type')}) could not be drawn: {e}")
            c.restoreState()
            if j < len(idx) - 1:
                c.saveState()
                c.setStrokeColor(colors.HexColor("#e3e3e3"))
                c.setLineWidth(0.6)
                c.line(ix, y - hgt - gap / 2, x1, y - hgt - gap / 2)
                c.restoreState()
            y -= hgt + gap


def render_worksheet_pdf(L, path):
    wss = [w for w in lst((L.get("printable") or {}).get("worksheets")) if isinstance(w, dict)]
    if not wss:
        return False
    check_spec(L)

    def build(tmp):
        c = rl_canvas.Canvas(tmp, pagesize=letter, invariant=1)
        c.setTitle(f"{s(L.get('id'))} worksheet: {s(wss[0].get('title'))}")
        c.setAuthor("K3 home learning program")
        c.setCreator("k3 tools/render.py")
        for ws in wss:
            draw_worksheet(c, L, ws)
            c.showPage()
        c.save()
    return write_if_changed(path, build_to_bytes(build))



# ----------------------------------------------------------------------------------------------- driver
def load_lessons(units_dir):
    """Every lesson under units_dir, in course order, with its unit's code and strand."""
    out = {}
    for unit_json in sorted(glob.glob(os.path.join(units_dir, "*", "unit.json"))):
        if re.match(r"[sh]\d\d-", os.path.basename(os.path.dirname(unit_json))):
            continue  # science and history: tools/worksheets/render.py draws those
        with open(unit_json, encoding="utf-8") as f:
            unit = json.load(f)
        uid = unit["id"]
        code = uid.replace("k3-", "").upper()
        folder = os.path.dirname(unit_json)
        for f in sorted(glob.glob(os.path.join(folder, "lessons", "*.json"))):
            try:
                with open(f, encoding="utf-8") as fh:
                    d = json.load(fh)
            except Exception as e:
                warn(f"skipping {os.path.relpath(f, units_dir)}: cannot parse ({e})")
                continue
            if not isinstance(d, dict) or not isinstance(d.get("id"), str):
                warn(f"skipping {os.path.relpath(f, units_dir)}: no id")
                continue
            out[d["id"]] = {"id": d["id"], "title": d.get("title"), "order": d.get("order"), "unit": uid,
                            "unit_code": code, "strand": STRAND_OF.get(code[:1].lower(), "math"),
                            "printable": d.get("printableSpec") or {}}
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Render K3 worksheets.")
    ap.add_argument("ids", nargs="*", help="lesson ids to render (default: all)")
    ap.add_argument("--units-dir", default=os.path.join(K3, "units"))
    ap.add_argument("--out", default=K3, help="output root (default: the k3 folder)")
    a = ap.parse_args(argv)
    out_root = os.path.abspath(a.out)
    lessons = load_lessons(a.units_dir)
    targets = a.ids or list(lessons)
    ok, failed = [], []
    for lid in targets:
        L = lessons.get(lid)
        if not L:
            warn(f"lesson {lid} not found (or could not be parsed)")
            failed.append(lid)
            continue
        try:
            ch = render_worksheet_pdf(L, os.path.join(out_root, "printables", "lessons", f"{lid}.pdf"))
            ok.append(lid)
            print(f"{lid}: {'updated' if ch else 'unchanged'}")
        except Exception as e:
            failed.append(lid)
            warn(f"{lid}: render failed: {e}")
            traceback.print_exc(limit=3)
    print(f"\n{len(ok)} lessons rendered" + (f", {len(failed)} failed: {', '.join(failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
