#!/usr/bin/env python3
"""Card sheets: the cards, slips and sorts a lesson asks the grown-up to write by hand, ready to print and cut.

    python3 -I tools/worksheets/cards.py                  every card sheet
    python3 -I tools/worksheets/cards.py g3 g4-h03-l01    these levels or lessons

Each lesson with a sheet has one text file, tools/worksheets/cards/<lesson id>.txt, and lists
printables/lessons/<id>-cards-to-cut.pdf after its practice page. The file is a list of sets:

    # Prefix cards | fold         a set: its name, then any options
    @ Read them aloud together.   a line for the grown-up, on the strip that is cut off
    un | not                      a card; with `fold`, front | back, side by side with a fold between
    [frog] frog                   a card with a picture from content/k3/assets/pictures
    The _nimble_ cat              an underlined word
    6 *2                          two of the same card
    + Whose turn is it?           a card whose words are not in the lesson's page
    [blank] *4                    blank cards

Options: fold; strip (one long strip to a row, in big letters); cols=N; tall (room to draw);
tag=blue (a small mark in the corner); numbers (number cards, which a page may give as "0 to 9").

Cards are printed in a mixed order, so a sheet never shows how a sort or an order comes out. The words
are checked against the lesson's page (test_cards.py), so the two can't drift apart.
"""
import argparse, functools, glob, hashlib, os, random, re, sys
from xml.sax.saxutils import escape

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import render as R  # noqa: E402
from reportlab.lib import colors  # noqa: E402
from reportlab.lib.enums import TA_CENTER  # noqa: E402
from reportlab.lib.styles import ParagraphStyle  # noqa: E402
from reportlab.lib.utils import ImageReader, simpleSplit  # noqa: E402
from reportlab.pdfbase import pdfmetrics  # noqa: E402
from reportlab.pdfgen import canvas as rl_canvas  # noqa: E402
from reportlab.platypus import Paragraph  # noqa: E402

DATA = os.path.join(HERE, "cards")
NAMES = {"k3": "Kindergarten", **{f"g{n}": f"Grade {n}" for n in range(1, 9)}}
# Letter, with side margins that also fit A4's narrower page at full size.
X0, X1 = 36.0, R.PAGE_W - 36.0
W = X1 - X0
TOP, FOOT = R.PAGE_H - 34, 40.0
PAD = 9.0
LINE = colors.HexColor("#8a8a8a")
STRIP = colors.HexColor("#eeeeee")
OPTIONS = {"fold", "strip", "tall", "numbers"}
SIZES = [40, 34, 30, 26, 23, 20, 18, 16, 15, 14]
NOTE = 8.5
UNDER = re.compile(r"(?<!_)_([A-Za-z\d][^_]*)_(?!_)")
BLANK = "[blank]"
MARK = 10.0      # the room beside a mark in the corner


class Bad(ValueError):
    pass


def rel(lid):
    return f"printables/lessons/{lid}-cards-to-cut.pdf"


def parse(text, lid):
    """The sets of a lesson's card file."""
    sets = []
    for n, line in enumerate(text.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        if line.startswith("# "):
            name, _, opts = line[2:].partition("|")
            one = {"name": name.strip(), "note": "", "cards": [], "cols": None, "tag": ""}
            for o in opts.split():
                key, _, value = o.partition("=")
                if key == "cols":
                    one["cols"] = int(value)
                elif key == "tag":
                    one["tag"] = value.replace("~", " ")
                elif o in OPTIONS:
                    one[o] = True
                else:
                    raise Bad(f"{lid} line {n}: no option {o}")
            sets.append(one)
            continue
        if not sets:
            raise Bad(f"{lid} line {n}: a set begins with '# name'")
        one = sets[-1]
        if line.startswith("@ "):
            one["note"] = line[2:]
            continue
        own = line.startswith("+ ")
        line = line[2:] if own else line
        m = re.search(r" \*(\d+)$", line)
        times = int(m.group(1)) if m else 1
        line = line[:m.start()] if m else line
        front, bar, back = (z.strip() for z in line.partition(" | "))
        if bool(bar) != bool(one.get("fold")):
            raise Bad(f"{lid} line {n}: only a fold card has a front | back")
        picture = re.match(r"\[([a-z-]+)\]\s*", front)
        if picture and front != BLANK:
            front, picture = front[picture.end():], picture.group(1)
            if not os.path.exists(os.path.join(R.PICTURES, picture + ".png")):
                raise Bad(f"{lid} line {n}: no picture {picture}")
        else:
            picture = None
        one["cards"] += [dict(words=front, front="" if front == BLANK else shown(front), back=shown(back), behind=back, picture=picture, own=own)] * times
    for one in sets:
        if not one["cards"]:
            raise Bad(f"{lid}: {one['name']} has no cards")
    return sets


def mixed(cards, seed):
    """The cards in an order that says nothing, and is the same at every draw."""
    rng = random.Random(hashlib.sha256(seed.encode()).hexdigest())
    out = list(cards)
    for _ in range(20):
        rng.shuffle(out)
        if out != cards:
            break
    return out


def shown(text):
    """The words as they are printed: a sum stays on one line, and a 6 or 9 that could be read upside down gets a line under it."""
    text = re.sub(r"(?<=[●■]) (?=[●■])", "\u00a0", text)       # a row of dots stays one row
    if re.fullmatch(r"[01689]*[69][01689]*", text):
        return f"_{text}_"
    if re.search(r"\d", text) and not re.search(r"[A-Za-z]{2}", text):
        return " // ".join(re.sub(r"(?<=[\d)?]) - (?=[\d(?])", " \u2212 ", z).replace(" ", "\u00a0") for z in text.split(" // "))
    text = re.sub(r"(?<=\d) (?=\d+/\d)", "\u00a0", text)      # 3 1/2 stays together, and so does 2 ft
    return re.sub(r"(?<=\d) (?=(?:ft|yd|mi|mm|cm|m|km|lb|oz|g|kg|mL|L)\b)", "\u00a0", text)


def markup(text):
    text = re.sub(r"(^|[\s(\"])'", "\\1\u2018", text)
    text = re.sub(r'(^|[\s(])"', "\\1\u201c", text).replace('"', "\u201d").replace("'", "\u2019")
    text = UNDER.sub(r"<u>\1</u>", escape(text)).replace(" // ", "<br/>")
    return re.sub(r"([●■\u00a0]*[●■])", r'<font name="Sans">\1</font>', text)      # Andika has no dots


def para(text, size, bold=False):
    return Paragraph(markup(text), ParagraphStyle("card", fontName="Reader-Bold" if bold else "Reader", fontSize=size,
                                                 leading=size * 1.28, alignment=TA_CENTER, textColor=R.INK))


@functools.cache
def fits(text, size, w, bold=False):
    """The text's height at this size, or None when a word is wider than the card."""
    if not text:
        return 0
    font = "Reader-Bold" if bold else "Reader"
    if max(pdfmetrics.stringWidth(z, font, size) for z in re.sub("[●■]", "M", UNDER.sub(r"\1", text)).split(" ")) > w:
        return None
    return para(text, size, bold).wrap(w, 9999)[1]


def largest(texts, w, h, sizes):
    """The largest size at which every text fits, so that no card stands out."""
    for size in sizes:
        got = [fits(t, size, w) for t in texts]
        if None not in got and max(got) <= h:
            return size, max(got)
    return None


def plan(one, k=1.0):
    """How a set is laid out: columns, the card's height (times k, except for short words that are large already) and its letters' sizes."""
    fronts, backs = [c["front"] for c in one["cards"]], [c["back"] for c in one["cards"]]
    longest = max(map(len, fronts))
    if longest <= 24:
        k = min(k, 1.0)
    pics = any(c["picture"] for c in one["cards"])
    if one.get("fold"):
        most = max(map(len, backs))
        cols = one["cols"] or (3 if longest <= 7 and most <= 4 else 2 if max(longest, most) <= 60 else 1)
        half = W / cols / 2 - 2 * PAD
        for h in [z * k for z in (78, 92, 110, 130, 160, 200, 260)]:
            a, b = largest(fronts, half, h - 2 * PAD, SIZES[2:]), largest(backs, half, h - 2 * PAD, SIZES[4:] + [13, 12])
            if a and b and (a[0] >= 18 or longest > 40 or h >= 130):
                return cols, h, a[0], b[0]
        raise Bad(f"{one['name']}: a fold card is too long")
    if one.get("strip"):
        got = largest(fronts, W - 2 * PAD, 34, [28, 26, 24, 22, 20, 18]) or largest(fronts, W - 2 * PAD, 60, [22, 20, 18, 16])
        if not got:
            raise Bad(f"{one['name']}: a strip is too long")
        return 1, max(46, got[1] + 16), got[0], None
    cols = one["cols"] or (4 if longest <= 5 and len(fronts) > 6 and not pics else 3 if longest <= 24 else 2 if longest <= 230 else 1)
    extra = 62 if pics or one.get("tall") else 0
    aside = MARK if one["tag"] and not one["tag"][0].isalpha() else 0
    for c in range(cols, 0, -1):
        w = W / c - 2 * PAD - aside
        for h in [z * k for z in (78, 92, 110, 130, 155, 185, 225, 300)]:
            got = largest(fronts, w, h - 2 * PAD - (6 if one["tag"] else 0), SIZES)
            if got and (got[0] >= 20 or longest > 24 and got[0] >= 16):
                return c, h + extra, got[0], None
    raise Bad(f"{one['name']}: a card is too long")


def draw_text(c, text, size, x, top, w, h):
    if not text:
        return
    p = para(text, size)
    _, ph = p.wrap(w - 2 * PAD, h)
    p.drawOn(c, x + PAD, top - (h + ph) / 2)


def draw_card(c, one, card, x, top, w, h, size, back):
    c.setStrokeColor(LINE)
    c.setLineWidth(0.8)
    c.setDash()
    c.rect(x, top - h, w, h, stroke=1, fill=0)
    if one["tag"]:
        c.setFont("Sans", 8 if one["tag"][0].isalpha() else 14)
        c.setFillColor(R.SOFT)
        c.drawString(x + 6, top - (12 if one["tag"][0].isalpha() else 17), one["tag"])
    if one.get("fold"):
        c.setDash(2, 3)
        c.line(x + w / 2, top, x + w / 2, top - h)
        c.setDash()
        draw_text(c, card["front"], size, x, top, w / 2, h)
        draw_text(c, card["back"], back, x + w / 2, top, w / 2, h)
        return
    room = h
    if card["picture"]:
        img = ImageReader(os.path.join(R.PICTURES, card["picture"] + ".png"))
        iw, ih = img.getSize()
        k = min((w - 2 * PAD) / iw, (62 if card["front"] else h - 2 * PAD) / ih)
        y = top - PAD - ih * k if card["front"] else top - (h + ih * k) / 2
        c.drawImage(img, x + (w - iw * k) / 2, y, iw * k, ih * k, mask="auto")
    if card["picture"] or one.get("tall"):
        draw_text(c, card["front"], size, x, top - 62, w, room - 62)
    else:
        aside = MARK if one["tag"] and not one["tag"][0].isalpha() else 0      # clear of the mark in the corner
        draw_text(c, card["front"], size, x + aside, top, w - aside, room)


def strip_lines(one, more):
    note = one["note"] or ("Fold each card on the dotted line, so its back is behind it." if one.get("fold") else "")
    head = f"{one['name']}{' (more)' if more else ''}: {len(one['cards'])} {'card' if len(one['cards']) == 1 else 'cards'}."
    return simpleSplit(head + ("" if more or not note else " " + note), "Sans", NOTE, W - 16)


def draw_strip(c, lines, y):
    h = 11 * len(lines) + 7
    c.setFillColor(STRIP)
    c.rect(X0, y - h, W, h, stroke=0, fill=1)
    c.setFillColor(R.SOFT)
    c.setFont("Sans", NOTE)
    for k, line in enumerate(lines):
        c.drawString(X0 + 8, y - 11.5 - 11 * k, line)
    return h


def best_scale(lesson, sets):
    """The scale that takes the fewest pages, and of those the largest."""
    best = None
    for k in (1.5, 1.35, 1.2, 1.1, 1.0, 0.94, 0.88, 0.82):
        try:
            n = draw_pages(rl_canvas.Canvas(os.devnull, pagesize=R.letter), lesson, sets, k, dry=True)
        except Bad:
            if k == 1.0:
                raise
            continue
        if best is None or n < best[0]:
            best = n, k
    return best[1]


def draw_pages(c, lesson, sets, scale, dry=False):
    """Draws the sheet and gives its number of pages. A dry run only counts them."""
    pages, y = 0, None
    title = f"{NAMES[lesson['level']]} · {lesson['title']}"

    def new_page():
        nonlocal pages, y
        if pages:
            c.showPage()
        pages += 1
        c.setFillColor(R.INK)
        head = f"Cards to cut · {title}" + (f" · page {pages}" if pages > 1 else "")
        c.setFont("Sans-Bold", min(10, 10 * W / pdfmetrics.stringWidth(head, "Sans-Bold", 10)))
        c.drawString(X0, TOP - 8, head)
        y = TOP - 14
        if pages == 1:
            c.setFont("Sans", NOTE)
            c.setFillColor(R.SOFT)
            c.drawString(X0, y - 9, "For the grown-up: print on one side. Cut off this part and the gray strips first. The cards are mixed on purpose.")
            y -= 14
        y -= 4
        c.setFont("Sans", 7)
        c.setFillColor(R.SOFT)
        c.drawString(X0, 26, lesson["id"])

    new_page()
    for one in sets:
        cols, h, size, back = plan(one, scale)
        cards, w = mixed(one["cards"], lesson["id"] + one["name"]), W / cols
        rows = [cards[i:i + cols] for i in range(0, len(cards), cols)]
        if h > TOP - FOOT - 70:
            raise Bad(f"{one['name']}: a card is taller than the page")
        need = 11 * len(strip_lines(one, False)) + 7 + h * min(2, len(rows))
        if y - need < FOOT:
            new_page()
        y -= draw_strip(c, strip_lines(one, False), y)
        for row in rows:
            if y - h < FOOT:
                new_page()
                y -= draw_strip(c, strip_lines(one, True), y)
            for k, card in enumerate([] if dry else row):
                draw_card(c, one, card, X0 + k * w, y, w, h, size, back)
            y -= h
        y -= 10
    return pages


def missing_glyphs(sets):
    known = pdfmetrics.getFont("Reader").face.charToGlyph
    return sorted({ch for one in sets for card in one["cards"] for ch in card["front"] + card["back"] if ord(ch) not in known and ch not in "●■"})


def load(content=R.CONTENT, data=DATA):
    """Every card file with its lesson."""
    lessons, out = {}, {}
    for f in glob.glob(os.path.join(content, "*", "units", "*", "lessons", "*.md")):
        lessons["-".join(os.path.basename(f).split("-")[:3])] = f[:-3]
    for f in sorted(glob.glob(os.path.join(data, "*.txt"))):
        lid = os.path.basename(f)[:-4]
        if lid not in lessons:
            raise Bad(f"{lid}: no such lesson")
        with open(lessons[lid] + ".md", encoding="utf-8") as fh:
            md = fh.read()
        with open(lessons[lid] + ".json", encoding="utf-8") as fh:
            facts = R.json.load(fh)
        with open(f, encoding="utf-8") as fh:
            out[lid] = {"id": lid, "level": lid[:2], "title": facts["title"], "pdfs": facts.get("printablePdfs") or [],
                        "md": md, "sets": parse(fh.read(), lid)}
    return out


def render(lesson, path):
    """Draws a lesson's sheet; says whether the file changed and how many pages it has."""
    odd = missing_glyphs(lesson["sets"])
    if odd:
        raise Bad(f"{lesson['id']}: the letters have no {' '.join(odd)}")
    pages, scale = 0, best_scale(lesson, lesson["sets"])

    def build(tmp):
        nonlocal pages
        c = rl_canvas.Canvas(tmp, pagesize=R.letter, invariant=1, pageCompression=1)
        c.setTitle(f"Cards to cut: {lesson['title']}")
        c.setAuthor("Playhouse")
        c.setCreator("tools/worksheets/cards.py")
        pages = draw_pages(c, lesson, lesson["sets"], scale)
        c.showPage()
        c.save()
    changed = R.write_if_changed(path, R.build_to_bytes(build))
    return changed, pages


def main(argv=None):
    ap = argparse.ArgumentParser(description="Draw the lessons' card sheets.")
    ap.add_argument("ids", nargs="*", help="levels or lesson ids (default: all)")
    ap.add_argument("--out", default=R.CONTENT)
    a = ap.parse_args(argv)
    lessons = load()
    unknown = [z for z in a.ids if z not in lessons and z not in NAMES]
    if unknown:
        print("no card file: " + ", ".join(unknown), file=sys.stderr)
        return 1
    failed = 0
    for lid, lesson in lessons.items():
        if a.ids and lid not in a.ids and lesson["level"] not in a.ids:
            continue
        try:
            changed, pages = render(lesson, os.path.join(a.out, lesson["level"], rel(lid)))
            if changed:
                print(f"{lid}: {sum(len(z['cards']) for z in lesson['sets'])} cards, {pages} pages")
        except Bad as e:
            print(e, file=sys.stderr)
            failed = 1
    return failed


if __name__ == "__main__":
    sys.exit(main())
