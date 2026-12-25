#!/usr/bin/env python3
"""Render every K1 lesson's "printableSpec" into a print-ready student page PDF.

    python3 lesson_pages.py                    # all lessons in ../../units/*/lessons/k1-*.json
    python3 lesson_pages.py k1-u03-m2          # one lesson (or several ids, or .json paths)
    python3 lesson_pages.py --name Ava         # fill in {{child_name}} / {{name_letters}}
    python3 lesson_pages.py --src DIR --out DIR

Output: ../pdf/<lesson-id>.pdf, one page per entry in "pages" (split when a page has
more than 4 items). Layouts: pairs | grid | trace | cut-out | mat | sequence | board |
free-draw. Unknown keys and layouts are logged as warnings and never crash the run.
"""
import argparse, glob, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from k1print import (SKILL_WORDS, draw_box, draw_box_front_only, new_pdf, footer, tally_x, picture, cut_box, dashed_line, start_dot,  # noqa: E402
                     big_char, dots, shape, grid_cells, emoji_png, page_size,
                     PICTURES, COLORS, INK, SOFT, LIGHT, MARGIN)
from reportlab.lib.colors import HexColor, white  # noqa: E402
from reportlab.lib.pagesizes import letter, landscape as rl_landscape  # noqa: E402
from reportlab.lib.utils import simpleSplit, ImageReader  # noqa: E402
from reportlab.pdfbase import pdfmetrics  # noqa: E402

K1_DIR = os.path.abspath(os.path.join(HERE, "..", ".."))
UNITS = os.path.join(K1_DIR, "units")
OUT = os.path.join(K1_DIR, "printables", "pdf")

TRACE_INK = HexColor("#b3b3b3")
CELL_LINE = HexColor("#cfcfcf")
TINT = {"red": "#fde2df", "blue": "#dfeafe", "yellow": "#fef6cf", "green": "#dcf7e6",
        "orange": "#ffe8d6", "purple": "#f1e3fd", "pink": "#fde3f0", "brown": "#f3e6d3",
        "gray": "#eeeeee", "black": "#e6e6e6", "white": "#ffffff"}
EXTRA_COLORS = {"black": HexColor("#222222"), "white": HexColor("#ffffff"),
                "grey": HexColor("#9ca3af"), "light blue": HexColor("#93c5fd"),
                "dark blue": HexColor("#1d4ed8"), "gold": HexColor("#eab308")}
BAR_COLORS = ["#93c5fd", "#fca5a5", "#86efac", "#fde68a"]
BLOCK_COLORS = ["red", "blue", "yellow", "green", "orange", "purple"]

# Child-facing letters, numerals and picture labels use Andika ("Child" in k1print), never under 24 pt.
CHILD, CHILD_B = "Child", "Child-Bold"
CHILD_MIN = 24
PARENT_MIN = 12      # gray lines for the grown-up on the activity area
FOOT_ROW = 32   # baseline of k1print.footer (k1print.FOOT_Y)
FOOT_LINE = 13  # a second tally line sits this far above it, and the activity area moves up as much
# Picture names taken out of pictures-k1.json because the picture showed something else.
# They are never drawn as a picture (not even from the K2 library): a labelled box instead.
REMOVED_PICS = {"mat", "rug", "mop", "bun", "wagon", "watering-can", "watering can", "whistle", "man",
                "socks", "seed", "seeds", "buns", "rugs", "mops", "mats", "wagons", "whistles"}
ZONE_TINTS = ["#eef6ff", "#fff4e6", "#eefbf1", "#fbeefe"]

# Pictures not in the shared libraries (drawn straight from the emoji font).
EXTRA_PICS = {"thumbs up": "👍", "thumbs down": "👎", "bridge": "🌉", "grass": "🌿", "stop sign": "🛑",
              "wheat": "🌾", "basket": "🧺", "flag": "🚩", "finish flag": "🏁", "troll": "👹",
              "garage": "🏡", "acorn": "🌰", "bean": "🫘", "paint": "🎨", "crayon2": "🖍️",
              "parking": "🅿️", "balloon2": "🎈", "plate": "🍽️", "puzzle piece": "🧩", "paper": "📄",
              "glue": "🧴", "sticker": "⭐"}

NAME_MARK = "\x00NAME\x00"
LETTERS_MARK = "\x00LETTERS\x00"
BLANK = "________"

SIZE = {"large": 1.0, "big": 1.0, "bigger": 1.0, "biggest": 1.0, "huge": 1.0, "giant": 1.0,
        "tall": 1.0, "taller": 1.0, "tallest": 1.0, "heavy": 1.0, "heavier": 1.0,
        "medium": 0.7, "middle": 0.7, "mid": 0.7, "light": 1.0, "lighter": 1.0,
        "small": 0.42, "little": 0.42, "smaller": 0.42, "littler": 0.42, "smallest": 0.32,
        "tiny": 0.3, "short": 0.42, "shorter": 0.42}
LENGTH = {"long": 1.0, "longer": 1.0, "longest": 1.0, "short": 0.4, "shorter": 0.4,
          "shortest": 0.3, "medium": 0.7}
SHAPES = {"circle", "square", "triangle", "rectangle", "star", "oval", "diamond", "rhombus",
          "hexagon", "heart", "pentagon", "semicircle", "half circle", "octagon"}
ROTATE = {"upside-down": 180, "upside down": 180, "upsidedown": 180, "flipped": 180, "sideways": 90,
          "on its side": 90, "tilted": 25, "upright": 0, "right way up": 0, "right-way-up": 0,
          "normal": 0, "correct": 0}
ALIASES = {"kitten": "cat", "kitty": "cat", "puppy": "dog", "doggy": "dog", "bunny rabbit": "rabbit",
           "toy bear": "teddy", "teddybear": "teddy", "bear toy": "teddy", "die": "dice", "dot cube": "dice",
           "cube": "blocks", "block": "blocks", "crayons": "crayon", "puddle": "water", "rain drop": "raindrop",
           "lady bug": "ladybug", "aeroplane": "airplane", "child": "girl", "me": "girl",
           "daughter": "girl", "mommy": "mom", "mother": "mom", "daddy": "dad", "father": "dad",
           "granny": "grandma", "grandmother": "grandma", "grandfather": "grandpa", "sunshine": "sun",
           "plant": "sprout", "bud": "sprout", "bloom": "flower", "seedling": "sprout",
           "caterpiller": "caterpillar", "puppet": "teddy", "doll": "girl",
           "bin": "box", "stuffed animal": "teddy", "porridge": "bowl", "goldilocks": "girl",
           "ice-cream": "ice cream", "fire truck": "firetruck", "rail": "train",
           "choo choo": "train", "cookie jar": "jar", "orange fruit": "orange",
           "bird nest": "nest", "chicken": "hen", "pup": "dog", "lamb": "sheep", "piggy": "pig",
           "bubbles": "soap", "wave": "water", "ocean": "water", "sea": "water", "river": "water",
           "pond": "water", "lake": "water", "beanie": "hat", "scarf": "yarn",
           "glove": "mitten", "rain cloud": "rain", "storm": "thunder", "lightning": "thunder",
           "snow": "snowflake", "fall leaf": "leaf", "autumn leaf": "leaf", "pinecone": "tree",
           "ladybird": "ladybug", "towel": "bath", "bathtub": "bath", "tub": "bath",
           "toothpaste tube": "toothpaste", "cereal": "bowl", "yogurt": "bowl", "toast": "bread",
           "cheese slice": "cheese", "finish": "finish flag", "end": "finish flag",
           "home": "house", "barn": "house", "thumbsup": "thumbs up", "thumbsdown": "thumbs down",
           "flower pot": "pot", "hill": "mountain",
           "spinner": "dice", "counter": "drop", "hot cross bun": "bagel", "playdough": "drop",
           "cracker": "cookie", "crackers": "cookie", "biscuit": "cookie", "snack": "cookie",
           "berry": "strawberry", "berries": "strawberry", "toy car": "car", "toy": "teddy",
           "wooden block": "blocks", "lego": "blocks", "duplo": "blocks", "jigsaw": "puzzle",
           "jigsaw puzzle": "puzzle", "dish": "plate"}

PAGE_KEYS = {"title", "instruction_for_parent", "layout", "items", "orientation", "landscape",
             "child_prompt", "prompt", "child_line", "say", "note", "subtitle", "parent_note",
             "instructions", "instruction", "cards", "spaces", "copies", "columns", "cols", "rows",
             "cardstock", "paper", "id", "print_note", "tip", "for_parent", "parent", "cut_outs", "cutouts", "cut_pieces",
             "skill_ids", "skill_id", "skills", "frame", "five_frame", "ten_frame"}
ITEM_KEYS = {"picture", "pictures", "size", "sizes", "task", "shape", "shapes", "count", "counts",
             "numeral", "numerals", "number", "numbers", "letter", "letters", "stroke", "strokes",
             "color", "colors", "colour", "label", "labels", "cards", "text", "word", "words",
             "caption", "dots", "arrangement", "from", "to", "start", "end", "name", "names", "pattern",
             "zones", "frame", "spaces", "prompt", "caption_lines", "lines", "name_line", "copies",
             "choices", "sides", "left", "right", "items", "kind", "type", "repeat", "times",
             "dots_on_spaces", "id", "answer", "note", "length", "lengths", "fill", "outline",
             "direction", "pictures_on_spaces", "title", "order", "step", "position", "positions",
             "rotate", "rotation", "layout", "mark", "group", "groups", "match", "target", "targets",
             "weight", "weights", "description", "alt", "ten_frame", "five_frame", "tens_frame", "scene",
             # seen in real lesson files
             "orientation", "orientations", "start_dots", "start_dot", "guides", "guide", "dotted",
             "boxes", "spots", "squares", "model", "syllables", "beats", "rhyme", "line", "say",
             "caption_for_parent", "tiles", "numeral_choices", "letter_choices", "color_choices",
             "picture_choices", "finish", "path", "spinner", "places", "picture_frame",
             "writing_lines_for_parent", "writing_lines", "lines_for_parent", "balloons_shown",
             "claps", "parts", "thumbs", "meaning", "question", "dictation_line", "box", "date_line",
             "style", "aligned", "size_cm", "cut_outs", "mover", "hat",
             # round 2: shapes with turns and non-examples, five-frames, blocks and puzzles,
             # one more / one less, fair share plates
             "rotations", "non_example", "non_examples", "nonexample", "nonexamples", "not_examples",
             "not_example", "examples", "example", "is_example", "not", "turned", "five_frames",
             "filled", "fill_count", "counters", "in_frame", "dots_in_frame", "frame_size",
             "plates", "plate", "snacks", "snack", "food", "treat", "treats", "per_plate", "shared", "share",
             "blocks", "tower", "towers", "stack", "puzzle", "pieces", "build_here", "build_space", "copy",
             "your_turn", "before", "after", "change", "add", "take_away", "remove", "plus", "minus",
             "more", "less", "one_more", "one_less", "operation", "result", "then", "show_after", "hide",
             "start_count", "end_count", "have", "now", "skill_ids", "skill_id", "prompt_type",
             "case", "cases", "model_lines", "model_line", "min_length_cm", "date_line_for_parent", "min_size_cm",
             "size_cm_min", "length_cm",
             "cut_lines", "segments", "parts_to_color", "pieces_each", "each", "glue_boxes", "balloons"}
HIDDEN = {"answer", "syllables", "beats", "rhyme", "step", "order", "id", "kind", "type", "description",
          "alt", "path", "dotted", "guide", "guides", "start_dot", "match", "note", "direction", "claps",
          "example", "is_example", "non_example", "not", "skill_ids", "skill_id", "prompt_type", "show_after"}


# ----------------------------------------------------------------------------- parsing

def read_lesson(path):
    """The lesson's JSON file (docs/content-format.md): the lesson itself, and its printable spec or None."""
    with open(path, encoding="utf-8") as f:
        lesson = json.load(f)
    return lesson, lesson.get("printableSpec")


# ----------------------------------------------------------------------------- context

class Ctx:
    def __init__(self, lesson_id, name=None):
        self.id = lesson_id
        self.name = name
        self.unknown_keys = {}
        self.unknown_pics = set()
        self.removed_pics = set()
        self.frame_default = None
        self.layout_hint = ""
        self.page_shape = None
        self.fallbacks = []
        self.notes = []
        self.layout = ""
        self.bottom = 0

    def warn_keys(self, keys, where):
        for k in keys:
            self.unknown_keys.setdefault(k, set()).add(where)


def name_letters(name):
    return list(dict.fromkeys(ch for ch in name.upper() if ch.isalpha()))


def subst(o, name):
    if isinstance(o, str):
        if name:
            return o.replace("{{child_name}}", name).replace("{{name_letters}}", " ".join(name_letters(name)))
        return o.replace("{{child_name}}", NAME_MARK).replace("{{name_letters}}", LETTERS_MARK)
    if isinstance(o, list):
        return [subst(v, name) for v in o]
    if isinstance(o, dict):
        return {k: subst(v, name) for k, v in o.items()}
    return o


def txt(s):
    if s is None:
        return ""
    s = str(s)
    return s.replace(NAME_MARK, BLANK).replace(LETTERS_MARK, "your child's name letters")


def has_mark(v):
    return isinstance(v, str) and (NAME_MARK in v or LETTERS_MARK in v)


def color_of(name):
    if not isinstance(name, str):
        return None
    n = name.strip().lower()
    if n in COLORS:
        return COLORS[n]
    if n in EXTRA_COLORS:
        return EXTRA_COLORS[n]
    if re.match(r"^#[0-9a-f]{6}$", n):
        return HexColor(n)
    return None


def tint_of(name):
    n = name.strip().lower() if isinstance(name, str) else ""
    return HexColor(TINT.get(n, "#f7f7f7"))


def resolve_picture(name):
    """Return (library key or None, size hint or None). Keys of EXTRA_PICS are valid too."""
    if not isinstance(name, str) or not name.strip():
        return None, None
    n = name.strip().lower()
    hint = None
    for suf in ("big", "small", "large", "little", "long", "short", "tall", "tiny", "turned", "rotated"):
        for pat in (f"-{suf}", f"_{suf}", f" {suf}"):
            if n.endswith(pat):
                hint, n = suf, n[: -len(pat)]
        for pat in (f"{suf}-", f"{suf}_", f"{suf} "):
            if n.startswith(pat):
                hint, n = suf, n[len(pat):]
    n = re.sub(r"\d+$", "", n).strip(" -_")
    if is_removed(n):
        return None, hint
    cands = [n, n.replace("-", " "), n.replace("_", " "), n.replace(" ", "-"), n.replace(" ", "")]
    more = []
    for cnd in cands:
        if cnd in ALIASES:
            more.append(ALIASES[cnd])
        if cnd.endswith("ies"):
            more.append(cnd[:-3] + "y")
        if cnd.endswith("es"):
            more.append(cnd[:-2])
        if cnd.endswith("s"):
            more.append(cnd[:-1])
        parts = [p for p in re.split(r"[ -]", cnd) if p]
        if len(parts) > 1:
            more += [parts[0], parts[-1]]
            if parts[-1].endswith("s"):
                more.append(parts[-1][:-1])
    for cnd in cands + more:
        if cnd in REMOVED_PICS:
            continue
        if cnd in PICTURES or cnd in EXTRA_PICS:
            return cnd, hint
        if cnd in ALIASES and (ALIASES[cnd] in PICTURES or ALIASES[cnd] in EXTRA_PICS):
            return ALIASES[cnd], hint
    return None, hint


def is_removed(name):
    """True for a picture name that was taken out of the K1 set (see REMOVED_PICS)."""
    if not isinstance(name, str):
        return False
    n = re.sub(r"\d+$", "", name.strip().lower()).strip(" -_")
    for suf in ("-big", "-small", "-large", "-little", " big", " small"):
        if n.endswith(suf):
            n = n[: -len(suf)]
    return n in REMOVED_PICS or n.replace("_", "-") in REMOVED_PICS or n.replace("-", " ") in REMOVED_PICS


def removed_in(o, found=None):
    """Every string in the printable spec that names a removed picture."""
    found = set() if found is None else found
    if isinstance(o, str):
        if is_removed(o):
            found.add(o.strip().lower())
    elif isinstance(o, list):
        for v in o:
            removed_in(v, found)
    elif isinstance(o, dict):
        for k, v in o.items():
            if k in ("layout", "title", "instruction_for_parent", "task", "text", "label", "caption_for_parent",
                     "line", "question", "meaning", "prompt", "scene", "word", "say", "caption"):
                continue  # free text and layout names ("mat") are not picture names
            removed_in(v, found)
    return found


def to_int(v, default=None):
    if isinstance(v, bool):
        return default
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str):
        m = re.search(r"\d+", v)
        if m:
            return int(m.group())
    return default


# ----------------------------------------------------------------------------- text helpers

def fit_lines(text, font, size, max_w, max_lines, min_size=9):
    while True:
        lines = simpleSplit(text, font, size, max_w)
        if len(lines) <= max_lines or size <= min_size:
            return lines[:max_lines], size
        size -= 1


def min_size_for(font):
    return CHILD_MIN if font.startswith("Child") else PARENT_MIN


def draw_text_block(c, text, cx, top, max_w, size=14, font="K1", color=None, max_lines=2):
    """Centered wrapped text whose first line top is at `top`. Returns height used.
    Grown-up text (K1 font) stays at 12 pt or more, child text (Andika) at 24 pt or more."""
    text = txt(text)
    if not text or max_w < 20:
        return 0
    size = max(size, min_size_for(font))
    lines, size = fit_lines(text, font, size, max_w, max_lines, min_size_for(font))
    c.setFillColor(color or INK); c.setFont(font, size)
    lh = size * 1.2
    for i, ln in enumerate(lines):
        c.drawCentredString(cx, top - size * 0.85 - i * lh, ln)
    c.setFillColor(INK)
    return lh * len(lines)


def text_height(text, size, max_w, font="K1", max_lines=2):
    text = txt(text)
    if not text or max_w < 20:
        return 0
    size = max(size, min_size_for(font))
    lines, size = fit_lines(text, font, size, max_w, max_lines, min_size_for(font))
    return size * 1.2 * len(lines)


def label_fit(text, max_w, size=28, max_lines=1):
    """A child-facing picture label: Andika bold at 24 pt or more. A label too long for that is
    really a sentence for the grown-up to read, so it drops to 13 pt in the grown-up font.
    -> (font, size, lines)."""
    t = txt(text)
    if not t or max_w < 20:
        return CHILD_B, CHILD_MIN, []
    size = max(size, CHILD_MIN)
    while True:
        lines = simpleSplit(t, CHILD_B, size, max_w)
        if len(lines) <= max_lines or size <= CHILD_MIN:
            break
        size -= 1
    if len(lines) <= max_lines:
        return CHILD_B, size, lines
    if len(t.split()) <= 3 and len(simpleSplit(t, CHILD_B, CHILD_MIN, max_w)) <= 2:
        return CHILD_B, CHILD_MIN, simpleSplit(t, CHILD_B, CHILD_MIN, max_w)
    lines, sz = fit_lines(t, "K1-Bold", 13, max_w, max(2, max_lines), PARENT_MIN)
    return "K1-Bold", sz, lines


def label_height(text, max_w, size=28, max_lines=1):
    font, sz, lines = label_fit(text, max_w, size, max_lines)
    return sz * 1.2 * len(lines)


def draw_label(c, text, cx, top, max_w, size=28, max_lines=1, color=None):
    """Centered child label whose first line top is at `top`. Returns height used."""
    font, sz, lines = label_fit(text, max_w, size, max_lines)
    if not lines:
        return 0
    c.setFillColor(color or INK); c.setFont(font, sz)
    for i, ln in enumerate(lines):
        c.drawCentredString(cx, top - sz * 0.85 - i * sz * 1.2, ln)
    c.setFillColor(INK)
    return sz * 1.2 * len(lines)


# ----------------------------------------------------------------------------- primitives

def my_header(c, title, lesson_id, note=None, child=None):
    """Big title, optional child line and a FOR YOU box (12 pt, wrapped inside the box).
    The footer is drawn separately by page_footer (it carries the skill tally)."""
    w, h = page_size(c)
    c.setFillColor(INK); c.setFont("K1-Bold", 26)
    c.drawString(MARGIN, h - MARGIN - 26, title)
    if child:
        c.setFont("K1", 13)
        c.drawString(MARGIN, h - MARGIN - 46, child)
    top_y = h - MARGIN - (56 if child else 40)
    if not note:
        return top_y - 10
    lines = simpleSplit(txt(note), "K1", PARENT_MIN, w - 2 * MARGIN - 80)
    bh = 14 + 14.5 * len(lines)
    c.setStrokeColor(LIGHT); c.setFillColor(HexColor("#f6f6f6"))
    c.roundRect(MARGIN, top_y - bh, w - 2 * MARGIN, bh, 6, stroke=1, fill=1)
    c.setFillColor(SOFT); c.setFont("K1-Bold", 9)
    c.drawString(MARGIN + 10, top_y - 13, "FOR YOU")
    c.setFillColor(INK); c.setFont("K1", PARENT_MIN)
    for i, ln in enumerate(lines):
        c.drawString(MARGIN + 64, top_y - 14 - 14.5 * i, ln)
    return top_y - bh - 16


def tally_width(sid):
    labs = ("on their own", "a little help", "not yet")
    return pdfmetrics.stringWidth(SKILL_WORDS.get(sid, sid), "K1", 8) + 6 + sum(13 + pdfmetrics.stringWidth(l, "K1", 8) for l in labs) + 10


def page_footer(c, lesson_id, text=None, skill_ids=None):
    """k1print.footer with the 3-box tally (on their own / a little help / not yet) for each skill.
    Two skills that do not fit on one line go on two lines. Returns the extra height that takes."""
    w, _ = page_size(c)
    sids = [str(s) for s in (skill_ids or []) if str(s).strip()][:2]
    right = pdfmetrics.stringWidth(text, "K1", 8) + 12 if text else 0
    if len(sids) < 2 or tally_x(lesson_id) + sum(tally_width(s) for s in sids) <= w - MARGIN - right:
        footer(c, lesson_id, text, skill_ids=sids or None)
        return 0
    # first skill on the upper line, second on the footer line, so they read top to bottom
    footer(c, lesson_id, text, skill_ids=sids[1:2])
    y = FOOT_ROW + FOOT_LINE
    x = tally_x(lesson_id)
    c.setFont("K1", 8); c.setFillColor(SOFT); c.setStrokeColor(SOFT)
    first = SKILL_WORDS.get(sids[0], sids[0])
    c.drawString(x, y, first)
    x += pdfmetrics.stringWidth(first, "K1", 8) + 6
    for lab in ("on their own", "a little help", "not yet"):
        c.rect(x, y - 1, 7, 7)
        c.drawString(x + 9, y, lab)
        x += 13 + pdfmetrics.stringWidth(lab, "K1", 8)
    c.setFillColor(INK); c.setStrokeColor(INK)
    return FOOT_LINE


def soft_box(c, x, y, w, h, color=None, fill=None, width=1.5, radius=12, dash=None):
    if w <= 2 or h <= 2:
        return
    c.saveState()
    c.setStrokeColor(color or CELL_LINE); c.setLineWidth(width)
    if dash:
        c.setDash(*dash)
    if fill is not None:
        c.setFillColor(fill)
    c.roundRect(x, y, w, h, min(radius, w / 2, h / 2), stroke=1, fill=1 if fill is not None else 0)
    c.restoreState()


def fallback_box(c, x, y, w, h, text, ctx, why):
    ctx.fallbacks.append(why)
    pad = 6
    soft_box(c, x + pad, y + pad, w - 2 * pad, h - 2 * pad, color=SOFT, dash=(4, 4))
    t = txt(text) or "?"
    size = max(PARENT_MIN, min(28, h / 5))
    lines, size = fit_lines(t, CHILD_B, size, max(w - 30, 30), max(1, int((h - 20) / (size * 1.3))), PARENT_MIN)
    c.setFont(CHILD_B, size); c.setFillColor(INK)
    tot = len(lines) * size * 1.25
    for i, ln in enumerate(lines):
        c.drawCentredString(x + w / 2, y + h / 2 + tot / 2 - size - i * size * 1.25 + size * 0.2, ln)


def emoji_image(c, glyph, x, y, size):
    path = emoji_png(glyph)
    img = ImageReader(path)
    iw, ih = img.getSize()
    s = size / max(iw, ih)
    dw, dh = iw * s, ih * s
    c.drawImage(path, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh, mask="auto")


SHAPE_MODS = {"open": "open", "gap": "open", "broken": "open", "unclosed": "open", "notclosed": "open",
              "rounded": "rounded", "round": "rounded", "curvy": "rounded", "soft": "rounded", "bumpy": "rounded",
              "thin": "thin", "skinny": "thin", "long": "thin", "tall": "thin", "narrow": "thin", "stretched": "thin",
              "flat": "wide", "wide": "wide", "fat": "wide", "wavy": "wavy", "squiggly": "wavy"}


def shape_name(name):
    """'triangle-turned' -> ('triangle', scale, rotation, mods); None if not a shape name.
    mods: open (a gap, not closed), rounded (round corners), thin (long and skinny), wide, wavy."""
    if not isinstance(name, str):
        return None
    n = name.strip().lower().replace("_", "-")
    n = re.sub(r"\b(not-a|not a|non-example|nonexample|almost)[- ]", "", n)
    parts = [p for p in re.split(r"[- ]", n) if p]
    base = next((p for p in parts if p in SHAPES), None)
    if not base and "half" in parts and "circle" in parts:
        base = "semicircle"
    if not base:
        return None
    if n in ("star", "heart"):
        return None  # these have real pictures
    scale, rot = 1.0, 0
    if any(p in ("small", "little", "tiny") for p in parts):
        scale = 0.55
    if "upside" in parts or ("down" in parts and "up" not in parts):
        rot = 180
    elif "sideways" in parts or "side" in parts:
        rot = 90
    elif any(p in ("turned", "rotated", "tilted", "tipped", "tilt", "tip", "slanted", "leaning", "crooked")
             for p in parts):
        rot = {"triangle": 35, "square": 45, "rectangle": 90, "oval": 90}.get(base, 30)
    for p in parts:
        m = re.match(r"^(\d+)(deg)?$", p)
        if m and int(m.group(1)) <= 360:
            rot = int(m.group(1))
    mods = tuple(sorted({SHAPE_MODS[p] for p in parts if p in SHAPE_MODS and p != base}))
    return base, scale, rot, mods


def draw_pic(c, name, x, y, size, ctx, rotate=0):
    """Picture by (lenient) name into a size x size square at lower-left (x, y)."""
    if size < 4:
        return False
    if isinstance(name, dict):
        draw_side(c, normalize(name, ctx, "picture"), (x, y, size, size), ctx)
        return True
    sn = shape_name(name)
    if sn:
        base, sc, rot, mods = sn
        draw_shape(c, base, x + size / 2, y + size / 2, size * 0.85 * sc, None, ctx, rotate=rot + rotate, mods=mods)
        return True
    key, _ = resolve_picture(name)
    if key:
        if rotate:
            c.saveState(); c.translate(x + size / 2, y + size / 2); c.rotate(rotate)
            x0, y0 = -size / 2, -size / 2
        else:
            x0, y0 = x, y
        if key in PICTURES:
            picture(c, key, x0, y0, size)
        else:
            emoji_image(c, EXTRA_PICS[key], x0, y0, size)
        if rotate:
            c.restoreState()
        return True
    cn = color_of(name)
    if cn is not None:
        c.setFillColor(cn); c.setStrokeColor(INK); c.setLineWidth(2)
        c.circle(x + size / 2, y + size / 2, size * 0.42, stroke=1, fill=1); c.setFillColor(INK)
        return True
    if is_removed(name):
        ctx.removed_pics.add(str(name).strip().lower())
    else:
        ctx.unknown_pics.add(str(name))
    fallback_box(c, x, y, size, size, str(name), ctx, f"picture '{name}'")
    return False


def shape_points(kind, hs, mods):
    """Corner points of a polygon shape (y up), or None for round ones."""
    if kind == "triangle":
        if "thin" in mods:
            return [(-hs * 0.36, -hs * 0.95), (hs * 0.36, -hs * 0.95), (0, hs * 0.95)]
        if "wide" in mods:
            return [(-hs, -hs * 0.45), (hs, -hs * 0.45), (0, hs * 0.4)]
        return [(-hs, -hs * 0.85), (hs, -hs * 0.85), (0, hs * 0.9)]
    if kind == "square":
        return [(-hs, -hs), (hs, -hs), (hs, hs), (-hs, hs)]
    if kind == "rectangle":
        k = 0.3 if "thin" in mods else 0.55
        return [(-hs, -hs * k), (hs, -hs * k), (hs, hs * k), (-hs, hs * k)]
    if kind in ("diamond", "rhombus"):
        return [(0, -hs), (hs * 0.7, 0), (0, hs), (-hs * 0.7, 0)]
    if kind in ("hexagon", "pentagon", "octagon"):
        k = {"hexagon": 6, "pentagon": 5, "octagon": 8}[kind]
        return [(hs * math.cos(math.pi / 2 + i * 2 * math.pi / k), hs * math.sin(math.pi / 2 + i * 2 * math.pi / k))
                for i in range(k)]
    return None


def draw_shape_variant(c, kind, size, mods, fill, lw):
    """Odd examples and non-examples: an open shape (with a gap), round corners, long and thin, wavy."""
    hs = size / 2
    pts = shape_points(kind, hs, mods)
    f = 1 if (fill is not None and "open" not in mods) else 0
    c.setLineWidth(lw); c.setStrokeColor(INK); c.setLineJoin(1); c.setLineCap(1)
    if fill is not None:
        c.setFillColor(fill)
    p = c.beginPath()
    if pts is None:  # circle or oval
        ry = hs * (0.62 if kind == "oval" or "wide" in mods else 1.0)
        rx = hs * (0.62 if "thin" in mods else 1.0)
        if "open" in mods:
            p.arc(-rx, -ry, rx, ry, 300, 300)   # leaves a gap on the right
            c.drawPath(p, stroke=1, fill=0)
        elif "wavy" in mods:
            for i in range(73):
                a = 2 * math.pi * i / 72
                rr = 1 + 0.07 * math.sin(a * 8)
                (p.moveTo if i == 0 else p.lineTo)(rx * rr * math.cos(a), ry * rr * math.sin(a))
            p.close(); c.drawPath(p, stroke=1, fill=f)
        else:
            c.ellipse(-rx, -ry, rx, ry, stroke=1, fill=f)
        return
    k = len(pts)
    if "rounded" in mods:
        t = 0.32
        mid = lambda a, b, u: (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)  # noqa: E731
        start = mid(pts[0], pts[1], t)
        p.moveTo(*start)
        for i in range(k):
            a, b, cnext = pts[i], pts[(i + 1) % k], pts[(i + 2) % k]
            p.lineTo(*mid(a, b, 1 - t))
            e = mid(b, cnext, t)
            p.curveTo(b[0], b[1], b[0], b[1], e[0], e[1])
        p.close(); c.drawPath(p, stroke=1, fill=f)
    elif "open" in mods:
        # all sides but most of the last one: the shape is not closed
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        last = pts[-1]
        p.lineTo(last[0] + (pts[0][0] - last[0]) * 0.55, last[1] + (pts[0][1] - last[1]) * 0.55)
        c.drawPath(p, stroke=1, fill=0)
    elif "wavy" in mods:
        first = True
        for i in range(k):
            a, b = pts[i], pts[(i + 1) % k]
            nx, ny = -(b[1] - a[1]), b[0] - a[0]
            ln = math.hypot(nx, ny) or 1
            for j in range(13):
                u = j / 12
                off = math.sin(u * math.pi * 3) * hs * 0.06
                q = (a[0] + (b[0] - a[0]) * u + nx / ln * off, a[1] + (b[1] - a[1]) * u + ny / ln * off)
                (p.moveTo if first else p.lineTo)(*q)
                first = False
        p.close(); c.drawPath(p, stroke=1, fill=f)
    else:
        p.moveTo(*pts[0])
        for q in pts[1:]:
            p.lineTo(*q)
        p.close(); c.drawPath(p, stroke=1, fill=f)


def draw_shape(c, kind, cx, cy, size, color, ctx, dashed=False, rotate=0, width=None, mods=()):
    kind = (kind or "").strip().lower()
    fill = color_of(color) if isinstance(color, str) else color
    lw = width or (4 if size > 80 else 3)
    if rotate % 90 and kind in ("square", "rectangle", "triangle", "diamond", "rhombus", "oval"):
        a = math.radians(rotate % 90)
        size = size / (abs(math.cos(a)) + abs(math.sin(a))) * (1.25 if kind != "square" else 1.0)
    c.saveState()
    if dashed:
        c.setDash(8, 6)
    if mods and kind in ("circle", "oval", "square", "triangle", "rectangle", "diamond", "rhombus", "hexagon",
                         "pentagon", "octagon"):
        c.translate(cx, cy); c.rotate(rotate)
        draw_shape_variant(c, kind, size, mods, fill, lw)
    elif kind in ("circle", "square", "triangle", "rectangle", "star"):
        shape(c, kind, cx, cy, size, fill=fill, rotate=rotate, width=lw)
    else:
        c.translate(cx, cy); c.rotate(rotate)
        c.setLineWidth(lw); c.setStrokeColor(INK)
        if fill is not None:
            c.setFillColor(fill)
        f = 1 if fill is not None else 0
        hs = size / 2
        if kind == "oval":
            c.ellipse(-hs, -hs * 0.62, hs, hs * 0.62, stroke=1, fill=f)
        elif kind in ("diamond", "rhombus"):
            p = c.beginPath(); p.moveTo(0, hs); p.lineTo(hs * 0.7, 0)
            p.lineTo(0, -hs); p.lineTo(-hs * 0.7, 0); p.close(); c.drawPath(p, stroke=1, fill=f)
        elif kind in ("hexagon", "pentagon", "octagon"):
            k = {"hexagon": 6, "pentagon": 5, "octagon": 8}[kind]
            p = c.beginPath()
            for i in range(k):
                a = math.pi / 2 + i * 2 * math.pi / k
                (p.moveTo if i == 0 else p.lineTo)(hs * math.cos(a), hs * math.sin(a))
            p.close(); c.drawPath(p, stroke=1, fill=f)
        elif kind in ("semicircle", "half circle"):
            p = c.beginPath(); p.arc(-hs, -hs * 1.3, hs, hs * 0.7, 0, 180); p.close()
            c.drawPath(p, stroke=1, fill=f)
        elif kind == "heart":
            if fill is None:
                c.setFillColor(COLORS["red"]); f = 1
            p = c.beginPath(); p.moveTo(0, -hs * 0.9)
            p.curveTo(-hs * 1.3, -hs * 0.1, -hs * 0.7, hs * 1.0, 0, hs * 0.45)
            p.curveTo(hs * 0.7, hs * 1.0, hs * 1.3, -hs * 0.1, 0, -hs * 0.9)
            p.close(); c.drawPath(p, stroke=1, fill=f)
        else:
            c.restoreState()
            fallback_box(c, cx - size / 2, cy - size / 2, size, size, kind, ctx, f"shape '{kind}'")
            return
    c.restoreState()


DICE = {1: [(0, 0)], 2: [(-1, 1), (1, -1)], 3: [(-1, 1), (0, 0), (1, -1)],
        4: [(-1, 1), (1, 1), (-1, -1), (1, -1)], 5: [(-1, 1), (1, 1), (0, 0), (-1, -1), (1, -1)],
        6: [(-1, 1), (1, 1), (-1, 0), (1, 0), (-1, -1), (1, -1)]}


def draw_dots(c, n, cx, cy, size, arrangement=None, card=True):
    if card:
        soft_box(c, cx - size / 2, cy - size / 2, size, size, color=INK, width=2.5, radius=size * 0.12, fill=white)
    n = max(0, min(int(n), 10))
    if n <= 6 and arrangement in (None, "dice", "die"):
        dots(c, n, cx, cy, size * 0.95, "dice", r=size * 0.085)
    elif arrangement in ("line", "row") and n <= 6:
        dots(c, n, cx, cy, size * 0.95, "line", r=min(size * 0.07, size * 0.95 / (n + 1) * 0.38))
    elif arrangement == "scatter":
        dots(c, n, cx, cy, size * 0.9, "scatter", r=size * 0.06)
    else:  # 7-10 in two rows of five (frame-like)
        r = size * 0.065
        for i in range(n):
            row, col = (0, i) if i < 5 else (1, i - 5)
            step = size * 0.17
            x0 = cx - step * 2
            c.circle(x0 + col * step, cy + size * 0.13 - row * size * 0.26, r, stroke=0, fill=1)


def count_grid(n, w=None, h=None):
    """Columns and rows for n pictures: one row, two rows, or rows of five; pick the biggest fit."""
    n = max(1, n)
    if n > 5:
        cands = [(math.ceil(n / 2), 2), (5, 2)]
    else:
        cands = [(n, 1), (math.ceil(n / 2), 2 if n > 1 else 1)]
    if w is None or h is None:
        return cands[0]
    return max(cands, key=lambda cr: min(w / cr[0], h / cr[1]))


def draw_pic_group(c, name, n, x, y, w, h, ctx, scale=1.0, bottom=False, arrangement=None, rotate=0):
    n = max(1, min(int(n), 10))
    if arrangement in ("dice", "die") and n <= 6:
        s = min(w, h) * 0.3 * scale
        cx, cy = x + w / 2, (y + 4 + min(w, h) * 0.5) if bottom else y + h / 2
        for dx, dy in DICE[n]:
            draw_pic(c, name, cx + dx * s * 1.05 - s / 2, cy + dy * s * 1.05 - s / 2, s, ctx, rotate)
        return
    if arrangement in ("line", "row"):
        cols, rows = n, 1
    else:
        cols, rows = count_grid(n, w, h)
    cell = min(w / cols, h / rows, 240)
    s = cell * 0.88 * scale
    gx = x + (w - cell * cols) / 2
    gy = (y + 4) if bottom else y + (h - cell * rows) / 2
    for i in range(n):
        r, col = divmod(i, cols)
        draw_pic(c, name, gx + col * cell + (cell - s) / 2, gy + (rows - 1 - r) * cell + (cell - s) / 2, s, ctx, rotate)


def draw_char(c, ch, x, y, w, h, scale=1.0, outline=False, color=None, bottom=False, dashed=False):
    ch = txt(ch)
    if not ch or w < 4 or h < 4:
        return None
    width_per = max(pdfmetrics.stringWidth(ch, CHILD_B, 100) / 100, 0.4)
    size = min(w * 0.9 / width_per, h * 0.98) * scale
    size = max(min(size, 300), CHILD_MIN)   # child letters and numerals: Andika, 24 pt or more
    cx = x + w / 2
    cy = (y + 4 + size * 0.36) if bottom else (y + h / 2)
    col = color_of(color) if isinstance(color, str) else color
    if outline:
        c.saveState()
        if dashed:
            c.setDash(6, 5)
        t = c.beginText(); t.setTextRenderMode(1); t.setFont(CHILD_B, size)
        c.setStrokeColor(col or (TRACE_INK if dashed else INK)); c.setLineWidth(3 if dashed else 3.5)
        tw = pdfmetrics.stringWidth(ch, CHILD_B, size)
        t.setTextOrigin(cx - tw / 2, cy - size * 0.36); t.textOut(ch); c.drawText(t)
        c.restoreState()
    else:
        big_char(c, ch, cx, cy, size, color=col)
    return size


def draw_bar(c, length_frac, x, y, w, h, color, pic, ctx, idx=0):
    """Long/short comparison: a rounded strip from a common left start, picture at its left."""
    ph = h * 0.85
    bar_h = min(h * 0.42, 60)
    by = y + (h - bar_h) / 2
    start = x + ph * 0.5
    bl = max((w - ph * 0.5) * length_frac, ph * 0.6)
    col = color_of(color) if isinstance(color, str) else None
    c.saveState()
    c.setFillColor(col or HexColor(BAR_COLORS[idx % len(BAR_COLORS)]))
    c.setStrokeColor(INK); c.setLineWidth(2.5)
    c.roundRect(start, by, bl, bar_h, bar_h / 2, stroke=1, fill=1)
    c.restoreState()
    if pic:
        draw_pic(c, pic, x, y + (h - ph) / 2, ph, ctx)


def veil(c, x, y, s, alpha=0.5):
    """Wash a picture out so the dashed tracing line on top stays easy to see."""
    c.saveState(); c.setFillColor(white); c.setFillAlpha(alpha)
    c.rect(x - 2, y - 2, s + 4, s + 4, stroke=0, fill=1); c.restoreState()


def end_dot(c, x, y, r=6):
    c.saveState(); c.setStrokeColor(TRACE_INK); c.setLineWidth(2)
    c.circle(x, y, r, stroke=1, fill=0); c.restoreState()


def draw_stroke(c, kind, x, y, w, h, n=1, pic_from=None, pic_to=None, ctx=None, guide=True, under=None, model=0,
                ends=True):
    """Tracing strokes with green start dots. guide=False draws only start and end dots.
    model=k draws the first k strokes as solid gray model lines to copy."""
    kind = (kind or "vertical").strip().lower()
    n = max(1, min(int(n or 1), 6))
    col = TRACE_INK
    lw = 5
    dot = 9

    def seg(x1, y1, x2, y2, i=0):
        if i < model:
            c.saveState(); c.setStrokeColor(col); c.setLineWidth(lw); c.setLineCap(1)
            c.line(x1, y1, x2, y2); c.restoreState()
        elif guide:
            dashed_line(c, x1, y1, x2, y2, width=lw, color=col)
        elif ends:
            end_dot(c, x2, y2)

    if kind in ("vertical", "down", "up", "line down", "vertical line", "vertical lines", "|", "rain"):
        shared = (pic_from or pic_to) and n > 1 and w / n < 110
        if shared:   # one big picture on top and one at the bottom, the lines between them
            ps = min(h * 0.18, w * 0.8, 110)
        else:
            ps = min(h * 0.24, w / n * 0.7, 72) if (pic_from or pic_to) else 0
        top = y + h - (ps + 8 if pic_from else 10)
        bot = y + (ps + 8 if pic_to else 10)
        lx0, lw0 = (x + w * 0.15, w * 0.7) if shared else (x, w)
        step = lw0 / n
        if shared and pic_from:
            draw_pic(c, pic_from, x + (w - ps) / 2, y + h - ps - 2, ps, ctx)
        if shared and pic_to:
            draw_pic(c, pic_to, x + (w - ps) / 2, y + 2, ps, ctx)
        for i in range(n):
            lx = lx0 + step * (i + 0.5)
            if pic_from and not shared:
                draw_pic(c, pic_from, lx - ps / 2, y + h - ps - 2, ps, ctx)
            if pic_to and not shared:
                draw_pic(c, pic_to, lx - ps / 2, y + 2, ps, ctx)
            seg(lx, top - dot - 4, lx, bot, i)
            start_dot(c, lx, top - dot, r=dot)
        return top - dot - 4 - bot
    elif kind in ("horizontal", "across", "side to side", "line across", "horizontal line",
                  "horizontal lines", "-", "road"):
        rows = n
        rh = h / rows
        ps = min(rh * 0.8, 80, w * 0.16) if (pic_from or pic_to) else 0
        for i in range(rows):
            ly = y + h - rh * (i + 0.5)
            left = x + (ps + 10 if pic_from else 12)
            right = x + w - (ps + 10 if pic_to else 12)
            if pic_from:
                draw_pic(c, pic_from, x + 2, ly - ps / 2, ps, ctx)
            if pic_to:
                draw_pic(c, pic_to, x + w - ps - 2, ly - ps / 2, ps, ctx)
            seg(left + dot + 4, ly, right, ly, i)
            start_dot(c, left + dot, ly, r=dot)
        return right - left - dot - 4
    elif kind in ("circle", "round", "around", "circles", "o", "round and round"):
        r = min(w / n * 0.4, h * 0.42)
        for i in range(n):
            cx = x + w / n * (i + 0.5); cy = y + h / 2
            if under:
                draw_pic(c, under, cx - r * 0.75, cy - r * 0.75, r * 1.5, ctx)
                veil(c, cx - r * 0.75, cy - r * 0.75, r * 1.5)
            if guide or i < model:
                c.saveState(); c.setStrokeColor(col); c.setLineWidth(lw)
                if i >= model:
                    c.setDash(8, 6)
                c.circle(cx, cy, r, stroke=1, fill=0); c.restoreState()
            start_dot(c, cx, cy + r, r=dot)
        return 2 * r
    elif kind in ("cross", "plus", "+", "crosses", "plus sign", "plus signs"):
        a = min(w / n * 0.42, h * 0.44)
        for i in range(n):
            cx = x + w / n * (i + 0.5); cy = y + h / 2
            if under:
                draw_pic(c, under, cx - a * 0.95, cy - a * 0.95, a * 1.9, ctx)
                veil(c, cx - a * 0.95, cy - a * 0.95, a * 1.9)
            seg(cx, cy + a - dot - 4, cx, cy - a, i)
            seg(cx - a + dot + 4, cy, cx + a, cy, i)
            start_dot(c, cx, cy + a - dot, r=dot)
            start_dot(c, cx - a + dot, cy, r=dot, color=COLORS["blue"])
        return 2 * a - dot - 4
    elif kind in ("dots", "dot", "tap", "taps", "dot dot"):
        k = max(n, 4)
        for i in range(k):
            cx = x + w / k * (i + 0.5)
            end_dot(c, cx, y + h / 2, r=min(14, w / k * 0.3))
        start_dot(c, x + w / k * 0.5, y + h / 2, r=7)
    elif kind in ("diagonal", "slant", "zigzag", "wave", "wavy"):
        step = w / n
        for i in range(n):
            lx = x + step * i + step * 0.2
            seg(lx + dot, y + h - 14, lx + step * 0.6, y + 14, i)
            start_dot(c, lx + dot, y + h - 14, r=dot)
    else:
        if ctx:
            fallback_box(c, x, y, w, h, kind, ctx, f"stroke '{kind}'")


def draw_frame(c, n, x, y, w, h, filled=0, pic=None, ctx=None, fixed=True):
    """A row of n boxes (a five-frame when n is 5, two rows of five for 6 to 10). The first
    `filled` boxes get a counter (a red dot, or the picture), filled left to right, top row first."""
    n = max(1, min(int(n), 10))
    cols = 5 if n > 5 else n
    rows = 2 if n > 5 else 1
    if not fixed and n <= 5 and h > w * 1.2 and min(w, h / n) > min(w / n, h):
        cols, rows = 1, n   # spots on a tall mat: one column, so each spot stays big
    s = min(w / cols, h / rows) * 0.98
    s = min(s, 140)
    x0 = x + (w - s * cols) / 2; y0 = y + (h - s * rows) / 2
    c.saveState(); c.setStrokeColor(INK); c.setLineWidth(4); c.setFillColor(white)
    c.roundRect(x0, y0, s * cols, s * rows, 8, stroke=1, fill=1)
    c.setLineWidth(2.5)
    for i in range(1, cols):
        c.line(x0 + s * i, y0, x0 + s * i, y0 + s * rows)
    for j in range(1, rows):
        c.line(x0, y0 + s * j, x0 + s * cols, y0 + s * j)
    if n < cols * rows:
        c.setFillColor(HexColor("#eeeeee"))
        for k in range(n, cols * rows):
            r, cl = divmod(k, cols)
            c.rect(x0 + s * cl + 3, y0 + s * (rows - 1 - r) + 3, s - 6, s - 6, stroke=0, fill=1)
    c.restoreState()
    for k in range(max(0, min(int(filled or 0), n))):
        r, cl = divmod(k, cols)
        bx, by = x0 + s * cl, y0 + s * (rows - 1 - r)
        if pic and ctx is not None:
            draw_pic(c, pic, bx + s * 0.14, by + s * 0.14, s * 0.72, ctx)
        else:
            c.setFillColor(COLORS["red"]); c.setStrokeColor(INK); c.setLineWidth(2)
            c.circle(bx + s / 2, by + s / 2, s * 0.32, stroke=1, fill=1); c.setFillColor(INK)


def draw_pattern(c, seq, x, y, w, h, ctx):
    seq = list(seq)[:10]
    if not seq:
        return
    k = len(seq)
    s = min(w / k * 0.86, h * 0.86, 120)
    gap = (w - s * k) / max(k, 1)
    for i, el in enumerate(seq):
        px = x + gap / 2 + i * (s + gap); py = y + (h - s) / 2
        if el is None or (isinstance(el, str) and el.strip().lower() in ("?", "", "blank", "_", "empty", "next")):
            soft_box(c, px, py, s, s, color=INK, width=2.5, dash=(6, 5), radius=s * 0.12)
            c.setFont(CHILD_B, max(s * 0.5, CHILD_MIN)); c.setFillColor(SOFT)
            c.drawCentredString(px + s / 2, py + s * 0.32, "?"); c.setFillColor(INK)
        elif isinstance(el, dict):
            draw_side(c, normalize(el, ctx, "pattern"), (px, py, s, s), ctx)
        elif isinstance(el, (int, float)):
            draw_char(c, str(int(el)), px, py, s, s)
        else:
            e = str(el).strip().lower()
            if color_of(e) is not None and resolve_picture(e)[0] in (None, "red", "yellow"):
                c.setFillColor(color_of(e)); c.setStrokeColor(INK); c.setLineWidth(2.5)
                c.circle(px + s / 2, py + s / 2, s * 0.42, stroke=1, fill=1); c.setFillColor(INK)
            elif len(e) <= 2 and not resolve_picture(e)[0] and not shape_name(e):
                draw_char(c, str(el), px, py, s, s)
            else:
                draw_pic(c, e, px, py, s, ctx)


ZONE_POS = {"on": "top", "on top": "top", "on top of": "top", "above": "top", "over": "top",
            "under": "bottom", "below": "bottom", "underneath": "bottom", "beneath": "bottom",
            "in": "center", "inside": "center", "in front": "front", "in front of": "front",
            "behind": "back", "next to": "right", "beside": "right", "by": "right",
            "out": "left", "outside": "left", "between": "left"}


def draw_zones(c, zones, pic, x, y, w, h, ctx):
    """A position scene: the object big in the middle, labelled spots around it."""
    ps = min(w * 0.42, h * 0.42)
    cx, cy = x + w / 2, y + h / 2
    px, py = cx - ps / 2, cy - ps / 2
    if pic:
        draw_pic(c, pic, px, py, ps, ctx)
    else:
        soft_box(c, px, py, ps, ps, color=INK, width=3)
    spots = {
        "top": (cx - ps * 0.45, py + ps + 6, ps * 0.9, min(ps * 0.55, y + h - py - ps - 10)),
        "bottom": (cx - ps * 0.45, y + 4, ps * 0.9, min(ps * 0.55, py - y - 10)),
        "center": (cx - ps * 0.22, cy - ps * 0.22, ps * 0.44, ps * 0.44),
        "right": (px + ps + 10, cy - ps * 0.3, min(ps * 0.6, x + w - px - ps - 14), ps * 0.6),
        "left": (x + 4, cy - ps * 0.3, min(ps * 0.6, px - x - 14), ps * 0.6),
        "front": (cx - ps * 0.3, y + 4, ps * 0.6, min(ps * 0.4, py - y - 10)),
        "back": (x + 4, py + ps * 0.6, min(ps * 0.6, px - x - 14), ps * 0.4),
    }
    used = set()
    for z in zones:
        zl = txt(z).strip().lower() if isinstance(z, str) else txt((z or {}).get("label", "")).lower()
        pos = ZONE_POS.get(zl)
        if not pos or pos in used:
            pos = next((p for p in ("left", "right", "top", "bottom") if p not in used), None)
        if not pos:
            continue
        used.add(pos)
        bx, by, bw, bh = spots[pos]
        if bw < 20 or bh < 16:
            continue
        soft_box(c, bx, by, bw, bh, color=SOFT, width=2, dash=(6, 5), radius=10,
                 fill=HexColor("#ffffff") if pos == "center" else None)
        word = zl.upper() if zl else ""
        fs = max(CHILD_MIN, min(30, bh * 0.4))
        while fs > CHILD_MIN and pdfmetrics.stringWidth(word, CHILD_B, fs) > bw - 8:
            fs -= 1
        c.setFont(CHILD_B, fs); c.setFillColor(SOFT)
        c.drawCentredString(bx + bw / 2, by + bh / 2 - fs * 0.35, word)
        c.setFillColor(INK)


def draw_box_scene(c, mover, pos, x, y, w, h, ctx):
    """In, on or under one box, as on the position cards: the box stands open, shut, or up on two legs."""
    bw, bh, size = h * 0.6, h * 0.38, h * 0.5
    bx, by, mid = x + (w - bw * 1.28) / 2, y + 4, x + w / 2
    if pos == "center":
        draw_box(c, bx, by, bw, bh, open_top=True)
        draw_pic(c, mover, mid - size / 2, by + bh - size * 0.3, size, ctx)
        draw_box_front_only(c, bx, by, bw, bh)
    elif pos == "top":
        draw_box(c, bx, by, bw, bh)
        draw_pic(c, mover, mid - size / 2, by + bh + bw * 0.08, size, ctx)
    else:
        size *= 0.85
        leg = size * 1.05
        c.setFillColor(HexColor("#9ca3af")); c.setStrokeColor(INK); c.setLineWidth(2)
        for lx in (bx, bx + bw * 0.86):
            c.rect(lx, by, bw * 0.14, leg, stroke=1, fill=1)
        c.setLineWidth(1)
        draw_pic(c, mover, bx + bw / 2 - size / 2, by, size, ctx)
        draw_box(c, bx, by + leg, bw, bh * 0.8)


def draw_places(c, anchor, mover, places, x, y, w, h, ctx):
    """Position words: the anchor picture with the mover next to / on top / behind / in front / under it."""
    places = [str(p).strip().lower() for p in places][:3]
    pos_of = [ZONE_POS.get(p, "right") for p in places]
    if str(anchor).lower() == "box" and len(pos_of) == 1 and pos_of[0] in ("center", "top", "bottom"):
        draw_box_scene(c, mover, pos_of[0], x, y, w, h, ctx)
        return
    A = min(w * 0.5, h * 0.55)
    M = A * 0.42
    ax = x + (w - A - (M + 8 if "right" in pos_of else 0)) / 2
    ay = y + (h - A) / 2 - (M * 0.35 if "top" in pos_of else 0) + (M * 0.45 if "bottom" in pos_of else 0)
    if "front" in pos_of:
        ay = max(ay, y + M * 0.3)
    front, back = [], []
    for pos in pos_of:
        if pos == "top":
            front.append((ax + (A - M) / 2, ay + A - M * 0.12, M))
        elif pos == "right":
            front.append((ax + A + 6, ay, M))
        elif pos == "back":
            back.append((ax + A * 0.62, ay + A * 0.42, M * 0.9))
        elif pos == "front":
            front.append((ax + A * 0.18, ay - M * 0.25, M * 1.1))
        elif pos == "bottom":
            front.append((ax + (A - M) / 2, ay - M - 2, M))
        elif pos == "center":
            front.append((ax + (A - M) / 2, ay + (A - M) / 2, M))
        else:
            front.append((ax - M - 6, ay, M))
    for (px, py, s) in back:
        draw_pic(c, mover, px, py, s, ctx)
    draw_pic(c, anchor, ax, ay, A, ctx)
    for (px, py, s) in front:
        draw_pic(c, mover, px, py, s, ctx)


def draw_scene(c, pics, x, y, w, h, ctx):
    """Several different pictures shown together (a story scene): first one larger."""
    pics = [p for p in pics if p not in (None, "")][:8]
    n = len(pics)
    if n == 0:
        return
    if n == 1:
        s = min(w, h) * 0.9
        draw_pic(c, pics[0], x + (w - s) / 2, y + (h - s) / 2, s, ctx)
        return
    if n <= 3:
        weights = [1.5] + [1.0] * (n - 1)
        tot = sum(weights)
        pos = x
        big = min(w * 1.5 / tot * 0.92, h * 0.9)
        for p, wt in zip(pics, weights):
            bw = w * wt / tot
            s = min(bw * 0.92, h * (0.9 if wt > 1 else 0.7))
            draw_pic(c, p, pos + (bw - s) / 2, y + (h - big) / 2, s, ctx)
            pos += bw
        return
    cols, rows = count_grid(n, w, h)
    cell = min(w / cols, h / rows)
    s = cell * 0.86
    gx = x + (w - cell * cols) / 2; gy = y + (h - cell * rows) / 2
    for i, p in enumerate(pics):
        r, cl = divmod(i, cols)
        draw_pic(c, p, gx + cl * cell + (cell - s) / 2, gy + (rows - 1 - r) * cell + (cell - s) / 2, s, ctx)


COMPOSE = {
    # picture: (shape, cx, cy, size, rotation) in a unit box (0..1), y up
    "house": [("square", 0.5, 0.33, 0.56, 0), ("triangle", 0.5, 0.76, 0.66, 0), ("rectangle", 0.5, 0.15, 0.2, 90)],
    "rocket": [("rectangle", 0.5, 0.45, 0.62, 90), ("triangle", 0.5, 0.85, 0.3, 0), ("triangle", 0.27, 0.16, 0.22, 0),
               ("triangle", 0.73, 0.16, 0.22, 0), ("circle", 0.5, 0.55, 0.16, 0)],
    "tree": [("rectangle", 0.5, 0.18, 0.3, 90), ("triangle", 0.5, 0.62, 0.7, 0), ("circle", 0.5, 0.62, 0.6, 0)],
    "snowman": [("circle", 0.5, 0.25, 0.45, 0), ("circle", 0.5, 0.6, 0.32, 0), ("circle", 0.5, 0.85, 0.2, 0)],
    "car": [("rectangle", 0.5, 0.4, 0.8, 0), ("square", 0.5, 0.65, 0.3, 0), ("circle", 0.27, 0.22, 0.2, 0),
            ("circle", 0.73, 0.22, 0.2, 0)],
    "train": [("rectangle", 0.4, 0.45, 0.6, 0), ("square", 0.8, 0.5, 0.3, 0), ("circle", 0.25, 0.22, 0.18, 0),
              ("circle", 0.55, 0.22, 0.18, 0), ("circle", 0.82, 0.22, 0.18, 0)],
    "boat": [("rectangle", 0.5, 0.25, 0.8, 0), ("triangle", 0.5, 0.62, 0.45, 0)],
    "ice cream": [("triangle", 0.5, 0.3, 0.45, 180), ("circle", 0.5, 0.68, 0.4, 0)],
}


def draw_compose(c, pic, shapes, x, y, w, h, ctx):
    """Dashed shape outline picture (house = square + triangle...) to fit cut shapes onto."""
    key = resolve_picture(pic)[0] if isinstance(pic, str) else None
    names = [str(s).lower() for s in shapes]
    target = shape_name(pic) if isinstance(pic, str) and not key else None
    if target:
        draw_shape_target(c, target[0], names, x, y, w, h, ctx)
        return
    recipe = COMPOSE.get(key or "")
    S = min(w, h)
    ox, oy = x + (w - S) / 2, y + (h - S) / 2
    if pic:
        icon = min(S * 0.22, 70)
        draw_pic(c, pic, x + 2, y + h - icon - 2, icon, ctx)
    if recipe:
        used, pool = [], list(names)
        for part in recipe:
            if part[0] in pool:
                pool.remove(part[0]); used.append(part)
        if not pool and used:
            for (sh, ux, uy, us, rot) in used:
                draw_shape(c, sh, ox + ux * S, oy + uy * S, us * S, white, ctx, dashed=True, rotate=rot, width=3)
            return
    k = max(1, len(names))
    cell = min(w / k, h * 0.7)
    for i, sh in enumerate(names):
        draw_shape(c, sh, x + (w - cell * k) / 2 + cell * (i + 0.5), y + h / 2, cell * 0.8, white, ctx,
                   dashed=True, width=3)


def draw_shape_target(c, target, names, x, y, w, h, ctx):
    """Shape puzzle: a big dashed target shape (split where the pieces meet), the pieces beside it."""
    tw = w * 0.6 if w > h * 1.2 else w
    S = min(tw, h if w > h * 1.2 else h * 0.62) * 0.86
    cx, cy = x + tw / 2, (y + h / 2) if w > h * 1.2 else (y + h - S / 2 - 6)
    draw_shape(c, target, cx, cy, S, white, ctx, dashed=True, width=3)
    hs = S / 2
    c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(2); c.setDash(4, 5)
    tri = sum(1 for n in names if "triangle" in n)
    sq = sum(1 for n in names if "square" in n)
    if target == "square" and tri == 2:
        c.line(cx - hs, cy - hs, cx + hs, cy + hs)
    elif target == "square" and tri == 4:
        c.line(cx - hs, cy - hs, cx + hs, cy + hs); c.line(cx - hs, cy + hs, cx + hs, cy - hs)
    elif target == "rectangle" and sq == 2:
        c.line(cx, cy - hs * 0.55, cx, cy + hs * 0.55)
    elif target == "triangle" and tri == 2:
        c.line(cx, cy - hs * 0.85, cx, cy + hs * 0.9)
    elif target == "rectangle" and tri == 2:
        c.line(cx - hs, cy - hs * 0.55, cx + hs, cy + hs * 0.55)
    c.restoreState()
    k = max(1, len(names))
    if w > h * 1.2:
        px, pw, py, ph = x + tw, w - tw, y, h
        cell = min(pw * 0.9, ph / k)
        for i, n in enumerate(names):
            sn = shape_name(n) or (n, 1.0, 0, ())
            draw_shape(c, sn[0], px + pw / 2, py + ph - cell * (i + 0.5), cell * 0.72 * sn[1], None, ctx,
                       rotate=sn[2], width=2.5, mods=sn[3])
    else:
        ph = h - S - 16
        cell = min(w / k, ph)
        for i, n in enumerate(names):
            sn = shape_name(n) or (n, 1.0, 0, ())
            draw_shape(c, sn[0], x + (w - cell * k) / 2 + cell * (i + 0.5), y + ph / 2, cell * 0.72 * sn[1], None,
                       ctx, rotate=sn[2], width=2.5, mods=sn[3])


def draw_spinner(c, values, cx, cy, r):
    k = max(2, min(len(values), 6))
    vals = list(values)[:k]
    tints = ["#fde68a", "#bfdbfe", "#bbf7d0", "#fbcfe8", "#fed7aa", "#ddd6fe"]
    c.saveState(); c.setStrokeColor(INK); c.setLineWidth(2.5)
    for i in range(k):
        c.setFillColor(HexColor(tints[i]))
        p = c.beginPath(); p.moveTo(cx, cy)
        p.arcTo(cx - r, cy - r, cx + r, cy + r, 90 - i * 360 / k, -360 / k); p.close()
        c.drawPath(p, stroke=1, fill=1)
    c.restoreState()
    for i, v in enumerate(vals):
        a = math.radians(90 - (i + 0.5) * 360 / k)
        vx, vy = cx + r * 0.55 * math.cos(a), cy + r * 0.55 * math.sin(a)
        n = to_int(v)
        if n is not None and 1 <= n <= 6:
            dots(c, n, vx, vy, r * 0.5, "dice", r=r * 0.06)
        else:
            draw_char(c, str(v), vx - r * 0.25, vy - r * 0.25, r * 0.5, r * 0.5)
    c.setFillColor(INK); c.circle(cx, cy, 4, stroke=0, fill=1)
    draw_text_block(c, "Spinner: a paper clip on a pencil", cx, cy - r - 6, max(2 * r + 10, 90), PARENT_MIN,
                    color=SOFT, max_lines=2)


def arrow(c, x1, y1, x2, y2, color=None, width=4):
    col = color or SOFT
    c.saveState(); c.setStrokeColor(col); c.setFillColor(col); c.setLineWidth(width); c.setLineCap(1)
    ang = math.atan2(y2 - y1, x2 - x1)
    hl = max(10, width * 3.2)
    c.line(x1, y1, x2 - hl * 0.7 * math.cos(ang), y2 - hl * 0.7 * math.sin(ang))
    p = c.beginPath(); p.moveTo(x2, y2)
    p.lineTo(x2 - hl * math.cos(ang - 0.45), y2 - hl * math.sin(ang - 0.45))
    p.lineTo(x2 - hl * math.cos(ang + 0.45), y2 - hl * math.sin(ang + 0.45)); p.close()
    c.drawPath(p, stroke=0, fill=1); c.restoreState()


def draw_plate(c, cx, cy, r):
    c.saveState()
    c.setFillColor(HexColor("#f5f5f4")); c.setStrokeColor(INK); c.setLineWidth(3)
    c.circle(cx, cy, r, stroke=1, fill=1)
    c.setStrokeColor(LIGHT); c.setLineWidth(2); c.setDash(5, 5)
    c.circle(cx, cy, r * 0.74, stroke=1, fill=0)
    c.restoreState()


def draw_plates(c, snack, pile, counts, x, y, w, h, ctx):
    """Fair share: the snacks to share in a row on top, then one big plate per person below."""
    k = max(1, len(counts))
    top_h = min(h * 0.3, 110) if pile else 0
    if pile:
        soft_box(c, x + 4, y + h - top_h, w - 8, top_h - 2, color=LIGHT, dash=(4, 4))
        draw_pic_group(c, snack, pile, x + 8, y + h - top_h + 4, w - 16, top_h - 10, ctx, arrangement="line")
        arrow(c, x + w / 2, y + h - top_h - 4, x + w / 2, y + h - top_h - 26, color=LIGHT, width=3)
        top_h += 28
    ph = h - top_h
    cw = w / k
    r = max(10, min(cw * 0.44, ph * 0.46))
    for i, n in enumerate(counts):
        cx, cy = x + cw * (i + 0.5), y + ph / 2
        draw_plate(c, cx, cy, r)
        if n:
            side = r * 1.05
            draw_pic_group(c, snack, n, cx - side / 2, cy - side / 2, side, side, ctx)


def block_places(n, form):
    """-> list of (col, row, width) in block units, bottom row is 0, in the order the colors are given."""
    if form == "row":
        return [(i, 0, 1) for i in range(n)]
    if form == "bridge" and n >= 3:
        return [(0, 0, 1), (2, 0, 1)] + [(0, r, 3) for r in range(1, n - 1)]
    if form == "pyramid" and n >= 2:
        out, row, left = [], 0, n
        width = 2 if n <= 3 else 3
        while left > 0:
            k = min(width, left)
            off = (2 if n <= 3 else 3) - k
            out += [(off / 2 + i, row, 1) for i in range(k)]
            left -= k; row += 1; width -= 1
            width = max(width, 1)
        return out
    return [(0, i, 1) for i in range(n)]


def draw_blocks(c, blocks, form, build, x, y, w, h, ctx):
    """A block model to copy (colors listed bottom first), with an empty dashed space beside it to build in."""
    n = max(1, len(blocks))
    places = block_places(n, form)
    cols_u = max(cx + bw for cx, _, bw in places)
    rows_u = max(r for _, r, _ in places) + 1
    mw = w * (0.5 if build else 1.0)
    bs = min(mw * 0.86 / cols_u, h * 0.86 / rows_u, 110)
    gw, gh = bs * cols_u, bs * rows_u
    ox = x + (mw - gw) / 2
    oy = y + (h - gh) / 2
    c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(2)
    c.line(x + 8, oy - 3, x + mw - 8, oy - 3); c.restoreState()
    for i, (b, (pc, pr, pw)) in enumerate(zip(blocks, places)):
        bx = ox + bs * pc
        by = oy + bs * pr
        bw = bs * pw
        col = color_of(b.get("color")) or COLORS[BLOCK_COLORS[i % len(BLOCK_COLORS)]]
        shp = str(b.get("shape") or "").lower()
        if shp and shp not in ("square", "cube", "block", "rectangle"):
            draw_shape(c, shp, bx + bw / 2, by + bs / 2, bs * 0.94, col, ctx, width=3)
        else:
            c.saveState(); c.setFillColor(col); c.setStrokeColor(INK); c.setLineWidth(3)
            c.roundRect(bx + 1.5, by + 1.5, bw - 3, bs - 3, bs * 0.1, stroke=1, fill=1)
            c.setFillColor(white); c.setFillAlpha(0.35)
            c.roundRect(bx + bs * 0.18, by + bs * 0.62, bs * 0.3, bs * 0.18, bs * 0.06, stroke=0, fill=1)
            c.restoreState()
    horizontal = form == "row"
    if build:
        bx0 = x + w * 0.5
        c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1); c.setDash(2, 4)
        c.line(bx0, y + 8, bx0, y + h - 8); c.restoreState()
        sx = bx0 + (w * 0.5 - gw) / 2
        soft_box(c, sx - 8, oy - 3, gw + 16, gh + 10, color=SOFT, width=2, dash=(7, 5), radius=10)
        c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(2)
        c.line(bx0 + 8, oy - 3, x + w - 8, oy - 3); c.restoreState()
        c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
        c.drawCentredString(bx0 + w * 0.25, max(y + 2, oy - 18), "your child builds it here")
        c.setFillColor(INK)


def draw_segments(c, pic, n, x, y, w, h, ctx):
    """A long body to color part by part (a snake, a caterpillar, a train): the picture as the head,
    then n big empty parts in a gentle wave, left to right."""
    rows = 1 if w / n >= 52 else 2
    per = math.ceil(n / rows)
    head = min(h / rows * 0.8, w * 0.18, 120)
    seg_w = (w - head - 10) / per
    r = min(seg_w * 0.5, h / rows * 0.32, 60)
    k = 0
    for row in range(rows):
        cy0 = y + h - h / rows * (row + 0.5)
        if row == 0:
            draw_pic(c, pic, x, cy0 - head / 2, head, ctx)
        for j in range(per):
            if k >= n:
                break
            cx = x + head + 10 + seg_w * (j + 0.5)
            cy = cy0 + math.sin(j * 1.1) * r * 0.35
            c.saveState(); c.setStrokeColor(INK); c.setLineWidth(3); c.setFillColor(white)
            c.ellipse(cx - seg_w * 0.52, cy - r, cx + seg_w * 0.52, cy + r, stroke=1, fill=1); c.restoreState()
            k += 1
    if ctx is not None and n:
        pass


def puzzle_grid(pieces):
    return {2: (2, 1), 3: (3, 1), 4: (2, 2), 5: (3, 2), 6: (3, 2)}.get(pieces, (3, 3))


def puzzle_lines(c, px, py, s, cols, rows, color, width, dash=None):
    c.saveState(); c.setStrokeColor(color); c.setLineWidth(width); c.setLineCap(1)
    if dash:
        c.setDash(*dash)
    for i in range(1, cols):
        c.line(px + s * i / cols, py, px + s * i / cols, py + s)
    for j in range(1, rows):
        c.line(px, py + s * j / rows, px + s, py + s * j / rows)
    c.restoreState()


def puzzle_square(c, pic, px, py, s, pieces, alt, kind, ctx):
    """kind 'board': faint picture with piece outlines to build on; 'pieces': picture with cut lines."""
    cols, rows = puzzle_grid(pieces)
    if kind == "board":
        soft_box(c, px, py, s, s, color=INK, width=3, radius=4, fill=white)
        draw_pic(c, pic, px + s * 0.05, py + s * 0.05, s * 0.9, ctx)
        veil(c, px + 3, py + 3, s - 6, alpha=0.75)
        puzzle_lines(c, px, py, s, cols, rows, INK, 3.5)
        c.saveState(); c.setStrokeColor(INK); c.setLineWidth(3.5); c.rect(px, py, s, s); c.restoreState()
        return "your child puts each piece on its spot"
    c.saveState(); c.setStrokeColor(INK); c.setLineWidth(2.5); c.rect(px, py, s, s); c.restoreState()
    draw_pic(c, pic, px + s * 0.05, py + s * 0.05, s * 0.9, ctx)
    if alt:
        ac, ar = puzzle_grid(alt)
        puzzle_lines(c, px, py, s, ac, ar, SOFT, 2, dash=(2, 5))
    puzzle_lines(c, px, py, s, cols, rows, INK, 2.5)
    return f"\u2702 solid lines: {cols * rows} pieces" + (f", dotted lines: {alt} pieces" if alt else "")


def draw_puzzle(c, pic, pieces, alt, mode, x, y, w, h, ctx):
    """A picture puzzle. mode 'board': the picture printed faintly with thick piece outlines, to build on.
    'pieces': the picture with solid cut lines (and dotted lines for a harder cut, `alt` pieces).
    'both': the board and the pieces, side by side or board on top."""
    lab = 22
    if mode in ("board", "pieces"):
        s = min(w - 10, h - lab - 6, 460)
        if s < 30:
            return
        px, py = x + (w - s) / 2, y + lab + (h - lab - s) / 2
        note = puzzle_square(c, pic, px, py, s, pieces, alt, mode, ctx)
        draw_text_block(c, note, px + s / 2, py - 4, max(s, 220), PARENT_MIN, color=SOFT, max_lines=1)
        return
    side = w >= h * 1.3
    if side:
        s = min((w - 30) / 2, h - lab - 6, 300)
        boxes = [(x + (w / 2 - s) / 2, y + lab + (h - lab - s) / 2), (x + w / 2 + (w / 2 - s) / 2, y + lab + (h - lab - s) / 2)]
    else:
        s = min(w - 10, (h - 2 * lab - 20) / 2, 300)
        boxes = [(x + (w - s) / 2, y + h - s - 4), (x + (w - s) / 2, y + lab + 4)]
        c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(1.5); c.setDash(6, 4)
        mid = y + h - s - 4 - lab - 8
        c.line(x + 6, mid, x + w - 6, mid); c.restoreState()
    if s < 30:
        return
    for (px, py), kind in zip(boxes, ("board", "pieces")):
        note = puzzle_square(c, pic, px, py, s, pieces, alt, kind, ctx)
        draw_text_block(c, note, px + s / 2, py - 4, max(s, 300), PARENT_MIN, color=SOFT, max_lines=1)


def draw_change(c, pic, before, delta, after, x, y, w, h, ctx):
    """One more / one less: the group now, one coming or going, then the new group (or a ? box)."""
    gw = w * 0.36
    mw = w - 2 * gw
    lab = ("one more" if delta == 1 else "one less" if delta == -1 else
           (f"{abs(delta)} more" if delta > 0 else f"{abs(delta)} less"))
    gh = h - 8
    soft_box(c, x + 2, y + 4, gw - 4, gh, color=CELL_LINE)
    if before:
        draw_pic_group(c, pic, before, x + 8, y + 10, gw - 16, gh - 12, ctx)
    else:
        draw_label(c, "none", x + gw / 2, y + h / 2 + 14, gw - 16, CHILD_MIN, color=SOFT)
    mx = x + gw
    lh = label_height(lab, mw - 8, CHILD_MIN)
    ps = min(mw * 0.5, (h - lh) * 0.42, 90)
    col = COLORS["green"] if delta > 0 else COLORS["orange"]
    cy = y + h / 2 + lh / 2
    k = min(abs(delta), 2)
    for j in range(k):
        px = mx + mw / 2 - (ps * k) / 2 + j * ps
        draw_pic(c, pic, px, cy + 4, ps * 0.95, ctx)
        if delta < 0:
            veil(c, px, cy + 4, ps * 0.95, alpha=0.45)
    if delta > 0:
        arrow(c, mx + 8, cy - 10, mx + mw - 6, cy - 10, color=col, width=5)
    else:
        arrow(c, mx + mw / 2, cy - 4, mx + mw / 2 + ps * 0.6, cy + ps + 8, color=col, width=4)
        arrow(c, mx + 8, cy - 14, mx + mw - 6, cy - 14, color=SOFT, width=4)
    draw_label(c, lab, mx + mw / 2, cy - 22, mw - 8, CHILD_MIN, color=col)
    rx = x + gw + mw
    if after is not None:
        soft_box(c, rx + 2, y + 4, gw - 4, gh, color=CELL_LINE)
        if after:
            draw_pic_group(c, pic, after, rx + 8, y + 10, gw - 16, gh - 12, ctx)
        else:
            draw_label(c, "none", rx + gw / 2, y + h / 2 + 14, gw - 16, CHILD_MIN, color=SOFT)
    else:
        soft_box(c, rx + 2, y + 4, gw - 4, gh, color=SOFT, width=2.5, dash=(7, 5))
        c.setFont(CHILD_B, min(gh * 0.5, 80)); c.setFillColor(SOFT)
        c.drawCentredString(rx + gw / 2, y + 4 + gh / 2 - min(gh * 0.5, 80) * 0.36, "?"); c.setFillColor(INK)


# ----------------------------------------------------------------------------- item model

PLURAL = {"pictures": "picture", "sizes": "size", "counts": "count", "numerals": "numeral",
          "numbers": "numeral", "shapes": "shape", "colors": "color", "labels": "label",
          "lengths": "size", "strokes": "stroke", "weights": "size", "words": "word", "names": "name",
          "orientations": "orientation", "numeral_choices": "numeral", "letter_choices": "letter",
          "color_choices": "color", "picture_choices": "picture", "dots_list": "dots", "letters": "letter",
          "rotations": "rotate", "five_frames": "_five_fill", "shape_choices": "shape", "case": "case",
          "cases": "case"}
SIDE_LISTS = ("choices", "sides", "items", "targets", "tiles", "cards")
SCENE_LAYOUTS = ("sequence", "mat", "free-draw", "cut-out", "board")
STYLE_KEYS = ("size", "arrangement", "fill", "outline", "orientation")
DECOYS = {"short": ["BO", "JO", "MO", "LI"], "long": ["ALEXANDRA", "MAXIMILIAN", "SEBASTIAN"],
          "other": ["LUCY", "RUBY", "KATE", "NINA"]}


def as_dict(it):
    if isinstance(it, dict):
        return dict(it)
    if isinstance(it, bool) or it is None:
        return {}
    if isinstance(it, (int, float)):
        return {"numeral": int(it)}
    if isinstance(it, str):
        s = it.strip()
        if has_mark(s):
            return {"name": s}
        if resolve_picture(s)[0] or shape_name(s) or is_removed(s):
            return {"picture": s}
        if color_of(s) is not None:
            return {"color": s}
        if len(s) <= 2 and s.isdigit():
            return {"numeral": s}
        if len(s) == 1 and s.isalpha():
            return {"letter": s}
        return {"text": s}
    if isinstance(it, list):
        return {"pictures": it}
    return {"text": str(it)}


def normalize(item, ctx, where):
    d = as_dict(item)
    unk = [k for k in d if k not in ITEM_KEYS and not k.startswith("_")
           and not (ctx.layout == "board" and isinstance(d[k], int) and not isinstance(d[k], bool))
           and not re.search(r"(_places|_shape|_shown)$|^empty_|^circle_per_", k)]
    if unk:
        ctx.warn_keys(unk, where)
    ren = {"colour": "color", "number": "numeral", "writing_lines_for_parent": "caption_lines",
           "writing_lines": "caption_lines", "lines_for_parent": "caption_lines", "lines": "caption_lines",
           "strokes": "stroke", "start_dots": "count", "places": "positions", "date_line_for_parent": "date_line",
           "model_line": "model_lines"}
    for a, b in ren.items():
        if a in d and b not in d:
            d[b] = d.pop(a)
    for k in list(d):
        if k.endswith("_places") and isinstance(d[k], list):
            d["positions"] = d.pop(k)
            d["mover"] = k[: -len("_places")]
        elif k.endswith("_shape") and isinstance(d[k], str) and d[k].strip().lower() in SHAPES:
            d["hat"] = d.pop(k).strip().lower()
        elif re.match(r"^empty_[a-z]+$", k) and to_int(d[k]):
            noun = k[len("empty_"):]
            noun = noun[:-1] if noun.endswith("s") else noun
            d["empty_row"] = (noun, max(1, min(to_int(d.pop(k)), 10)))
    # shapes with non-examples: every example and non-example becomes one choice, mixed together;
    # the non-examples get a small gray "not a triangle" line for the grown-up
    nons = []
    for k in ("non_examples", "nonexamples", "not_examples", "non_example", "nonexample", "not_example"):
        v = d.get(k)
        if isinstance(v, (list, str, dict)) and v:
            d.pop(k)
            nons += v if isinstance(v, list) else [v]
    if d.get("non_example") is True or d.get("example") is False or d.get("is_example") is False or d.get("not") is True:
        d["_not"] = f"not a {ctx.page_shape}" if ctx.page_shape else "not one"
    exs = d.pop("examples") if isinstance(d.get("examples"), list) else []
    if nons:
        base = None
        if isinstance(d.get("shapes"), list):
            exs = list(d.pop("shapes")) + exs
        elif isinstance(d.get("shape"), str) and not to_int(d.get("count")):
            exs = [d.pop("shape")] + exs
        for e in exs + nons:
            sn = shape_name(e) if isinstance(e, str) else None
            if sn:
                base = base or sn[0]
                break
        base = base or ctx.page_shape
        ex_sides = [as_dict(e) for e in exs]
        non_sides = []
        for e in nons:
            sd = as_dict(e)
            sd["_not"] = f"not a {base}" if base else "not one"
            non_sides.append(sd)
        mixed = []
        for i in range(max(len(ex_sides), len(non_sides))):
            if i < len(ex_sides):
                mixed.append(ex_sides[i])
            if i < len(non_sides):
                mixed.append(non_sides[i])
        d["choices"] = (d.get("choices") if isinstance(d.get("choices"), list) else []) + mixed[:6]
    elif exs:
        d["choices"] = (d.get("choices") if isinstance(d.get("choices"), list) else []) + [as_dict(e) for e in exs]
    if isinstance(d.get("puzzle"), str) and shape_name(d["puzzle"]) and isinstance(d.get("shapes"), list):
        d["picture"] = d.pop("puzzle")
        d["_compose"] = True
    if isinstance(d.get("position"), str) and isinstance(d.get("pictures"), list) and len(d["pictures"]) >= 2 \
            and "positions" not in d:
        d["positions"] = [d.pop("position")]
        d.setdefault("mover", d["pictures"][0])
    if isinstance(d.get("dictation_line"), str) and "caption_lines" not in d:
        d["caption_lines"] = 2
        d["lines_label"] = d["dictation_line"]
    elif d.get("dictation_line") is True and "caption_lines" not in d:
        d["caption_lines"] = 2
    for single, plural in (("picture", "pictures"), ("dots", "dots_list"), ("letter", "letters"),
                           ("shape", "shapes"), ("count", "counts"), ("numeral", "numerals"),
                           ("size", "sizes"), ("orientation", "orientations"), ("name", "names"),
                           ("color", "colors"), ("label", "labels")):
        if isinstance(d.get(single), list):
            v = d.pop(single)
            if plural not in d:
                d[plural] = v
    if isinstance(d.get("letters"), str):
        v = d["letters"]
        parts = [p for p in re.split(r"[\s,]+", v) if p] if not has_mark(v) else [v]
        if len(parts) > 1:
            d["letters"] = parts
        else:
            d["letter"] = d.pop("letters")
    if isinstance(d.get("picture"), str) and "size" not in d:
        _, hint = resolve_picture(d["picture"])
        if hint and hint not in ("turned", "rotated"):
            d["size"] = hint
    for k in list(d):
        if isinstance(d[k], (str, list)) and len(d[k]) == 0:
            del d[k]
    # unknown integer keys that name a picture ("balloons_shown": 3) -> a row of that picture
    for k in list(d):
        if k not in ITEM_KEYS or k == "balloons_shown":
            v = d[k]
            if isinstance(v, int) and not isinstance(v, bool) and 1 <= v <= 10:
                noun = re.sub(r"_(shown|count|number|n)$", "", k)
                if resolve_picture(noun)[0] and "extra_group" not in d:
                    d["extra_group"] = (noun, v)
    return d


def is_group(pics):
    return isinstance(pics, list) and len(pics) >= 2 and all(isinstance(p, str) for p in pics) \
        and len(set(p.strip().lower() for p in pics)) == 1


def decoy(kind, ctx):
    kind = kind.lower().replace("decoy", "").strip(" -_") or "other"
    pool = DECOYS.get(kind, DECOYS["other"])
    letters = name_letters(ctx.name) if ctx.name else []
    for p in pool:
        if not letters or (p[0] != letters[0] and p != ctx.name.upper()):
            return p
    return pool[0]


def split_item(d, ctx):
    """-> (header dict, list of side dicts or None). Side lists come from list-valued keys."""
    d = dict(d)
    if plates_spec(d, ctx) or blocks_spec(d) or puzzle_spec(d) or change_spec(d):
        return d, None   # drawn as one panel (fair share plates, block model, puzzle, one more / one less)
    if "left" in d or "right" in d:
        hdr = {k: v for k, v in d.items() if k not in ("left", "right")}
        return hdr, [as_dict(d.get("left")), as_dict(d.get("right"))]
    lists = {k: v for k, v in d.items() if isinstance(v, list) and (k in PLURAL or k in SIDE_LISTS)}
    if "shapes" in lists and (ctx.layout == "free-draw" or d.get("_compose") or (ctx.layout == "mat" and d.get("picture"))):
        lists.pop("shapes")
    pics = d.get("pictures")
    if pics is not None and "pictures" in lists:
        per_pic = ("counts", "sizes", "lengths", "orientations", "labels", "weights", "colors", "names")
        others = [v for k, v in lists.items() if k in per_pic and len(v) == len(pics)]
        choice_lists = [k for k in lists if k.endswith("_choices") or k in ("choices", "letters", "numerals")]
        if ctx.layout == "pairs" and len(pics) == 2 and not choice_lists:
            others = others or [pics]
        if len(pics) == 1:
            lists.pop("pictures"); d.pop("pictures")
            d.setdefault("picture", pics[0])
        elif is_group(pics) and not others:
            lists.pop("pictures"); d.pop("pictures")
            d["picture"] = pics[0]
            d["count"] = len(pics)
        elif d.get("positions"):
            lists.pop("pictures")
        elif ctx.layout in SCENE_LAYOUTS and not others:
            lists.pop("pictures")
            d["scene_pics"] = d.pop("pictures")
    for k in [k for k, v in lists.items() if len(v) == 1]:
        v = lists.pop(k)[0]
        d.pop(k, None)
        if k in SIDE_LISTS:
            d.update(as_dict(v))
        else:
            d.setdefault(PLURAL.get(k, k), v)
    if not lists:
        return d, None
    n = min(max(len(v) for v in lists.values()), 6)
    hdr = {k: v for k, v in d.items() if k not in lists}
    style = {k: v for k, v in hdr.items() if k in STYLE_KEYS}
    sides = []
    for i in range(n):
        s = dict(style)
        for k, v in lists.items():
            if i >= len(v) or v[i] is None:
                continue
            if k in SIDE_LISTS:
                s.update(as_dict(v[i]))
            elif k == "names":
                nm = v[i]
                if isinstance(nm, str) and nm.lower().startswith("decoy"):
                    nm = decoy(nm, ctx)
                s["name"] = nm
            else:
                s[PLURAL.get(k, k)] = v[i]
        sides.append(s)
    for k in STYLE_KEYS:
        hdr.pop(k, None)
    return hdr, sides


def caption_of(d):
    for k in ("label", "word", "caption", "say"):
        v = d.get(k)
        if v not in (None, "") and not isinstance(v, (list, dict, bool)):
            return v
    if "text" in d and len(content_keys(d)) > 0:
        return d.get("text")
    return None


def parent_line_of(d):
    parts = []
    for k in ("caption_for_parent", "scene", "line", "meaning", "question"):
        v = d.get(k)
        if isinstance(v, str) and v.strip():
            parts.append(v.strip())
    return " ".join(parts) or None


CONTENT = ("plates", "plate", "blocks", "tower", "towers", "stack", "puzzle", "pieces", "before", "add", "take_away",
           "one_more", "one_less", "change", "snacks", "five_frames", "_five_fill", "balloons",
           "picture", "pictures", "scene_pics", "numeral", "letter", "letters", "shape", "shapes", "dots",
           "dots_list", "stroke", "pattern", "frame", "zones", "color", "cards", "choices", "sides", "items",
           "left", "right", "name", "names", "groups", "ten_frame", "five_frame", "tens_frame", "boxes",
           "spots", "squares", "model", "tiles", "numeral_choices", "letter_choices", "extra_group", "positions",
           "count")


def content_keys(d):
    return [k for k in CONTENT if k in d and d[k] not in (None, "", [], False)]


def letter_value(v, ctx):
    """'first letter of A V' -> 'A'. Returns (text, blank-description when your child's name is unknown)."""
    s = str(v)
    m = re.match(r"\s*first( letter)?( of)?\s*(.*)$", s, re.I)
    if m and m.group(3) and len(s) > 2:
        rest = m.group(3)
        if has_mark(rest):
            return None, "the first letter of your child's name"
        ch = next((x for x in rest if x.isalpha()), None)
        return (ch.upper() if ch else None), None
    if has_mark(s):
        return None, ("your child's name" if NAME_MARK in s else "your child's name letters")
    if re.search(r"letter (that is |that's )?not in (her|the|your|your child's|their) name|not one of (her|their|your child's) (name )?letters|other letter",
                 s, re.I):
        if ctx.name:
            mine = set(name_letters(ctx.name))
            pick = next((ch for ch in "MSATPIOBDRLNEKUCGHFJ" if ch not in mine), "X")
            return pick, None
        return None, "a letter that is not in your child's name"
    if len(s) > 3 and " " in s.strip() and not s.isupper():
        return None, s.strip()   # a description, not a letter: the grown-up writes it in
    return s, None


FILL_KEYS = ("filled", "fill_count", "counters", "in_frame", "dots_in_frame")


def frame_spec(d, ctx):
    """-> (boxes, counters already in it, fixed) or None.
    `five_frame`/`ten_frame` name a 5- or 10-box frame; a number below that is how many are filled.
    `frame`/`boxes`/`spots`/`squares` with a number give that many boxes (a counting mat).
    A page whose layout is five-frame or ten-frame gives every item a frame."""
    filled = next((to_int(d.get(k)) for k in FILL_KEYS if to_int(d.get(k)) is not None), None)
    if isinstance(d.get("_five_fill"), (int, float)) and not isinstance(d.get("_five_fill"), bool):
        return 5, max(0, min(int(d["_five_fill"]), 5)), True
    for k in ("five_frame", "ten_frame", "tens_frame", "frame", "boxes", "spots", "squares"):
        v = d.get(k)
        if v in (None, False, "", []) or isinstance(v, list):
            continue
        fixed = 5 if k == "five_frame" else 10 if k in ("ten_frame", "tens_frame") else None
        n = to_int(v)
        if isinstance(v, str) and not fixed:
            lv = v.lower()
            if "five" in lv:
                fixed = 5
            elif "ten" in lv:
                fixed = 10
        if fixed:
            if n is not None and 0 <= n < fixed and filled is None and not isinstance(v, bool):
                return fixed, n, True
            return fixed, filled or 0, True
        if n:
            return n, filled or 0, False
        if isinstance(v, str) and "letter" in v.lower():
            return (len([ch for ch in (ctx.name or "") if ch.isalpha()]) or 5), 0, False
        return 10, filled or 0, False
    fd = d.get("_frame_default")
    if fd:
        return fd, filled or 0, True
    return None


def frame_count(d, ctx):
    fs = frame_spec(d, ctx)
    return fs[0] if fs else None


def frame_layout(raw):
    n = str(raw or "").strip().lower().replace("_", "-").replace(" ", "-")
    if "ten-frame" in n or n in ("tenframe", "ten-frames"):
        return 10
    if "five-frame" in n or n in ("fiveframe", "frame", "frames", "counting-frame"):
        return 5
    return None


# ----------------------------------------------------------------------------- round 2 item kinds

def flag_int(v):
    """True -> 1, an int -> itself, 'one' / 'two' -> 1 / 2, a string with a digit -> it; else None."""
    if v is True:
        return 1
    if isinstance(v, bool) or v is None:
        return None
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str):
        lv = v.strip().lower()
        for word, k in (("one", 1), ("two", 2), ("three", 3)):
            if re.search(rf"\b{word}\b", lv):
                return k
        return to_int(lv)
    return None


def change_spec(d):
    """One more / one less: -> (before, delta, after or None) or None."""
    delta = None
    for k, sgn in (("add", 1), ("plus", 1), ("one_more", 1), ("more", 1), ("take_away", -1), ("remove", -1),
                   ("minus", -1), ("one_less", -1), ("less", -1)):
        if k in d:
            n = flag_int(d.get(k))
            if n:
                delta = sgn * abs(n)
                break
    if delta is None:
        v = d.get("change", d.get("operation"))
        if isinstance(v, (int, float)) and not isinstance(v, bool) and v:
            delta = int(v)
        elif isinstance(v, str):
            lv = v.lower()
            n = flag_int(lv) or 1
            if re.search(r"less|take|away|minus|remove|eat|fewer|gone|^-|\s-", lv):
                delta = -abs(n)
            elif re.search(r"more|add|plus|join|comes|\+", lv):
                delta = abs(n)

    def ival(*keys):
        for k in keys:
            v = d.get(k)
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                return int(v)
        return None
    before = ival("before", "start_count", "have", "start", "from")
    after = ival("after", "end_count", "result", "then", "now", "to", "end")
    if delta is None and before is not None and after is not None and before != after \
            and any(k in d for k in ("before", "start_count", "have")):
        delta = after - before
    if delta is None:
        return None
    if before is None:
        before = to_int(d.get("count"))
    if before is None:
        before = 2
    if after is None and d.get("show_after") is True:
        after = before + delta
    if d.get("show_after") is False:
        after = None
    return max(0, min(before, 10)), delta, (max(0, min(after, 10)) if after is not None else None)


def plates_spec(d, ctx):
    """Fair share: -> (snack picture, snacks still to share, [count on each plate]) or None."""
    v = d.get("plates", d.get("plate"))
    if v is None and not (ctx.layout_hint in ("plates", "share") and (d.get("snacks") or d.get("snack"))):
        return None
    if v is False:
        return None
    counts = None
    if isinstance(v, list):
        counts = [max(0, min(to_int(x, 0) or 0, 6)) for x in v][:4]
        k = len(counts) or 2
    else:
        k = to_int(v, 2) if not isinstance(v, bool) else 2
    k = max(1, min(k or 2, 4))
    snack, total = None, None
    for key in ("snacks", "treats", "food", "snack", "treat"):
        val = d.get(key)
        if isinstance(val, list) and val:
            snack = snack or val[0]
            total = total if total is not None else len(val)
        elif isinstance(val, (int, float)) and not isinstance(val, bool):
            total = total if total is not None else int(val)
        elif isinstance(val, str) and val.strip():
            snack = snack or val
    snack = snack or d.get("picture") or (d.get("pictures") or [None])[0] or "cookie"
    if total is None:
        total = to_int(d.get("count"))
    if total is None and isinstance(d.get("pictures"), list):
        total = len(d["pictures"])
    per = to_int(d.get("per_plate"))
    if counts is None and per is not None:
        counts = [per] * k
    if counts is None and d.get("shared") is True and total:
        counts = [total // k + (1 if i < total % k else 0) for i in range(k)]
    if counts is None:
        counts = [0] * k
    pile = max(0, (total or 0) - sum(counts)) if total is not None else 0
    return snack, min(pile, 8), counts


def blocks_spec(d):
    """Block tower model: -> (list of block dicts, horizontal, build space) or None."""
    cols = None
    for k in ("blocks", "tower", "towers", "stack", "model"):
        v = d.get(k)
        if v in (None, False, "", []):
            continue
        if k == "model":
            if not (isinstance(v, list) and v and all(isinstance(x, dict) or color_of(str(x)) is not None
                                                      for x in v)):
                continue
        if isinstance(v, list):
            cols = v
        elif isinstance(v, str) and len([p for p in re.split(r"[\s,]+", v) if color_of(p) is not None]) >= 2:
            cols = [p for p in re.split(r"[\s,]+", v) if color_of(p) is not None]
        else:
            n = max(1, min(to_int(v, 3) or 3, 6))
            given = d.get("colors") if isinstance(d.get("colors"), list) else None
            cols = (given or BLOCK_COLORS)[:n]
            while len(cols) < n:
                cols = cols + [BLOCK_COLORS[len(cols) % len(BLOCK_COLORS)]]
        break
    if cols is None:
        return None
    blocks = []
    for i, b in enumerate(cols[:6]):
        if isinstance(b, dict):
            bd = dict(b)
            bd.setdefault("color", BLOCK_COLORS[i % len(BLOCK_COLORS)])
        else:
            nm = str(b).strip().lower()
            sn = shape_name(nm)
            bd = {"color": nm if color_of(nm) is not None else BLOCK_COLORS[i % len(BLOCK_COLORS)]}
            if sn:
                bd["shape"] = sn[0]
            for word in re.split(r"[\s-]+", nm):
                if color_of(word) is not None:
                    bd["color"] = word
        blocks.append(bd)
    arr = " ".join(str(d.get(k, "")) for k in ("arrangement", "direction", "orientation", "style", "model")
                   if not isinstance(d.get(k), list)).lower()
    if "bridge" in arr or "apart" in arr or "arch" in arr:
        form = "bridge"
    elif re.search(r"(two|2) and (one|1)|pyramid|steps|stairs|(one|1) on top of (two|2)", arr):
        form = "pyramid"
    elif any(w in arr for w in ("row", "horizontal", "next to", "next-to", "side", "line", "across", "flat", "train")):
        form = "row"
    else:
        form = "tower"
    build = any(d.get(k) for k in ("build_here", "build_space", "copy", "your_turn")) or \
        bool(re.search(r"\b(copy|build|make)\b", str(d.get("task", "")).lower()))
    return blocks, form, build


def puzzle_spec(d):
    """Picture puzzle: -> (picture, pieces) or None."""
    v = d.get("puzzle")
    pieces = to_int(d.get("pieces"))
    if v in (None, False) and not (pieces and (d.get("picture") or d.get("pictures"))):
        return None
    if isinstance(v, str) and shape_name(v) and isinstance(d.get("shapes"), list):
        return None  # a shape puzzle: drawn as a dashed outline to fill with the shapes
    pic = v if isinstance(v, str) and (resolve_picture(v)[0] or is_removed(v)) else None
    pic = pic or d.get("picture") or (d.get("pictures") or [None])[0] or "cat"
    if pieces is None and isinstance(v, (int, float)) and not isinstance(v, bool):
        pieces = int(v)
    pieces = max(2, min(pieces or 4, 9))
    hint = " ".join(str(d.get(k, "")) for k in ("cut_lines", "guide", "task", "style", "mode")).lower()
    alt = next((int(m) for m in re.findall(r"\b(\d)\b", str(d.get("cut_lines", ""))) if int(m) != pieces), None)
    board = any(w in hint for w in ("faint", "board", "outline", "spot"))
    cut = bool(d.get("cut_lines")) or "cut" in hint
    mode = "both" if board == cut else "board" if board else "pieces"
    return pic, pieces, alt, mode


def special_elements(d, ctx):
    """Round 2 item kinds that take the whole cell: plates, blocks, puzzles, one more / one less."""
    pl = plates_spec(d, ctx)
    if pl:
        return [("plates",) + pl]
    bl = blocks_spec(d)
    if bl:
        return [("blocks",) + bl]
    pz = puzzle_spec(d)
    if pz:
        return [("puzzle",) + pz]
    seg = to_int(d.get("segments", d.get("parts_to_color")))
    if seg and seg > 1:
        return [("segments", d.get("picture") or (d.get("pictures") or ["snake"])[0], min(seg, 12))]
    ch = change_spec(d)
    if ch:
        pic = d.get("picture") or (d.get("pictures") or [None])[0] or d.get("snack") or "teddy"
        return [("change", pic) + ch]
    return None


def rotation_of(d):
    rot = ROTATE.get(str(d.get("orientation", "")).strip().lower(), 0) if d.get("orientation") else 0
    rv = d.get("rotate", d.get("rotation"))
    if isinstance(rv, (int, float)) and not isinstance(rv, bool):
        rot = float(rv)
    elif rv is True or d.get("turned") is True:
        rot = 30
    elif isinstance(rv, str) and rv.strip():
        lv = rv.strip().lower()
        rot = ROTATE.get(lv, to_int(lv, 30) if re.search(r"\d", lv) else 30)
    return rot


def elements(d, ctx):
    """Drawable elements for one side or cell."""
    sp = special_elements(d, ctx)
    if sp:
        return sp
    els = []
    pic = d.get("picture")
    cnt = to_int(d.get("count", d.get("repeat", d.get("times"))))
    rot = rotation_of(d)
    if d.get("positions"):
        pics = d.get("pictures") or ([pic] if pic else [])
        mover = d.get("mover") or (pics[1] if len(pics) > 1 else "bee")
        anchor = next((p for p in pics if str(p).lower() != str(mover).lower()), pics[0] if pics else "box")
        els.append(("places", anchor, mover, d["positions"]))
    else:
        if d.get("model"):
            v, blank = letter_value(d["model"], ctx)
            els.append(("blankname", blank) if blank else ("word", v))
        if pic:
            n = cnt if (cnt and not d.get("dots") and not (ctx.layout == "mat" and d.get("numeral") is not None)) else 1
            els.append(("pics", pic, n, d.get("arrangement"), rot, d.get("hat")))
        if d.get("scene_pics"):
            els.append(("scene", d["scene_pics"]))
        if d.get("pictures") and not pic:
            els.append(("scene", d["pictures"]))
    if d.get("extra_group"):
        els.append(("pics", d["extra_group"][0], d["extra_group"][1], "line", 0, None))
    if d.get("empty_row"):
        els.append(("empty", d["empty_row"][0], d["empty_row"][1]))
    nb = to_int(d.get("balloons")) if not isinstance(d.get("balloons"), bool) else (2 if d.get("balloons") else None)
    if nb:
        els.append(("balloons", max(1, min(nb, 6))))
    if "dots" in d and d["dots"] not in (None, False):
        n = cnt if d["dots"] is True else to_int(d["dots"])
        if n is not None:
            els.append(("dots", n, d.get("arrangement")))
    elif cnt and not pic and not d.get("shape") and d.get("numeral") is None and not d.get("pictures") \
            and not d.get("stroke") and not d.get("scene_pics"):
        els.append(("dots", cnt, d.get("arrangement")))
    if d.get("shape"):
        n = cnt if (cnt and not pic) else 1
        els.append(("shape", d["shape"], d.get("color") or d.get("fill"), n, rot))
    if isinstance(d.get("shapes"), list):
        els = [e for e in els if e[0] != "pics"]
        els.append(("compose", d.get("picture"), d["shapes"]))
    if d.get("numeral") not in (None, ""):
        els.append(("char", str(d["numeral"]), "numeral"))
    if d.get("letter") not in (None, ""):
        v, blank = letter_value(d["letter"], ctx)
        els.append(("blankname", blank) if blank else ("char", v, "letter"))
    if d.get("name") and not d.get("model"):
        v, blank = letter_value(d["name"], ctx)
        cs = str(d.get("case", "")).lower()
        if v and any(k in cs for k in ("as-written", "as written", "mixed", "title", "written")):
            v = v[:1].upper() + v[1:].lower()
        elif v and "upper" in cs:
            v = v.upper()
        if blank and any(k in cs for k in ("as-written", "as written", "mixed", "title", "written")):
            blank = "your child's name the way you usually write it"
        elif blank and "upper" in cs:
            blank = "your child's name in capitals"
        els.append(("blankname", blank) if blank else ("word", v))
    if d.get("stroke"):
        els.append(("stroke", d["stroke"], d.get("size")))
    if d.get("pattern"):
        els.append(("pattern", d["pattern"] if isinstance(d["pattern"], list) else str(d["pattern"]).split()))
    fs = frame_spec(d, ctx)
    if fs:
        n_box, filled, fixed = fs
        if fixed:
            # a five- or ten-frame with a count: the counters (or pictures) go in the boxes
            if not filled:
                dn = to_int(d.get("dots")) if d.get("dots") not in (None, False, True) else None
                filled = dn or cnt or 0
            if filled:
                els = [e for e in els if e[0] not in ("dots", "pics")]
        els.append(("frame", n_box, filled, pic if fixed else None, fixed))
    if d.get("zones"):
        els = [e for e in els if e[0] != "pics"]
        els.append(("zones", d["zones"], pic))
    if d.get("color") and not d.get("shape") and not pic and not els:
        els.append(("swatch", d["color"]))
    for k in ("cards", "groups"):
        if isinstance(d.get(k), list) and d[k]:
            els.append(("sub", d[k]))
    if not els:
        t = d.get("text") or d.get("word") or d.get("label") or d.get("caption") or d.get("say")
        if t:
            els.append(("text", t))
    return els


def draw_element(c, el, box, ctx, scale=1.0, bottom=False, item=None):
    x, y, w, h = box
    if w < 6 or h < 6:
        return
    kind = el[0]
    item = item or {}
    if kind == "pics":
        _, name, n, arr, rot, hat = el
        if n and n > 1:
            draw_pic_group(c, name, n, x, y, w, h, ctx, scale=scale, bottom=bottom, arrangement=arr, rotate=rot)
        else:
            s = min(w, h, 260) * 0.92 * scale
            if hat:
                s *= 0.78
            py = (y + 4) if bottom else y + (h - s) / 2 - (s * 0.14 if hat else 0)
            draw_pic(c, name, x + (w - s) / 2, py, s, ctx, rot)
            if hat:  # a hat of that shape sitting on the head, white so your child can color it
                hs = s * 0.42
                draw_shape(c, hat, x + w / 2, py + s * 0.92 + hs * 0.32, hs, white, ctx, width=3)
    elif kind == "empty":
        k = el[2]
        cell = min(w / k, h * 0.8)
        for i in range(k):
            cx = x + (w - cell * k) / 2 + cell * (i + 0.5)
            draw_shape(c, el[1] if el[1] in SHAPES else "circle", cx, y + h / 2, cell * 0.8, white, ctx, width=2.5)
    elif kind == "scene":
        draw_scene(c, el[1], x, y, w, h, ctx)
    elif kind == "balloons":   # empty balloons to color, one per clap or per letter
        k = el[1]
        cell = min(w / k, h * 0.8)
        for i in range(k):
            cx = x + (w - cell * k) / 2 + cell * (i + 0.5)
            r = cell * 0.3
            cy = y + h / 2 + r * 0.3
            c.saveState(); c.setStrokeColor(INK); c.setLineWidth(2.5); c.setFillColor(white)
            c.ellipse(cx - r * 0.85, cy - r, cx + r * 0.85, cy + r, stroke=1, fill=1)
            c.setLineWidth(1.5); c.line(cx, cy - r, cx, cy - r * 2.1); c.restoreState()
    elif kind == "places":
        draw_places(c, el[1], el[2], el[3], x, y, w, h, ctx)
    elif kind == "dots":
        s = min(w, h, 200) * 0.9 * scale
        draw_dots(c, el[1], x + w / 2, (y + 4 + s / 2) if bottom else y + h / 2, s, el[2])
    elif kind == "shape":
        _, sh, col, n, rot = el
        n = max(1, min(n, 10))
        sn = shape_name(str(sh)) or (str(sh), 1.0, 0, ())
        if n == 1:
            s = min(w, h, 240) * 0.86 * scale * sn[1]
            draw_shape(c, sn[0], x + w / 2, (y + 4 + s / 2) if bottom else y + h / 2, s, col, ctx, rotate=rot + sn[2],
                       mods=sn[3])
        else:
            cols, rows = count_grid(n, w, h)
            s = min(w / cols, h / rows) * 0.8 * scale
            for i in range(n):
                r, cl = divmod(i, cols)
                draw_shape(c, sn[0], x + w / cols * (cl + 0.5), y + h - h / rows * (r + 0.5), s, col, ctx,
                           rotate=sn[2] + rot, mods=sn[3])
    elif kind == "compose":
        draw_compose(c, el[1], el[2], x, y, w, h, ctx)
    elif kind == "char":
        outline = ctx.layout == "mat" and el[2] == "letter"
        col = item.get("color") if isinstance(item.get("color"), str) and not outline else None
        draw_char(c, el[1], x, y, w, h, scale=scale * 0.92, bottom=bottom, outline=outline, color=col)
    elif kind == "word":
        draw_char(c, el[1], x, y + (h - min(h, w * 0.5)) / 2, w, min(h, w * 0.5), scale=0.9 * scale)
    elif kind == "blankname":
        soft_box(c, x + 8, y + h * 0.15, w - 16, h * 0.7, color=SOFT, dash=(6, 5))
        draw_text_block(c, f"Grown-up: write {el[1] or "your child\u2019s name"} here", x + w / 2, y + h / 2 + 18, w - 30,
                        PARENT_MIN, color=SOFT, max_lines=3)
    elif kind == "stroke":
        k = 0.6 if el[2] == "small" else 1
        bw, bh = (w - 12) * k, (h - 12) * k
        draw_stroke(c, el[1], x + (w - bw) / 2, y + (h - bh) / 2, bw, bh, 1, ctx=ctx)
    elif kind == "pattern":
        draw_pattern(c, el[1], x, y, w, h, ctx)
    elif kind == "frame":
        draw_frame(c, el[1], x + 6, y + 6, w - 12, h - 12, el[2], el[3], ctx, el[4] if len(el) > 4 else True)
    elif kind == "plates":
        draw_plates(c, el[1], el[2], el[3], x, y, w, h, ctx)
    elif kind == "blocks":
        draw_blocks(c, el[1], el[2], el[3], x, y, w, h, ctx)
    elif kind == "puzzle":
        draw_puzzle(c, el[1], el[2], el[3], el[4], x, y, w, h, ctx)
    elif kind == "segments":
        draw_segments(c, el[1], el[2], x, y, w, h, ctx)
    elif kind == "change":
        draw_change(c, el[1], el[2], el[3], el[4], x, y, w, h, ctx)
    elif kind == "zones":
        draw_zones(c, el[1], el[2], x, y, w, h, ctx)
    elif kind == "swatch":
        col = color_of(el[1])
        if col is None:
            fallback_box(c, x, y, w, h, str(el[1]), ctx, f"color '{el[1]}'")
        else:
            r = min(w, h) * 0.4 * scale
            c.setFillColor(col); c.setStrokeColor(INK); c.setLineWidth(3)
            c.circle(x + w / 2, (y + 4 + r) if bottom else y + h / 2, r, stroke=1, fill=1); c.setFillColor(INK)
    elif kind == "sub":
        subs = [normalize(s, ctx, "card") for s in el[1][:6]]
        n = len(subs)
        cols = n if n <= 3 else 2 if n == 4 else 3
        rows = math.ceil(n / cols)
        cw, ch = w / cols, h / rows
        for i, s in enumerate(subs):
            r, cl = divmod(i, cols)
            draw_item(c, s, (x + cl * cw + 3, y + h - (r + 1) * ch + 3, cw - 6, ch - 6), ctx, border=True)
    elif kind == "text":
        t = txt(el[1])
        size = max(min(h * 0.45, 64), CHILD_MIN)
        font = CHILD_B
        lines, size = fit_lines(t, CHILD_B, size, w - 16, 3, CHILD_MIN)
        if len(simpleSplit(t, CHILD_B, size, w - 16)) > 3:   # a long sentence: it is for the grown-up
            font = "K1-Bold"
            lines, size = fit_lines(t, font, 16, w - 16, 4, PARENT_MIN)
        tot = len(lines) * size * 1.2
        c.setFont(font, size); c.setFillColor(INK)
        for i, ln in enumerate(lines):
            c.drawCentredString(x + w / 2, y + h / 2 + tot / 2 - size * 0.95 - i * size * 1.2, ln)


def draw_side(c, d, box, ctx, scale=1.0, bottom=False):
    x, y, w, h = box
    if w < 8 or h < 8:
        return
    els = elements(d, ctx)
    if not els:
        vals = [txt(v) for k, v in d.items()
                if isinstance(v, (str, int, float)) and not isinstance(v, bool) and k != "task" and k not in HIDDEN]
        fallback_box(c, x, y, w, h, ", ".join(vals) or "?", ctx, f"item keys {sorted(d)}")
        return
    if len(els) == 1:
        draw_element(c, els[0], box, ctx, scale, bottom, d)
        return
    horiz = w >= h * 0.9
    big = ("pattern", "sub", "zones", "frame", "scene", "compose", "places", "word")
    weights = [3 if e[0] == "empty" else 2 if (e[0] in big or (e[0] == "pics" and e[2] > 1)) else 1 for e in els]
    tot = sum(weights)
    pos = 0
    for e, wt in zip(els, weights):
        if horiz:
            bw = w * wt / tot
            draw_element(c, e, (x + pos, y, bw, h), ctx, scale, bottom, d)
            pos += bw
        else:
            bh = h * wt / tot
            draw_element(c, e, (x, y + h - pos - bh, w, bh), ctx, scale, bottom, d)
            pos += bh


def side_scale(s):
    v = s.get("size")
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return max(0.2, min(1.0, float(v) if v <= 1 else v / 3))
    return SIZE.get(str(v).strip().lower(), 1.0) if v else 1.0


def is_length(sides):
    sz = [str(s.get("size", "")).strip().lower() for s in sides]
    return any(v in ("long", "longer", "longest", "short", "shorter", "shortest") for v in sz) \
        and not any(v in ("tall", "taller") for v in sz)


def draw_thumbs(c, x, y, w, h, ctx):
    s = min(w * 0.8, h * 0.42)
    draw_pic(c, "thumbs up", x + (w - s) / 2, y + h / 2 + 4, s, ctx)
    draw_pic(c, "thumbs down", x + (w - s) / 2, y + h / 2 - s - 4, s, ctx)


def draw_sides(c, sides, box, ctx, divider=True):
    x, y, w, h = box
    n = len(sides)
    if is_length(sides):
        rh = h / n
        for i, s in enumerate(sides):
            frac = LENGTH.get(str(s.get("size", "")).strip().lower(), 0.7)
            draw_bar(c, frac, x + 4, y + h - (i + 1) * rh + 6, w - 8, rh - 12, s.get("color"), s.get("picture"), ctx, i)
        c.saveState(); c.setStrokeColor(SOFT); c.setDash(3, 3); c.setLineWidth(1)
        lx = x + 4 + (rh - 12) * 0.85 * 0.5
        c.line(lx, y + 2, lx, y + h - 2)
        c.restoreState()
        return
    sized = any("size" in s for s in sides)
    sw = w / n
    for i, s in enumerate(sides):
        bx = x + i * sw
        if divider and i > 0:
            c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1); c.setDash(2, 4)
            c.line(bx, y + 6, bx, y + h - 6); c.restoreState()
        lab = caption_of(s) if content_keys(s) else None
        lh = label_height(lab, sw - 12, CHILD_MIN) if lab and h > 110 else 0
        if lh:
            draw_label(c, lab, bx + sw / 2, y + lh + 2, sw - 12, CHILD_MIN)
        note = s.get("_not")
        if not note and (s.get("non_example") is True or s.get("example") is False or s.get("is_example") is False
                         or s.get("not") is True):
            note = f"not a {ctx.page_shape}" if ctx.page_shape else "not one"
        nh = text_height(note, PARENT_MIN, sw - 4, max_lines=2) if note and h > 60 else 0
        if nh:
            draw_text_block(c, note, bx + sw / 2, y + lh + nh + 2, sw - 4, PARENT_MIN, color=SOFT, max_lines=2)
            lh += nh + 2
        draw_side(c, s, (bx + 6, y + lh + 6, sw - 12, h - lh - 10), ctx, scale=side_scale(s), bottom=sized)


def draw_body(c, d, box, ctx, divider=True):
    """Header (shared picture/numeral) + sides, or a single side."""
    x, y, w, h = box
    hdr, sides = split_item(d, ctx)
    thumbs = isinstance(d.get("rhyme"), bool) or d.get("thumbs") is True
    if thumbs and ctx.layout in ("pairs", "grid"):
        tw = min(w * 0.16, 90)
        c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1)
        c.line(x + w - tw - 4, y + 6, x + w - tw - 4, y + h - 6); c.restoreState()
        draw_thumbs(c, x + w - tw, y, tw, h, ctx)
        w -= tw + 8
    if not sides:
        draw_side(c, hdr, (x, y, w, h), ctx, scale=side_scale(hdr), bottom="size" in hdr and side_scale(hdr) < 1)
        return
    if content_keys(hdr):
        if w >= h * 1.3:
            hw = w * (0.3 if len(sides) <= 3 else 0.24)
            draw_side(c, hdr, (x, y, hw, h), ctx)
            c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(1.5)
            c.line(x + hw + 4, y + 8, x + hw + 4, y + h - 8); c.restoreState()
            draw_sides(c, sides, (x + hw + 10, y, w - hw - 10, h), ctx, divider)
        else:
            hh = h * 0.42
            draw_side(c, hdr, (x, y + h - hh, w, hh), ctx)
            c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1)
            c.line(x + 10, y + h - hh - 4, x + w - 10, y + h - hh - 4); c.restoreState()
            draw_sides(c, sides, (x, y, w, h - hh - 8), ctx, divider)
    else:
        draw_sides(c, sides, (x, y, w, h), ctx, divider)


def draw_item(c, d, box, ctx, border=False, caption=True, task=True):
    """One item in its cell: content, then a label caption and small gray parent lines."""
    x, y, w, h = box
    if border:
        soft_box(c, x, y, w, h)
    pad = 8
    lab = caption_of(d) if caption else None
    tk = d.get("task") if task else None
    if isinstance(tk, list):
        tk = " ".join(str(t) for t in tk)
    pl = parent_line_of(d) if task else None
    gray = " ".join(t for t in (pl, tk) if t) or None
    th = text_height(gray, PARENT_MIN, w - 20, max_lines=3 if pl else 2) if gray else 0
    lsize = min(30, max(CHILD_MIN, h / 9))
    lh = label_height(lab, w - 20, lsize) if lab else 0
    if th:
        draw_text_block(c, gray, x + w / 2, y + pad + th, w - 20, PARENT_MIN, color=SOFT, max_lines=3 if pl else 2)
    if lh:
        draw_label(c, lab, x + w / 2, y + pad + th + lh + (4 if th else 0), w - 20, lsize)
    used = th + lh + (8 if (th or lh) else 0)
    draw_body(c, d, (x + pad, y + pad + used, w - 2 * pad, h - 2 * pad - used), ctx)


# ----------------------------------------------------------------------------- layouts

def foot_top():
    """Lowest line the activity area may use: just above the footer, which has one or two lines."""
    return MARGIN + 16 + getattr(area, "foot", 0)


def area(c, top):
    w, h = page_size(c)
    b = foot_top() + getattr(area, "extra", 0)
    return MARGIN, b, w - 2 * MARGIN, top - b


def cut_strip(c, cuts, ctx):
    """A row of pieces to cut out along the bottom of the page. Returns the height it used."""
    w, _ = page_size(c)
    cuts = cuts[:8]
    n = len(cuts)
    sh = 108
    y0 = foot_top()
    cw = (w - 2 * MARGIN - 8 * (n - 1)) / n
    s = min(cw, sh)
    for i, it in enumerate(cuts):
        bx = MARGIN + i * (cw + 8) + (cw - s) / 2
        cut_box(c, bx, y0, s, s, radius=8)
        d = as_dict(it) if not isinstance(it, dict) else normalize(it, ctx, "cut_outs")
        if isinstance(it, str) and it.strip().lower() in SHAPES:
            draw_shape(c, it.strip().lower(), bx + s / 2, y0 + s / 2, s * 0.7, None, ctx)
        else:
            draw_side(c, d, (bx + 6, y0 + 6, s - 12, s - 12), ctx)
    c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
    c.drawString(MARGIN, y0 + s + 5, "\u2702 Cut out these pieces (print this page on one side)")
    c.setFillColor(INK)
    area.extra = s + 24
    return s + 24


def lay_grid(c, items, top, ctx, page, border=True):
    x, y, w, h = area(c, top)
    n = len(items)
    cols = page.get("columns") or page.get("cols")
    if not isinstance(cols, int) or not 1 <= cols <= 4:
        wide = any((split_item(it, ctx)[1] or []) and len(split_item(it, ctx)[1]) >= 3 for it in items)
        if n <= 3:
            cols = 1
        else:
            cols = 2
    rows = math.ceil(n / cols)
    cells = grid_cells(c, cols, rows, top, y, gap=14)
    for it, cell in zip(items, cells):
        draw_item(c, it, cell, ctx, border=border)


def lay_pairs(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    n = len(items)
    gap = 14
    rh = (h - gap * (n - 1)) / n
    off = 0
    if rh > 260:
        off = (rh - 260) * n / 2
        rh = 260
    for i, it in enumerate(items):
        ry = y + h - off - (i + 1) * rh - i * gap
        soft_box(c, x, ry, w, rh)
        tk = it.get("task")
        pl = parent_line_of({k: v for k, v in it.items() if k != "line"})
        gray = " ".join(t for t in (pl, tk) if t) or None
        th = text_height(gray, 12.5, w - 40, max_lines=2) if gray else 0
        if th:
            draw_text_block(c, gray, x + w / 2, ry + 8 + th, w - 40, 12.5, color=SOFT, max_lines=2)
        lab = it.get("line") or caption_of(it) or (it.get("text") if not content_keys(it) else None)
        lh = label_height(lab, w - 40, 28, max_lines=1) if lab else 0
        if lh:
            draw_label(c, lab, x + w / 2, ry + rh - 8, w - 40, 28, max_lines=1)
        d = {k: v for k, v in it.items() if k not in ("label", "line", "text", "task", "say", "word", "caption")}
        draw_body(c, d, (x + 12, ry + 10 + th, w - 24, rh - 20 - th - lh - (4 if lh else 0)), ctx)


def stroke_kind(it):
    st = it.get("stroke")
    if isinstance(st, list):
        st = st[0] if st else None
    return str(st or "").strip().lower()


VERTICAL = ("vertical", "down", "up", "line down", "vertical line", "vertical lines", "|", "rain")
CM = 72 / 2.54


def lay_trace(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    n = len(items)
    gap = 14
    if n >= 2 and all(stroke_kind(it) in VERTICAL for it in items):
        # top-to-bottom lines: side-by-side columns, so each line can be long (8 cm or more)
        cwid = (w - gap * (n - 1)) / n
        for i, it in enumerate(items):
            cx0 = x + i * (cwid + gap)
            trace_cell(c, it, (cx0, y, cwid, h), ctx)
        return
    rh = (h - gap * (n - 1)) / n
    for i, it in enumerate(items):
        ry = y + h - (i + 1) * rh - i * gap
        trace_cell(c, it, (x, ry, w, rh), ctx)


def trace_cell(c, it, box, ctx):
    x, ry, w, rh = box
    if True:
        soft_box(c, x, ry, w, rh)
        tk = it.get("task") or it.get("label") or (it.get("text") if it.get("stroke") else None)
        th = text_height(tk, 13, w - 30, max_lines=2) if tk else 0
        if th:
            draw_text_block(c, tk, x + w / 2, ry + 8 + th, w - 30, 13, color=SOFT, max_lines=2)
        bx, by, bw, bh = x + 14, ry + 12 + th, w - 28, rh - 24 - th
        stroke = it.get("stroke")
        if isinstance(stroke, list):
            stroke = stroke[0] if stroke else None
        pics = it.get("pictures") or ([it["picture"]] if it.get("picture") else [])
        pf = it.get("from") or it.get("start") or (pics[0] if pics else None)
        pt = it.get("to") or it.get("end") or (pics[1] if len(pics) > 1 else None)
        guide_v = str(it.get("guides", it.get("guide", ""))).lower()
        guide = not (it.get("dotted") is False or any(g in guide_v for g in
                                                       ("dots-only", "dot-only", "start-dot", "none", "dots only")))
        size_s = str(it.get("size", "")).lower()
        letters = it.get("name") or it.get("letter") or it.get("letters") or it.get("numeral")
        tx = it.get("text")
        if not letters and not stroke and isinstance(tx, str) and (has_mark(tx) or len(tx) <= 12):
            letters = tx
            if it.get("task"):
                pass
        if isinstance(letters, list):
            letters = " ".join(str(v) for v in letters)
        n_str = to_int(it.get("count", it.get("repeat", it.get("times"))))
        if it.get("box") and not stroke and not letters:
            soft_box(c, bx + 6, by + 4, bw - 12, bh - 8, color=SOFT, width=2, dash=(7, 5), radius=12)
            if isinstance(it["box"], str):
                c.setFont("K1-Bold", 13); c.setFillColor(SOFT)
                c.drawString(bx + 18, by + bh - 22, txt(it["box"])); c.setFillColor(INK)
            if it.get("date_line"):
                c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
                c.drawRightString(bx + bw - 18, by + 14, "Date: ______________"); c.setFillColor(INK)
            start_dot(c, bx + 34, by + bh / 2, r=9)
        elif ("empty" in size_s or "blank" in size_s) and not stroke:
            c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
            c.drawString(bx + 6, by + bh - 14, "Your child's own space: any way is fine"); c.setFillColor(INK)
            if str(it.get("start_dot", "")).lower() not in ("none", "false", "no"):
                start_dot(c, bx + 30, by + bh - 30, r=9)
        elif stroke:
            sk = str(stroke).lower()
            round_or_cross = any(k in sk for k in ("circle", "round", "cross", "plus"))
            under = pf if round_or_cross and pics and not pt else None
            default_n = 4 if sk in ("vertical", "down") else 3 if round_or_cross else 2
            model = to_int(it.get("model_lines"), 0) or 0
            cm = to_int(it.get("size_cm")) if round_or_cross else None
            if cm:      # one, as big as it asks for (or as the box allows, which warns below)
                side = min(cm * CM / 0.8, bh * 1.1, bw)
                bx, by, bw, bh, default_n = bx + (bw - side) / 2, by + (bh - side) / 2, side, side, 1
            length = draw_stroke(c, stroke, bx, by, bw, bh, n_str or default_n, None if under else pf,
                                 None if under else pt, ctx, guide=guide, under=under, model=model)
            want = it.get("min_length_cm", it.get("length_cm", it.get("min_size_cm", cm)))
            if isinstance(want, (int, float)) and isinstance(length, (int, float)) and length < want * CM - 1:
                ctx.notes.append(f"{sk} stroke is {length / CM:.1f} cm, shorter than the {want} cm it asks for")
        elif letters:
            val, blank = letter_value(letters, ctx)
            if blank:
                c.saveState(); c.setStrokeColor(TRACE_INK); c.setLineWidth(2)
                c.line(bx + 30, by + bh * 0.18, bx + bw - 20, by + bh * 0.18)
                c.setDash(4, 6); c.line(bx + 30, by + bh * 0.6, bx + bw - 20, by + bh * 0.6); c.restoreState()
                start_dot(c, bx + 40, by + bh * 0.9 - 8, r=9)
                draw_text_block(c, f"Grown-up: write {blank} here in big dotted capital letters (or print with --name)",
                                bx + bw / 2, by + bh * 0.48, bw - 80, PARENT_MIN, color=SOFT)
            else:
                val = str(val).replace(" ", "").upper()
                if pf:
                    ps = min(bh * 0.5, 90)
                    draw_pic(c, pf, bx, by + bh - ps, ps, ctx)
                c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1.5)
                c.line(bx, by + bh * 0.08, bx + bw, by + bh * 0.08); c.restoreState()
                gx, gw = (bx + bw * 0.12, bw * 0.76) if pf else (bx, bw)
                size = draw_char(c, val, gx, by + bh * 0.08 - 2, gw, bh * 0.92, outline=True, dashed=True)
                if size:
                    tw = pdfmetrics.stringWidth(val, CHILD_B, size)
                    cyc = by + bh * 0.08 - 2 + bh * 0.46
                    lx = gx + gw / 2 - tw / 2
                    start_dot(c, lx + size * 0.12, cyc - size * 0.36 + size * 0.72, r=9)
        else:
            draw_body(c, it, (bx, by, bw, bh), ctx)


def flatten_cards(items, ctx):
    cards = []
    for d in items:
        base = {k: v for k, v in d.items() if k not in ("cards", "tiles", "pictures", "letters", "task")}
        if isinstance(d.get("cards"), list) or isinstance(d.get("tiles"), list):
            for cd in (d.get("cards") or d.get("tiles")):
                cc = dict(base); cc.update(normalize(cd, ctx, "card")); cc.setdefault("task", d.get("task"))
                cards.append(cc)
            continue
        if is_group(d.get("pictures")) and not any(isinstance(d.get(k), list) for k in ("counts", "sizes", "labels")):
            for p in d["pictures"]:
                cc = dict(base); cc["picture"] = p; cc["task"] = d.get("task"); cards.append(cc)
            continue
        if isinstance(d.get("letters"), list) and not d.get("pictures"):
            for ch in d["letters"]:
                cc = dict(base); cc["letter"] = ch; cc["task"] = d.get("task"); cards.append(cc)
            continue
        lv = d.get("letter")
        if isinstance(lv, str) and LETTERS_MARK in lv:
            for _ in range(4):
                cards.append({"text": "a letter of your child's name (grown-up writes it)"})
            continue
        cp = to_int(d.get("copies"), 1)
        cards += [d] * max(1, min(cp, 12))
    return cards


def draw_pieces_each(c, it, box, ctx):
    """Pieces to cut (each picture `pieces_each` times) and, on top, the empty boxes your child glues them into."""
    x, y, w, h = box
    pics = it.get("pictures") or ([it["picture"]] if it.get("picture") else ["star"])
    each = max(1, min(to_int(it.get("pieces_each", it.get("each")), 2) or 2, 6))
    cards = [p for p in pics for _ in range(each)][:12]
    nb = to_int(it.get("boxes", it.get("glue_boxes", it.get("spots"))), 0) or 0
    top_h = 0
    if nb:
        nb = min(nb, 10)
        rows = 1 if nb <= 5 else 2
        per = math.ceil(nb / rows)
        top_h = min(h * 0.42, 2 * 110 if rows == 2 else 120)
        bs = min((w - 20) / per, (top_h - 30) / rows)
        gx = x + (w - bs * per) / 2
        gy = y + h - top_h + 4
        c.saveState(); c.setStrokeColor(INK); c.setLineWidth(3); c.setFillColor(white)
        for k in range(nb):
            r, cl = divmod(k, per)
            c.roundRect(gx + cl * bs + 3, gy + (rows - 1 - r) * bs + 3, bs - 6, bs - 6, 8, stroke=1, fill=1)
        c.restoreState()
        start_dot(c, gx - 10, gy + (rows - 1) * bs + bs / 2, r=7)
        c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
        c.drawCentredString(x + w / 2, y + h - 12, "your child glues their own pattern here, left to right (do not cut)")
        c.setFillColor(INK)
        c.saveState(); c.setStrokeColor(SOFT); c.setDash(6, 4); c.setLineWidth(1)
        c.line(x, y + h - top_h - 6, x + w, y + h - top_h - 6); c.restoreState()
    n = len(cards)
    cols = min(n, 4)
    rows = math.ceil(n / cols)
    ah = h - top_h - 14
    cs = min((w - 8 * (cols - 1)) / cols, (ah - 8 * (rows - 1)) / rows, 150)
    gx = x + (w - (cs * cols + 8 * (cols - 1))) / 2
    for k, p in enumerate(cards):
        r, cl = divmod(k, cols)
        bx = gx + cl * (cs + 8)
        by = y + ah - (r + 1) * cs - r * 8 + (ah - rows * cs - (rows - 1) * 8) / -2 + 0
        by = y + (ah + rows * cs + (rows - 1) * 8) / 2 - (r + 1) * cs - r * 8
        cut_box(c, bx, by, cs, cs, radius=8)
        draw_pic(c, p, bx + cs * 0.12, by + cs * 0.12, cs * 0.76, ctx)


def lay_cutout(c, items, top, ctx, page):
    tks = list(dict.fromkeys(txt(it.get("task")) for it in items if it.get("task")))
    area.extra = getattr(area, "extra", 0) + (24 if tks else 12)
    x, y, w, h = area(c, top)
    pw, _ = page_size(c)
    c.setFont("K1", 9); c.setFillColor(SOFT)
    c.drawCentredString(pw / 2, foot_top() - 4, "\u2702 Print on one side. Grown-up cuts on the dashed lines. Cardstock works best.")
    c.setFillColor(INK)
    n = len(items)
    cols = page.get("columns") or page.get("cols")
    if not isinstance(cols, int) or not 1 <= cols <= 4:
        cols = {1: 1, 2: 1, 3: 1}.get(n, 2)
    rows = math.ceil(n / cols)
    gap = 10
    cw = (w - gap * (cols - 1)) / cols
    ch = (h - gap * (rows - 1)) / rows
    for i, it in enumerate(items):
        r, cl = divmod(i, cols)
        cx0 = x + cl * (cw + gap); cy0 = y + h - (r + 1) * ch - r * gap
        if puzzle_spec(it):   # the puzzle draws its own cut lines
            draw_item(c, dict(it), (cx0, cy0, cw, ch), ctx, task=False)
            continue
        if it.get("pieces_each") or it.get("each"):
            draw_pieces_each(c, it, (cx0, cy0, cw, ch), ctx)
            continue
        cut_box(c, cx0, cy0, cw, ch, radius=12)
        draw_item(c, dict(it), (cx0 + 6, cy0 + 6, cw - 12, ch - 12), ctx, task=False)
    if tks:
        c.setFont("K1", 9); c.setFillColor(SOFT)
        c.drawCentredString(pw / 2, foot_top() + 7, ("Then: " + "; ".join(tks))[:120]); c.setFillColor(INK)


def mat_text(c, text, x, y, w, h):
    """Big print line with a green start dot and a left-to-right arrow under it."""
    t = txt(text)
    size = max(min(h * 0.4, 60), CHILD_MIN)
    lines, size = fit_lines(t, CHILD_B, size, w - 70, 2, CHILD_MIN)
    lh = size * 1.25
    tot = lh * len(lines)
    ty = y + h / 2 + tot / 2
    widths = [pdfmetrics.stringWidth(ln, CHILD_B, size) for ln in lines]
    c.setFont(CHILD_B, size); c.setFillColor(INK)
    for i, ln in enumerate(lines):
        lx = x + (w - widths[i]) / 2 + 12
        base = ty - size - i * lh
        c.drawString(lx, base, ln)
        start_dot(c, lx - 18, base + size * 0.35, r=8)
    ay = ty - tot - 6
    x0 = x + (w - max(widths)) / 2 + 12
    x1 = x0 + max(widths)
    c.setStrokeColor(SOFT); c.setFillColor(SOFT); c.setLineWidth(2.5)
    c.line(x0, ay, x1 - 10, ay)
    p = c.beginPath(); p.moveTo(x1, ay); p.lineTo(x1 - 11, ay + 6); p.lineTo(x1 - 11, ay - 6); p.close()
    c.drawPath(p, stroke=0, fill=1); c.setFillColor(INK); c.setStrokeColor(INK)


def mat_cell(c, it, box, ctx, idx=0):
    cx0, cy0, cw, ch = box
    col = it.get("color") if isinstance(it.get("color"), str) and color_of(it.get("color")) else None
    soft_box(c, cx0, cy0, cw, ch, color=color_of(col) or INK, width=5, radius=18,
             fill=tint_of(col) if col else HexColor(ZONE_TINTS[idx % 4]))
    has_text = isinstance(it.get("text"), str) and it.get("text").strip()
    lab = caption_of({k: v for k, v in it.items() if k != "text"} if has_text else it) \
        or (it.get("group") if isinstance(it.get("group"), str) else None)
    tk = it.get("task")
    gray = " ".join(t for t in (parent_line_of(it), tk) if t) or None
    th = text_height(gray, PARENT_MIN, cw - 30) if gray else 0
    if th:
        draw_text_block(c, gray, cx0 + cw / 2, cy0 + 12 + th, cw - 30, PARENT_MIN, color=SOFT)
    hh = 0
    if lab:
        hh = draw_label(c, lab, cx0 + cw / 2, cy0 + ch - 14, cw - 30, 30) + 10
    x, y, w, h = cx0 + 14, cy0 + 16 + th, cw - 28, ch - 30 - hh - th
    d = {k: v for k, v in it.items() if k not in ("label", "word", "caption", "say", "task", "group", "color")}
    text = it.get("text") if isinstance(it.get("text"), str) and it.get("text").strip() else None
    d.pop("text", None)
    hdr, sides = split_item(d, ctx)
    keys = content_keys(hdr)
    if not keys and not sides and not text:
        if col:
            draw_side(c, {"color": col}, (x, y + h * 0.68, w, h * 0.3), ctx)
        return
    if set(keys) <= {"picture", "count"} and not sides and not text:
        # a sorting zone: the picture(s) at the top, open space below for your child's objects
        hd = min(h * 0.32, 160)
        draw_side(c, hdr, (x, y + h - hd, w, hd), ctx)
        return
    if text:
        if hdr.get("picture") or hdr.get("scene_pics"):
            ic = min(h * 0.4, 110)
            draw_side(c, {k: hdr[k] for k in ("picture", "scene_pics", "count") if k in hdr}, (x, y + h - ic, w, ic), ctx)
            h -= ic + 6
        mat_text(c, text, x, y, w, h)
        return
    if hdr.get("picture") and not sides and not hdr.get("positions") and not hdr.get("shapes") \
            and not hdr.get("zones") and any(k in hdr for k in ("letter", "frame", "boxes", "spots", "squares",
                                                                    "model", "name")):
        # the main thing big; the picture becomes a corner icon
        main = {k: v for k, v in hdr.items() if k not in ("picture", "count")}
        ic = min(w, h) * 0.24
        draw_pic(c, hdr["picture"], x, y + h - ic, ic, ctx)
        draw_side(c, main, (x + ic * 0.6, y, w - ic * 0.6, h - ic * 0.25), ctx)
        return
    draw_body(c, d, (x, y, w, h), ctx)


def lay_mat(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    n = len(items)
    groups = [it.get("group") for it in items]
    if n >= 2 and all(isinstance(g, str) and g for g in groups):
        # sorting mat: one zone per group, and the pictures as cards to cut and sort
        names = list(dict.fromkeys(groups))[:4]
        zh = h * 0.55
        zcells = grid_cells(c, len(names), 1, top, top - zh, gap=14)
        for i, (g, cell) in enumerate(zip(names, zcells)):
            soft_box(c, *cell, color=INK, width=4, radius=18, fill=HexColor(ZONE_TINTS[i % 4]))
            hd = draw_label(c, g, cell[0] + cell[2] / 2, cell[1] + cell[3] - 14, cell[2] - 20, 30)
            k = to_int(g)
            if k and 1 <= k <= 6:
                draw_dots(c, k, cell[0] + cell[2] / 2, cell[1] + cell[3] - hd - 40, min(90, cell[2] * 0.5),
                          "line", card=False)
        c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
        c.drawString(x, top - zh - 17, "\u2702 Cut out the picture cards, then your child sorts them onto the mat.")
        c.setFillColor(INK)
        cards = items[:8]
        cols = min(len(cards), 4)
        rows = math.ceil(len(cards) / cols)
        ctop = top - zh - 24
        cw = (w - 10 * (cols - 1)) / cols
        chh = min((ctop - y - 10 * (rows - 1)) / rows, cw)
        for i, it in enumerate(cards):
            r, cl = divmod(i, cols)
            bx = x + cl * (cw + 10); by = ctop - (r + 1) * chh - r * 10
            cut_box(c, bx, by, cw, chh)
            d = {k: v for k, v in it.items() if k not in ("group", "task")}
            draw_side(c, split_item(d, ctx)[0], (bx + 10, by + 10, cw - 20, chh - 20), ctx)
        return
    if n == 1:
        cells = [(x, y, w, h)]
    elif n == 2:
        cells = grid_cells(c, 2, 1, top, y, gap=14)
    elif n == 3:
        cells = grid_cells(c, 3, 1, top, y, gap=12)
    else:
        cells = grid_cells(c, 2, 2, top, y, gap=14)
    for i, (it, cell) in enumerate(zip(items, cells)):
        mat_cell(c, it, cell, ctx, i)


def lay_sequence(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    rowmode = len(items) == 1 or any(it.get("pattern") for it in items) or all(
        (is_group(it.get("pictures")) and len(it["pictures"]) >= 3)
        or (to_int(it.get("count"), 0) >= 3 and it.get("picture")) for it in items)
    if rowmode:
        n = len(items)
        gap = 14
        rh = (h - gap * (n - 1)) / n
        for i, it in enumerate(items):
            ry = y + h - (i + 1) * rh - i * gap
            hh = min(rh, 240 if n > 1 else 340)
            ry2 = ry + (rh - hh) / 2
            soft_box(c, x, ry2, w, hh)
            draw_item(c, it, (x + 6, ry2 + 4, w - 12, hh - 8), ctx)
        return
    n = len(items)
    cols, rows = (2, 2) if n == 4 else (max(n, 1), 1)
    gapx = 30
    below = 64   # room under each box for the label and the gray line
    above = 44   # room for the step bubble
    bw = (w - gapx * (cols - 1)) / cols
    bh = min((h - (above + below) * rows) / rows, bw * 1.45, 380)
    block = above + bh + below
    y_top = y + h - (h - block * rows) / 2
    for i, it in enumerate(items):
        r, cl = divmod(i, cols)
        bx = x + cl * (bw + gapx)
        by = y_top - r * block - above - bh
        soft_box(c, bx, by, bw, bh, color=INK, width=2.5, radius=14)
        rr = 19
        c.setFillColor(HexColor("#fef3c7")); c.setStrokeColor(INK); c.setLineWidth(2)
        c.circle(bx + bw / 2, by + bh + rr + 4, rr, stroke=1, fill=1)
        c.setFillColor(INK); c.setFont(CHILD_B, CHILD_MIN)
        c.drawCentredString(bx + bw / 2, by + bh + rr + 4 - CHILD_MIN * 0.36, str(i + 1))
        d = dict(it)
        lab = caption_of(d)
        gray = " ".join(t for t in (parent_line_of(d), d.get("task")) if t) or None
        for k in ("label", "word", "caption", "say", "task", "caption_for_parent", "line"):
            d.pop(k, None)
        if isinstance(d.get("scene"), str):
            d.pop("scene")
        draw_item(c, d, (bx + 4, by + 4, bw - 8, bh - 8), ctx)
        yy = by - 4
        if lab:
            yy -= draw_label(c, lab, bx + bw / 2, yy, bw, 26)
        if gray:
            draw_text_block(c, gray, bx + bw / 2, yy - 2, bw, PARENT_MIN, color=SOFT, max_lines=2)
        if cl < cols - 1:
            ax = bx + bw + 4; ay = by + bh / 2
            c.setStrokeColor(SOFT); c.setFillColor(SOFT); c.setLineWidth(3)
            c.line(ax, ay, ax + gapx - 14, ay)
            p = c.beginPath(); p.moveTo(ax + gapx - 8, ay); p.lineTo(ax + gapx - 17, ay + 7)
            p.lineTo(ax + gapx - 17, ay - 7); p.close(); c.drawPath(p, stroke=0, fill=1)
            c.setFillColor(INK); c.setStrokeColor(INK)


def board_spaces(items, page, ctx):
    """-> (spaces, start picture, end picture, spinner values, task)."""
    meta = items[0] if len(items) == 1 else {}
    spaces, v = None, None
    for k in ("spaces", "squares"):
        if k in meta:
            v = meta[k]; break
    if v is None and "spaces" in page:
        v = page["spaces"]
    if v is None and len(items) > 1:
        spaces = [dict(it) for it in items]
    elif isinstance(v, list):
        spaces = [normalize(s, ctx, "space") for s in v]
    elif v is not None:
        spaces = [{} for _ in range(max(2, min(to_int(v, 10), 24)))]
    marks = None
    for k in ("letters", "numerals", "pictures_on_spaces"):
        if isinstance(meta.get(k), list) and meta.get(k):
            marks = (k, meta[k]); break
    if spaces is None and not marks:
        for k, val in meta.items():
            if k not in ITEM_KEYS and isinstance(val, int) and not isinstance(val, bool) and 2 <= val <= 20:
                spaces = [{} for _ in range(val)]
                if resolve_picture(k)[0]:
                    pics0 = meta.get("pictures") or []
                    start0 = pics0[0] if pics0 else None
                    if start0:
                        meta = dict(meta, start=start0)
                break
    if spaces is None:
        spaces = [{} for _ in range(max(10, 2 * len(marks[1]) + 1 if marks else 10))]
    if any(k.startswith("circle_per_") and v for k, v in meta.items()):
        for sp in spaces:
            sp["rider"] = True
    if marks and all(not content_keys(s) for s in spaces):
        k, vals = marks
        key = {"letters": "letter", "numerals": "numeral", "pictures_on_spaces": "picture"}[k]
        step = max(1, len(spaces) // (len(vals) + 1))
        for j, val in enumerate(vals):
            spaces[min(len(spaces) - 1, (j + 1) * step)][key] = val
    if meta.get("dots_on_spaces"):
        for i, s in enumerate(spaces):
            s.setdefault("dots", (i % 3) + 1)
    pics = meta.get("pictures") or ([meta["picture"]] if meta.get("picture") else [])

    def pic_in(val):
        if not isinstance(val, str):
            return None
        if resolve_picture(val)[0]:
            return val
        for word in re.findall(r"[a-z]+", val.lower()):
            if word not in ("after", "before", "end", "finish", "start", "left", "right", "of", "the") \
                    and resolve_picture(word)[0]:
                return word
        return None
    start = pic_in(meta.get("start")) or pic_in(meta.get("from")) or (pics[0] if pics else None)
    end = pic_in(meta.get("end")) or pic_in(meta.get("to")) or pic_in(meta.get("finish"))
    numbered = any(s.get("numeral") is not None for s in spaces)
    if numbered or (start and content_keys(spaces[0])):
        spaces = [{}] + spaces
    if numbered or (end and content_keys(spaces[-1])):
        spaces = spaces + [{}]
    spinner = meta.get("spinner") or page.get("spinner")
    if spinner is not None and not isinstance(spinner, list):
        spinner = list(range(1, (to_int(spinner, 3) or 3) + 1))
    return spaces, start, end or "finish flag", spinner, meta.get("task")


def lay_board(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    spaces, start_pic, end_pic, spinner, tk = board_spaces(items, page, ctx)
    n = len(spaces)
    th = text_height(tk, 13, w - 40) if tk else 0
    if th:
        draw_text_block(c, tk, x + w / 2, y + th, w - 40, 13, color=SOFT)
    yb = y + th + 6
    hh = h - th - 6
    sw_area = 0
    if spinner:
        sw_area = min(w * 0.24, 190)
        r = min(sw_area * 0.42, hh * 0.3)
        draw_spinner(c, spinner, x + w - sw_area / 2, yb + hh / 2, r)
    bw = w - sw_area
    stations = n <= 6 and any(content_keys(sp) for sp in spaces)
    cols = math.ceil(n / 2) if stations and n > 3 else min(n, 6 if bw > hh else 4)
    rows = math.ceil(n / cols)
    sx = (bw - 20) / cols
    sy = hh / rows if stations else hh / (rows + 0.6)
    s = min(sx * 0.85, sy * 0.72, 230) if stations else min(sx * 0.8, sy * 0.72, 140)
    centers = []
    for i in range(n):
        r, cl = divmod(i, cols)
        if r % 2 == 1:
            cl = cols - 1 - cl
        centers.append((x + 10 + sx * (cl + 0.5), yb + hh - sy * (r + 0.5) - (0 if stations else sy * 0.3)))
    c.saveState(); c.setStrokeColor(HexColor("#e5e7eb")); c.setLineWidth(s * 0.55); c.setLineCap(1); c.setLineJoin(1)
    p = c.beginPath(); p.moveTo(*centers[0])
    for pt in centers[1:]:
        p.lineTo(*pt)
    c.drawPath(p, stroke=1, fill=0); c.restoreState()
    palette = ["#fde68a", "#bfdbfe", "#bbf7d0", "#fbcfe8"]
    for i, ((cx, cy), sp) in enumerate(zip(centers, spaces)):
        fillc = HexColor("#bbf7d0") if i == 0 else HexColor("#fde68a") if i == n - 1 else HexColor(palette[i % 4])
        soft_box(c, cx - s / 2, cy - s / 2, s, s, color=INK, width=2.5, radius=s * 0.22, fill=fillc)
        if i == 0 and start_pic and not content_keys(sp):
            draw_pic(c, start_pic, cx - s * 0.38, cy - s * 0.38, s * 0.76, ctx)
        elif i == n - 1 and end_pic and not content_keys(sp):
            draw_pic(c, end_pic, cx - s * 0.38, cy - s * 0.38, s * 0.76, ctx)
        elif content_keys(sp):
            draw_body(c, {k: v for k, v in sp.items() if k not in ("task", "label")},
                      (cx - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84), ctx)
        if sp.get("rider"):
            c.saveState(); c.setStrokeColor(SOFT); c.setLineWidth(2); c.setDash(4, 4)
            c.circle(cx, cy, s * 0.3, stroke=1, fill=0); c.restoreState()
        if stations and sp.get("task"):
            draw_text_block(c, sp["task"], cx, cy - s / 2 - 4, sx * 0.95, PARENT_MIN,
                            color=SOFT, max_lines=2)
        if i in (0, n - 1) and not stations:
            c.setFont("K1-Bold", 14); c.setFillColor(COLORS["green"] if i == 0 else COLORS["orange"])
            c.drawCentredString(cx, cy - s / 2 - 16, "START" if i == 0 else "FINISH"); c.setFillColor(INK)


def lay_freedraw(c, items, top, ctx, page):
    x, y, w, h = area(c, top)
    items = items or [{}]
    n = len(items)
    gap = 12
    rh = (h - gap * (n - 1)) / n
    for i, it in enumerate(items):
        ry = y + h - (i + 1) * rh - i * gap
        soft_box(c, x, ry, w, rh, color=INK, width=3, radius=18)
        pr = it.get("prompt") or caption_of(it) or it.get("text") or (it.get("box") if isinstance(it.get("box"), str) else None)
        tk = it.get("task")
        if not pr and tk:
            pr, tk = tk, None
        pics = it.get("pictures") or ([it["picture"]] if it.get("picture") else [])
        ps = min(rh * 0.2, 70) if pics else 0
        if pics:
            draw_pic(c, pics[0], x + 12, ry + rh - ps - 10, ps, ctx)
            for j, p in enumerate(pics[1:3]):
                draw_pic(c, p, x + w - 12 - (j + 1) * (ps + 4), ry + rh - ps - 10, ps, ctx)
        side_room = (ps + 4) * max(1, min(2, len(pics) - 1)) + 20 if pics else 30
        yy = ry + rh - 12
        if pr:
            yy -= draw_label(c, pr, x + w / 2, yy, w - 2 * side_room, 28 if rh > 200 else CHILD_MIN, max_lines=1)
        if tk:
            yy -= draw_text_block(c, tk, x + w / 2, yy - 2, w - 2 * side_room, PARENT_MIN, color=SOFT, max_lines=2) + 2
        if pics:
            yy = min(yy, ry + rh - ps - 14)
        nl = max(0, min(to_int(it.get("caption_lines"), 0) or 0, 4))
        if it.get("name_line"):
            nl = max(nl, 1)
        lines_h = nl * 26 + (14 if nl else 0)
        c.saveState(); c.setStrokeColor(LIGHT); c.setLineWidth(1.2)
        for k in range(nl):
            ly = ry + 16 + k * 26
            c.line(x + 30, ly, x + w - 30, ly)
        c.restoreState()
        if nl and it.get("start_dot"):     # where the words start, on the first line
            start_dot(c, x + 20, ry + 16 + (nl - 1) * 26 + 6, r=5)
        if nl and not it.get("lines_label"):
            c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
            c.drawString(x + 30, ry + 16 + nl * 26 - 12, "Grown-up writes your child's words here")
            c.setFillColor(INK)
        if nl:
            if it.get("lines_label"):
                c.setFont("K1-Bold", 12)
                c.drawString(x + 30, ry + 16 + (nl - 1) * 26 + 4, txt(it["lines_label"]))
        if it.get("date_line"):
            c.setFont("K1", PARENT_MIN); c.setFillColor(SOFT)
            c.drawRightString(x + w - 24, ry + 14, "Date: ______________"); c.setFillColor(INK)
            lines_h = max(lines_h, 22)
        fb = ry + 10 + lines_h
        shp = it.get("shapes") if isinstance(it.get("shapes"), list) else ([it["shape"]] if it.get("shape") else [])
        if shp:
            k = len(shp)
            cell = min((w - 60) / k, 70)
            for j, sh in enumerate(shp):
                draw_shape(c, str(sh), x + w / 2 + (j - (k - 1) / 2) * cell * 1.15, fb + cell / 2 + 4, cell * 0.8,
                           None, ctx, width=2.5)
            fb += cell + 12
        if it.get("picture_frame") and yy - fb > 60:
            soft_box(c, x + 24, fb, w - 48, yy - fb - 6, color=SOFT, width=2, dash=(7, 5), radius=14)
        if it.get("stroke"):
            st = it["stroke"][0] if isinstance(it["stroke"], list) and it["stroke"] else it["stroke"]
            ah = yy - fb - 6
            if it.get("model") or it.get("model_lines"):
                # your model on the left, your child's own space with only a start dot on the right
                bw2, bh2 = max(20, (w - 100) / 2), max(20, ah)
                lx = x + w / 4 - bw2 / 2
                rx = x + 3 * w / 4 - bw2 / 2
                draw_stroke(c, st, lx, fb, bw2, bh2, 1, ctx=ctx, guide=False, model=1)
                c.saveState(); c.setStrokeColor(LIGHT); c.setDash(2, 4)
                c.line(x + w / 2, fb, x + w / 2, yy - 4); c.restoreState()
                draw_stroke(c, st, rx, fb, bw2, bh2, 1, ctx=ctx, guide=False, ends=False)
            else:
                bs = max(20, min(w * 0.5, ah))
                draw_stroke(c, st, x + w / 2 - bs / 2, fb + (ah - bs) / 2, bs, bs, 1, ctx=ctx)


LAYOUTS = {"pairs": lay_pairs, "grid": lay_grid, "trace": lay_trace, "cut-out": lay_cutout,
           "mat": lay_mat, "sequence": lay_sequence, "board": lay_board, "free-draw": lay_freedraw}
LAYOUT_ALIASES = {"pair": "pairs", "match": "pairs", "matching": "pairs", "compare": "pairs",
                  "cutout": "cut-out", "cut": "cut-out", "cards": "cut-out", "cut-outs": "cut-out",
                  "cut_out": "cut-out", "draw": "free-draw", "freedraw": "free-draw", "free_draw": "free-draw",
                  "drawing": "free-draw", "free draw": "free-draw", "game": "board", "game-board": "board",
                  "gameboard": "board", "path": "board", "order": "sequence", "pattern": "sequence",
                  "patterns": "sequence", "story": "sequence", "tracing": "trace", "lines": "trace",
                  "strokes": "trace", "sort": "mat", "sorting": "mat", "work-mat": "mat", "scene": "mat",
                  "cells": "grid", "find": "grid", "hunt": "grid", "color": "grid", "coloring": "grid",
                  # round 2 layouts
                  "blocks": "grid", "block": "grid", "tower": "grid", "towers": "grid", "build": "grid",
                  "building": "grid", "spatial": "grid", "puzzle": "grid", "puzzles": "grid", "jigsaw": "grid",
                  "block-puzzle": "grid", "blocks-puzzles": "grid", "copy": "grid", "models": "grid",
                  "plates": "grid", "plate": "grid", "share": "grid", "fair-share": "grid", "sharing": "grid",
                  "snack": "grid", "fairshare": "grid", "five-frame": "grid", "fiveframe": "grid",
                  "frame": "grid", "frames": "grid", "ten-frame": "grid", "five-frames": "grid",
                  "counting-frame": "grid", "one-more": "pairs", "one-less": "pairs", "one-more-one-less": "pairs",
                  "more-less": "pairs", "more-or-less": "pairs", "change": "pairs", "before-after": "pairs",
                  "add-one": "pairs", "take-away": "pairs", "shapes": "grid", "shape": "grid",
                  "shape-sort": "grid", "examples": "grid", "non-examples": "grid", "shape-hunt": "grid",
                  "number-road": "board", "road": "board", "race": "board", "count": "grid", "counting": "grid",
                  "dots": "grid", "compare-groups": "pairs", "position": "mat", "positions": "mat"}


def norm_layout(name):
    n = str(name or "").strip().lower()
    if n in LAYOUTS:
        return n
    for cand in (n, n.replace(" ", "-"), n.replace("_", "-"), n.replace("_", "-").replace(" ", "-")):
        if cand in LAYOUTS:
            return cand
        if cand in LAYOUT_ALIASES:
            return LAYOUT_ALIASES[cand]
    return None


def layout_hint(raw):
    n = str(raw or "").strip().lower().replace("_", "-").replace(" ", "-")
    if any(w in n for w in ("plate", "share", "snack")):
        return "plates"
    if any(w in n for w in ("block", "tower", "build", "puzzle", "spatial", "jigsaw")):
        return "blocks"
    return ""


# ----------------------------------------------------------------------------- driver

def chunks(page_items, layout):
    if layout == "board" or (layout == "mat" and page_items and all(it.get("group") for it in page_items)):
        return [page_items]
    per = 4   # at most 4 things on a page, cut-out cards included
    if not page_items:
        return [[]]
    k = math.ceil(len(page_items) / per)
    size = math.ceil(len(page_items) / k)
    return [page_items[i:i + size] for i in range(0, len(page_items), size)]


def page_shape(page):
    """The shape a page is about ("Triangle Time" -> triangle), for "not a triangle" notes."""
    text = " ".join(str(page.get(k, "")) for k in ("title", "instruction_for_parent")).lower()
    for sh in ("triangle", "circle", "square", "rectangle", "oval", "diamond", "hexagon"):
        if re.search(rf"\b{sh}s?\b", text):
            return sh
    return None


def page_skills(page, meta, ctx, pi):
    """The page's skill_ids (a list of 1 or 2 ids) for the footer tally."""
    v = page.get("skill_ids", page.get("skill_id", page.get("skills")))
    if isinstance(v, str):
        v = [p for p in re.split(r"[\s,]+", v) if p]
    lesson_sk = meta.get("skills") if isinstance(meta.get("skills"), list) else []
    if not isinstance(v, list) or not v:
        ctx.notes.append(f"page {pi}: no skill_ids, footer uses the lesson's skills")
        v = lesson_sk[:2]
    v = [str(x).strip() for x in v if str(x).strip()]
    if lesson_sk:
        odd = [x for x in v if x not in lesson_sk]
        if odd:
            ctx.notes.append(f"page {pi}: skill_ids not in the lesson's skills: {', '.join(odd)}")
    plain = [x for x in v if x not in SKILL_WORDS]
    if plain:
        ctx.notes.append(f"page {pi}: no plain words in SKILL_WORDS (k1print.py) for {', '.join(plain)}")
    if len(v) > 2:
        ctx.notes.append(f"page {pi}: {len(v)} skill_ids, the footer tally shows the first 2")
    return v[:2]


def render_lesson(lesson_id, spec, out_path, ctx, title_fallback="", meta=None):
    meta = meta or {}
    pages = spec.get("pages") if isinstance(spec, dict) else spec
    if isinstance(spec, dict) and not pages and ("items" in spec or "layout" in spec):
        pages = [spec]
    if not isinstance(pages, list) or not pages:
        raise ValueError("no pages in printable block")
    plan = []
    for pi, page in enumerate(pages, 1):
        if not isinstance(page, dict):
            page = {"items": [page]}
        unk = [k for k in page if k not in PAGE_KEYS]
        if unk:
            ctx.warn_keys(unk, f"page {pi}")
        raw_layout = page.get("layout", "grid")
        layout = norm_layout(raw_layout)
        sk = page_skills(page, meta, ctx, pi)
        if not layout:
            ctx.notes.append(f"page {pi}: unknown layout '{raw_layout}', drawn as grid")
            layout = "grid"
        raw_items = page.get("items")
        if raw_items is None:
            raw_items = page.get("cards") or []
        if not isinstance(raw_items, list):
            raw_items = [raw_items]
        ctx.layout = layout
        fd = frame_layout(raw_layout)
        ctx.layout_hint = layout_hint(raw_layout)
        ctx.page_shape = page_shape(page)
        items = [normalize(it, ctx, f"page {pi}") for it in raw_items]
        if fd:
            for it in items:
                it.setdefault("_frame_default", fd)
        if layout == "cut-out":
            items = flatten_cards(items, ctx)
        for ch in chunks(items, layout):
            plan.append((page, layout, ch, sk))
    c = new_pdf(out_path, title=f"{lesson_id} {txt(title_fallback)}".strip())
    for k, (page, layout, ch, sk) in enumerate(plan, 1):
        ctx.layout = layout
        land = page.get("landscape") is True or str(page.get("orientation", "")).lower() == "landscape" \
            or (layout == "board" and str(page.get("orientation", "")).lower() != "portrait")
        c.setPageSize(rl_landscape(letter) if land else letter)
        title = txt(page.get("title") or title_fallback or lesson_id)
        note = page.get("instruction_for_parent") or page.get("parent_note") or page.get("instructions") \
            or page.get("instruction") or page.get("for_parent") or page.get("parent") or page.get("note")
        if isinstance(note, list):
            note = " ".join(str(v) for v in note)
        child = page.get("child_prompt") or page.get("child_line") or page.get("say") or page.get("subtitle") \
            or page.get("prompt")
        maxw = page_size(c)[0] - 2 * MARGIN
        if pdfmetrics.stringWidth(title, "K1-Bold", 26) > maxw:
            while title and pdfmetrics.stringWidth(title + "…", "K1-Bold", 26) > maxw:
                title = title[:-1]
            title += "…"
        top = my_header(c, title, lesson_id, note=txt(note) if note else None,
                        child=txt(child) if child else None)
        ctx.bottom = 0
        area.foot = page_footer(c, lesson_id, f"page {k} of {len(plan)}" if len(plan) > 1 else None, sk)
        cuts = page.get("cut_outs") or page.get("cutouts") or page.get("cut_pieces")
        if isinstance(cuts, list) and cuts:
            ctx.bottom = cut_strip(c, cuts, ctx)
        try:
            if not ctx.bottom:
                area.extra = 0
            LAYOUTS[layout](c, ch, top, ctx, page)
        except Exception as e:  # never crash: blank the area, show a clean box and keep going
            import traceback
            ctx.notes.append(f"page {k}: {layout} renderer error {e!r} "
                             f"(line {traceback.extract_tb(e.__traceback__)[-1].lineno})")
            x, y, w, h = area(c, top)
            c.setFillColor(white); c.rect(x, y, w, h, stroke=0, fill=1); c.setFillColor(INK)
            fallback_box(c, x, y, w, h, f"{layout} page", ctx, f"error {e}")
        area.extra = area.foot = 0
        c.showPage()
    c.save()
    return len(plan)


def find_lessons(src, wanted):
    files = sorted(glob.glob(os.path.join(src, "*", "lessons", "k1-*.json")))
    if not wanted:
        return files
    out = []
    for w in wanted:
        if w.endswith(".json") and os.path.exists(w):
            out.append(w); continue
        m = [f for f in files if os.path.basename(f).startswith(w + "-")]
        if not m:
            print(f"WARN {w}: no lesson file found under {src}")
        out += m
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("lessons", nargs="*", help="lesson ids (k1-u03-m2) or .json paths; default all")
    ap.add_argument("--src", default=UNITS, help="folder with <unit>/lessons/k1-*.json lesson files")
    ap.add_argument("--out", default=OUT, help="output folder for PDFs")
    ap.add_argument("--name", default=os.environ.get("K1_CHILD_NAME"),
                    help="child's name to fill {{child_name}} and {{name_letters}}")
    a = ap.parse_args(argv)
    files = find_lessons(a.src, a.lessons)
    if not files:
        print(f"No lesson files found in {a.src}")
        return 0
    ok = bad = 0
    ids = set()
    for f in files:
        meta, block = read_lesson(f)
        lid = str(meta.get("id") or os.path.basename(f)[:-5])
        ids.add(lid)
        if block is None:
            print(f"SKIP {lid}: no printableSpec yet")
            continue
        ctx = Ctx(lid, a.name)
        try:
            spec = subst(block, a.name)
            out = os.path.join(a.out, f"{lid}.pdf")
            n = render_lesson(lid, spec, out, ctx, meta.get("title", ""), meta)
            ctx.removed_pics |= removed_in(spec)
            ok += 1
            shown = os.path.relpath(out, K1_DIR) if out.startswith(K1_DIR) else out
            print(f"OK   {lid}: {n} page(s) -> {shown}")
        except Exception as e:
            bad += 1
            print(f"FAIL {lid}: {e}")
            continue
        if ctx.unknown_keys:
            print(f"WARN {lid}: unknown keys: " + ", ".join(
                f"{k} ({', '.join(sorted(v))})" for k, v in sorted(ctx.unknown_keys.items())))
        if ctx.removed_pics:
            print(f"WARN {lid}: uses removed picture names (drawn as labelled boxes, pick another word): "
                  f"{', '.join(sorted(ctx.removed_pics))}")
        if ctx.unknown_pics:
            print(f"WARN {lid}: pictures not in library (drawn as labelled boxes): {', '.join(sorted(ctx.unknown_pics))}")
        other = [fb for fb in ctx.fallbacks if not fb.startswith("picture ")]
        if other:
            print(f"WARN {lid}: fallback boxes: {'; '.join(sorted(set(other)))}")
        for nt in ctx.notes:
            print(f"WARN {lid}: {nt}")
    if not a.lessons and os.path.abspath(a.out) == os.path.abspath(OUT):
        # a full run: remove PDFs of lesson ids that no longer have a lesson file
        for pdf in sorted(glob.glob(os.path.join(a.out, "k1-*.pdf"))):
            if os.path.basename(pdf)[:-4] not in ids:
                os.remove(pdf)
                print(f"DEL  {os.path.basename(pdf)}: no lesson file with this id")
    print(f"Done: {ok} rendered, {bad} failed.")
    return 0 if bad == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
