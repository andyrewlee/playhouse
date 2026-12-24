"""K1 check record sheets.

Writes ../../checks/k1-record-sheets.pdf:
  - Unit 1: an exposure log page (weeks 1 to 4, nothing scored) and a tries page
    (from week 5).
  - Units 2 to 8: one tries page each.
  - End-of-level review: literacy, math, and feelings and self-regulation
    (observed) with the K2 carry list.

Every scored row has 5 try boxes. In each box the parent writes the date and
circles the format (A app, H hands-on, E everyday) and the result (✓ on their own,
~ a little help, ○ not yet). The secure rule is printed on every page. Exposure
rows get "joined in" boxes instead, and feelings and movement-game lines get
often / sometimes / not yet, because they are observed, never scored.

Rows are read from the check files themselves, so the sheets never drift from
the Markdown:
  - checks/uXX-check.md: the tables under "## Exposure log", "## Record" and
    "## Observed (not scored)".
  - checks/k1-end-of-level.md: the summary tables (L*, M*, F*, S* rows).
Units, their weeks and lessons come from units/uXX/unit.json (with the movement
game and feeling focus under "extra"). Every lesson id there must appear in
exactly one unit check, and the script stops with a message if one is missing
or doubled.

Run:  python3 checks_sheets.py
"""
import glob, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from k1print import (new_pdf, page_header, footer, page_size, MARGIN, INK, SOFT, LIGHT,
                     HexColor)
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics

K1 = os.path.abspath(os.path.join(HERE, "..", ".."))
CHECKS = os.path.join(K1, "checks")
OUT = os.path.join(CHECKS, "k1-record-sheets.pdf")

CONTENT_W = 540          # US Letter content width (7.5 in) in points
HEAD_H = 20
BAND = HexColor("#f6f6f6")
WHITE = HexColor("#ffffff")

ROW_RE = re.compile(r"^\| (.+?) \(`(k1-u\d\d-[lmc]\d+)`\): (.+?) \|")
END_RE = re.compile(r"^\| ([LMFS]\d+[a-z]?) \| (.+?) \| (.+?) \|")

SECURE = ("Secure = 4 of the last 5 tries on their own, on 3+ days spanning 7+ days, in 2+ "
          "formats, with one success 7+ days after the try before. A secure skill missed on "
          "2 separate days goes back to developing.")
MARKS = ("In each try box: write the date, circle the format (A app, H hands-on, E everyday) "
         "and the result (✓ on their own, ~ a little help, ○ not yet).")


# ---------------------------------------------------------------- reading

def load_units():
    """Each unit.json, in unit order, in the shape the pages use: id "u01", the first and last week, the
    movement game and feeling focus, and the lesson ids."""
    units = []
    for path in glob.glob(os.path.join(K1, "units", "*", "unit.json")):
        with open(path) as f:
            u = json.load(f)
        extra = u.get("extra", {})
        units.append({"id": u["id"].replace("k1-", "", 1), "number": u["number"], "title": u["title"],
                      "weeks": [u["weeks"][0], u["weeks"][-1]], "ef_game": extra["movementGame"],
                      "feeling_focus": extra["feelingFocus"], "lessons": [{"id": i} for i in u["lessons"]]})
    return sorted(units, key=lambda u: u["number"])


def table_rows(lines):
    """Data rows of Markdown tables (no header or separator), as lists of cells."""
    out = []
    for i, line in enumerate(lines):
        if not line.startswith("|"):
            continue
        nxt = lines[i + 1] if i + 1 < len(lines) else ""
        if re.match(r"^\|[-| ]+\|\s*$", line) or re.match(r"^\|[-| ]+\|\s*$", nxt):
            continue  # separator row, or the header row above one
        out.append([c.strip() for c in line.strip().strip("|").split("|")])
    return out


def sections(path):
    """Map of '## heading' -> list of lines under it."""
    secs, cur = {}, None
    with open(path) as f:
        for line in f:
            line = line.rstrip("\n")
            if line.startswith("## "):
                cur = line[3:].strip()
                secs[cur] = []
            elif cur is not None:
                secs[cur].append(line)
    return secs


def parse_unit(unit):
    """Return dict with exposure rows, record rows and observed rows for one unit."""
    path = os.path.join(CHECKS, f"{unit['id']}-check.md")
    secs = sections(path)
    out = {"exposure": [], "record": [], "observed": [], "path": path}
    for head, lines in secs.items():
        if head.startswith("Exposure log"):
            key = "exposure"
        elif head.startswith("Record"):
            key = "record"
        elif head.startswith("Observed (not scored)"):
            key = "observed"
        else:
            continue
        for line in lines:
            if key == "observed":
                continue
            m = ROW_RE.match(line)
            if m:
                title, lid, gotit = m.groups()
                out[key].append({"title": title, "id": lid, "line": gotit.replace("`", ""),
                                 "exposure": "exposure" in gotit.lower()})
        if key == "observed":
            out["observed"] = [r[0] for r in table_rows(lines)]
    return out


def check_coverage(units, parsed):
    """Every curriculum lesson id in exactly one unit check, in its own unit."""
    where = {}
    problems = []
    for u, p in zip(units, parsed):
        with open(p["path"]) as f:
            text = f.read()
        for lid in sorted(set(re.findall(r"k1-u\d\d-[lmc]\d+", text))):
            where.setdefault(lid, []).append(u["id"])
        ids = {l["id"] for l in u["lessons"]}
        recorded = {r["id"] for r in p["record"]}
        if ids - recorded:
            problems.append(f"{p['path']}: record table is missing {sorted(ids - recorded)}")
        if recorded - ids:
            problems.append(f"{p['path']}: record table has ids from another unit {sorted(recorded - ids)}")
    for u in units:
        for l in u["lessons"]:
            found = where.get(l["id"], [])
            if len(found) != 1:
                problems.append(f"{l['id']} appears in {len(found)} unit checks {found}")
    if problems:
        raise SystemExit("\n".join(problems))


def parse_end():
    path = os.path.join(CHECKS, "k1-end-of-level.md")
    lit, math, obs = [], [], []
    with open(path) as f:
        for line in f:
            m = END_RE.match(line)
            if not m:
                continue
            code, part, gotit = (g.replace("`", "") for g in m.groups())
            row = {"code": code, "part": part, "line": gotit}
            {"L": lit, "M": math}.get(code[0], obs).append(row)
    if not lit or not math or not obs:
        raise SystemExit(f"{path}: could not read the summary tables (L, M, F/S rows)")
    return lit, math, obs


# ---------------------------------------------------------------- drawing

def text_lines(text, font, size, width, color=INK):
    return [(font, size, color, ln) for ln in simpleSplit(text, font, size, width)]


def lines_h(lines):
    return sum(s + 2.5 for _, s, _, _ in lines)


def draw_lines(c, lines, x, y):
    for font, size, color, text in lines:
        y -= size
        c.setFillColor(color); c.setFont(font, size)
        c.drawString(x, y, text)
        y -= 2.5
    return y


def draw_table(c, cols, rows, top_y, bottom_y, first_cell, cell_fns, min_h=0, pad=8):
    """cols: [(name, width)]. rows: list of row objects.
    first_cell(row, width) -> text lines for column 0.
    cell_fns: one function per remaining column, fn(c, row, x, y_top, w, h).
    Rows stretch to fill the space; raises if they cannot fit."""
    x0 = MARGIN
    total_w = sum(w for _, w in cols)
    cells = [first_cell(r, cols[0][1] - 10) for r in rows]
    need = [max(min_h, lines_h(cl) + pad) for cl in cells]
    avail = top_y - bottom_y - HEAD_H
    if sum(need) > avail + 0.5:
        raise SystemExit(f"table does not fit: need {sum(need):.0f}pt, have {avail:.0f}pt")
    extra = min(14, (avail - sum(need)) / max(1, len(rows)))
    heights = [n + extra for n in need]

    c.setFillColor(INK)
    c.rect(x0, top_y - HEAD_H, total_w, HEAD_H, stroke=0, fill=1)
    c.setFillColor(WHITE); c.setFont("K1-Bold", 8.5)
    x = x0
    for name, w in cols:
        c.drawString(x + 5, top_y - HEAD_H + 7, name)
        x += w

    y = top_y - HEAD_H
    for i, (row, cl, rh) in enumerate(zip(rows, cells, heights)):
        if i % 2 == 1:
            c.setFillColor(BAND); c.rect(x0, y - rh, total_w, rh, stroke=0, fill=1)
        draw_lines(c, cl, x0 + 5, y - 4)
        x = x0 + cols[0][1]
        for fn, (_, w) in zip(cell_fns, cols[1:]):
            fn(c, row, x, y, w, rh)
            x += w
        y -= rh

    c.setStrokeColor(SOFT); c.setLineWidth(0.8)
    c.rect(x0, y, total_w, top_y - y, stroke=1, fill=0)
    x = x0
    for _, w in cols[:-1]:
        x += w
        c.line(x, top_y, x, y)
    c.setStrokeColor(LIGHT); c.setLineWidth(0.6)
    yy = top_y - HEAD_H
    for rh in heights[:-1]:
        yy -= rh
        c.line(x0, yy, x0 + total_w, yy)
    return y


def date_line(c, x, y, w):
    c.setFillColor(SOFT); c.setFont("K1", 8)
    c.drawString(x + 4, y - 10, "date")
    c.setStrokeColor(LIGHT); c.setLineWidth(0.6)
    c.line(x + 7 + pdfmetrics.stringWidth("date", "K1", 8), y - 11, x + w - 4, y - 11)


def try_cell(c, row, x, y, w, h):
    """Date, format and result for one try (or 'joined in' for an exposure row)."""
    date_line(c, x, y, w)
    c.setFillColor(SOFT)
    if row.get("exposure"):
        c.setFont("K1", 8)
        c.setStrokeColor(SOFT); c.rect(x + 5, y - h + 5, 7, 7, stroke=1, fill=0)
        c.drawString(x + 15, y - h + 6, "joined in")
        return
    if h >= 34:
        c.setFont("K1", 8.5)
        c.drawCentredString(x + w / 2, y - h + 17, "A   H   E")
        c.setFont("K1", 9.5)
        c.drawCentredString(x + w / 2, y - h + 5, "✓   ~   ○")
    else:
        c.setFont("K1", 8)
        c.drawCentredString(x + w / 2, y - h + 5, "A H E  ✓ ~ ○")


def tick_list(labels, size=8, step=10):
    def fn(c, row, x, y, w, h):
        n = len(labels)
        top = y - (h - n * step) / 2 - 7
        for j, lab in enumerate(labels):
            by = top - j * step
            c.setStrokeColor(SOFT); c.setLineWidth(0.7)
            c.rect(x + 6, by, 6.5, 6.5, stroke=1, fill=0)
            c.setFillColor(INK); c.setFont("K1", size)
            c.drawString(x + 16, by + 0.5, lab)
    return fn


def status_cell(c, row, x, y, w, h):
    if row.get("exposure"):
        c.setFillColor(SOFT); c.setFont("K1", 8)
        c.drawString(x + 6, y - h / 2 - 3, "not scored")
        return
    tick_list(("emerging", "developing", "secure"))(c, row, x, y, w, h)


def blank_cell(c, row, x, y, w, h):
    pass


def circle_cell(labels):
    """Words to circle, on two lines."""
    def fn(c, row, x, y, w, h):
        c.setFillColor(SOFT); c.setFont("K1", 8)
        c.drawCentredString(x + w / 2, y - h / 2 + 1, "  ".join(labels[:2]))
        c.drawCentredString(x + w / 2, y - h / 2 - 8, "  ".join(labels[2:]))
    return fn


def obs_week_cell(c, row, x, y, w, h):
    c.setFillColor(SOFT); c.setFont("K1", 8)
    c.drawCentredString(x + w / 2, y - h / 2 + 1, "often  sometimes")
    c.drawCentredString(x + w / 2, y - h / 2 - 8, "not yet")


def unit_row_text(row, w):
    out = text_lines(f"{row['title']}  ({row['id']})", "K1-Bold", 8.5, w)
    lab = "Exposure: " if row.get("exposure") else "On their own: "
    out += text_lines(lab + row["line"], "K1", 8, w, SOFT)
    return out


def note_box(c, text, top_y):
    """A light 'For you' box, pre-wrapped. Returns y below it."""
    w = CONTENT_W - 70
    lines = simpleSplit(text, "K1", 9, w)
    bh = 10 + 11.5 * len(lines)
    c.setStrokeColor(LIGHT); c.setFillColor(BAND)
    c.roundRect(MARGIN, top_y - bh, CONTENT_W, bh, 6, stroke=1, fill=1)
    c.setFillColor(SOFT); c.setFont("K1-Bold", 8)
    c.drawString(MARGIN + 8, top_y - 12, "FOR YOU")
    c.setFillColor(INK); c.setFont("K1", 9)
    for i, ln in enumerate(lines):
        c.drawString(MARGIN + 62, top_y - 12 - 11.5 * i, ln)
    return top_y - bh - 8


def start_page(c, title, ref, child_line, note):
    y = page_header(c, title, ref, child_line=child_line)
    footer(c, ref, text="Record sheet  ·  research/spacing-retrieval-mastery.md")
    return note_box(c, note, y + 4)


def observed_table(c, unit, rows, top_y, bottom_y):
    w1, w2 = unit["weeks"]
    weeks = list(range(w1, w2 + 1))
    wcol = (CONTENT_W - 236) / len(weeks)
    cols = [("Observed, not scored", 236)] + [(f"Week {wk}", wcol) for wk in weeks]
    objs = [{"text": r} for r in rows]
    return draw_table(c, cols, objs, top_y, bottom_y,
                      lambda r, w: text_lines(r["text"], "K1", 8, w),
                      [obs_week_cell] * len(weeks), min_h=24, pad=6)


TRY_COLS = [("Skill", 172)] + [(f"Try {i}", 58) for i in range(1, 6)] + [("Status", 78)]


def tries_page(c, unit, data, with_observed=True, title_suffix=""):
    w1, w2 = unit["weeks"]
    title = f"Unit {unit['number']} check: {unit['title']}{title_suffix}"
    child = (f"Weeks {w1} to {w2}  ·  game: {unit['ef_game']}  ·  feeling: {unit['feeling_focus']}")
    if pdfmetrics.stringWidth(child, "K1", 13) > CONTENT_W:
        child = f"Weeks {w1} to {w2}  ·  feeling focus: {unit['feeling_focus']}"
    if unit["number"] == 1:
        child = "Tries from week 5, when these skills join review"
    note = (MARKS + " " + SECURE + f" Games and Say: lines: checks/{unit['id']}-check.md.")
    y = start_page(c, title, f"checks/{unit['id']}-check.md", child, note)
    obs = data["observed"] if with_observed else []
    obs_h = (HEAD_H + 26 * len(obs) + 14) if obs else 0
    bottom = draw_table(c, TRY_COLS, data["record"], y, MARGIN + 16 + obs_h,
                        unit_row_text, [try_cell] * 5 + [status_cell], min_h=36)
    if obs:
        observed_table(c, unit, obs, bottom - 12, MARGIN + 16)
    c.showPage()


def exposure_page(c, unit, data):
    note = ("Unit 1 is a settling-in month: exposure only, nothing scored. Write the dates your child "
            "played each game and anything you want to remember. From week 5 these skills join "
            "review and their tries go on the next page. Games: checks/u01-check.md.")
    y = start_page(c, f"Unit 1: {unit['title']}", "checks/u01-check.md",
                   "Exposure log, weeks 1 to 4  ·  nothing scored", note)
    cols = [("Skill", 190), ("Played it (dates)", 150), ("What your child did", 200)]

    def text(r, w):
        return (text_lines(f"{r['title']}  ({r['id']})", "K1-Bold", 8.5, w)
                + text_lines(r["line"], "K1", 8, w, SOFT))
    obs = data["observed"]
    obs_h = HEAD_H + 26 * len(obs) + 14
    bottom = draw_table(c, cols, data["exposure"], y, MARGIN + 16 + obs_h, text,
                        [blank_cell, blank_cell], min_h=34)
    observed_table(c, unit, obs, bottom - 12, MARGIN + 16)
    c.showPage()


END_COLS = [("Benchmark part", 206), ("Logs say", 88)] + \
           [(f"New try {i}", 60) for i in range(1, 4)] + [("Secure?", 66)]


def end_text(r, w):
    return (text_lines(f"{r['code']}  {r['part']}", "K1-Bold", 8.5, w)
            + text_lines("On their own: " + r["line"], "K1", 8, w, SOFT))


def end_page(c, rows, strand, weeks, total_line):
    note = ("Week 33: read the unit logs and tick what they show. A secure row is done. For every "
            "other row, play its game in normal review and log new tries here (date, A/H/E, "
            "✓/~/○). " + SECURE)
    y = start_page(c, f"End of Pre-K 3: {strand}", "checks/k1-end-of-level.md",
                   f"{weeks}  ·  every Pre-K 3 exit benchmark, using the secure rule", note)
    bottom = draw_table(c, END_COLS, rows, y, MARGIN + 30, end_text,
                        [circle_cell(("secure", "developing", "emerging"))]
                        + [try_cell] * 3 + [tick_list(("yes, on:", "not yet"), 8, 10)],
                        min_h=25.5, pad=4)
    c.setFillColor(INK); c.setFont("K1-Bold", 10.5)
    c.drawString(MARGIN, bottom - 16, total_line)
    c.showPage()


def end_observed_page(c, obs, n_lit, n_math):
    note = ("These lines are observed during weeks 33 to 35 and read from the unit logs. They are "
            "never scored and don't count toward the ready-for-Pre-K 4 total. Then fill in the Pre-K 4 carry "
            "list: every row that isn't secure, with its status.")
    y = start_page(c, "End of Pre-K 3: feelings and games", "checks/k1-end-of-level.md",
                   "Observed, not scored  ·  then the Pre-K 4 carry list", note)
    cols = [("Observed (not scored)", 250), ("Often", 60), ("Sometimes", 70), ("Not yet", 60),
            ("Notes", 100)]
    tick = lambda c, r, x, yy, w, h: (c.setStrokeColor(SOFT), c.setLineWidth(0.8),
                                      c.rect(x + w / 2 - 5, yy - h / 2 - 5, 10, 10, stroke=1, fill=0))
    bottom = draw_table(c, cols, obs, y, y - HEAD_H - 34 * len(obs) - 2,
                        lambda r, w: (text_lines(f"{r['code']}  {r['part']}", "K1-Bold", 8.5, w)
                                      + text_lines(r["line"], "K1", 8, w, SOFT)),
                        [tick, tick, tick, blank_cell], min_h=30)
    c.setFillColor(INK); c.setFont("K1-Bold", 10.5)
    c.drawString(MARGIN, bottom - 18,
                 f"Secure: literacy ____ of {n_lit}   math ____ of {n_math}   all ____ of {n_lit + n_math}")
    c.setFont("K1", 8.5); c.setFillColor(SOFT)
    c.drawString(MARGIN, bottom - 31, f"{int(round(0.75 * (n_lit + n_math)))} or more: ready for Pre-K 4.  "
                 "18 or more: ready for Pre-K 4, with a plan.  Fewer: more Pre-K 3 play (see the guide).")
    carry_top = bottom - 46
    c.setFillColor(INK); c.setFont("K1-Bold", 11)
    c.drawString(MARGIN, carry_top - 4, "Pre-K 4 carry list")
    cols = [("Skill", 180), ("Status", 110), ("What helped most", 140), ("Notes", 110)]
    blanks = [{} for _ in range(8)]
    draw_table(c, cols, blanks, carry_top - 12, MARGIN + 16, lambda r, w: [],
               [blank_cell] * 3, min_h=26, pad=0)
    c.showPage()


def main():
    units = load_units()
    parsed = [parse_unit(u) for u in units]
    check_coverage(units, parsed)
    for u, p in zip(units, parsed):
        if not p["observed"]:
            raise SystemExit(f"{p['path']}: no '## Observed (not scored)' table")
    if not parsed[0]["exposure"]:
        raise SystemExit("u01-check.md: no '## Exposure log' table")
    lit, math, obs = parse_end()

    c = new_pdf(OUT, title="Pre-K 3 check record sheets")
    pages = 0
    for u, p in zip(units, parsed):
        if u["number"] == 1:
            exposure_page(c, u, p); pages += 1
            tries_page(c, u, p, with_observed=False, title_suffix=""); pages += 1
        else:
            tries_page(c, u, p); pages += 1
    end_page(c, lit, "literacy", "Weeks 33 to 35", f"Literacy: ______ of {len(lit)} secure")
    end_page(c, math, "math", "Weeks 33 to 36", f"Math: ______ of {len(math)} secure")
    end_observed_page(c, obs, len(lit), len(math))
    pages += 3
    c.save()
    n = sum(len(u["lessons"]) for u in units)
    print(f"wrote {OUT}: {pages} pages, {n} lessons")


if __name__ == "__main__":
    main()
