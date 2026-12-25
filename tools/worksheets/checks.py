#!/usr/bin/env python3
"""The pages a child works on alone in a check, drawn from the check's own words.

  python3 -I tools/worksheets/checks.py [levels or page ids]

A unit's `check.md` and a level's `readiness-check.md` hold every word, and stay the only place they are written.
`checks/<level>.json` says which parts become a page and how much room each answer gets. The PDFs go to
`content/<level>/printables/checks/<page id>.pdf`, and the check links to them. Answers never reach a page.

A page: {"id", "from" (the .md under content/<level>/), "strand" (m, r, w ...), "label" (for the footer),
"note" (small print for the grown-up on page 1), "sheets": [...]}. Each sheet starts on a new page:

  {"title", "texts": ["heading", ...], "figures": {"start of a paragraph": {"title", "visual"}}, "drop": ["start", ...],
   "numbered": true}
      texts to read. Notes to the grown-up are left out. A figure is drawn in place of the paragraph that starts
      that way; a paragraph in "drop" is left out.
      "numbered" prints a number beside each paragraph, or each line of a poem.
      A paragraph that starts "**Timeline", or a heading "Timeline", is drawn as one, from the list under it.
  {"title", "problems": "heading", "half": 1 or 2, "room": {"157": "w1.5 l2", "159A": "s2"}, "visual": {"157": {...}}}
      numbered problems with lettered parts; "half" is before or after the long break.
  {"title", "questions": "heading", "room": {"2A": "l3"}}
      numbered questions with Part A, Part B and choices.
  {"title", "own": true, "room": {"A": "l3"}, "visual": {...}}
      the unit check's "On your own" problem. Its stem is "0".
  {"title", "task": "heading", or "item": "M3", "plan": 2.5, "pages": 2}
      a writing task, or what an item says to the child, with a box to plan in, then pages of lines.

Room: `w` is work space and `s` an open box, both in inches; `l` is a number of writing lines. What is left of a
page is shared out among its boxes.
"""
import argparse
import glob
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # no __pycache__ next to the tools
import render as R  # noqa: E402
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas as rl_canvas

INCH = R.INCH
GUT = 34
# a note to the grown-up, or one that answers a question ("Is this a primary or a secondary source?")
FOR_PARENT = re.compile(r"\b(your child|items? \d|draw|copy|sketch|day \d|number the lines|words long|headings|(primary|secondary) source)", re.I)
BREAK = re.compile(r"^\*Take a long break here")


# ------------------------------------------------------------------------------------------ words
def read(path):
    with open(path, encoding="utf8") as f:
        return f.read()


def section(md, heading):
    """The words under a heading, up to the next heading of its own level or higher."""
    m = re.search(rf"^(#+) {re.escape(heading)}[^\n]*\n", md, re.M)
    if not m:
        raise ValueError(f"no heading {heading!r}")
    rest = md[m.end():]
    end = re.search(rf"^#{{1,{len(m.group(1))}}} ", rest, re.M)
    return rest[: end.start() if end else None].strip()


def paragraphs(text):
    return [z.strip() for z in re.split(r"\n\s*\n", text) if z.strip()]


def for_child(par):
    """A paragraph without its notes to the grown-up; '' when nothing is left."""
    note = re.match(r"\*([^*]+)\*\s+(?=\S)", par)               # a note, then the text itself
    if note and FOR_PARENT.search(note.group(1)):
        return par[note.end():]
    if not re.fullmatch(r"\*[^*].*[^*]\*", par, re.S):
        return par
    kept = [z for z in re.split(r"(?<=[.!?)]) (?=[A-Z])", par[1:-1]) if not FOR_PARENT.search(z)]
    return f"*{' '.join(kept)}*" if kept else ""


def letters(text):
    """'stem A. one B. two' -> [('', stem), ('A', 'one'), ('B', 'two')]."""
    out, at, name = [], 0, ""
    for letter_ in "ABCDEFGH":
        m = re.compile(rf"(?:^|(?<=[.?!:'\u2019\"] )){letter_}\. ").search(text, at)
        if not m:
            break
        out.append((name, text[at:m.start()].strip()))
        at, name = m.end(), letter_
    out.append((name, text[at:].strip()))
    return [z for z in out if z[1]]


# ------------------------------------------------------------------------------------------ pieces
def room(code):
    out = {}
    for z in (code or "").split():
        out[{"w": "work", "s": "space", "l": "lines"}[z[0]]] = float(z[1:])
    return out


class Piece:
    """One thing on a page. `grows` pieces share the space that is left."""
    def __init__(self, item, number=None, keep=False, indent=False, tight=False):
        self.item, self.number, self.keep, self.indent, self.tight = item, number, keep, indent, tight
        self.grows = any(item.get(k) for k in ("work", "space"))

    def blocks(self, w, g, code, extra=0):
        it = dict(self.item)
        if it["type"] == "passage":
            return R.passage_blocks(it, it["md"], w, g, code)
        if it["type"] == "timeline":
            return [timeline(it["rows"], w, g)]
        if it["type"] == "options":
            return [options(it["choices"], w, g, self)]
        if self.grows and extra:
            k = "space" if it.get("space") else "work"
            it[k] = it[k] + extra / INCH
        gut = GUT if self.indent or self.number else 0
        h, d = R.item_parts(it, w - gut, g, code)
        color = R.COLOR[code]

        def draw(c, x, top, w_):
            if self.number:
                pill(c, x, top, self.number, color)
            d(c, x + gut, top, w_ - gut)
        return [R.Block(h, draw, number=self.number, keep_next=self.keep, sep=not self.tight)]


def pill(c, x, top, k, color):
    wide = 22 if len(k) < 3 else 29
    c.setFillColor(color)
    c.roundRect(x, top - 21, wide, 22, 11, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont("Sans-Bold", 12 if len(k) == 1 else 11)
    c.drawCentredString(x + wide / 2, top - 14.5, k)


def options(choices, w, g, piece):
    size = R.SIZES[g]["text"]
    inner = w - GUT - 30
    h = sum(R.text_height(z, size, inner) + 8 for z in choices)

    def draw(c, x, top, w_):
        y = top
        for z in choices:
            c.setStrokeColor(R.INK)
            c.setLineWidth(1)
            c.circle(x + GUT + 12, y - size * 0.62, size * 0.42, stroke=1, fill=0)
            y = R.draw_text(c, z, x + GUT + 30, y, size, inner) - 8
    return R.Block(h, draw, keep_next=piece.keep, sep=not piece.tight)


def timeline(rows, w, g):
    """A line down the page with a dot for each event: when, in bold, and what happened."""
    size = R.SIZES[g]["passage"]
    texts = [R.wrap(z, size, w - 34, "Serif") for z in rows]
    tall = [len(z) * size * 1.35 + 11 for z in texts]

    def draw(c, x, top, w_):
        c.setStrokeColor(R.SOFT)
        c.setLineWidth(2)
        c.line(x + 12, top - size * 0.7, x + 12, top - sum(tall[:-1]) - size * 0.7)
        y = top
        for lines, h in zip(texts, tall):
            c.setFillColor(R.INK)
            c.circle(x + 12, y - size * 0.7, 4.5, stroke=0, fill=1)
            for k, ln in enumerate(lines):
                R.draw_line(c, ln, x + 34, y - size * (1.05 + 1.35 * k), size, R.INK, "Serif")
            y -= h
    return R.Block(sum(tall), draw)


def asked(text, code, visual=None, **kw):
    r = room(code)
    it = {"type": "problem", "text": text, "answer": "none"}
    if visual:
        it["visual"] = visual
    if r.get("work"):
        it["work"] = r["work"]
    if r.get("space") and r.get("lines"):        # a box to draw in with lines under it
        it["work"] = r["space"]
    elif r.get("space"):
        it.update(answer="space", space=r["space"])
    if r.get("lines"):
        it.update(answer="lines", lines=int(r["lines"]))
    return Piece(it, **kw)


def texts_of(md, sheet):
    out = []
    for heading in sheet["texts"]:
        md_, first = "", True
        name = re.sub(r"^The ((check|second|magazine) [\w ]+?|\w+): ", "", heading)

        def flush():
            nonlocal md_, first
            if md_.strip():
                out.append(Piece({"type": "passage", "section": "Text", "md": "## Text\n\n" + md_,
                                  "title": name if first and name.lower() != sheet.get("title", "").lower() else None,
                                  **({"numbered": True} if sheet.get("numbered") else {})}))
                first = False
            md_ = ""
        line = False
        for par in paragraphs(section(md, heading)):
            if re.match(r"\*\*Timeline|#+ Timeline$|Draw a long line", par):
                line = True
                md_ += "#### " + (heading if par[0] == "D" else "Timeline") + "\n\n"
                first = first and par[0] != "D"
                continue
            if line and par.startswith("- "):
                flush()
                out.append(Piece({"type": "timeline", "rows": [re.sub(r"^- (?:\*\*)?([^:]+?:)(?:\*\*)?", r"**\1**", z) for z in par.split("\n")]}))
                line = False
                continue
            if any(par.startswith(z) for z in sheet.get("drop", [])):
                continue
            fig = next((f for k, f in sheet.get("figures", {}).items() if par.startswith(k)), None)
            if fig:
                flush()
                out.append(Piece({"type": "info", "title": fig.get("title"), "text": fig.get("text"), "visual": fig["visual"]}))
                continue
            par = for_child(par)
            lines = par.split("\n")
            if len(lines) > 1 and all(re.match(r"[A-Z]{2,}[^a-z]*,", z) for z in lines):      # a play's characters
                par = "\n".join("- " + z for z in lines)
            if par:
                md_ += par + "\n\n"
        flush()
    return out


def numbered(md, heading):
    """[(number, [paragraph, ...])], where the long break falls, and what is said to the child before number one."""
    out, cut, before = [], None, []
    for par in paragraphs(section(md, heading)):
        m = re.match(r"\*\*(\d+)\.\*\* (.*)", par, re.S)
        if m:
            out.append((m.group(1), [m.group(2)]))
        elif BREAK.match(par):
            cut = len(out)
        elif out:
            out[-1][1].append(par)
        elif for_child(par):
            before.append(Piece({"type": "info", "text": for_child(par)}))
    return out, cut, before


def problems_of(md, sheet):
    every, cut, out = numbered(md, sheet["problems"])
    if sheet.get("half"):
        every = every[:cut] if sheet["half"] == 1 else every[cut:]
    for n, pars in every:
        out += parts_of(letters(" ".join(pars)), sheet, n)
    return out


def parts_of(parts, sheet, n=None):
    rooms, vis, out = sheet.get("room", {}), sheet.get("visual", {}), []
    for k, (name, text) in enumerate(parts):
        key = (n or "") + name if n or name else "0"
        if name and key not in rooms:
            R.warn(f"{sheet.get('title')}: no room given for {key}")
        out.append(asked(f"{name}. {text}" if name else text, rooms.get(key), vis.get(key), number=n if k == 0 else None,
                         indent=bool(n), keep=not name and len(parts) > 1 and not rooms.get(key), tight=k + 1 < len(parts) and bool(n)))
    if not any(p.item.get("work") or p.item.get("space") or p.item.get("lines") for p in out):
        R.warn(f"{sheet.get('title')}: nowhere to answer {n}")
    return out


def questions_of(md, sheet):
    every, _, out = numbered(md, sheet["questions"])
    for n, pars in every:
        part, first = "", True
        for k, par in enumerate(pars):
            m = re.match(r"Part ([A-D]): ", par)
            part = m.group(1) if m else part
            more = k + 1 < len(pars)
            if par.startswith("- "):
                out.append(Piece({"type": "options", "choices": [re.sub(r"^- ", "", z) for z in par.split("\n")]}, tight=more))
                continue
            listed = more and pars[k + 1].startswith("- ")
            code = sheet.get("room", {}).get(n + part)
            if not listed and not code:
                R.warn(f"{sheet.get('title')}: no room given for {n}{part}")
            out.append(asked(par, code, number=n if first else None, indent=True, keep=listed, tight=more))
            first = False
    return out


def own_of(md, sheet):
    m = re.search(r"\*\*On your own: [^\n]*?in writing\. \"(.*?)\" \*\*Answer:", md)
    if not m:
        raise ValueError("no 'On your own' item")
    return parts_of(letters(m.group(1)), sheet)


def task_of(md, sheet):
    out = []
    if sheet.get("item"):
        words = re.search(rf"^{sheet['item']}\. [^\n]*?\"(.*?)\" \*\*Answer:", md, re.M).group(1)
    else:
        words = section(md, sheet["task"])
    for par in paragraphs(words):
        par = for_child(par)
        if par.startswith("- "):
            par = "\n".join("\u2022 " + z[2:] for z in par.split("\n"))
        if par:
            out.append(Piece({"type": "info", "text": par}))
    out.append(Piece({"type": "problem", "answer": "space", "space": sheet.get("plan", 2.5), "text": "**My plan**"}))
    return out


# ------------------------------------------------------------------------------------------ pages
def footer(c, page, x0, x1, k, of, note):
    c.setFillColor(R.SOFT)
    c.setFont("Sans", 9)
    c.drawString(x0, R.FOOT_Y, f"{R.grade_name(page['grade'])} \u00b7 {page['label']}")
    c.drawRightString(x1, R.FOOT_Y, f"page {k} of {of}")
    top = R.FOOT_Y + 12
    c.setFont("Sans", R.NOTE_PT)
    for ln in reversed(note):
        c.drawString(x0, top + 3, ln)
        top += R.NOTE_PT * 1.3
    c.setStrokeColor(colors.HexColor("#bbbbbb"))
    c.setLineWidth(0.6)
    c.line(x0, top + 2, x1, top + 2)


def gap_before(prev, b):
    """Space above a block: more between questions than between the parts of one, and none inside a text."""
    if prev is None or prev.text and b.text:
        return 0
    return R.GAP if prev.sep or b.number is not None else 9


def paginate(blocks, avails):
    """Pages of block indexes. A block that keeps with the next one moves with it."""
    pages, cur, used = [], [], 0.0
    for i, b in enumerate(blocks):
        need, j = b.h, i
        while blocks[j].keep_next and j + 1 < len(blocks):
            need += gap_before(blocks[j], blocks[j + 1]) + blocks[j + 1].h
            j += 1
        gap = gap_before(blocks[i - 1] if cur else None, b)
        if cur and used + gap + need > avails[min(len(pages), 1)]:
            pages.append(cur)
            cur, used, gap = [], 0.0, 0
        cur.append(i)
        used += gap + b.h
    return pages + [cur]


def lay_out(pieces, w, g, code, avails):
    """[(blocks of a page)]. Texts are set a little smaller, never under 12 points (11.5 to save a few lines), when that saves a nearly empty page."""
    pages = fill(pieces, w, g, code, avails)
    if len(pages) > 1 and all(p.item["type"] in ("passage", "timeline", "info") for p in pieces) and sum(b.h for b in pages[-1]) < avails[1] * 0.35:
        size = R.SIZES[g]["passage"]
        least = 11.5 if sum(b.h for b in pages[-1]) < avails[1] * 0.16 else 12
        for smaller in (size - 0.5, size - 1):
            if smaller < least:
                break
            R.SIZES[g]["passage"] = smaller
            tried = fill(pieces, w, g, code, avails)
            R.SIZES[g]["passage"] = size
            if len(tried) < len(pages):
                return tried
    return pages


def fill(pieces, w, g, code, avails):
    """The blocks of each page, with the space left on it shared among its work spaces."""
    flat = []
    for p in pieces:
        for b in p.blocks(w, g, code):
            b.text = p.item["type"] == "passage"
            flat.append((p, b))
    out = []
    for n, idx in enumerate(paginate([b for _, b in flat], avails)):
        here = [flat[i] for i in idx]
        used, prev = 0, None
        for _, b in here:
            used += b.h + gap_before(prev, b)
            prev = b
        growing = [p for p, _ in here if p.grows]
        extra = min(2 * INCH, max(0, avails[min(n, 1)] - used - 8) / len(growing)) if growing else 0
        blocks = [p.blocks(w, g, code, extra)[0] if p.grows else b for p, b in here]
        for (p, _), b in zip(here, blocks):
            b.text = p.item["type"] == "passage"
        out.append(blocks)
    return out


def build(page, md, path):
    g, code = page["grade"], page["strand"]
    x0, x1 = R.MARGIN_X, R.PAGE_W - R.MARGIN_X
    w, body_top = x1 - x0, R.TOP - 62
    from reportlab.lib.utils import simpleSplit
    note = simpleSplit("For the grown-up: " + page["note"], "Sans", R.NOTE_PT, w) if page.get("note") else []
    kinds = {"texts": texts_of, "problems": problems_of, "questions": questions_of, "own": own_of, "task": task_of, "item": task_of}
    drawn = []                                   # (sheet, page of the sheet, blocks)
    for sheet in page["sheets"]:
        pieces = next(f for k, f in kinds.items() if k in sheet)(md, sheet)
        foot = R.FOOT_TOP + (len(note) * R.NOTE_PT * 1.3 if not drawn else 0)
        for k, blocks in enumerate(lay_out(pieces, w, g, code, (body_top - foot, body_top - R.FOOT_TOP))):
            drawn.append((sheet, k, blocks))
        for k in range(sheet.get("pages", 0)):
            drawn.append((dict(sheet, title=sheet.get("lines_title", "My writing")), k, None))

    def make(tmp):
        c = rl_canvas.Canvas(tmp, pagesize=letter, invariant=1, pageCompression=1)
        c.setTitle(f"{R.grade_name(g)} {page['label']}")
        c.setAuthor("Home learning program")
        c.setCreator("tools/worksheets/checks.py")
        for n, (sheet, k, blocks) in enumerate(drawn):
            R.header(c, {"title": page["label"]}, sheet, R.COLOR[code], x0, x1, k)
            footer(c, page, x0, x1, n + 1, len(drawn), note if n == 0 else [])
            y = body_top
            if blocks is None:
                R.writing_lines(c, x0, y + 8, w, int((y + 8 - R.FOOT_TOP) // (R.lines_height(2, g) - R.lines_height(1, g))), g)
            prev = None
            for b in blocks or []:
                gap = gap_before(prev, b)
                if prev is not None and b.number is not None:
                    c.setStrokeColor(colors.HexColor("#e3e3e3"))
                    c.setLineWidth(0.6)
                    c.line(x0, y - gap / 2, x1, y - gap / 2)
                y -= gap
                c.saveState()
                b.draw(c, x0, y, w)
                c.restoreState()
                y -= b.h
                prev = b
            c.showPage()
        c.save()
    return R.write_if_changed(path, R.build_to_bytes(make)), len(drawn)


def load_pages(content=R.CONTENT):
    out = {}
    for f in sorted(glob.glob(os.path.join(HERE, "checks", "*.json"))):
        level = os.path.basename(f)[:-5]
        for page in json.loads(read(f)):
            src = glob.glob(os.path.join(content, level, page["from"]))
            if len(src) != 1:
                raise ValueError(f"{page['id']}: {page['from']} is not one file")
            out[page["id"]] = dict(page, level=level, grade=int(level[1:]), src=src[0])
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Draw the pages a child works on alone in a check.")
    ap.add_argument("ids", nargs="*", help="levels or page ids (default: all)")
    ap.add_argument("--content", default=R.CONTENT)
    ap.add_argument("--out", default=None)
    a = ap.parse_args(argv)
    pages = load_pages(a.content)
    unknown = [z for z in a.ids if z not in pages and z not in {p["level"] for p in pages.values()}]
    if unknown:
        print("no such page: " + ", ".join(unknown), file=sys.stderr)
        return 1
    for pid, page in pages.items():
        if a.ids and pid not in a.ids and page["level"] not in a.ids:
            continue
        path = os.path.join(a.out or a.content, page["level"], "printables", "checks", pid + ".pdf")
        os.makedirs(os.path.dirname(path), exist_ok=True)
        changed, n = build(page, read(page["src"]), path)
        if changed:
            print(f"{pid}: {n} pages")
    return 1 if R.WARNINGS else 0


if __name__ == "__main__":
    sys.exit(main())
