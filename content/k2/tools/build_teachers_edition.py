#!/usr/bin/env python3
"""Build the printable K2 Teacher's Edition (one PDF per unit, plus a year guide).
Usage: python3 -I build_teachers_edition.py [unit numbers...]
Needs pandoc and LibreOffice (soffice). Writes k2/teachers-edition/*.pdf (and .docx)."""
import os, re, sys, glob, json, subprocess, tempfile, shutil

K2 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(K2, "teachers-edition")
PB = '\n\n```{=openxml}\n<w:p><w:r><w:br w:type="page"/></w:r></w:p>\n```\n\n'

REPO = os.path.dirname(os.path.dirname(K2))
CURR = os.path.join(REPO, "packages", "curriculum", "src")

def _standards():
    """Code -> plain text for Common Core K, math practices and program codes (packages/curriculum/src/standards.ts)."""
    out = {}
    try:
        src = open(os.path.join(CURR, "standards.ts"), encoding="utf-8").read()
    except OSError:
        return out
    for code, text in re.findall(r'code: "([^"]+)",[^}]*?text: "((?:[^"\\]|\\.)*)"', src):
        out[code] = text.replace('\\"', '"')
    for code, text in re.findall(r'\["(MP[1-8])", "([^"]+)"\]', src):
        out[code] = text
    return out

def _prek():
    """New York pre-K standards (packages/curriculum/src/prek.ts): list of (code, ny, text, leadsTo) and skill rules."""
    items, rules = [], []
    try:
        src = open(os.path.join(CURR, "prek.ts"), encoding="utf-8").read()
    except OSError:
        return items, rules
    for kind, n, ny, text, leads in re.findall(r'^  (ela|math)\("?([\w]+)"?, \w+, "([^"]+)", "((?:[^"\\]|\\.)*)", \[([^\]]*)\]\)', src, re.M):
        code = f"PK.{'ELAL' if kind == 'ela' else 'MATH'}.{n}"
        items.append((code, ny, text, re.findall(r'"([^"]+)"', leads)))
    block = src.split("const BY_SKILL", 1)[1].split("];", 1)[0] if "const BY_SKILL" in src else ""
    for rx, code in re.findall(r'\[/(.+?)/, "([^"]+)"\]', block):
        rules.append((re.compile(rx), code))
    return items, rules

STD = _standards()
PREK, PREK_RULES = _prek()

def prek_for(standards, skills):
    """Same rule as prekFor in packages/curriculum/src/prek.ts: pre-K standards a lesson's K codes lead from, plus skill ids."""
    want = {c for c, ny, t, leads in PREK if set(leads) & set(standards)}
    want |= {code for s in skills for rx, code in PREK_RULES if rx.search(s)}
    return [(c, ny, t) for c, ny, t, leads in PREK if c in want]

def standards_md(lesson):
    """The lesson's standards in plain words, for the parent."""
    codes = lesson.get("standards") or []
    lines = ["**Standards this lesson works on** (a preschool-sized step toward each one):", ""]
    for c in codes:
        kind = "Common Core Kindergarten" if not c.startswith(("PK.", "MP")) else ("Math practice" if c.startswith("MP") else "Program area")
        lines.append(f"- **{c}** ({kind}): {STD.get(c, '')}".rstrip(": "))
    pk = prek_for(codes, lesson.get("skills") or [])
    if pk:
        lines += ["", "**New York pre-K standards** (the year-before-kindergarten standards these lead from):", ""]
        lines += [f"- **{ny}:** {t}" for c, ny, t in pk]
    return "\n".join(lines)

def load_json(path):
    return json.load(open(path, encoding="utf-8"))

def shift(md, n):
    """Demote headings by n levels (skip fenced code)."""
    out, fence = [], False
    for line in md.split("\n"):
        if line.startswith("```"): fence = not fence
        if not fence and re.match(r"^#{1,5} ", line): line = "#" * n + line
        out.append(line)
    return "\n".join(out)

def strip_json(md):
    return re.sub(r"\n```json\n.*?\n```\n?", "\n", md, flags=re.S)

def lesson_md(json_path):
    """A lesson's teacher's edition (its .md) with a facts box from its .json."""
    lesson = load_json(json_path)
    te = open(re.sub(r"\.json$", ".md", json_path), encoding="utf-8").read()
    lid = lesson.get("id", "")
    checks = lesson.get("checks") or [{}]
    screen_min = (lesson.get("interactive") or {}).get("screenMin", "")
    pages = " · ".join(f"student page: {p}" for p in lesson.get("printablePdfs") or [])
    facts = [
        ("Lesson", f"{lid}  ·  {lesson.get('strand','')} / {lesson.get('domain','')}"),
        ("Goal", lesson.get("objective", "")),
        ("Time", f"about {lesson.get('durationMin','')} minutes ({screen_min} in the app) · {lesson.get('sessions','')} days"),
        ("Materials", ", ".join(map(str, lesson.get("materials") or []))),
        ("Printables", ", ".join(map(str, lesson.get("manipulatives") or [])) + (f" · {pages}" if pages else "")),
        ("Mastered when", checks[0].get("milestone", "")),
    ]
    tbl = "\n".join(f"**{k}:** {v}  " for k, v in facts if v)
    te = te.strip()
    first, rest = (te.split("\n", 1) + [""])[:2]
    return f"{first}\n\n{tbl}\n\n{standards_md(lesson)}\n\n{rest}\n\n*The student page and the app lesson for {lid} are in the printables folder and the app.*\n"

def lists_ok(md):
    """Put a blank line before a list or table that directly follows a paragraph line."""
    out, fence = [], False
    item = re.compile(r"^(\s*[-*+] |\s*\d+\. |\|)")
    for line in md.split("\n"):
        if line.startswith("```"): fence = not fence
        if not fence and out and item.match(line) and out[-1].strip() and not item.match(out[-1]):
            out.append("")
        out.append(line)
    return "\n".join(out)

def build(md, name, title, tmp):
    md = lists_ok(md)
    src = os.path.join(tmp, name + ".md")
    open(src, "w", encoding="utf-8").write(md)
    docx = os.path.join(OUT, name + ".docx")
    subprocess.run(["pandoc", "-f", "markdown+hard_line_breaks", src, "-o", docx, "-M", f"title={title}",
                    "-M", "subtitle=K2 (ages 4 to 5) Teacher's Edition"], check=True)
    subprocess.run(["soffice", "--headless", "--convert-to", "pdf", "--outdir", OUT, docx],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    drop_blank_pages(os.path.join(OUT, name + ".pdf"))
    print("wrote", os.path.join(OUT, name + ".pdf"))

def drop_blank_pages(pdf):
    """Remove pages with no text and no images (left by a page break that lands at the end of a full page)."""
    from pypdf import PdfReader, PdfWriter
    r = PdfReader(pdf)
    w = PdfWriter()
    for page in r.pages:
        res = page.get("/Resources") or {}
        has_img = bool(res.get("/XObject")) if hasattr(res, "get") else False
        if (page.extract_text() or "").strip() or has_img:
            w.add_page(page)
    if len(w.pages) < len(r.pages):
        with open(pdf, "wb") as f:
            w.write(f)

def main(argv):
    os.makedirs(OUT, exist_ok=True)
    tmp = tempfile.mkdtemp()
    want = {int(a) for a in argv if a.isdigit()}
    try:
        if not want:
            parts = []
            for f, h in [("README.md", None), ("scope-and-sequence.md", None),
                         ("research/k2-developmental-expectations.md", None), ("research/k2-evidence.md", None)]:
                p = os.path.join(K2, f)
                if os.path.exists(p):
                    parts.append(shift(open(p, encoding="utf-8").read(), 0))
            build(PB.join(parts), "K2-Year-Guide", "K2 Year Guide", tmp)
        for ud in sorted(glob.glob(os.path.join(K2, "units", "u0*"))):
            n = int(os.path.basename(ud)[1:3])
            if want and n not in want: continue
            unit = load_json(os.path.join(ud, "unit.json"))
            title = f"Unit {n}: {unit['title']}"
            files = {load_json(f)["id"]: f for f in glob.glob(os.path.join(ud, "lessons", "k2-u*.json"))}
            lps = [files[i] for i in unit["lessons"] if i in files]
            toc = ["# In this book", "", "- Unit overview"]
            for lp in lps:
                lesson = load_json(lp)
                toc.append(f"- {lesson.get('id')}: {lesson.get('title')}")
            toc += ["- Hands-on activities", "- Check for understanding"]
            ovb = open(os.path.join(ud, "unit-overview.md"), encoding="utf-8").read()
            parts = ["\n".join(toc), f"# Unit overview\n\n" + shift(ovb, 1)]
            for lp in lps:
                parts.append(lesson_md(lp))
            for f, h in [("activities.md", "Hands-on activities"), ("check-for-understanding.md", "Check for understanding")]:
                p = os.path.join(ud, f)
                if os.path.exists(p):
                    b = open(p, encoding="utf-8").read()
                    b = re.sub(r"^# .*\n", "", strip_json(b), count=1)
                    parts.append(f"# {h}\n\n" + shift(b, 1))
            build(PB.join(parts), f"K2-Unit-{n:02d}-Teachers-Edition", title, tmp)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

if __name__ == "__main__":
    main(sys.argv[1:])
