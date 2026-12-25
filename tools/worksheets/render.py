#!/usr/bin/env python3
"""Grades 1 to 8 worksheets: each lesson's printable spec -> the child's worksheet PDF.

Run from anywhere (paths are relative to the repo):
    python3 -I tools/worksheets/render.py                     render every grade 1 to 8 lesson's worksheet
    python3 -I tools/worksheets/render.py g1 g3               render these grades only
    python3 -I tools/worksheets/render.py g1-m01-l01 ...      render these lessons only
Options:
    --content DIR       read levels from DIR/<level>/units/... instead of the repo's content folder (for testing)
    --out DIR           write DIR/<level>/printables/lessons/<id>.pdf instead of into the content folder

Reads content/<level>/units/<unit>/unit.json, the lesson JSON (its printableSpec.worksheets, written as
tools/worksheets/README.md says) and the lesson's teacher's edition (for passage items, which print the
lesson's Reading passage). Writes content/<level>/printables/lessons/<id>.pdf, the path the lesson lists in
printablePdfs. Files are only rewritten when their content changes, and reportlab runs in invariant mode,
so a second run changes nothing.
"""
import argparse, glob, json, math, os, re, sys, tempfile, traceback

from reportlab import rl_config
rl_config.invariant = 1          # fixed dates/ids in PDFs -> byte-identical reruns
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas as rl_canvas

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
CONTENT = os.path.join(REPO, "content")
LEVELS = ["k3", "g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"]
PAGE_W, PAGE_H = letter
INCH = 72.0

# The project's own copy, so a page comes out the same on every computer.
FONT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "packages", "printables", "assets", "fonts")
pdfmetrics.registerFont(TTFont("Sans", os.path.join(FONT_DIR, "DejaVuSans.ttf")))
pdfmetrics.registerFont(TTFont("Sans-Bold", os.path.join(FONT_DIR, "DejaVuSans-Bold.ttf")))
pdfmetrics.registerFont(TTFont("Serif", os.path.join(FONT_DIR, "DejaVuSerif.ttf")))
pdfmetrics.registerFont(TTFont("Serif-Bold", os.path.join(FONT_DIR, "DejaVuSerif-Bold.ttf")))
pdfmetrics.registerFont(TTFont("Reader", os.path.join(FONT_DIR, "Andika-Regular.ttf")))      # letters shaped for new readers
pdfmetrics.registerFont(TTFont("Reader-Bold", os.path.join(FONT_DIR, "Andika-Bold.ttf")))
PICTURES = os.path.join(CONTENT, "k3", "assets", "pictures")

# The unit code's letter names its strand, which picks the worksheet's color.
STRAND = {"m": "Math", "f": "Foundations", "r": "Reading", "w": "Writing", "l": "Language",
          "s": "Science", "h": "History"}
COLOR = {"m": colors.HexColor("#2f6db5"), "f": colors.HexColor("#2e8b57"), "r": colors.HexColor("#8a4fb0"),
         "w": colors.HexColor("#b4561f"), "l": colors.HexColor("#1f7a8c"),
         "s": colors.HexColor("#0f766e"), "h": colors.HexColor("#9a5b13")}
LIGHT = {"m": colors.HexColor("#e8f0fa"), "f": colors.HexColor("#e6f4ec"), "r": colors.HexColor("#f2eaf7"),
         "w": colors.HexColor("#fbece3"), "l": colors.HexColor("#e3f2f5"),
         "s": colors.HexColor("#e2f3f1"), "h": colors.HexColor("#f8eddd")}
INK = colors.HexColor("#222222")
SOFT = colors.HexColor("#666666")
RULE = colors.HexColor("#9a9a9a")
FAINT = colors.HexColor("#cfcfcf")
GUIDE = colors.HexColor("#b4b4b4")   # the middle and top of a primary writing line
SHADE = colors.HexColor("#bcbcbc")
TITLE_BAR_W = 5     # the strand-colored bar beside each worksheet's title

# Sizes by grade: text the child reads, equations, passages, the writing line's height, and whether
# writing lines have a dashed midline (grades 1 and 2 write on primary-style lines). `tail` is the room under
# each primary line for the tails of g, p and y, and `fill` what a line with a blank to write in adds to its height.
SIZES = {
    0: dict(text=18, eq=22, passage=19, line=40, tail=12, fill=12, primary=True),
    1: dict(text=16, eq=20, passage=18.5, line=36, tail=11, fill=12, primary=True),
    2: dict(text=15, eq=18, passage=16.5, line=31, tail=9, fill=11, primary=True),
    3: dict(text=14, eq=17, passage=13, line=27, primary=False),
    4: dict(text=13, eq=16, passage=12.5, line=25, primary=False),
    5: dict(text=13, eq=16, passage=12.5, line=25, primary=False),
    6: dict(text=12.5, eq=15, passage=12, line=24, primary=False),
    7: dict(text=12, eq=15, passage=11.5, line=23, primary=False),
    8: dict(text=12, eq=15, passage=11.5, line=23, primary=False),
}
YOUNG = 2                     # up to this grade a page is never shrunk to save paper, and its pages are filled alike
MARGIN_X = 0.6 * INCH
TOP = PAGE_H - 0.5 * INCH
FOOT_Y = 0.45 * INCH          # baseline of the lowest footer line
FOOT_TOP = FOOT_Y + 26        # items stay above this
POEM_SHORT = 20               # a poem of up to this many lines has every line numbered
GUTTER = 30                   # room for the item number
CARRY = 0.3 * INCH            # room above a column sum for carried and regrouped figures
GAP = 14                      # space between items
NOTE_PT = 9

# Items that are numbered: they match the Day 2: Practice list one for one, so its answer key fits.
NUMBERED = {"problem", "equation", "vertical", "choice", "oral", "write", "match"}
UNNUMBERED = {"passage", "info"}
VISUALS = {"number-line", "double-number-line", "box-plot", "spinner", "figure", "fraction", "array", "grid", "clock", "base-ten", "table", "bar-graph",
           "picture-graph", "line-plot", "shapes", "coordinate", "coins", "ruler", "card", "angle"}


WARNINGS = []


def warn(msg):
    WARNINGS.append(msg)
    print(f"warning: {msg}", file=sys.stderr)


# ----------------------------------------------------------------------------------------------- files
def write_if_changed(path, data):
    """Write bytes atomically; leave the file untouched if the content is the same."""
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


def s(x):
    if x is None:
        return ""
    if isinstance(x, float) and x.is_integer():
        return str(int(x))
    return str(x)


def num(x, default=0.0):
    try:
        return float(x)
    except (TypeError, ValueError):
        return default


# ----------------------------------------------------------------------------------------------- rich text
BLANK_RE = re.compile(r"_{3,}")
GLUE = "\ue000"          # a space a line may not break at; drawn as a space
UNITS = (r"(?:mm|cm|m|km|in|ft|yd|mi|g|kg|mg|oz|lb|L|mL|s|min|h|\u00b0[CF]|square|cubic|percent|million|billion)(?![\w'])")
FORMULA = re.compile(r"\b(?:H2O2|H2O|CO2|O2|H2|N2|NH3|CH4|NaHCO3|C12H22O11|C6H12O6)\b")
TERM = r"[\d)\u25a1_]|(?<![A-Za-z'])[A-Za-z]"


SLANT = 0.2                                              # how far slanted words lean


def tidy(text):
    """Text as it should be set: a true minus sign, small figures in formulas, and a number kept on one line
    with its fraction or its unit, and a pair of coordinates with itself."""
    text = s(text)
    text = re.sub(rf"((?:{TERM})) - (?=\$?(?:[\d(\u25a1_]|[A-Za-z](?![A-Za-z'])))", "\\1 \u2212 ", text)
    text = re.sub(r"(?<![\w)\-/.])-(?=\d)", "\u2212", text)
    text = FORMULA.sub(lambda m: m.group(0).translate(str.maketrans("0123456789", "\u2080\u2081\u2082\u2083\u2084\u2085\u2086\u2087\u2088\u2089")), text)
    text = re.sub(r"(?<=\d) (?=\d+/\d)", GLUE, text)
    text = re.sub(rf"(?<=\d) (?={UNITS})", GLUE, text)
    text = re.sub(r"\([\w.$]{1,6} [+\u2212\u00d7\u00f7] [\w.$]{1,6}\)", lambda m: m.group(0).replace(" ", GLUE), text)
    text = re.sub(r"(?<![\w'])([A-Za-z]) = (?=\S)", rf"\1{GLUE}={GLUE}", text)
    return re.sub(r"\([^()\s,]{1,8}, [^()\s,]{1,8}\)", lambda m: m.group(0).replace(" ", GLUE) if re.search(r"\d|\([a-z], [a-z]\)", m.group(0)) else m.group(0), text)


def tokens(text):
    """Text -> [(kind, value, style)]: kind is 'word', 'blank' (a write-in line) or 'space'; style is 1 for **bold**,
    2 for *slanted* and 3 for both. Only a passage prints the slant; everywhere else it stays upright."""
    text = tidy(s(text).replace("—", ", "))
    out = []
    bold = 0
    for part in re.split(r"(\*\*)", text):
        if part == "**":
            bold ^= 1
            continue
        part = re.sub(r"(?<![\w*])\*(?!\s)([^*]+?)\*(?!\w)", "\x01\\1\x02", part)
        bold &= 1
        for m in re.finditer(r"[\x01\x02]|_{3,}|\s+|[^\s_\x01\x02]+(?:_(?!__)[^\s_\x01\x02]*)*|_{1,2}", part):
            t = m.group(0)
            if t in "\x01\x02":
                bold = bold | 2 if t == "\x01" else bold & 1
            elif t.isspace():
                out.append(("space", " ", bold))
            elif BLANK_RE.fullmatch(t):
                out.append(("blank", min(200, 24 * len(t)), bold))
            else:
                out.append(("word", t.replace(GLUE, " "), bold))
    return out


def tok_w(t, size, fam="Sans"):
    kind, val, bold = t
    if kind == "blank":
        return val * size / 14
    if kind == "indent":
        return val
    return pdfmetrics.stringWidth(val, f"{fam}-Bold" if bold & 1 else fam, size)


TICKED = re.compile(r"_{3,}\s+(?=\([a-z0-9]\)|[A-Ha-h][.)]|\d{1,2}[.)])")
LISTED = re.compile(r"(\d{1,2}[.)]|[\u2022*-]|\([a-z0-9]\)|[A-Ha-h][.)])\s+")


def wrap(text, size, width, fam="Sans"):
    """Rich text -> lines, each a list of tokens (no leading or trailing spaces). Newlines start a line.
    A numbered or bulleted line that wraps goes on under its own words, not under its number."""
    lines = []
    for para in s(text).split("\n"):
        cur, w = [], 0.0
        mark = LISTED.match(para.lstrip())
        hang = pdfmetrics.stringWidth(mark.group(1) + " ", fam, size) if mark else 0
        blank = TICKED.match(para.lstrip())
        if blank:                                # "___ (a) A sentence to mark"
            rest = para.lstrip()[blank.end():]
            hang = sum(tok_w(z, size, fam) for z in tokens(blank.group(0) + rest.split()[0] + " "))
        for t in tokens(para):
            tw = tok_w(t, size, fam)
            if t[0] == "space":
                if cur:
                    cur.append(t)
                    w += tw
                continue
            if cur and w + tw > width:
                stuck = []                       # what touches this word, such as a quotation mark, comes with it
                while cur and cur[-1][0] in ("word", "blank"):
                    stuck.insert(0, cur.pop())
                if not any(z[0] in ("word", "blank") for z in cur):
                    cur, stuck = cur + stuck, []
                while cur and cur[-1][0] == "space":
                    cur.pop()
                lines.append(cur)
                cur, w = ([("indent", hang, False)], hang) if hang else ([], 0.0)
                cur += stuck
                w += sum(tok_w(z, size, fam) for z in stuck)
            cur.append(t)
            w += tw
        while cur and cur[-1][0] == "space":
            cur.pop()
        lines.append(cur)
    return lines


def line_w(line, size):
    return sum(tok_w(t, size) for t in line)


def draw_line(c, line, x, y, size, color=INK, font_family="Sans"):
    for t in line:
        kind, val, bold = t
        tw = tok_w(t, size, font_family)
        if kind == "word":
            font = f"{font_family}-Bold" if bold & 1 else font_family
            c.setFont(font, size)
            c.setFillColor(color)
            if bold & 2 and font_family != "Sans":      # stage directions, titles of books and words from other languages
                t_ = c.beginText()
                t_.setFont(font, size)
                t_.setTextTransform(1, 0, SLANT, 1, x, y)
                t_.textOut(val)
                c.drawText(t_)
            else:
                c.drawString(x, y, val)
        elif kind == "blank":
            c.setStrokeColor(INK)
            c.setLineWidth(0.9)
            c.line(x + 2, y - 3, x + tw - 2, y - 3)
        x += tw
    return x


def fill_room(lines, fill):
    """The room above each line: `fill` where there is a blank to write in, but not on the first, which has the gap over it."""
    return [fill if k and any(t[0] == "blank" for t in ln) else 0 for k, ln in enumerate(lines)]


def text_height(text, size, width, lead=1.32, fill=0):
    lines = wrap(text, size, width)
    return len(lines) * size * lead + sum(fill_room(lines, fill))


def draw_text(c, text, x, top, size, width, lead=1.32, color=INK, fill=0):
    """Draw wrapped rich text with its first line's top at `top`; return the y under the last line."""
    y = top
    lines = wrap(text, size, width)
    for ln, room in zip(lines, fill_room(lines, fill)):
        y -= size * lead + room
        draw_line(c, ln, x, y + size * (lead - 1) + size * 0.22, size, color)
    return y


def fit_size(text, font, size, width, min_size=7):
    while size > min_size and pdfmetrics.stringWidth(text, font, size) > width:
        size -= 0.5
    return size


# ----------------------------------------------------------------------------------------------- writing lines
def writing_lines(c, x, top, w, n, g):
    """n writing lines under `top`. Grades 1 and 2 get a dashed midline."""
    h, tail = SIZES[g]["line"], SIZES[g].get("tail", 0)
    for i in range(n):
        base = top - (i + 1) * h - i * tail + 4
        c.setStrokeColor(RULE)
        c.setLineWidth(0.8)
        c.setDash()
        c.line(x, base, x + w, base)
        if SIZES[g]["primary"]:
            c.setStrokeColor(GUIDE)
            c.setLineWidth(0.6)
            c.setDash(3, 3)
            c.line(x, base + h * 0.42, x + w, base + h * 0.42)
            c.setDash()
            c.line(x, base + h * 0.84, x + w, base + h * 0.84)
    c.setDash()


def lines_height(n, g):
    return n * SIZES[g]["line"] + max(0, n - 1) * SIZES[g].get("tail", 0)


def answer_box(c, x, y_top, w, h):
    c.setStrokeColor(INK)
    c.setLineWidth(1.1)
    c.setFillColor(colors.white)
    c.roundRect(x, y_top - h, w, h, 4, stroke=1, fill=1)


# ----------------------------------------------------------------------------------------------- equations
FRAC_RE = re.compile(r"^(\(?)(\d+)/(\d+)([).,;:]?)$")
BOXES = {"__", "___", "____", "?", "□"}


# "___ / 8", "3 / ?": a fraction with a part to write in, stacked like every other fraction
FRAC_BLANK_RE = re.compile(r"(?<!\S)(_{2,}|\?|\u25a1|\d+)\s*/\s*(_{2,}|\?|\u25a1|\d+)(?!\S)")


def eq_parts(expr):
    out = []
    expr = FRAC_BLANK_RE.sub(lambda m: m.group(0) if m.group(1).isdigit() and m.group(2).isdigit()
                             else "\u2044".join(z if z.isdigit() else "?" for z in m.groups()), s(expr))
    for t in re.sub(r"(?<=[\d)\s])-(?=[\s\d(])", "\u2212", s(expr)).split():
        if t in BOXES or BLANK_RE.fullmatch(t):
            out.append(("box", None))
            continue
        if "\u2044" in t:
            out.append(("fracbox", t.split("\u2044")))
            continue
        m = FRAC_RE.match(t)
        if m:
            if m.group(1):
                out.append(("text", m.group(1)))
            out.append(("frac", (m.group(2), m.group(3))))
            if m.group(4):
                out.append(("text", m.group(4)))
        else:
            out.append(("text", t))
    return out


def box_w(size):
    return max(size * 2.6, 52)       # wide enough for a handwritten 12,000


def has_fraction(expr):
    return any(kind in ("frac", "fracbox") for kind, _ in eq_parts(expr))


def frac_box(size):
    """(width, height) of the box in a fraction with a part to write in."""
    return max(size * 2.2, 38), size * 1.6


def eq_reach(expr, size, tall=False):
    """How far an equation goes above and below its middle, where fraction lines and signs sit."""
    parts = eq_parts(expr)
    up = down = size * (1.25 if tall or has_fraction(expr) else 0.9)
    for kind, v in parts:
        if kind == "fracbox":
            up = max(up, frac_box(size)[1] + 4 if v[0] == "?" else 0)
            down = max(down, frac_box(size)[1] + 3 if v[1] == "?" else 0)
    return up, down


def eq_size(expr, size, tall=False):
    """(width, height). `tall` gives the boxes room for a fraction when only the line above shows one."""
    parts = eq_parts(expr)
    gap = size * 0.32
    w = 0.0
    for kind, v in parts:
        if kind == "box":
            w += box_w(size)
        elif kind == "frac":
            w += max(pdfmetrics.stringWidth(v[0], "Sans", size * 0.78), pdfmetrics.stringWidth(v[1], "Sans", size * 0.78)) + 6
        elif kind == "fracbox":
            w += frac_box(size)[0]
        else:
            w += pdfmetrics.stringWidth(v, "Sans", size)
        w += gap
    return max(0.0, w - gap), sum(eq_reach(expr, size, tall))


def draw_eq(c, expr, x, top, size, tall=False):
    w, h = eq_size(expr, size, tall)
    mid = top - eq_reach(expr, size, tall)[0]
    base = mid - size * 0.33
    gap = size * 0.32
    for kind, v in eq_parts(expr):
        if kind == "box":
            bw, bh = box_w(size), size * 1.6
            if h > size * 2:
                bh = size * 2.2
            answer_box(c, x, mid + bh / 2, bw, bh)
            x += bw
        elif kind == "frac":
            fs = size * 0.78
            fw = max(pdfmetrics.stringWidth(v[0], "Sans", fs), pdfmetrics.stringWidth(v[1], "Sans", fs)) + 6
            c.setFillColor(INK)
            c.setFont("Sans", fs)
            c.drawCentredString(x + fw / 2, mid + fs * 0.28, v[0])
            c.drawCentredString(x + fw / 2, mid - fs * 1.0, v[1])
            c.setStrokeColor(INK)
            c.setLineWidth(1)
            c.line(x, mid + 0.5, x + fw, mid + 0.5)
            x += fw
        elif kind == "fracbox":
            bw, bh = frac_box(size)
            c.setStrokeColor(INK)
            c.setLineWidth(1)
            c.line(x, mid + 0.5, x + bw, mid + 0.5)
            for z, up in zip(v, (True, False)):
                if z == "?":
                    answer_box(c, x + 1, mid + 4 + bh if up else mid - 3, bw - 2, bh)
                else:
                    c.setFillColor(INK)
                    c.setFont("Sans", size * 0.9)
                    c.drawCentredString(x + bw / 2, mid + size * 0.3 if up else mid - size * 0.98, z)
            x += bw
        else:
            c.setFillColor(INK)
            c.setFont("Sans", size)
            c.drawString(x, base, v)
            x += pdfmetrics.stringWidth(v, "Sans", size)
        x += gap
    return h


# ----------------------------------------------------------------------------------------------- visuals
SHORT_ANSWERS = {"number", "minutes", "coins", "date", "day", "when?", "light", "mark", "1 to 5"}


GRID_EDGE = (40, 16)   # room left of and above an area model, to label its sides


def cell_lines(text, font, size, width):
    """A table cell's text broken into lines that fit `width`."""
    out = [""]
    for word in tidy(text).split():
        longer = (out[-1] + " " + word).strip()
        if out[-1] and pdfmetrics.stringWidth(longer, font, size) > width:
            out.append(word)
        else:
            out[-1] = longer
    return [z.replace(GLUE, " ") for z in out]


def writes_in(row, i):
    """Whether a table cell is one to write in: an empty one, "Heading:", or a bare "1." in a row with no empty cell."""
    z = s(row[i]).strip()
    return not z or z.endswith(":") or (re.fullmatch(r"\d{1,2}[.)]", z) is not None and all(s(q).strip() for q in row))


def table_layout(v, w, g):
    """(text size, column widths, row heights) of a table. A cell to write in is bigger than a printed one:
    room for a number in math, for a few words everywhere else, with the width that is left shared among
    the columns to write in."""
    rows = v.get("rows") or []
    fs = num(v.get("size"), SIZES[g]["text"] - 1)
    cols = max((len(r) for r in rows), default=0)
    least = num(v.get("min_cell"), 0.8) * INCH
    cw = [max([pdfmetrics.stringWidth(s(r[i]), "Sans-Bold", fs) + 16 for r in rows if i < len(r)] + [least]) for i in range(cols)]
    text = lambda i, f: max([f(s(r[i])) for r in rows if i < len(r)] + [0])
    full = lambda z: pdfmetrics.stringWidth(z, "Sans-Bold", fs)
    scale = min(1.0, w / max(sum(cw), 1))
    if any(text(i, full) > z * scale - 6 for i, z in enumerate(cw)):
        # too much text for one line: the widest columns give way first, down to their longest word, and wrap
        word = [min(z, text(i, lambda q: max([full(p) for p in q.split()] + [0])) + 14) for i, z in enumerate(cw)]
        if sum(word) <= w:
            lo, hi = 0.0, max(cw)
            for _ in range(40):
                cap = (lo + hi) / 2
                lo, hi = (cap, hi) if sum(max(q, min(z, cap)) for q, z in zip(word, cw)) <= w else (lo, cap)
            cw = [max(q, min(z, lo)) for q, z in zip(word, cw)]
            scale = 1.0
    cw = [z * scale for z in cw]
    # the top left corner of a table is empty without being a cell to fill in
    blank = [[i for i, z in enumerate(r) if writes_in(r, i) and (s(z).strip() or not (k == 0 and i == 0))] for k, r in enumerate(rows)]
    math_ = v.get("_code", "m") == "m"
    tall = (34 if g <= 2 else 26) if math_ else (38 if g <= 2 else 42)
    tall = max(tall, num(v.get("cell_height")) * INCH)
    wide = sorted({i for r in blank for i in r if i < cols and s(rows[0][i] if i < len(rows[0]) else "").strip().lower() not in SHORT_ANSWERS})
    if wide and not math_:
        spare = (w - sum(cw)) / len(wide)
        for i in wide:
            cw[i] += max(0, min(spare, 4.5 * INCH - cw[i]))
    lines = [max([1] + [len(cell_lines(z, "Sans-Bold" if k == 0 and v.get("header", True) else "Sans", fs, cw[i] - 6)) for i, z in enumerate(r)])
             for k, r in enumerate(rows)]
    if any(pdfmetrics.stringWidth(p, "Sans-Bold", fs) > cw[i] - 6 for r in rows for i, z in enumerate(r) for p in s(z).split()):
        lines = [1] * len(rows)   # even one word is too wide: the text is made smaller instead
    return fs, cw, [max(fs * 1.9 + (n - 1) * fs * 1.25, tall if b else 0) for n, b in zip(lines, blank)]


def vis_size(v, w, g):
    """(width, height) a visual needs inside a column `w` wide."""
    k = v.get("kind")
    if k == "number-line":
        return min(w, 6.6 * INCH), 46 + (10 if v.get("blank") else 0) + num(v.get("room")) * INCH
    if k == "fraction":
        shape = v.get("shape", "bar")
        n = max(1, int(num(v.get("count"), 1)))
        if shape == "circle":
            d = num(v.get("size"), 1.15) * INCH
            return min(w, n * (d + 18)), d + 4
        bw = min(w, num(v.get("width"), 4.2) * INCH)
        return bw, n * 32 + (n - 1) * 8
    if k == "array":
        r, cc = int(num(v.get("rows"), 1)), int(num(v.get("cols"), 1))
        sp = 20 if max(r, cc) <= 10 else 14
        return cc * sp, r * sp
    if k == "grid":
        r, cc = int(num(v.get("rows"), 1)), int(num(v.get("cols"), 1))
        ex, ey = GRID_EDGE if v.get("edges") else (0, 0)
        cell = min(num(v.get("cell"), 0.3) * INCH, (w - 4) / max(cc, 1))
        wide = num(v.get("cell_width")) * INCH or cell
        return ex + cc * wide + 2, ey + r * cell + 2 + (14 if v.get("label") else 0)
    if k == "clock":
        d = num(v.get("size"), 1.5) * INCH
        return d, d
    if k == "base-ten":
        u = block_unit(v, w, g)
        hu, te, on = int(num(v.get("hundreds"))), int(num(v.get("tens"))), int(num(v.get("ones")))
        width = hu * (10 * u + 8) + te * (u + 6) + (math.ceil(on / 5) * (u + 3) if on else 0)
        h = 10 * u if (hu or te) else 2 * (u + 3)
        return min(w, width), h
    if k == "table":
        fs, cw, rh = table_layout(v, w, g)
        return sum(cw), sum(rh)
    if k == "bar-graph":
        labels = v.get("labels") or []
        bar = max([0.85 * INCH] + [pdfmetrics.stringWidth(s(z), "Sans", 11) + 8 for z in labels])
        return min(w, 0.7 * INCH + len(labels) * bar), 2.3 * INCH + (18 if v.get("title") else 0)
    if k == "picture-graph":
        labels = v.get("labels") or []
        return min(w, 6 * INCH), len(labels) * 24 + 20 + (18 if v.get("title") else 0)
    if k == "line-plot":
        return min(w, 6.6 * INCH), 50 + 16 * max([0] + [list(map(lambda z: round(num(z), 6), v.get("xs") or [])).count(round(num(x), 6)) for x in (v.get("xs") or [])]) + (18 if v.get("title") else 0)
    if k == "shapes":
        n = len(v.get("shapes") or [])
        sz = num(v.get("size"), 1.0) * INCH
        return min(w, n * (sz + 20)), sz + 18 if g > YOUNG or any(isinstance(z, dict) and z.get("label") for z in v.get("shapes")) else shape_height(v, sz)
    if k == "angle":
        a = math.radians(num(v.get("degrees"), 45))
        ln = num(v.get("length"), 1.25) * INCH
        return ln * (1 + max(0.0, -math.cos(a))) + 16, ln * max(0.12, math.sin(a)) + 0.3 * INCH
    if k == "coordinate":
        n = int(num(v.get("size"), 10)) - min(0, int(num(v.get("min"), 0)))
        cell = min(num(v.get("cell"), 0.25) * INCH, (w - 30) / max(n, 1))
        extra_w = 14 if v.get("y_label") else 0
        extra_h = 14 if v.get("x_label") else 0
        if v.get("x_step") or v.get("y_step") or v.get("x_start") or v.get("y_start"):   # room for longer tick labels
            extra_w += 14
        return n * cell + 30 + extra_w, n * cell + 26 + extra_h
    if k == "box-plot":
        rows = max(1, len(v.get("plots") or [])) if not v.get("blank") else max(1, int(num(v.get("rows"), 1)))
        return min(w, 6.6 * INCH), rows * 44 + 52 + (18 if v.get("title") else 0)
    if k == "double-number-line":
        return min(w, 6.6 * INCH), 104 + (16 if dnl_blank(v) else 0) + (18 if v.get("title") else 0)
    if k == "spinner":
        r = num(v.get("size"), 1.6) * INCH / 2
        return 2 * r + 12, 2 * r + 14 + (18 if v.get("title") else 0)
    if k == "figure":
        fw, fh = num(v.get("width"), 6), num(v.get("height"), 2)
        sc = min(1.0, w / (fw * INCH))
        return fw * INCH * sc, fh * INCH * sc
    if k == "coins":
        items = v.get("coins") or []
        return min(w, sum(coin_size(x)[0] + 10 for x in items)), max([coin_size(x)[0] for x in items if x not in ("dollar", "five", "ten")] + [0.7 * INCH]) + 4
    if k == "ruler":
        return min(w, (math.ceil(num(v.get("length"), 3)) + 1) * (INCH if v.get("unit", "in") == "in" else INCH / 2.54) + 24), 64
    if k == "card":
        fs = SIZES[g]["text"] - 1
        cw = min(w, num(v.get("width"), 6.4) * INCH)
        th = text_height(v.get("text"), fs, cw - 20)
        return cw, th + 18 + (fs * 1.4 if v.get("title") else 0)
    return 0, 0


def draw_vis(c, v, x, top, w, g, color):
    k = v.get("kind")
    vw, vh = vis_size(v, w, g)
    c.saveState()
    try:
        fn = globals().get("v_" + k.replace("-", "_"))
        if fn:
            fn(c, v, x, top, vw, vh, g, color)
    except Exception as e:  # a broken visual never stops the page
        warn(f"visual {k} could not be drawn: {e}")
    c.restoreState()
    return vh


def fmt_frac(val, d):
    """A number on a fraction number line as text: 0, 1/4, 1 1/2 ..."""
    n = round(val * d)
    sign = "-" if n < 0 else ""
    whole, rem = divmod(abs(n), d)
    if rem == 0:
        return f"{sign}{whole}" if whole else "0"
    return f"{sign}{rem}/{d}" if whole == 0 else f"{sign}{whole} {rem}/{d}"


def v_number_line(c, v, x, top, w, h, g, color):
    a, b = num(v.get("from"), 0), num(v.get("to"), 10)
    d = int(num(v.get("denominator"), 0))
    step = 1.0 / d if d else num(v.get("step"), 1) or 1
    every = int(num(v.get("label_every"), 0))
    blank = {round(num(z), 6) for z in v.get("blank") or []}
    marks = [num(z) for z in v.get("marks") or []]
    labels = v.get("labels", "all")
    y = top - h + (36 if v.get("blank") and v.get("kind") == "number-line" else 26)
    x0, x1 = x + 12, x + w - 12
    c.setStrokeColor(INK)
    c.setLineWidth(1.4)
    c.line(x0 - 8, y, x1 + 8, y)
    for sx, sgn in ((x0 - 8, -1), (x1 + 8, 1)):
        p = c.beginPath()
        p.moveTo(sx + sgn * 6, y)
        p.lineTo(sx - sgn * 2, y + 5)
        p.lineTo(sx - sgn * 2, y - 5)
        p.close()
        c.setFillColor(INK)
        c.drawPath(p, stroke=0, fill=1)
    n = int(round((b - a) / step))
    if n <= 0:
        return
    sp = (x1 - x0) / n
    fs = 11 if g >= 3 else 13
    if not every:
        every = 1
        while sp * every < (pdfmetrics.stringWidth(fmt_frac(b, d) if d else s(b), "Sans", fs) + 8):
            every += 1
    for i in range(n + 1):
        val = a + i * step
        tx = x0 + i * sp
        whole = d and abs(val - round(val)) < 1e-9
        c.setLineWidth(1.4 if (whole or not d) else 1)
        c.line(tx, y - (8 if whole else 6), tx, y + (8 if whole else 6))
        if round(val, 6) in blank:
            c.setLineWidth(0.9)
            bw = max(26, min(40, sp - 6))
            c.rect(tx - bw / 2, y - 35, bw, 25)
            continue
        show = labels == "all" or (labels == "ends" and i in (0, n)) or (labels == "wholes" and whole)
        if show and (i % every == 0 or i == n):
            c.setFont("Sans", fs)
            c.setFillColor(INK)
            c.drawCentredString(tx, y - 22, (fmt_frac(val, d) if d else s(round(val, 4) if val % 1 else int(val))).replace("-", "\u2212"))
    for m in marks:
        tx = x0 + (m - a) / step * sp
        c.setFillColor(color)
        c.circle(tx, y, 5, stroke=0, fill=1)
    # rays graph an inequality: {at, open, dir: "left" or "right"} draws a circle and a bold arrow to that end
    for r in v.get("rays") or []:
        tx = x0 + (num(r.get("at")) - a) / step * sp
        end = x0 - 8 if r.get("dir", "right") == "left" else x1 + 8
        sgn = -1 if end < tx else 1
        c.setStrokeColor(color)
        c.setFillColor(color)
        c.setLineWidth(3.2)
        c.line(tx + sgn * 5, y, end - sgn * 4, y)
        p = c.beginPath()
        p.moveTo(end + sgn * 5, y)
        p.lineTo(end - sgn * 6, y + 6.5)
        p.lineTo(end - sgn * 6, y - 6.5)
        p.close()
        c.drawPath(p, stroke=0, fill=1)
        c.setLineWidth(1.8)
        c.setFillColor(colors.white if r.get("open") else color)
        c.circle(tx, y, 5, stroke=1, fill=1)


def v_fraction(c, v, x, top, w, h, g, color):
    parts = max(1, int(num(v.get("parts"), 1)))
    shaded = int(num(v.get("shaded"), 0))
    n = max(1, int(num(v.get("count"), 1)))
    shape = v.get("shape", "bar")
    c.setStrokeColor(INK)
    c.setLineWidth(1.2)
    left = shaded
    if shape == "circle":
        d = h - 4
        for j in range(n):
            cx, cy = x + j * (d + 18) + d / 2, top - d / 2 - 2
            for i in range(parts):
                fill = left > 0
                left -= 1 if fill else 0
                c.setFillColor(SHADE if fill else colors.white)
                start = 90 - (i + 1) * 360 / parts
                if parts == 1:
                    c.circle(cx, cy, d / 2, stroke=1, fill=1)
                else:
                    c.wedge(cx - d / 2, cy - d / 2, cx + d / 2, cy + d / 2, start, 360 / parts, stroke=1, fill=1)
        return
    bw = w
    for j in range(n):
        yb = top - (j + 1) * 32 - j * 8
        for i in range(parts):
            fill = left > 0
            left -= 1 if fill else 0
            c.setFillColor(SHADE if fill else colors.white)
            c.rect(x + i * bw / parts, yb, bw / parts, 32, stroke=1, fill=1)
        if v.get("label_parts"):
            c.setFillColor(INK)
            c.setFont("Sans", 11)
            for i in range(parts):
                c.drawCentredString(x + (i + 0.5) * bw / parts, yb + 12, f"1/{parts}")


def v_array(c, v, x, top, w, h, g, color):
    r, cc = int(num(v.get("rows"), 1)), int(num(v.get("cols"), 1))
    sp = w / max(cc, 1)
    c.setFillColor(color)
    for i in range(r):
        for j in range(cc):
            c.circle(x + (j + 0.5) * sp, top - (i + 0.5) * sp, sp * 0.3, stroke=0, fill=1)


def v_grid(c, v, x, top, w, h, g, color):
    r, cc = int(num(v.get("rows"), 1)), int(num(v.get("cols"), 1))
    ex, ey = GRID_EDGE if v.get("edges") else (0, 0)
    x, top, w = x + ex, top - ey, w - ex
    wide = (w - 2) / max(cc, 1)
    cell = num(v.get("cell"), 0.3) * INCH if v.get("cell_width") else wide
    shaded = int(num(v.get("shaded"), 0))
    cells = [tuple(p) for p in v.get("cells") or []]
    c.setStrokeColor(colors.HexColor("#777777"))
    c.setLineWidth(0.8)
    for i in range(r):
        for j in range(cc):
            on = (i * cc + j) < shaded or (i, j) in cells
            c.setFillColor(SHADE if on else colors.white)
            c.rect(x + 1 + j * wide, top - 1 - (i + 1) * cell, wide, cell, stroke=1, fill=1)
    if v.get("label"):
        c.setFont("Sans", 10)
        c.setFillColor(SOFT)
        c.drawString(x, top - r * cell - 14, s(v.get("label")))


def v_clock(c, v, x, top, w, h, g, color):
    rad = w / 2 - 2
    cx, cy = x + w / 2, top - h / 2
    c.setStrokeColor(INK)
    c.setLineWidth(1.6)
    c.setFillColor(colors.white)
    c.circle(cx, cy, rad, stroke=1, fill=1)
    for i in range(60):
        a = math.radians(90 - i * 6)
        ln = 7 if i % 5 == 0 else 3
        c.setLineWidth(1.2 if i % 5 == 0 else 0.5)
        c.line(cx + (rad - ln) * math.cos(a), cy + (rad - ln) * math.sin(a), cx + rad * math.cos(a), cy + rad * math.sin(a))
    c.setFillColor(INK)
    if v.get("hour") is not None:
        hh, mm = num(v.get("hour")) % 12, num(v.get("minute"), 0)
        ah = math.radians(90 - (hh + mm / 60) * 30)
        am = math.radians(90 - mm * 6)
        c.setLineWidth(3)
        c.line(cx, cy, cx + rad * 0.5 * math.cos(ah), cy + rad * 0.5 * math.sin(ah))
        c.setLineWidth(1.8)
        c.line(cx, cy, cx + rad * 0.87 * math.cos(am), cy + rad * 0.87 * math.sin(am))
    # the numbers go over the hands on a white edge, so a hand that points at one never hides it
    for i in range(1, 13):
        a = math.radians(90 - i * 30)
        nx, ny = cx + rad * 0.74 * math.cos(a), cy + rad * 0.74 * math.sin(a) - rad * 0.08
        nw = pdfmetrics.stringWidth(str(i), "Sans", rad * 0.22)
        c.setStrokeColor(colors.white)
        c.setLineWidth(3)
        t = c.beginText(nx - nw / 2, ny)
        t.setFont("Sans", rad * 0.22)
        t.setTextRenderMode(1)
        t.textOut(str(i))
        t.setTextRenderMode(0)
        c.drawText(t)
        c.setFont("Sans", rad * 0.22)
        c.setFillColor(INK)
        c.drawCentredString(nx, ny, str(i))
    c.setStrokeColor(INK)
    c.circle(cx, cy, 2.5, stroke=0, fill=1)


def block_unit(v, w, g):
    """How big one cube of the base-ten blocks is: bigger for the youngest, who count them, where they fit."""
    across = int(num(v.get("hundreds"))) * 10 + int(num(v.get("tens"))) * 1.6 + math.ceil(int(num(v.get("ones"))) / 5) * 1.5
    return v.setdefault("_unit", 10 if g <= YOUNG and across * 10 + int(num(v.get("hundreds"))) * 8 <= w - 20 else 7)


def v_base_ten(c, v, x, top, w, h, g, color):
    u = block_unit(v, w, g)
    c.setStrokeColor(colors.HexColor("#555555"))
    c.setLineWidth(0.5)
    c.setFillColor(LIGHT.get("m"))
    for _ in range(int(num(v.get("hundreds")))):
        for i in range(10):
            for j in range(10):
                c.rect(x + j * u, top - (i + 1) * u, u, u, stroke=1, fill=1)
        x += 10 * u + 8
    for _ in range(int(num(v.get("tens")))):
        for i in range(10):
            c.rect(x, top - (i + 1) * u, u, u, stroke=1, fill=1)
        x += u + 6
    on = int(num(v.get("ones")))
    for i in range(on):
        col, row = divmod(i, 2)
        c.rect(x + col * (u + 3), top - (row + 1) * (u + 3), u, u, stroke=1, fill=1)


def v_table(c, v, x, top, w, h, g, color):
    rows = v.get("rows") or []
    fs, cw, heights = table_layout(v, w, g)
    cols = len(cw)
    header = v.get("header", True)
    for ri, r in enumerate(rows):
        xx = x
        rh = heights[ri]
        yb = top - sum(heights[:ri + 1])
        for ci in range(cols):
            cell = r[ci] if ci < len(r) else ""
            c.setStrokeColor(colors.HexColor("#777777"))
            c.setLineWidth(0.8)
            c.setFillColor(LIGHT.get(v.get("_code", "m"), LIGHT["m"]) if (header and ri == 0) else colors.white)
            c.rect(xx, yb, cw[ci], rh, stroke=1, fill=1)
            c.setFillColor(INK)
            font = "Sans-Bold" if header and ri == 0 else "Sans"
            broken = cell_lines(cell, font, fs, cw[ci] - 6)
            if len(broken) > 1 and rh >= fs * 1.9 + (len(broken) - 1) * fs * 1.25 - 0.1:
                c.setFont(font, fs)
                for k, line in enumerate(broken):
                    c.drawCentredString(xx + cw[ci] / 2, yb + rh / 2 - fs * 0.35 + ((len(broken) - 1) / 2 - k) * fs * 1.25, line)
                xx += cw[ci]
                continue
            cell = tidy(cell).replace(GLUE, " ")
            size = fit_size(cell, font, fs, cw[ci] - 6)
            c.setFont(font, size)
            if ci < len(r) and cell.strip() and writes_in(r, ci):   # "Heading:", with the rest of the cell to write in
                c.drawString(xx + 5, yb + rh - size * 1.25 if rh > 50 else yb + rh / 2 - size * 0.35, cell.strip())
            else:
                c.drawCentredString(xx + cw[ci] / 2, yb + rh / 2 - size * 0.35, cell)
            xx += cw[ci]


def _axis_max(values, v):
    mx = num(v.get("max"), 0) or max([num(z) for z in values] + [1])
    step = num(v.get("step"), 0)
    if not step:
        step = next(sv for sv in (1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000) if mx / sv <= 10)
    top = math.ceil(mx / step) * step
    return top, step


def v_bar_graph(c, v, x, top, w, h, g, color):
    labels = v.get("labels") or []
    values = v.get("values") or [0] * len(labels)
    if v.get("title"):
        c.setFont("Sans-Bold", 12)
        c.setFillColor(INK)
        tw = pdfmetrics.stringWidth(s(v.get("title")), "Sans-Bold", 12)
        c.drawCentredString(max(x + w / 2, x + tw / 2), top - 12, s(v.get("title")))
        top -= 18
    mx, step = _axis_max(values, v)
    left = x + 0.6 * INCH
    base = top - h + (18 if v.get("title") else 0) + 22
    gh = top - 8 - base
    gw = w - 0.6 * INCH
    c.setStrokeColor(FAINT)
    c.setLineWidth(0.5)
    c.setFont("Sans", 10)
    c.setFillColor(INK)
    k = 0
    while k * step <= mx + 1e-9:
        yy = base + gh * k * step / mx
        c.line(left, yy, left + gw, yy)
        c.drawRightString(left - 5, yy - 3.5, s(k * step if (k * step) % 1 else int(k * step)))
        k += 1
    c.setStrokeColor(INK)
    c.setLineWidth(1.2)
    c.line(left, base, left + gw, base)
    c.line(left, base, left, base + gh)
    bw = gw / max(len(labels), 1)
    ls = min([fit_size(s(z), "Sans", 11, bw - 4) for z in labels] + [11])   # one size for every label
    touching = bool(v.get("touching"))   # a histogram: bars side by side with no gaps
    for i, lab in enumerate(labels):
        bx = left + i * bw + (0 if touching else bw * 0.2)
        if not v.get("blank"):
            val = num(values[i]) if i < len(values) else 0
            c.setFillColor(color)
            if touching:
                c.setStrokeColor(colors.white)
                c.setLineWidth(1)
            pale = lab in (v.get("pale") or [])   # these bars stand back, so the others stand out
            if pale:
                c.setFillColor(LIGHT.get(v.get("_code", "m"), LIGHT["m"]))
                c.setStrokeColor(color)
                c.setLineWidth(1)
            c.rect(bx, base, bw if touching else bw * 0.6, gh * val / mx, stroke=1 if touching or pale else 0, fill=1)
        c.setFillColor(INK)
        c.setFont("Sans", ls)
        c.drawCentredString(left + (i + 0.5) * bw, base - 15, s(lab))


def v_picture_graph(c, v, x, top, w, h, g, color):
    labels = v.get("labels") or []
    values = v.get("values") or []
    if v.get("title"):
        c.setFont("Sans-Bold", 12)
        c.setFillColor(INK)
        c.drawString(x, top - 12, s(v.get("title")))
        top -= 18
    lw = max([pdfmetrics.stringWidth(s(z), "Sans", 12) for z in labels] + [40]) + 12
    for i, lab in enumerate(labels):
        yy = top - (i + 1) * 24
        c.setStrokeColor(FAINT)
        c.line(x, yy - 4, x + w, yy - 4)
        c.setFont("Sans", 12)
        c.setFillColor(INK)
        c.drawString(x, yy + 4, s(lab))
        if not v.get("blank"):
            val = num(values[i]) if i < len(values) else 0
            whole = int(val)
            for j in range(whole):
                c.setFillColor(color)
                c.circle(x + lw + j * 22 + 9, yy + 8, 8, stroke=0, fill=1)
            if val - whole >= 0.5:
                c.wedge(x + lw + whole * 22 + 1, yy, x + lw + whole * 22 + 17, yy + 16, 90, 180, stroke=0, fill=1)
    c.setFont("Sans", 11)
    c.setFillColor(SOFT)
    c.drawString(x, top - len(labels) * 24 - 18, f"Key: each ● = {s(v.get('each', 1))}")


def v_line_plot(c, v, x, top, w, h, g, color):
    xs = [num(z) for z in v.get("xs") or []]
    if v.get("title"):
        c.setFont("Sans-Bold", 12)
        c.setFillColor(INK)
        c.drawCentredString(x + w / 2, top - 12, s(v.get("title")))
    line = dict(v, kind="number-line", marks=[])
    v_number_line(c, line, x, top, w, h, g, color)
    a, b = num(v.get("from"), 0), num(v.get("to"), 10)
    y = top - h + 26
    x0, x1 = x + 12, x + w - 12
    counts = {}
    c.setFont("Sans-Bold", 13)
    c.setFillColor(color)
    for val in xs:
        k = round(val, 6)
        counts[k] = counts.get(k, 0) + 1
        tx = x0 + (val - a) / (b - a) * (x1 - x0)
        c.drawCentredString(tx, y + 6 + counts[k] * 15 - 4, "X")


def coin_size(name):
    return {"penny": (0.75, "1¢"), "nickel": (0.84, "5¢"), "dime": (0.7, "10¢"), "quarter": (0.96, "25¢"),
            "dollar": (1.6, "$1"), "five": (1.6, "$5"), "ten": (1.6, "$10")}.get(name, (0.8, "?"))[0] * INCH, \
        {"penny": "1¢", "nickel": "5¢", "dime": "10¢", "quarter": "25¢", "dollar": "$1", "five": "$5", "ten": "$10"}.get(name, s(name))


def v_coins(c, v, x, top, w, h, g, color):
    for name in v.get("coins") or []:
        d, lab = coin_size(name)
        c.setStrokeColor(INK)
        c.setLineWidth(1.2)
        if name in ("dollar", "five", "ten"):
            c.setFillColor(colors.HexColor("#e9f3e6"))
            c.rect(x, top - h + 8, d, h - 16, stroke=1, fill=1)
            c.setFillColor(INK)
            c.setFont("Sans-Bold", 16)
            c.drawCentredString(x + d / 2, top - h / 2 - 6, lab)
            x += d + 10
            continue
        c.setFillColor(colors.HexColor("#f1e3c8") if name == "penny" else colors.HexColor("#e6e6e6"))
        c.circle(x + d / 2, top - h / 2, d / 2, stroke=1, fill=1)
        c.setFillColor(INK)
        c.setFont("Sans-Bold", 12)
        c.drawCentredString(x + d / 2, top - h / 2 - 4, lab)
        x += d + 10


def v_ruler(c, v, x, top, w, h, g, color):
    unit = INCH if v.get("unit", "in") == "in" else INCH / 2.54
    ln = num(v.get("length"), 3)
    marks = int(num(v.get("marks"), 4 if v.get("unit", "in") == "in" else 1))
    full = min(math.ceil(ln) + 1, int((w - 18) / unit))      # one unit to spare, when the page has room for it
    x0 = x + 4
    if v.get("object", True):
        c.setFillColor(color)
        c.roundRect(x0, top - 16, ln * unit, 12, 3, stroke=0, fill=1)
    ry = top - 26
    c.setStrokeColor(INK)
    c.setFillColor(colors.HexColor("#fff7d6"))
    c.setLineWidth(1)
    c.rect(x0, ry - 34, full * unit, 34, stroke=1, fill=1)
    c.setFillColor(INK)
    for i in range(full * marks + 1):
        tx = x0 + i * unit / marks
        whole = i % marks == 0
        c.line(tx, ry, tx, ry - (14 if whole else 9 if (marks % 2 == 0 and i % (marks // 2) == 0) else 6))
        if whole:
            c.setFont("Sans", 10)
            c.drawCentredString(tx, ry - 26, str(i // marks))
    c.setFont("Sans", 8)
    c.drawString(x0 + full * unit + 6, ry - 12, "in" if v.get("unit", "in") == "in" else "cm")


def _poly(c, pts, fill=False):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for q in pts[1:]:
        p.lineTo(*q)
    p.close()
    c.drawPath(p, stroke=1, fill=1 if fill else 0)


def draw_shape(c, name, cx, cy, sz, color):
    r = sz / 2
    c.setStrokeColor(INK)
    c.setLineWidth(1.4)
    c.setFillColor(LIGHT["m"])
    reg = {"triangle": 3, "square": 4, "pentagon": 5, "hexagon": 6, "octagon": 8}
    if name in reg:
        n = reg[name]
        off = math.pi / 2 + (math.pi / n if n == 4 or n == 8 else 0)
        rr = r * (1.1 if n == 3 else 1.0)
        pts = [(cx + rr * math.cos(off + 2 * math.pi * i / n), cy - (r * 0.15 if n == 3 else 0) + rr * math.sin(off + 2 * math.pi * i / n)) for i in range(n)]
        _poly(c, pts, True)
    elif name == "circle":
        c.circle(cx, cy, r, stroke=1, fill=1)
    elif name == "half-circle":
        c.wedge(cx - r, cy - r * 0.6, cx + r, cy + r * 1.4, 0, 180, stroke=1, fill=1)
    elif name == "quarter-circle":
        c.wedge(cx - r * 1.6, cy - r * 0.9, cx + r * 1.6 - r * 1.2, cy + r * 1.9 - r * 1.2, 0, 90, stroke=1, fill=1)
    elif name == "rectangle":
        _poly(c, [(cx - r, cy - r * 0.55), (cx + r, cy - r * 0.55), (cx + r, cy + r * 0.55), (cx - r, cy + r * 0.55)], True)
    elif name == "right-triangle":
        _poly(c, [(cx - r, cy - r), (cx + r, cy - r), (cx - r, cy + r)], True)
        c.rect(cx - r, cy - r, 8, 8, stroke=1, fill=0)
    elif name == "rhombus":
        _poly(c, [(cx, cy + r), (cx + r * 0.7, cy), (cx, cy - r), (cx - r * 0.7, cy)], True)
    elif name == "parallelogram":
        _poly(c, [(cx - r, cy - r * 0.5), (cx + r * 0.6, cy - r * 0.5), (cx + r, cy + r * 0.5), (cx - r * 0.6, cy + r * 0.5)], True)
    elif name == "trapezoid":
        _poly(c, [(cx - r, cy - r * 0.5), (cx + r, cy - r * 0.5), (cx + r * 0.5, cy + r * 0.5), (cx - r * 0.5, cy + r * 0.5)], True)
    elif name == "quadrilateral":
        _poly(c, [(cx - r, cy - r * 0.6), (cx + r * 0.8, cy - r * 0.8), (cx + r * 0.6, cy + r * 0.7), (cx - r * 0.4, cy + r * 0.5)], True)
    elif name in ("cube", "rectangular-prism"):
        d = r * 0.4
        wd = r * 1.2 if name == "cube" else r * 1.6
        ht = r * 1.2 if name == "cube" else r * 0.9
        x0, y0 = cx - wd / 2 - d / 2, cy - ht / 2 - d / 2
        c.rect(x0, y0, wd, ht, stroke=1, fill=1)
        _poly(c, [(x0, y0 + ht), (x0 + d, y0 + ht + d), (x0 + wd + d, y0 + ht + d), (x0 + wd, y0 + ht)], True)
        _poly(c, [(x0 + wd, y0), (x0 + wd + d, y0 + d), (x0 + wd + d, y0 + ht + d), (x0 + wd, y0 + ht)], True)
    elif name == "cylinder":
        c.rect(cx - r * 0.6, cy - r * 0.7, r * 1.2, r * 1.4, stroke=0, fill=1)
        c.line(cx - r * 0.6, cy - r * 0.7, cx - r * 0.6, cy + r * 0.7)
        c.line(cx + r * 0.6, cy - r * 0.7, cx + r * 0.6, cy + r * 0.7)
        c.ellipse(cx - r * 0.6, cy + r * 0.55, cx + r * 0.6, cy + r * 0.85, stroke=1, fill=1)
        c.arc(cx - r * 0.6, cy - r * 0.85, cx + r * 0.6, cy - r * 0.55, 180, 180)
    elif name == "cone":
        _poly(c, [(cx, cy + r), (cx - r * 0.65, cy - r * 0.65), (cx + r * 0.65, cy - r * 0.65)], True)
        c.ellipse(cx - r * 0.65, cy - r * 0.8, cx + r * 0.65, cy - r * 0.5, stroke=1, fill=1)
    elif name == "sphere":
        c.circle(cx, cy, r * 0.85, stroke=1, fill=1)
        c.setDash(2, 2)
        c.ellipse(cx - r * 0.85, cy - r * 0.22, cx + r * 0.85, cy + r * 0.22, stroke=1, fill=0)
        c.setDash()
    elif name in ("line", "ray", "segment"):
        y = cy
        c.line(cx - r, y, cx + r, y)
        c.setFillColor(INK)
        for end, sgn in ((cx - r, -1), (cx + r, 1)):
            arrow = name == "line" or (name == "ray" and sgn == 1)
            if arrow:
                _poly(c, [(end + sgn * 6, y), (end - sgn * 2, y + 5), (end - sgn * 2, y - 5)], True)
            else:
                c.circle(end, y, 3, stroke=0, fill=1)
    elif name == "point":
        c.setFillColor(INK)
        c.circle(cx, cy, 3.5, stroke=0, fill=1)
    elif name in ("parallel", "perpendicular", "intersecting"):
        if name == "parallel":
            c.line(cx - r, cy + r * 0.3, cx + r, cy + r * 0.3)
            c.line(cx - r, cy - r * 0.3, cx + r, cy - r * 0.3)
        elif name == "perpendicular":
            c.line(cx - r, cy, cx + r, cy)
            c.line(cx, cy - r, cx, cy + r)
            c.rect(cx, cy, 8, 8, stroke=1, fill=0)
        else:
            c.line(cx - r, cy - r * 0.6, cx + r, cy + r * 0.6)
            c.line(cx - r, cy + r * 0.2, cx + r, cy - r * 0.4)
    else:
        warn(f"unknown shape {name}")
        c.setDash(3, 3)
        c.rect(cx - r, cy - r, sz, sz)
        c.setDash()


FLAT = {"half-circle": 0.5, "rectangle": 0.55, "trapezoid": 0.5}     # shapes less tall than wide


def shape_height(v, sz):
    return max([sz * 0.9 * FLAT.get(z.get("name") if isinstance(z, dict) else z, 1) for z in v.get("shapes") or []] + [0]) + 10


def v_shapes(c, v, x, top, w, h, g, color):
    shapes = v.get("shapes") or []
    sz = num(v.get("size"), 1.0) * INCH
    step = w / max(len(shapes), 1)
    for i, sh in enumerate(shapes):
        name, label = (sh.get("name"), sh.get("label")) if isinstance(sh, dict) else (sh, None)
        cx = x + (i + 0.5) * step
        low = h < sz + 18                    # no names under the shapes, so they stand in the middle of their own height
        lift = -sz * 0.9 * 0.45 if low and name == "half-circle" else 0
        draw_shape(c, name, cx, top - (h / 2 if low else sz / 2) + lift, sz * 0.9, color)
        if label:
            c.setFillColor(INK)
            c.setFont("Sans-Bold", 12)
            c.drawCentredString(cx, top - sz - 12, s(label))


def v_angle(c, v, x, top, w, h, g, color):
    deg = num(v.get("degrees"), 45)
    ln = num(v.get("length"), 1.25) * INCH
    a = math.radians(deg)
    vx, vy = x + 8 + max(0.0, -ln * math.cos(a)), top - h + 0.15 * INCH
    c.setStrokeColor(INK)
    c.setLineWidth(1.6)
    c.line(vx, vy, vx + ln, vy)
    c.line(vx, vy, vx + ln * math.cos(a), vy + ln * math.sin(a))
    c.setFillColor(INK)
    c.circle(vx, vy, 2.5, stroke=0, fill=1)
    if v.get("arc", True):
        c.setLineWidth(0.8)
        c.arc(vx - 16, vy - 16, vx + 16, vy + 16, 0, deg)


def v_coordinate(c, v, x, top, w, h, g, color):
    hi = int(num(v.get("size"), 10))
    lo = min(0, int(num(v.get("min"), 0)))
    n = hi - lo
    xs, ys = num(v.get("x_step"), 1) or 1, num(v.get("y_step"), 1) or 1   # what one square stands for
    x0v, y0v = num(v.get("x_start"), 0), num(v.get("y_start"), 0)           # the values where the axes start (first quadrant)
    scaled = bool(v.get("x_step") or v.get("y_step") or v.get("x_start") or v.get("y_start"))
    lw = (14 if v.get("y_label") else 0) + (14 if scaled else 0)
    lh = 14 if v.get("x_label") else 0
    cell = (w - 30 - lw) / max(n, 1)
    ox, oy = x + 24 + lw, top - h + 20 + lh  # the grid's lower left corner
    zx, zy = ox - lo * cell, oy - lo * cell  # where the axes cross
    every = max(1, int(num(v.get("label_every"), 1)))

    def tick(val, step, start=0.0):
        t = start + val * step
        return (s(round(t, 4)) if t % 1 else str(int(t))).replace("-", "\u2212")
    c.setStrokeColor(FAINT)
    c.setLineWidth(0.5)
    for i in range(n + 1):
        c.line(ox + i * cell, oy, ox + i * cell, oy + n * cell)
        c.line(ox, oy + i * cell, ox + n * cell, oy + i * cell)
    c.setStrokeColor(INK)
    c.setLineWidth(1.3)
    if lo == 0:
        c.line(ox, oy, ox + n * cell + 4, oy)
        c.line(ox, oy, ox, oy + n * cell + 4)
    else:
        c.line(ox - 4, zy, ox + n * cell + 4, zy)
        c.line(zx, oy - 4, zx, oy + n * cell + 4)
        c.setFont("Sans-Bold", 9)
        c.setFillColor(INK)
        c.drawString(ox + n * cell + 6, zy - 3, "x")
        c.drawCentredString(zx, oy + n * cell + 7, "y")
    c.setFont("Sans", 9)
    c.setFillColor(INK)
    taken = []                               # where the axis numbers are, so a point's letter keeps off them

    def number_at(cx, y, text, right=False):
        (c.drawRightString if right else c.drawCentredString)(cx, y, text)
        tw = pdfmetrics.stringWidth(text, "Sans", 9)
        taken.append((cx - (tw if right else tw / 2), y, cx + (0 if right else tw / 2), y + 6.6))
    if not v.get("hide_numbers"):
        for i in range(n + 1):
            val = lo + i
            if val % every:
                continue
            if lo == 0:
                number_at(ox + i * cell, oy - 12, tick(i, xs, x0v))
                if i or y0v:
                    number_at(ox - 4, oy + i * cell - 3 + (6 if not i else 0), tick(i, ys, y0v), right=True)
            elif val:
                number_at(ox + i * cell, zy - 11, tick(val, xs))
                number_at(zx - 3, oy + i * cell - 3, tick(val, ys), right=True)
        if lo != 0:
            number_at(zx - 3, zy - 11, "0", right=True)
    if v.get("x_label"):
        c.setFont("Sans-Bold", 10)
        c.drawCentredString(ox + n * cell / 2, oy - 26, s(v.get("x_label")))
    if v.get("y_label"):
        c.saveState()
        c.setFont("Sans-Bold", 10)
        c.translate(x + 10, oy + n * cell / 2)
        if len(s(v.get("y_label"))) > 2:         # a single letter stands upright
            c.rotate(90)
        c.drawCentredString(0, 0, s(v.get("y_label")))
        c.restoreState()
    lines = []
    for sg in v.get("segments") or []:
        c.setStrokeColor(color)
        c.setLineWidth(1.6)
        lines.append((zx + (num(sg.get("x1")) - x0v) / xs * cell, zy + (num(sg.get("y1")) - y0v) / ys * cell,
                      zx + (num(sg.get("x2")) - x0v) / xs * cell, zy + (num(sg.get("y2")) - y0v) / ys * cell))
        c.line(*lines[-1])

    def hits(box, others):
        return sum(1 for o in others if box[0] < o[2] and o[0] < box[2] and box[1] < o[3] and o[1] < box[3])

    axes = [(ox, zy, ox + n * cell, zy), (zx, oy, zx, oy + n * cell)]

    def crossed(box, some):                  # how many of these lines run through the box
        n_in = 0
        for (ax, ay, bx, by) in some:
            pts = [(ax + (bx - ax) * k / 60, ay + (by - ay) * k / 60) for k in range(61)]
            n_in += any(box[0] < qx < box[2] and box[1] < qy < box[3] for qx, qy in pts)
        return n_in
    for p in v.get("points") or []:
        px, py = zx + (num(p.get("x")) - x0v) / xs * cell, zy + (num(p.get("y")) - y0v) / ys * cell
        c.setFillColor(color)
        c.circle(px, py, 3.5, stroke=0, fill=1)
        if p.get("label"):
            c.setFillColor(INK)
            c.setFont("Sans-Bold", 11)
            lw_ = pdfmetrics.stringWidth(s(p.get("label")), "Sans-Bold", 11)
            spots = [(px + 5, py + 4), (px + 5, py - 13), (px - 5 - lw_, py + 4), (px - 5 - lw_, py - 13)]
            boxes = [(a, b - 2, a + lw_ + 1, b + 10) for a, b in spots]
            # above and to the right, unless a number, another letter, a line or an axis is there
            best = min(range(4), key=lambda k: (hits(boxes[k], taken), crossed(boxes[k], lines), crossed(boxes[k], axes), k))
            taken.append(boxes[best])
            c.drawString(*spots[best], s(p.get("label")))


def v_box_plot(c, v, x, top, w, h, g, color):
    """One or more box plots over a shared number line; blank draws the line with room above to draw on."""
    plots = [] if v.get("blank") else (v.get("plots") or [])
    rows = max(1, len(plots)) if plots else max(1, int(num(v.get("rows"), 1)))
    y0 = top
    if v.get("title"):
        c.setFont("Sans-Bold", 11)
        c.setFillColor(INK)
        c.drawCentredString(x + w / 2, top - 12, s(v.get("title")))
        y0 -= 18
    a, b = num(v.get("from"), 0), num(v.get("to"), 10)
    x0, x1 = x + 70, x + w - 12
    sx = lambda val: x0 + (val - a) / ((b - a) or 1) * (x1 - x0)
    for r in range(rows):
        cy = y0 - 22 - r * 44
        if r < len(plots):
            p = plots[r]
            if p.get("label"):
                c.setFont("Sans", 10)
                c.setFillColor(INK)
                c.drawRightString(x0 - 10, cy - 3, s(p.get("label")))
            mn, q1, md, q3, mx = (num(p.get(k)) for k in ("min", "q1", "median", "q3", "max"))
            c.setStrokeColor(color)
            c.setLineWidth(1.5)
            c.line(sx(mn), cy, sx(q1), cy)
            c.line(sx(q3), cy, sx(mx), cy)
            c.line(sx(mn), cy - 7, sx(mn), cy + 7)
            c.line(sx(mx), cy - 7, sx(mx), cy + 7)
            c.setFillColor(LIGHT.get(v.get("_code", "m"), LIGHT["m"]))
            c.rect(sx(q1), cy - 12, sx(q3) - sx(q1), 24, stroke=1, fill=1)
            c.line(sx(md), cy - 12, sx(md), cy + 12)
    line = dict(v, kind="number-line", marks=[], blank=[])
    nh = vis_size(line, w - 58, 0)[1]
    v_number_line(c, line, x + 58, y0 - rows * 44 + 2 - 4, w - 58, nh, 5, color)


def dnl_blank(v):
    """Whether a double number line has a box to fill in."""
    return any(z is None or s(z) == "" for r in (v.get("top") or {}, v.get("bottom") or {}) for z in r.get("values") or [])


def v_double_number_line(c, v, x, top, w, h, g, color):
    """Two number lines that share their tick marks: equal steps on one match equal steps on the other.
    `top` and `bottom` are {label, values}; a value of "" or null leaves a box to fill in."""
    y0 = top
    if v.get("title"):
        c.setFont("Sans-Bold", 11)
        c.setFillColor(INK)
        c.drawCentredString(x + w / 2, top - 12, s(v.get("title")))
        y0 -= 18
    rows = [v.get("top") or {}, v.get("bottom") or {}]
    n = max(len(r.get("values") or []) for r in rows)
    if n < 2:
        return
    fs = 11
    labw = max(pdfmetrics.stringWidth(s(r.get("label")), "Sans-Bold", 10) for r in rows)
    labw = min(labw, w * 0.3)
    x0 = x + (labw + 14 if labw else 12)
    x1 = x + w - 22
    sp = (x1 - x0) / (n - 1)
    ys = (y0 - 38, y0 - 86) if dnl_blank(v) else (y0 - 34, y0 - 78)
    for (r, y, above) in ((rows[0], ys[0], True), (rows[1], ys[1], False)):
        c.setStrokeColor(INK)
        c.setLineWidth(1.4)
        c.line(x0 - 6, y, x1 + 14, y)
        p = c.beginPath()
        p.moveTo(x1 + 20, y)
        p.lineTo(x1 + 12, y + 5)
        p.lineTo(x1 + 12, y - 5)
        p.close()
        c.setFillColor(INK)
        c.drawPath(p, stroke=0, fill=1)
        if r.get("label"):
            ls = fit_size(s(r.get("label")), "Sans-Bold", 10, labw)
            c.setFont("Sans-Bold", ls)
            c.drawRightString(x0 - 12, y - 3.5, s(r.get("label")))
        vals = r.get("values") or []
        for i in range(n):
            tx = x0 + i * sp
            c.setStrokeColor(INK)
            c.setLineWidth(1.2)
            c.line(tx, y - 6, tx, y + 6)
            val = vals[i] if i < len(vals) else ""
            ty = y + 12 if above else y - 22
            if val is None or s(val) == "":
                c.setStrokeColor(color)
                c.setLineWidth(0.9)
                bw = min(40, sp - 6)
                c.rect(tx - bw / 2, y + 9 if above else y - 33, bw, 24, stroke=1, fill=0)
            else:
                size = fit_size(s(val).replace("-", "−"), "Sans", fs, sp - 4)
                c.setFont("Sans", size)
                c.setFillColor(INK)
                c.drawCentredString(tx, ty, s(val).replace("-", "−"))
    # faint guides joining matching ticks
    c.setStrokeColor(FAINT)
    c.setLineWidth(0.6)
    c.setDash(2, 3)
    for i in range(n):
        tx = x0 + i * sp
        c.line(tx, ys[0] - 8, tx, ys[1] + 8)
    c.setDash()


def v_spinner(c, v, x, top, w, h, g, color):
    """A spinner: sections [{label, size}] around a circle, sized by `size` (default all equal), with a pointer."""
    y0 = top
    if v.get("title"):
        c.setFont("Sans-Bold", 11)
        c.setFillColor(INK)
        c.drawCentredString(x + w / 2, top - 12, s(v.get("title")))
        y0 -= 18
    r = num(v.get("size"), 1.6) * INCH / 2
    cx, cy = x + 6 + r, y0 - 6 - r
    secs = v.get("sections") or []
    secs = [z if isinstance(z, dict) else {"label": z} for z in secs]
    total = sum(num(z.get("size"), 1) for z in secs) or 1
    named = {"red": "#f3c6c3", "blue": "#c6daf3", "yellow": "#f7ebb0", "green": "#cbe8c6", "orange": "#f7d6b0",
             "purple": "#e0cdee", "gray": "#e2e2e2", "white": "#ffffff"}
    ang = 90.0
    c.setLineWidth(1.2)
    for z in secs:
        span = 360.0 * num(z.get("size"), 1) / total
        fill = z.get("fill") or (z.get("label", "").lower() if str(z.get("label", "")).lower() in named else "white")
        c.setFillColor(colors.HexColor(named.get(fill, fill if str(fill).startswith("#") else "#ffffff")))
        c.setStrokeColor(INK)
        p = c.beginPath()
        p.moveTo(cx, cy)
        p.arcTo(cx - r, cy - r, cx + r, cy + r, startAng=ang - span, extent=span)
        p.close()
        c.drawPath(p, stroke=1, fill=1)
        mid = math.radians(ang - span / 2)
        lab = s(z.get("label"))
        if lab:
            fs = fit_size(lab, "Sans-Bold", 11 if len(secs) <= 6 else 9, max(16, r * math.radians(span) * 0.8 if span < 180 else r))
            c.setFont("Sans-Bold", fs)
            c.setFillColor(INK)
            c.drawCentredString(cx + math.cos(mid) * r * 0.7, cy + math.sin(mid) * r * 0.7 - fs * 0.35, lab)
        ang -= span
    if not secs:
        c.setFillColor(colors.white)
        c.circle(cx, cy, r, stroke=1, fill=1)
    # the arrow
    c.setStrokeColor(INK)
    c.setFillColor(INK)
    c.setLineWidth(2)
    a = math.radians(v.get("pointer", 60) if isinstance(v.get("pointer"), (int, float)) else 60)
    ex, ey = cx + math.cos(a) * r * 0.42, cy + math.sin(a) * r * 0.42
    c.line(cx, cy, ex, ey)
    p = c.beginPath()
    p.moveTo(ex + math.cos(a) * 6, ey + math.sin(a) * 6)
    p.lineTo(ex + math.cos(a + 2.5) * 7, ey + math.sin(a + 2.5) * 7)
    p.lineTo(ex + math.cos(a - 2.5) * 7, ey + math.sin(a - 2.5) * 7)
    p.close()
    c.drawPath(p, stroke=0, fill=1)
    c.circle(cx, cy, 3.5, stroke=0, fill=1)


FIGURE_FILLS = {"water": "#cfe3f3", "ground": "#e8dcc4", "grass": "#d4eac8", "wood": "#b08a5e", "stone": "#c9c9c9",
                "sky": "#eef5fb", "light": None, "white": "#ffffff", "ink": "#222222", "gray": "#e2e2e2",
                "yellow": "#f7ebb0", "dark": "#555555"}


def v_figure(c, v, x, top, w, h, g, color):
    """A simple drawing made of shapes, for a diagram a text describes. Units are inches from the bottom left
    of a `width` by `height` box. Shapes: {rect: [x, y, w, h]}, {circle: [x, y, r]}, {line: [x1, y1, x2, y2, ...]},
    {poly: [x1, y1, ...]} and {text: "...", at: [x, y]}. Options: fill (a name in FIGURE_FILLS, "color" or
    "#rrggbb"), stroke ("none", "color", "soft" or "#rrggbb"), width, dash, arrow (end, start or both),
    size, bold, align (left, center or right)."""
    fw = num(v.get("width"), 6)
    sc = w / (fw * INCH)
    ox, oy = x, top - h
    P = lambda px, py: (ox + px * INCH * sc, oy + py * INCH * sc)
    code = v.get("_code", "m")

    def paint(name, default):
        if name is None:
            return default
        if name in ("none", False):
            return None
        if name == "color":
            return color
        if name == "light":
            return LIGHT.get(code, LIGHT["m"])
        if name == "soft":
            return SOFT
        hexv = FIGURE_FILLS.get(name, name)
        try:
            return colors.HexColor(hexv)
        except Exception:
            return default

    def head(x1, y1, x2, y2, size):
        a = math.atan2(y2 - y1, x2 - x1)
        p = c.beginPath()
        p.moveTo(x2, y2)
        p.lineTo(x2 - size * math.cos(a - 0.45), y2 - size * math.sin(a - 0.45))
        p.lineTo(x2 - size * math.cos(a + 0.45), y2 - size * math.sin(a + 0.45))
        p.close()
        c.drawPath(p, stroke=0, fill=1)

    for z in v.get("shapes") or []:
        fill = paint(z.get("fill"), None)
        stroke = paint(z.get("stroke"), INK)
        c.setLineWidth(num(z.get("width"), 1.2))
        c.setDash(*(z.get("dash") if isinstance(z.get("dash"), list) else ([4, 3] if z.get("dash") else [])))
        if stroke is not None:
            c.setStrokeColor(stroke)
        if fill is not None:
            c.setFillColor(fill)
        if "rect" in z:
            rx, ry, rw, rh = z["rect"]
            a, b = P(rx, ry)
            c.rect(a, b, rw * INCH * sc, rh * INCH * sc, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)
        elif "circle" in z:
            cx_, cy_, r_ = z["circle"]
            a, b = P(cx_, cy_)
            c.circle(a, b, r_ * INCH * sc, stroke=1 if stroke is not None else 0, fill=1 if fill is not None else 0)
        elif "poly" in z or "line" in z:
            pts = z.get("poly") or z.get("line")
            xy = [P(pts[i], pts[i + 1]) for i in range(0, len(pts) - 1, 2)]
            if len(xy) < 2:
                continue
            p = c.beginPath()
            p.moveTo(*xy[0])
            for q in xy[1:]:
                p.lineTo(*q)
            if "poly" in z:
                p.close()
            c.drawPath(p, stroke=1 if stroke is not None else 0, fill=1 if (fill is not None and "poly" in z) else 0)
            arrow = z.get("arrow")
            if arrow and stroke is not None:
                c.setDash()
                c.setFillColor(stroke)
                hs = 4 + 2.2 * num(z.get("width"), 1.2)
                if arrow in ("end", "both", True):
                    head(*xy[-2], *xy[-1], hs)
                if arrow in ("start", "both"):
                    head(*xy[1], *xy[0], hs)
        elif "text" in z:
            a, b = P(*(z.get("at") or [0, 0]))
            font = "Sans-Bold" if z.get("bold") else "Sans"
            fs = num(z.get("size"), 10) * max(0.8, min(1.0, sc))
            c.setFont(font, fs)
            c.setFillColor(paint(z.get("color"), INK) or INK)
            lines = s(z.get("text")).split("\n")
            for i, ln in enumerate(lines):
                yy = b - i * fs * 1.2
                al = z.get("align", "left")
                if al == "center":
                    c.drawCentredString(a, yy, ln)
                elif al == "right":
                    c.drawRightString(a, yy, ln)
                else:
                    c.drawString(a, yy, ln)
        c.setDash()


def v_card(c, v, x, top, w, h, g, color):
    fs = SIZES[g]["text"] - 1
    c.setStrokeColor(colors.HexColor("#999999"))
    c.setLineWidth(1)
    c.setFillColor(colors.HexColor("#fafafa"))
    c.roundRect(x, top - h, w, h, 6, stroke=1, fill=1)
    y = top - 9
    if v.get("title"):
        c.setFont("Sans-Bold", fs)
        c.setFillColor(INK)
        c.drawString(x + 10, y - fs, s(v.get("title")))
        y -= fs * 1.4
    draw_text(c, v.get("text"), x + 10, y, fs, w - 20)


# ----------------------------------------------------------------------------------------------- what a spec may say
# Every field the drawing code reads. A field that is not here would be left off the page without a word, so
# check_spec warns about it, and test_render.py fails on any warning.
SHAPE_NAMES = {"triangle", "square", "hexagon", "pentagon", "octagon", "circle", "half-circle", "quarter-circle", "rectangle",
               "right-triangle", "rhombus", "parallelogram", "trapezoid", "quadrilateral", "cube", "rectangular-prism",
               "cylinder", "cone", "sphere", "line", "ray", "segment", "point", "parallel", "perpendicular", "intersecting"}
VISUAL_FIELDS = {
    "number-line": "from to step labels label_every marks room blank denominator rays",
    "double-number-line": "top bottom title",
    "box-plot": "from to step denominator labels label_every blank rows title plots",
    "spinner": "size sections title pointer",
    "figure": "width height shapes",
    "fraction": "shape parts shaded count size width label_parts",
    "array": "rows cols",
    "grid": "rows cols cell cell_width cells shaded label edges",
    "clock": "size hour minute",
    "base-ten": "hundreds tens ones",
    "table": "rows header size min_cell cell_height",
    "bar-graph": "labels values max step title blank touching pale",
    "picture-graph": "labels values each title blank",
    "line-plot": "from to step denominator labels label_every xs title",
    "shapes": "shapes size",
    "coordinate": "size min points segments label_every x_label y_label x_step y_step x_start y_start hide_numbers cell",
    "coins": "coins",
    "ruler": "length unit marks object",
    "card": "title text width",
    "angle": "degrees arc length",
}
VISUAL_FIELDS = {k: set(v.split()) for k, v in VISUAL_FIELDS.items()}
FIGURE_PARTS = {"rect", "circle", "poly", "line", "text"}
FIGURE_FIELDS = FIGURE_PARTS | {"at", "fill", "stroke", "color", "width", "dash", "arrow", "size", "bold", "align"}
ITEM_FIELDS = {
    "problem": "text answer big lines box_width space work visual",
    "write": "text lines visual",
    "oral": "text big visual",
    "choice": "text choices pictures visual",
    "info": "title text visual",
    "equation": "text expression expressions work visual",
    "vertical": "text numbers op rows top bottom",
    "match": "text left right left_pictures right_pictures visual",
    "passage": "section part numbered title figures",
}
ITEM_FIELDS = {k: {"type"} | set(v.split()) for k, v in ITEM_FIELDS.items()}
# Words that point at a drawing on this page. "The graph" alone can be one the child draws, so it isn't here.
POINTS_AT = re.compile(r"\b(this (shape|picture|graph|clock|map|diagram|array|number line|grid|triangle|rectangle|angle|chart|ruler|spinner)"
                       r"|(picture|graph|clock|map|diagram|array|number line|grid|chart|table|shape|figure)s? (is |are )?(shown|below|above|here))\b", re.I)


def spec_faults(v):
    """What a visual says that would not reach the page."""
    k = v.get("kind")
    if k not in VISUAL_FIELDS:
        return [f"unknown visual kind {k}"]
    out = [f"{k} has a field nothing draws: {f}" for f in v if f not in VISUAL_FIELDS[k] | {"kind", "_code"}]
    lo, hi = num(v.get("from"), 0), num(v.get("to"), 10)
    if k in ("number-line", "line-plot", "box-plot"):
        put = list(v.get("marks") or []) + list(v.get("xs") or []) + list(v.get("blank") if isinstance(v.get("blank"), list) else [])
        put += [r.get("at") for r in v.get("rays") or []] + [p.get(f) for p in v.get("plots") or [] for f in ("min", "q1", "median", "q3", "max")]
        out += [f"{k} from {s(lo)} to {s(hi)} has no place for {s(z)}" for z in put if z is None or not lo - 1e-9 <= num(z) <= hi + 1e-9]
        if v.get("labels", "all") not in ("all", "ends", "wholes", "none"):
            out.append(f"{k} labels {v['labels']!r} is not all, ends, wholes or none")
    if k in ("bar-graph", "picture-graph"):
        labels, values = v.get("labels") or [], v.get("values") or []
        if len(labels) != len(values) and not v.get("blank"):
            out.append(f"{k} has {len(labels)} labels and {len(values)} values")
        if k == "bar-graph" and v.get("max") and any(num(z) > num(v["max"]) for z in values):
            out.append(f"a bar is taller than the graph's {s(v['max'])}")
    if k == "fraction":
        if v.get("shape", "bar") not in ("bar", "circle"):
            out.append(f"fraction shape {v['shape']!r} is not bar or circle")
        if num(v.get("shaded")) > num(v.get("parts"), 1) * num(v.get("count"), 1):
            out.append("a fraction shades more parts than it has")
    if k == "grid":
        r, c = int(num(v.get("rows"), 1)), int(num(v.get("cols"), 1))
        out += [f"a {r} by {c} grid has no square {z}" for z in v.get("cells") or [] if not (0 <= z[0] < r and 0 <= z[1] < c)]
        if num(v.get("shaded")) > r * c:
            out.append(f"a {r} by {c} grid can't shade {s(v['shaded'])}")
    if k == "clock" and (v.get("hour") is None) != (v.get("minute") is None):
        out.append("a clock needs both hour and minute, or neither")
    if k == "coins":
        out += [f"unknown coin {z}" for z in v.get("coins") or [] if z not in ("penny", "nickel", "dime", "quarter", "dollar", "five", "ten")]
    if k == "ruler" and v.get("unit", "in") not in ("in", "cm"):
        out.append(f"ruler unit {v['unit']!r} is not in or cm")
    if k == "shapes":
        names = [z.get("name") if isinstance(z, dict) else z for z in v.get("shapes") or []]
        out += [f"unknown shape {z}" for z in names if z not in SHAPE_NAMES]
        out += [f"a shape has a field nothing draws: {f}" for z in v.get("shapes") or [] if isinstance(z, dict) for f in z if f not in ("name", "label")]
    if k == "coordinate":
        a, b = min(0, num(v.get("min"), 0)), num(v.get("size"), 10)
        at = lambda z, ax: (num(z) - num(v.get(ax + "_start"), 0)) / (num(v.get(ax + "_step"), 1) or 1)
        ends = [(p.get("x"), p.get("y")) for p in v.get("points") or []]
        ends += [(z.get("x" + n), z.get("y" + n)) for z in v.get("segments") or [] for n in "12"]
        out += [f"the grid has no place for ({s(x)}, {s(y)})" for x, y in ends
                if x is None or y is None or not (a - 1e-9 <= at(x, "x") <= b + 1e-9 and a - 1e-9 <= at(y, "y") <= b + 1e-9)]
    if k == "figure":
        for z in v.get("shapes") or []:
            out += [f"a figure's shape has a field nothing draws: {f}" for f in z if f not in FIGURE_FIELDS]
            if not FIGURE_PARTS & set(z):
                out.append(f"a figure's shape draws nothing: {z}")
            for f in ("fill", "stroke"):
                name = z.get(f)
                if isinstance(name, str) and name not in FIGURE_FILLS and name not in ("none", "color", "soft") and not re.fullmatch(r"#[0-9a-fA-F]{6}", name):
                    out.append(f"unknown figure color {name}")
    return out


def check_spec(L):
    """Warn about anything in a lesson's worksheet that would be missing from the page."""
    for ws in L["spec"].get("worksheets") or []:
        items = [it for it in ws.get("items") or [] if isinstance(it, dict)]
        drawn = any(it.get("visual") or it.get("figures") or it.get("type") == "passage" for it in items)
        for i, it in enumerate(items):
            here = f"{L['id']} item {i + 1}"
            known = ITEM_FIELDS.get(it.get("type"))
            for f in it if known else ():
                if f not in known:
                    warn(f"{here}: {it['type']} has a field nothing draws: {f}")
            vis = it.get("visual")
            seen = list(vis) if isinstance(vis, list) else [vis] if vis else []
            for v in (it.get("figures") or {}).values():
                seen += v if isinstance(v, list) else [v]
            for v in seen:
                for z in spec_faults(v) if isinstance(v, dict) else [f"a visual is not an object: {v!r}"]:
                    warn(f"{here}: {z}")
            said = POINTS_AT.search(s(it.get("text")))
            if said and not drawn:
                warn(f"{here}: says {said.group(0)!r}, and nothing is drawn on the page")


# ----------------------------------------------------------------------------------------------- items -> blocks
class Block:
    """One placed thing: `h` is its height, draw(c, x, top, w) draws it."""
    def __init__(self, h, draw, number=None, keep_next=False, sep=True, item=None):
        self.item = item                     # the item it draws, when it draws a whole one
        self.h, self.draw, self.number, self.keep_next, self.sep = h, draw, number, keep_next, sep


def visuals_of(it):
    v = it.get("visual")
    out = v if isinstance(v, list) else ([v] if isinstance(v, dict) else [])
    for z in out:
        if z.get("kind") not in VISUALS:
            warn(f"unknown visual kind {z.get('kind')}")
    return [z for z in out if z.get("kind") in VISUALS]


def answer_spec(it, default):
    a = it.get("answer", default)
    return a if a in ("box", "lines", "space", "none", "work") else default


def work_space(c, x, top, w, h):
    c.setStrokeColor(FAINT)
    c.setLineWidth(0.8)
    c.setDash(3, 3)
    c.roundRect(x, top - h, w, h, 5)
    c.setDash()
    c.setFont("Sans", 8.5)
    c.setFillColor(SOFT)
    c.drawString(x + 6, top - 11, "Work space")


PICTURE = 46                  # how big the picture beside or over a choice is
_pictures = {}


def picture(key):
    """The Kindergarten picture with this name, for children who can't read the word yet."""
    if key not in _pictures:
        path = os.path.join(PICTURES, f"{key}.png")
        if not os.path.exists(path):
            warn(f"no picture called {key}")
            return None
        _pictures[key] = ImageReader(path)       # not the path, which reportlab would name the image after
    return _pictures[key]


def draw_picture(c, image, cx, cy, size):
    if image:
        c.drawImage(image, cx - size / 2, cy - size / 2, size, size, mask="auto", preserveAspectRatio=True, anchor="c")


def item_parts(it, w, g, code):
    """Measure an item: return (height, draw function)."""
    t = it.get("type")
    size = SIZES[g]["text"]
    fill = SIZES[g].get("fill", 0)
    color = COLOR[code]
    vis = visuals_of(it)
    for z in vis:
        z.setdefault("_code", code)

    if t == "equation":
        exprs = it.get("expressions") or [it.get("expression")]
        eq = num(it.get("size"), SIZES[g]["eq"])
        th = text_height(it.get("text"), size, w, fill=fill) + 6 if it.get("text") else 0
        tall = any(has_fraction(e) for e in exprs)
        sizes = [eq_size(e, eq, tall) for e in exprs]
        vh = sum(vis_size(z, w, g)[1] + 8 for z in vis)
        work = num(it.get("work"), 0) * INCH
        h = th + vh + sum(z[1] + 6 for z in sizes) + (work + 8 if work else 0)

        def d(c, x, top, w_):
            y = top
            if it.get("text"):
                y = draw_text(c, it.get("text"), x, y, size, w_, fill=fill) - 6
            for z in vis:
                y -= draw_vis(c, z, x, y, w_, g, color) + 8
            for e in exprs:
                y -= draw_eq(c, e, x, y, eq, tall) + 6
            if work:
                work_space(c, x, y - 2, w_, work)
        return h, d

    if t == "vertical":
        eq = num(it.get("size"), SIZES[g]["eq"])
        nums = [s(z) for z in (it.get("numbers") or [it.get("top"), it.get("bottom")])]
        op = s(it.get("op", "+")).replace("-", "\u2212")
        # each figure in a column of its own, wide enough to write a carried one above it; a comma or point is narrow
        col = lambda z: 0 if z == " " else eq * (0.42 if z in ",.\u2008" else 0.92)
        width = max(sum(map(col, z)) for z in nums) + eq * 1.5
        rows = int(num(it.get("rows"), 1))
        h = CARRY + eq * 1.25 * len(nums) + 8 + rows * eq * 1.5

        def d(c, x, top, w_):
            right = x + width
            y = top - CARRY
            c.setFillColor(INK)
            c.setFont("Sans", eq)
            for i, z in enumerate(nums):
                y -= eq * 1.25
                xx = right
                for figure in reversed(z):
                    xx -= col(figure)
                    c.drawCentredString(xx + col(figure) / 2, y + eq * 0.2, figure)
                if i == len(nums) - 1:
                    c.drawString(x, y + eq * 0.2, op)
            c.setStrokeColor(INK)
            c.setLineWidth(1.5)
            c.line(x, y - 2, right + 2, y - 2)
            for r in range(1, rows):
                yy = y - 6 - r * eq * 1.5
                c.setStrokeColor(FAINT)
                c.setLineWidth(0.6)
                c.line(x, yy, right + 2, yy)
        return h, d

    if t == "choice":
        choices = [s(z) for z in it.get("choices") or []]
        th = text_height(it.get("text"), size, w, fill=fill) if it.get("text") else 0
        vh = sum(vis_size(z, w, g)[1] + 8 for z in vis)
        pad = 26
        cws = [pdfmetrics.stringWidth(z, "Sans", size) + 24 for z in choices]
        inline = sum(cws) + pad * (len(cws) - 1) <= w - 10 and all(len(z) <= 40 for z in choices)
        pics = [picture(z) for z in it.get("pictures") or []]
        if pics:                             # a picture over each choice, in even columns
            inline = True
            cws = [max(z, PICTURE + 8) for z in cws]
            pad = min(pad, (w - sum(cws)) / max(1, len(cws) - 1))
        ch = size * 2.0 + (PICTURE + 4 if pics else 0) if inline else sum(text_height(z, size, w - 30) + 6 for z in choices)
        h = th + vh + 6 + ch

        def d(c, x, top, w_):
            y = top
            if it.get("text"):
                y = draw_text(c, it.get("text"), x, y, size, w_, fill=fill)
            for z in vis:
                y -= 6
                y -= draw_vis(c, z, x, y, w_, g, color) + 2
            y -= 6
            if inline:
                xx = x + (0 if pics else 10)
                for k, (z, cw_) in enumerate(zip(choices, cws)):
                    c.setFillColor(INK)
                    c.setFont("Sans", size)
                    if pics:
                        draw_picture(c, pics[k], xx + cw_ / 2, y - PICTURE / 2, PICTURE)
                        c.drawCentredString(xx + cw_ / 2, y - PICTURE - 4 - size * 1.1, z)
                    else:
                        c.drawString(xx + 12, y - size * 1.3, z)
                    xx += cw_ + pad
            else:
                for z in choices:
                    c.setStrokeColor(INK)
                    c.setLineWidth(1)
                    c.circle(x + 14, y - size * 0.5, size * 0.38, stroke=1, fill=0)
                    y = draw_text(c, z, x + 30, y, size, w_ - 30) - 6
        return h, d

    if t == "match":
        left, right = [s(z) for z in it.get("left") or []], [s(z) for z in it.get("right") or []]
        th = text_height(it.get("text"), size, w, fill=fill) + 4 if it.get("text") else 0
        rows = max(len(left), len(right))
        lpics, rpics = ([picture(z) for z in it.get(k) or []] for k in ("left_pictures", "right_pictures"))
        rh = size * 2.1 if not lpics + rpics else PICTURE + 6
        colw = (w - 100) / 2
        h = th + rows * rh

        def d(c, x, top, w_):
            y = top
            if it.get("text"):
                y = draw_text(c, it.get("text"), x, y, size, w_, fill=fill) - 4
            for i in range(rows):
                yy = y - (i + 0.7) * rh
                c.setFillColor(INK)
                if i < len(left):
                    c.setFont("Sans", fit_size(left[i], "Sans", size, colw - (PICTURE + 6 if lpics else 0)))
                    c.drawString(x + (PICTURE + 6 if lpics else 0), yy, left[i])
                    if lpics:
                        draw_picture(c, lpics[i], x + PICTURE / 2, yy + size * 0.36, PICTURE)
                        c.setFillColor(INK)
                    c.circle(x + colw + 12, yy + size * 0.3, 3.5, stroke=0, fill=1)
                if i < len(right):
                    c.circle(x + colw + 88, yy + size * 0.3, 3.5, stroke=0, fill=1)
                    c.setFont("Sans", fit_size(right[i], "Sans", size, colw - (PICTURE + 6 if rpics else 0)))
                    c.drawString(x + colw + 100 + (PICTURE + 6 if rpics else 0), yy, right[i])
                    if rpics:
                        draw_picture(c, rpics[i], x + colw + 100 + PICTURE / 2, yy + size * 0.36, PICTURE)
        return h, d

    if t == "oral":
        label = "Done"
        bw = pdfmetrics.stringWidth(label, "Sans", 11) + 26
        osize = size * 1.6 if it.get("big") else size
        th = text_height(it.get("text"), osize, w - bw - 10, fill=fill)
        vh = sum(vis_size(z, w, g)[1] + 8 for z in vis)
        h = max(th, 20) + vh

        def d(c, x, top, w_):
            y = draw_text(c, it.get("text"), x, top, osize, w_ - bw - 10, fill=fill)
            c.setStrokeColor(INK)
            c.setLineWidth(1)
            c.rect(x + w_ - 16, top - 18, 14, 14)
            c.setFont("Sans", 11)
            c.setFillColor(SOFT)
            c.drawRightString(x + w_ - 22, top - 15, label)
            for z in vis:
                y -= 8
                y -= draw_vis(c, z, x, y, w_, g, color)
        return h, d

    if t == "write":
        it = dict(it, answer="lines", lines=it.get("lines", 4))
        t = "problem"

    if t == "problem":
        ans = answer_spec(it, "lines")
        big = it.get("big")
        tsize = size * 1.6 if big else size
        box_w = num(it.get("box_width"), 1.3) * INCH
        text_w = w - (box_w + 14 if ans == "box" else 0)
        th = text_height(it.get("text"), tsize, text_w, fill=fill) if it.get("text") else 0
        vh = sum(vis_size(z, w, g)[1] + 8 for z in vis)
        nlines = int(num(it.get("lines"), 1 if ans == "lines" else 0))
        work = num(it.get("work"), 0) * INCH
        space = num(it.get("space"), 1.5) * INCH if ans == "space" else 0
        box_h = size * 2.1
        ah = {"box": 0, "lines": lines_height(nlines, g) + 2, "space": space + 8, "none": 0, "work": 0}[ans]
        h = max(th, box_h if ans == "box" else 0) + vh + (work + 8 if work else 0) + ah
        if ans == "lines" and vis and not work:
            h += 6                           # so the first line doesn't run into the picture

        def d(c, x, top, w_):
            y = top
            if it.get("text"):
                y = draw_text(c, it.get("text"), x, y, tsize, text_w, fill=fill)
            if ans == "box":
                c.setFont("Sans", 10)
                c.setFillColor(SOFT)
                answer_box(c, x + w_ - box_w, top + 2, box_w, box_h)
                y = min(y, top - box_h)
            for z in vis:
                y -= 8
                y -= draw_vis(c, z, x, y, w_ - (box_w + 14 if ans == "box" and y > top - box_h - 8 else 0), g, color)
            if work:
                y -= 8
                work_space(c, x, y, w_, work)
                y -= work + 4
            if ans == "lines":
                writing_lines(c, x, y - (6 if vis and not work else 0), w_, nlines, g)
            elif ans == "space":
                y -= 8
                c.setStrokeColor(colors.HexColor("#888888"))
                c.setLineWidth(1)
                c.roundRect(x, y - space, w_, space, 6)
        return h, d

    if t == "info":
        th = text_height(it.get("text"), size, w, fill=fill) if it.get("text") else 0
        tl = wrap("**" + s(it.get("title")) + "**", size, w) if it.get("title") else []
        tt = len(tl) * size * 1.32 + size * 0.2 if tl else 0
        vh = sum(vis_size(z, w, g)[1] + 8 for z in vis)
        h = th + tt + vh

        def d(c, x, top, w_):
            y = top
            if tl:
                yy = y
                for ln in tl:
                    yy -= size * 1.32
                    draw_line(c, ln, x, yy + size * 0.32, size, color)
                y -= tt
            if it.get("text"):
                y = draw_text(c, it.get("text"), x, y, size, w_, fill=fill)
            for z in vis:
                y -= 8
                y -= draw_vis(c, z, x, y, w_, g, color)
        return h, d

    warn(f"unknown item type {t}")
    th = text_height(it.get("text") or it.get("prompt") or "", size, w)
    return th, lambda c, x, top, w_: draw_text(c, it.get("text") or it.get("prompt") or "", x, top, size, w_)


# ----------------------------------------------------------------------------------------------- passages
def te_section(md, heading):
    """The body of the teacher's edition's `## heading` section (or `### heading` anywhere)."""
    m = re.search(rf"^##+ {re.escape(heading)}\s*\n(.*?)(?=^## |\Z)", md, re.M | re.S)
    return m.group(1).strip() if m else None


def practice_section(md):
    """The numbered problems the page prints: Day 2: Practice, or a science or history lesson's Show what you know."""
    m = re.search(r"^## (Day 2: Practice|Day [23]: Show what you know)\s*$", md, re.M)
    return te_section(md, m.group(1)) if m else None


def passage_paragraphs(md, it):
    sec = te_section(md, it.get("section", "Reading passage"))
    if sec is None:
        return None, []
    want = it.get("part")
    title = it.get("title")
    figures = it.get("figures") or {}           # {part heading prefix: visual}: draw it in place of that part's words
    paras, cur_head, keep, drawn = [], None, want is None, False
    for block in re.split(r"\n\s*\n", sec):
        b = block.strip()
        if not b:
            continue
        hm = re.match(r"^(#{3,6})\s+(.*)", b)
        if hm:
            cur_head = hm.group(2).strip()
            if len(hm.group(1)) == 3:          # a ### heading starts a part; #### and below stay inside it
                keep = want is None or cur_head == want
                fig = next((f for k, f in figures.items() if cur_head.startswith(k)), None)
                drawn = fig is not None
                if keep and drawn:
                    paras.append(("part", cur_head))
                    paras.append(("figure", fig))
                    continue
            if keep and not drawn:
                paras.append(("part" if len(hm.group(1)) == 3 else "head", cur_head))
            continue
        if keep and not drawn:
            b = re.sub(r"^>\s?", "", b, flags=re.M)
            lines = [ln.strip() for ln in b.split("\n") if ln.strip()]
            if all(ln.startswith("|") for ln in lines):
                rows = [[z.strip() for z in ln.strip("|").split("|")] for ln in lines
                        if not re.fullmatch(r"\|?[\s:|-]+\|?", ln)]
                paras.append(("table", rows))
                continue
            listy = all(re.match(r"([-*]|\d+[.)])\s", ln) for ln in lines)
            poem = len(lines) > 1 and all(len(ln) <= 60 for ln in lines)
            if listy or poem:
                b = "\n".join(re.sub(r"^[-*]\s+", "\u2022 ", ln) for ln in lines)
            else:
                b = " ".join(lines)
            paras.append(("para", b))
    if title:
        paras.insert(0, ("head", title))
    return True, paras


# a line that is all bold or all italic (a part title), or says who wrote it, is not a numbered paragraph
UNCOUNTED = re.compile(r"\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|by [A-Z][\w. ]{1,30}")


def poem_lines(paras):
    """How many lines the poem starting here has, up to the next `###` text; 0 when this text is not a poem.
    A letter's two-line closing among its paragraphs doesn't make it one: every stanza keeps its line breaks."""
    n = 0
    for kind, text in paras:
        if kind == "part":
            break
        if kind != "para" or UNCOUNTED.fullmatch(text.strip()):
            continue
        if "\n" not in text or re.match(r"(\u2022|\d+[.)])\s", text):
            return 0
        n += text.count("\n") + 1
    return n


def passage_blocks(it, md, w, g, code):
    ok, paras = passage_paragraphs(md, it)
    if not ok:
        warn(f"passage section {it.get('section', 'Reading passage')!r} not found")
        return []
    size = SIZES[g]["passage"]
    font, lead = ("Reader", 1.5) if g <= YOUNG else ("Serif", 1.42)
    numbered = bool(it.get("numbered"))
    gut = size * 2.0 if numbered else 0     # room at the left for paragraph numbers
    pno = 0
    out = []
    # a poem numbers its lines, not its stanzas: every line when it is short, every fifth when it is long
    poem = poem_lines(paras)
    for k, (kind, text) in enumerate(paras):
        if kind == "part":                  # a new text starts its count again
            pno = 0
            poem = poem_lines(paras[k + 1:])
            kind = "head"
        if kind == "head":
            hs = size + 2
            hl = wrap("**" + re.sub(r"[*_]", "", text) + "**", hs, w, font)

            def dh(c, x, top, w_, hl=hl, hs=hs):
                y = top - hs * 0.25
                for ln in hl:
                    y -= hs * 1.25
                    draw_line(c, ln, x, y + hs * 0.25, hs, INK, font)
            out.append(Block(len(hl) * hs * 1.25 + hs * 0.45, dh, keep_next=True, sep=False))
            continue
        if kind == "figure":
            v = dict(text, _code=code)
            vh = vis_size(v, w, g)[1]
            out.append(Block(vh + size * 0.8, (lambda v: lambda c, x, top, w_: draw_vis(c, v, x, top - size * 0.3, w_, g, COLOR[code]))(v), sep=False))
            continue
        if kind == "table":
            v = {"kind": "table", "rows": text, "size": size - 1, "_code": code, "min_cell": 0.5}
            vh = vis_size(v, w, g)[1]
            out.append(Block(vh + size * 0.6, (lambda v: lambda c, x, top, w_: draw_vis(c, v, x, top, w_, g, COLOR[code]))(v), sep=False))
            continue
        counts = not UNCOUNTED.fullmatch(text.strip())
        lines, labels = [], {}              # labels: {line on the page: its number in the margin}
        if poem and counts:
            every = 1 if poem <= POEM_SHORT else 5
            for ln in text.split("\n"):
                pno += 1
                if pno % every == 0:
                    labels[len(lines)] = str(pno)
                lines += wrap(ln, size, w - gut, font)
        else:
            lines = wrap(text, size, w - gut, font)
            if counts:
                pno += 1
                labels[0] = str(pno)
        # a long paragraph can break across pages, but never with one of its lines alone; a line that is all bold
        # or says who wrote the text, or a short setting under a heading, stays with what follows it
        opens = k > 0 and (paras[k - 1][0] in ("head", "part") or s(paras[k - 1][1]).startswith("**") and s(paras[k - 1][1]).endswith("**"))
        leads = not counts and len(lines) <= (2 if opens else 1) and k + 1 < len(paras)
        starts = list(range(0, max(1, len(lines) - 1), 2))
        if not poem and re.match(r"(\u2022|\d+[.)])\s", text):     # and a list breaks between its items, not inside one
            starts = [0]
            for ln in text.split("\n")[:-1]:
                starts.append(starts[-1] + len(wrap(ln, size, w - gut, font)))
        for i, end in zip(starts, starts[1:] + [len(lines)]):
            chunk = lines[i:end]
            last = end == len(lines)
            h = len(chunk) * size * lead + (size * 0.5 if last else 0)
            marks = [labels.get(i + j) if numbered else None for j in range(len(chunk))]

            def d(c, x, top, w_, chunk=chunk, marks=marks):
                y = top
                for ln in chunk:
                    y -= size * lead
                    draw_line(c, ln, x + gut, y + size * 0.42, size, INK, font)
                for j, mark in enumerate(marks):
                    if mark:
                        c.setFont("Sans-Bold", size - 2)
                        c.setFillColor(SOFT)
                        c.drawRightString(x + gut - size * 0.6, top - size * lead * (j + 1) + size * 0.42, mark)
            out.append(Block(h, d, keep_next=leads, sep=False))
        if len(lines) == 1 and k == len(paras) - 1 and len(out) > 1:
            out[-2].keep_next = True        # a last paragraph of one line doesn't go to the next page alone
    if out:
        out[-1].sep = True
    return out


# ----------------------------------------------------------------------------------------------- page layout
def item_blocks(L, it, w, g, code, number):
    t = it.get("type")
    if t == "passage":
        return passage_blocks(it, L["md"], w, g, code)
    h, d = item_parts(it, w - (GUTTER if number else 0), g, code)
    return [Block(h, d, number=number, item=it)]


def group_compact(L, items, w, g, code):
    """Blocks for a worksheet. Runs of equation and vertical items with no text sit side by side."""
    blocks = []
    n = 0
    i = 0
    while i < len(items):
        it = items[i]
        t = it.get("type")
        compact = t in ("equation", "vertical") and not it.get("text") and not it.get("visual") and not it.get("expressions")
        if compact:
            run = []
            while i < len(items) and items[i].get("type") == t and not items[i].get("text") and not items[i].get("visual") and not items[i].get("expressions"):
                run.append(items[i])
                i += 1
            if t == "vertical":
                cols = 4 if g <= 2 else 3
            else:
                widest = max(eq_size(z.get("expression"), SIZES[g]["eq"])[0] for z in run) + GUTTER + 24
                cols = max(1, min(3, int(w // widest)))
            for r in range(0, len(run), cols):
                row = run[r:r + cols]
                nums = list(range(n + 1, n + 1 + len(row)))
                n += len(row)
                cw = w / cols
                parts = [item_parts(z, cw - GUTTER - 12, g, code) for z in row]
                h = max(p[0] for p in parts)

                def d(c, x, top, w_, parts=parts, nums=nums, cw=cw):
                    for j, (p, k) in enumerate(zip(parts, nums)):
                        bx = x + j * cw
                        draw_number(c, bx, top, k, COLOR[code])
                        p[1](c, bx + GUTTER, top, cw - GUTTER - 12)
                blocks.append(Block(h, d, number=-1))
            continue
        if t in NUMBERED:
            n += 1
            blocks += item_blocks(L, it, w, g, code, n)
        elif t in UNNUMBERED:
            blocks += item_blocks(L, it, w, g, code, None)
        else:
            warn(f"{L['id']}: unknown item type {t}")
            n += 1
            blocks += item_blocks(L, dict(it, type="problem"), w, g, code, n)
        i += 1
    return blocks


def draw_number(c, x, top, k, color):
    c.setFillColor(color)
    c.circle(x + 11, top - 10, 11, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Sans-Bold", 12 if k < 10 else 11)
    c.drawCentredString(x + 11, top - 14.5, str(k))


def lesson_label(L):
    return f"{L['unit_code']} Lesson {L['order']}"


def header(c, L, ws, color, x0, x1, page):
    """The shared worksheet header (same look as K3): gray Name and Date lines, then the title,
    left-aligned in ink beside a short bar in the strand's color."""
    y = TOP - 8
    c.setFont("Sans", 12)
    c.setFillColor(SOFT)
    c.drawString(x0, y, "Name")
    c.setStrokeColor(RULE)
    c.setLineWidth(0.9)
    c.line(x0 + 40, y - 2, x0 + 300, y - 2)
    c.drawString(x0 + 320, y, "Date")
    c.line(x0 + 352, y - 2, x1, y - 2)
    title = s(ws.get("title")) or s(L.get("title"))
    if page:
        title += " (continued)"
    tx = x0 + TITLE_BAR_W + 9
    fs = fit_size(title, "Sans-Bold", 21 if not page else 15, x1 - tx, 11)
    base = TOP - 40
    rows = [title]
    if pdfmetrics.stringWidth(title, "Sans-Bold", fs) > x1 - tx:      # too long for one line at any size worth reading
        from reportlab.lib.utils import simpleSplit
        fs, base = 12.5, TOP - 43
        rows = simpleSplit(title, "Sans-Bold", fs, x1 - tx)
    c.setFillColor(color)
    c.roundRect(x0, base - 2, TITLE_BAR_W, fs * 0.729 + 4 + (len(rows) - 1) * 15, TITLE_BAR_W / 2, stroke=0, fill=1)
    c.setFont("Sans-Bold", fs)
    c.setFillColor(INK)
    for k, row in enumerate(reversed(rows)):
        c.drawString(tx, base + k * 15, row)
    c.setFillColor(SOFT)
    return TOP - 54


def grade_name(g):
    return f"Grade {g}" if g else "Kindergarten"


def footer(c, L, ws, x0, x1, page, pages, note_lines):
    g = L["grade"]
    yy = FOOT_Y
    c.setFont("Sans", 8)
    c.setFillColor(SOFT)
    c.drawString(x0, yy, "Standards: " + ", ".join(L["standards"]))
    c.drawRightString(x1, yy, L["id"])
    yy += 11
    left = f"{grade_name(g)} · {STRAND[L['unit_code'][0].lower()]} · {lesson_label(L)} · {s(L.get('title'))}"
    right = f"page {page + 1} of {pages}"
    room = x1 - x0 - pdfmetrics.stringWidth(right, "Sans", 9) - 16
    c.setFont("Sans", fit_size(left, "Sans", 9, room, 6.5))
    c.drawString(x0, yy, left)
    c.setFont("Sans", 9)
    c.drawRightString(x1, yy, right)
    top = yy + 12
    if note_lines:
        c.setFont("Sans", NOTE_PT)
        for ln in reversed(note_lines):
            top += NOTE_PT * 1.3
            c.drawString(x0, top - NOTE_PT * 1.3 + 3, ln)
        top += 4
    c.setStrokeColor(colors.HexColor("#bbbbbb"))
    c.setLineWidth(0.6)
    c.line(x0, top + 2, x1, top + 2)


def note_lines_of(ws, w):
    from reportlab.lib.utils import simpleSplit
    note = s(ws.get("instructions_parent"))
    return simpleSplit("For the grown-up: " + note, "Sans", NOTE_PT, w) if note else []


def paginate(blocks, first_avail, avail, item_gap=GAP):
    """Blocks -> pages (lists of block indexes). A block that keeps with the next one moves with it."""
    pages, cur, used = [], [], 0.0
    cap = first_avail
    i = 0
    while i < len(blocks):
        need = blocks[i].h
        j = i
        while blocks[j].keep_next and j + 1 < len(blocks):
            j += 1
            need += item_gap * 0.3 + blocks[j].h
        prev = blocks[cur[-1]] if cur else None
        gap = item_gap if prev is not None and (prev.sep or blocks[i].number is not None) else 0
        if cur and used + gap + need > cap:
            pages.append(cur)
            cur, used, cap = [], 0.0, avail
            gap = 0
        cur.append(i)
        used += gap + blocks[i].h
        i += 1
    if cur:
        pages.append(cur)
    return pages or [[]]


def too_long(blocks, pages, first_avail, avail, item_gap):
    """The pages (from 1) whose items run past the foot: an item taller than a page has nowhere else to go."""
    out = []
    for p, idx in enumerate(pages):
        used = sum(blocks[i].h for i in idx)
        used += sum(item_gap for a, b in zip(idx, idx[1:]) if blocks[a].sep or blocks[b].number is not None)
        if used > (avail if p else first_avail) + 0.5:
            out.append(p + 1)
    return out


# A little smaller and closer together, tried in turn when that saves a nearly empty last page. Past 91% only
# where the words stay at least SMALLEST points, which is Grades 1 to 3.
TIGHTER = ((1, 0.75), (0.97, 0.75), (0.94, 0.7), (0.91, 0.65), (0.91, 0.5), (0.89, 0.5), (0.87, 0.5))
SMALLEST = 12
# When nothing saves the last page, items move onto it from the page before until it is this full.
LAST_PAGE = 0.33


def fill_last(blocks, pages, avail, item_gap, full=LAST_PAGE):
    """Move whole items from the page before the last one onto it, while it is less than `full` and the page before
    stays the fuller of the two."""
    before, last = list(pages[-2]), list(pages[-1])
    height = lambda idx: sum(blocks[i].h + item_gap for i in idx)
    while height(last) < full * avail:
        k = len(before) - 1                 # back to the start of the last numbered item that nothing leads into
        while k > 0 and (blocks[before[k]].number is None or blocks[before[k - 1]].keep_next or full == 1 and is_info(blocks[before[k - 1]])):
            k -= 1
        moved = before[k:]
        if k == 0 or height(moved + last) > height(before[:k]):
            break
        before, last = before[:k], moved + last
    return pages[:-2] + [before, last]


# How tall a place to work or draw in may grow, in inches, where a page has room to spare.
ROOM = {"work": 1.1, "space": 1.3, "drawing": 2.6, "row": 0.9}
DRAWS = re.compile(r"\b(draw|sketch|diagram|map|label|design|plan|picture|show|graph)", re.I)


def most(it, k):
    return ROOM["drawing" if k == "space" and DRAWS.search(s(it.get("text"))) else k]


def rooms(it):
    """The places in an item to work or draw in that can be made taller: {field: inches}."""
    if it.get("type") not in ("problem", "write", "oral"):
        return {}
    out = {"work": num(it.get("work"))} if num(it.get("work")) else {}
    if it.get("answer") == "space":
        out["space"] = num(it.get("space"), 1.5)
    v = it.get("visual")
    if isinstance(v, dict) and v.get("kind") == "table" and v.get("_code", "m") != "m":
        rows = v.get("rows") or []
        if any(writes_in(r, i) for r in rows[1:] for i in range(len(r))):
            out["row"] = max(num(v.get("cell_height")), 0.58)
    return {k: z for k, z in out.items() if z < most(it, k)}


def raised(it, level):
    more = {k: min(most(it, k), max(z, level)) for k, z in rooms(it).items()}
    if "row" in more:
        more["visual"] = dict(it["visual"], cell_height=more.pop("row"))
    return dict(it, **more)


def spread_room(items, blocks_of, pages, first_avail, avail, item_gap):
    """Give the space left on each page to the places to work and draw in, the smallest first, without adding a
    page: first every one on the worksheet to the same height, then page by page. Returns the new blocks and pages."""
    count = len(pages)
    if not any(rooms(it) for it in items):
        return blocks_of(items), pages
    levels = [k / 20 for k in range(52, 5, -1)]

    def fit(its):
        blocks = blocks_of(its)
        p = paginate(blocks, first_avail, avail, item_gap)
        return blocks, p if len(too_long(blocks, p, first_avail, avail, item_gap)) <= long else [[]] * 99
    long = len(too_long(blocks_of(items), pages, first_avail, avail, item_gap))
    for level in levels:
        more = [raised(it, level) for it in items]
        blocks, p = fit(more)
        if len(p) <= count:
            items, pages = more, p
            break
    blocks = blocks_of(items)
    for page in range(len(pages)):
        here = {id(blocks[i].item) for i in pages[page] if blocks[i].item is not None}
        for level in levels:
            more = [raised(it, level) if id(it) in here else it for it in items]
            b, p = fit(more)
            if p == pages:
                items, blocks = more, b
                break
    return blocks, pages


def is_info(block):
    return block.item is not None and block.item.get("type") == "info"


def page_height(blocks, idx, item_gap):
    return sum(blocks[i].h for i in idx) + sum(item_gap for a, b in zip(idx, idx[1:]) if blocks[a].sep or blocks[b].number is not None)


def grow(items, blocks_of, pages, first_avail, avail, item_gap):
    """The blocks, with the places to work and draw in on each page as tall as its room allows; no item changes its page."""
    for n, idx in enumerate(pages):
        room = avail if n else first_avail
        here = {id(blocks_of(items)[i].item) for i in idx}
        for level in [k / 20 for k in range(52, 5, -1)]:
            more = [raised(it, level) if id(it) in here else it for it in items]
            if page_height(blocks_of(more), idx, item_gap) <= room:
                items = more
                break
    return blocks_of(items)


def young_layout(blocks_of, items, sizes, first_avail, avail):
    """Grades up to YOUNG: nothing shrinks but a story whose last lines would run onto one more page, and that a little."""
    own = sizes["passage"]

    def at(its, less, gap):
        sizes["passage"] = own - less
        try:
            blocks = blocks_of(its)
        finally:
            sizes["passage"] = own
        return blocks, paginate(blocks, first_avail, avail, gap)

    def reach(blocks, pages):
        return sum(any(blocks[i].item is None and blocks[i].number is None for i in idx) for idx in pages)
    smaller, gap = 0, GAP
    blocks, pages = at(items, 0, gap)
    for less in (0.5, 1, 1.5) if reach(blocks, pages) > 1 else ():
        b, p = at(items, less, gap)
        if reach(b, p) < reach(blocks, pages):
            smaller, blocks, pages = less, b, p
            break
    if len(pages) > 1:
        b, p = at(items, smaller, GAP * 0.75)
        if len(p) < len(pages):
            blocks, pages, gap = b, p, GAP * 0.75
    if len(pages) > 1:
        pages = fill_last(blocks, pages, avail, gap, 1)
    return grow(items, lambda its: at(its, smaller, gap)[0], pages, first_avail, avail, gap), pages, 1, gap


def true_size(ws):
    """Whether something on the page is measured with a real ruler, so it must print at its own size."""
    def kinds(x):
        if isinstance(x, dict):
            return ([x["kind"]] if "kind" in x else []) + [k for y in x.values() for k in kinds(y)]
        return [k for y in x for k in kinds(y)] if isinstance(x, list) else []
    note = s(ws.get("instructions_parent")).lower()
    return "ruler" in kinds(ws.get("items") or []) or "100%" in note or "true size" in note


def lay_out(L, ws, w, foot_top, body_top):
    """The worksheet's blocks on their pages, and the scale and space between items they are drawn at."""
    g, code = L["grade"], L["unit_code"][0].lower()
    items = [z for z in ws.get("items") or [] if isinstance(z, dict)]

    def at(scale, item_gap):
        blocks = group_compact(L, items, w / scale, g, code)
        return blocks, paginate(blocks, (body_top - foot_top) / scale, (body_top - FOOT_TOP) / scale, item_gap)

    def spread(pages, scale, item_gap):
        blocks_of = lambda its: group_compact(L, its, w / scale, g, code)
        return spread_room(items, blocks_of, pages, (body_top - foot_top) / scale, (body_top - FOOT_TOP) / scale, item_gap)
    blocks, pages = at(1, GAP)
    if g <= YOUNG:
        return young_layout(lambda its: group_compact(L, its, w, g, code), items, SIZES[g], body_top - foot_top, body_top - FOOT_TOP)
    last = sum(blocks[i].h + GAP for i in pages[-1])
    if len(pages) > 1 and last < 0.3 * (body_top - FOOT_TOP):
        for scale, k in () if true_size(ws) else TIGHTER:
            if scale < 0.91 and SIZES[g]["text"] * scale < SMALLEST:
                break
            b, p = at(scale, GAP * k)
            if len(p) < len(pages):
                return *spread(p, scale, GAP * k), scale, GAP * k
    blocks, pages = spread(pages, 1, GAP)
    if len(pages) > 1 and sum(blocks[i].h + GAP for i in pages[-1]) < 0.3 * (body_top - FOOT_TOP):
        pages = fill_last(blocks, pages, body_top - FOOT_TOP, GAP)
    return blocks, pages, 1, GAP


SUM = re.compile(r"(?<![\w.])\d{1,3}(?: [-+] \d{1,3})+(?: = (?:\d{1,3}(?!\d)|_{3,6}(?!_)))?")
# the shortest blank, where a word goes: not in a sum, by a number or a money sign, or before a choice to mark
WORD_BLANK = re.compile(r"(?<![_\d=+$/:\u2212-])(?<![\d=+/:<>\u00d7\u2212-] )___(?!_)(?! ?[\d=+/:<>%\u00d7\u00a2\u2212-])(?! +(?:\([a-z0-9]\)|[A-Ha-h][.)]))")


def for_new_readers(z):
    """The same item with each short sum, such as 5 + 5 + 5 or 7 + 8 = ___, held on one line, and with room for
    large letters in the shortest blank a word goes in."""
    if isinstance(z, list):
        return [for_new_readers(q) for q in z]
    if not isinstance(z, dict):
        return z
    held = lambda m: m.group(0).replace(" ", GLUE).replace("-", "\u2212") if len(m.group(0)) <= 24 else m.group(0)
    return {**z, "text": WORD_BLANK.sub("____", SUM.sub(held, z["text"]))} if isinstance(z.get("text"), str) else z


def draw_worksheet(c, L, ws):
    g = L["grade"]
    if g <= YOUNG:
        ws = {**ws, "items": for_new_readers(ws.get("items") or [])}
    code = L["unit_code"][0].lower()
    color = COLOR[code]
    x0, x1 = MARGIN_X, PAGE_W - MARGIN_X
    w = x1 - x0
    notes = note_lines_of(ws, w)
    foot_top = FOOT_TOP + (len(notes) * NOTE_PT * 1.3 + 6 if notes else 0)
    body_top = TOP - 54 - 8
    blocks, pages, scale, item_gap = lay_out(L, ws, w, foot_top, body_top)
    for p in too_long(blocks, pages, (body_top - foot_top) / scale, (body_top - FOOT_TOP) / scale, item_gap):
        warn(f"{L['id']}: page {p} runs over its foot; give an item fewer lines or a smaller table")
    x1, w = x0 + w / scale, w / scale        # from here on, sizes are before scaling
    tight = item_gap
    for p, idx in enumerate(pages):
        if g <= YOUNG:                       # a page with room to spare sets its items a little further apart
            spare = body_top - (FOOT_TOP if p else foot_top) - page_height(blocks, idx, tight)
            item_gap = tight + max(0, min(10, spare / max(1, len(idx) - 1)))
        if p:
            c.showPage()
        header(c, L, ws, color, x0, PAGE_W - MARGIN_X, p)
        footer(c, L, ws, x0, PAGE_W - MARGIN_X, p, len(pages), notes if p == 0 else [])
        if scale != 1:                       # shrink toward the top left corner of the page's body
            c.saveState()
            c.translate(x0 * (1 - scale), body_top * (1 - scale))
            c.scale(scale, scale)
        y = body_top
        for k, bi in enumerate(idx):
            b = blocks[bi]
            if k:
                prev = blocks[idx[k - 1]]
                if prev.sep and b.number is not None:
                    c.setStrokeColor(colors.HexColor("#e3e3e3"))
                    c.setLineWidth(0.6)
                    c.line(x0, y - item_gap / 2 + 1, x1, y - item_gap / 2 + 1)
                y -= item_gap if (prev.sep or b.number is not None) else 0
            c.saveState()
            try:
                if b.number and b.number > 0:
                    draw_number(c, x0, y, b.number, color)
                    b.draw(c, x0 + GUTTER, y, w - GUTTER)
                else:
                    b.draw(c, x0, y, w)
            except Exception as e:
                warn(f"{L['id']}: a worksheet block could not be drawn: {e}")
            c.restoreState()
            y -= b.h
        if scale != 1:
            c.restoreState()
    return len(pages)


def render_worksheet_pdf(L, path):
    wss = [w for w in (L["spec"].get("worksheets") or []) if isinstance(w, dict)]
    if not wss:
        return False
    check_spec(L)

    def build(tmp):
        c = rl_canvas.Canvas(tmp, pagesize=letter, invariant=1, pageCompression=1)
        c.setTitle(f"{L['id']} worksheet: {s(wss[0].get('title')) or s(L.get('title'))}")
        c.setAuthor("Home learning program")
        c.setCreator("tools/worksheets/render.py")
        for ws in wss:
            draw_worksheet(c, L, ws)
            c.showPage()
        c.save()
    return write_if_changed(path, build_to_bytes(build))


def page_count(L):
    """How many pages the lesson's worksheet takes (for checks)."""
    import io
    buf = io.BytesIO()
    c = rl_canvas.Canvas(buf, pagesize=letter, invariant=1)
    total = 0
    for ws in L["spec"].get("worksheets") or []:
        total += draw_worksheet(c, L, ws)
        c.showPage()
    return total


def numbered_count(ws):
    return sum(1 for it in ws.get("items") or [] if isinstance(it, dict) and it.get("type") not in UNNUMBERED)


# ----------------------------------------------------------------------------------------------- loading
def load_lessons(content_dir, levels=LEVELS):
    """Every grade 1 to 8 lesson, in course order, with its unit code, teacher's edition and spec."""
    out = {}
    for lv in levels:
        g = 0 if lv == "k3" else int(lv[1:])
        for unit_json in sorted(glob.glob(os.path.join(content_dir, lv, "units", "*", "unit.json"))):
            with open(unit_json, encoding="utf-8") as f:
                unit = json.load(f)
            code = unit["id"].split("-", 1)[1].upper()
            if lv == "k3" and code[0] not in "SH":   # Kindergarten's other pages are drawn with that level's own tools
                continue
            folder = os.path.dirname(unit_json)
            for jf in sorted(glob.glob(os.path.join(folder, "lessons", "*.json"))):
                try:
                    with open(jf, encoding="utf-8") as fh:
                        d = json.load(fh)
                except Exception as e:
                    warn(f"skipping {jf}: cannot parse ({e})")
                    continue
                md_path = jf[:-5] + ".md"
                md = open(md_path, encoding="utf-8").read() if os.path.exists(md_path) else ""
                out[d["id"]] = {"id": d["id"], "title": d.get("title"), "order": d.get("order"), "level": lv,
                                "grade": g, "unit": unit["id"], "unit_code": code, "standards": d.get("standards") or [],
                                "spec": d.get("printableSpec") or {}, "md": md, "json_path": jf,
                                "pdfs": d.get("printablePdfs") or []}
    return out


def pdf_rel(lid):
    return f"printables/lessons/{lid}.pdf"


def main(argv=None):
    ap = argparse.ArgumentParser(description="Render worksheets.")
    ap.add_argument("ids", nargs="*", help="levels (k3, g1 ... g8) or lesson ids (default: all)")
    ap.add_argument("--content", default=CONTENT)
    ap.add_argument("--out", default=None, help="output root (default: the content folder)")
    a = ap.parse_args(argv)
    levels = [z for z in a.ids if z in LEVELS] or LEVELS
    ids = [z for z in a.ids if z not in LEVELS]
    lessons = load_lessons(a.content, levels if not ids else LEVELS)
    targets = ids or list(lessons)
    out_root = os.path.abspath(a.out or a.content)
    ok, failed, skipped = 0, [], 0
    for lid in targets:
        L = lessons.get(lid)
        if not L:
            warn(f"lesson {lid} not found")
            failed.append(lid)
            continue
        if not L["spec"].get("worksheets"):
            skipped += 1
            continue
        try:
            ch = render_worksheet_pdf(L, os.path.join(out_root, L["level"], pdf_rel(lid)))
            ok += 1
            if ch:
                print(f"{lid}: updated")
        except Exception as e:
            failed.append(lid)
            warn(f"{lid}: render failed: {e}")
            traceback.print_exc(limit=3)
    print(f"{ok} worksheets rendered ({skipped} lessons have none)" + (f", {len(failed)} failed: {', '.join(failed)}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
