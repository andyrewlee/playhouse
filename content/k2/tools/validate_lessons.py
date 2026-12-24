#!/usr/bin/env python3
"""Validate K2 lessons against FORMAT.md: the K2 rules the shared format leaves to each level.
Each lesson is two files, lessons/<id>-<slug>.json and the .md beside it (see docs/content-format.md).
The build checks every field and screen against the schema; this checks K2's own rules: skill and item ids,
the teacher's edition headings in order, the printable section types, and that every picture key is in
assets/picture-library.json.
Usage: python3 -I validate_lessons.py <lesson .json or .md, or folder> [...]
Exit code 1 if any error."""
import sys, os, re, json

K2 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PICS = set(json.load(open(os.path.join(K2, "assets", "picture-library.json"))))
KEYS = ["id","order","title","strand","domain","standards","skills","objective","durationMin","sessions","materials","manipulatives","checks","printablePdfs","printableSpec","interactive"]
# research/ sits beside k2/ in the shared folder and under docs/ in the repo.
STANDARDS_MAP = next((p for p in (os.path.join(os.path.dirname(K2), "research", "standards-map.md"),
                                  os.path.join(os.path.dirname(os.path.dirname(K2)), "docs", "research", "standards-map.md"))
                      if os.path.exists(p)), os.path.join(os.path.dirname(K2), "research", "standards-map.md"))

def load_skill_ids(path=STANDARDS_MAP):
    """Program-wide skill ids: kebab-case cells in the first column of the tables in research/standards-map.md."""
    ids = set()
    for line in open(path, encoding="utf-8"):
        if line.startswith("|"):
            cell = line.split("|")[1].strip()
            if re.fullmatch(r"[a-z][a-z0-9]*(-[a-z0-9]+)+", cell): ids.add(cell)
    return ids
SKILL_IDS = load_skill_ids()

def check_skills(lesson):
    errs = []
    skills = lesson.get("skills")
    if not isinstance(skills, list) or not skills:
        return ["'skills' must be a non-empty list of skill ids"]
    for s in skills:
        if s not in SKILL_IDS: errs.append(f"skill id '{s}' not in research/standards-map.md")
    items = lesson.get("items")
    if items is not None:
        if not isinstance(items, list): return errs + ["'items' must be a list of <skill-id>.<item>"]
        for it in items:
            sid, dot, rest = str(it).partition(".")
            if not dot or not rest: errs.append(f"item '{it}' should be <skill-id>.<item>")
            elif sid not in SKILL_IDS: errs.append(f"item '{it}': skill id '{sid}' not in research/standards-map.md")
            elif sid not in skills: errs.append(f"item '{it}': skill id '{sid}' is not listed in 'skills'")
    return errs
HEADINGS = ["## At a glance","## Objective","## Why it matters","## Materials","## Before you start","## Lesson script",
            "### Warm-up","### I do","### We do","### You do","### Wrap-up","## Day 2","## If it's too hard","## If it's easy",
            "## Common mistakes","## Check for understanding","## Words to use","## Off-screen and everyday"]
SECTION_TYPES = {"text","trace_letter","trace_numeral","trace_name","picture_choice_row","picture_match","count_and_circle",
  "count_and_write","ten_frame","dot_card_row","pattern_strip","shape_find","compare_groups","size_compare","sort_mat",
  "sequence_cards","draw_box","letter_find","number_line"}

def pics_in(obj, out):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in ("picture",) and isinstance(v, str): out.append(v)
            elif k in ("pictures","answer") and isinstance(v, list): out.extend(x for x in v if isinstance(x, str))
            elif k in ("left","right") and isinstance(v, list):
                out.extend(x for x in v if isinstance(x, str) and not x.startswith(("letter:","num:")))
            else: pics_in(v, out)
    elif isinstance(obj, list):
        for x in obj: pics_in(x, out)

SCENE_RE = re.compile(r"^([a-z]+(?:-[a-z]+)*?)-(?:on|under|in|next-to|beside|behind|in-front-of|and)-([a-z]+(?:-[a-z]+)*)$")

def is_scene(key):
    """A scene key the app's scene drawer handles, made of two library pictures."""
    m = SCENE_RE.match(key)
    return bool(m) and m.group(1) in PICS and m.group(2) in PICS

def check(path):
    errs = []
    json_path = re.sub(r"\.md$", ".json", path)
    md_path = re.sub(r"\.json$", ".md", json_path)
    try:
        lesson = json.load(open(json_path, encoding="utf-8"))
    except Exception as e:
        return [f"{json_path}: not valid JSON: {e}"]
    for k in KEYS:
        if k not in lesson: errs.append(f"missing '{k}'")
    if "skills" in lesson: errs += check_skills(lesson)
    base = os.path.basename(json_path)
    if lesson.get("id") and not base.startswith(lesson["id"]): errs.append(f"file name should start with id {lesson.get('id')}")
    if not os.path.exists(md_path):
        errs.append(f"no teacher's edition {os.path.basename(md_path)} beside it")
        txt = ""
    else:
        txt = open(md_path, encoding="utf-8").read()
    pos = 0
    for h in HEADINGS:
        i = txt.find("\n" + h, pos)
        if i < 0: errs.append(f"missing or out-of-order heading '{h}'")
        else: pos = i
    if "```json" in txt: errs.append("the .md has a json block; structured data goes in the .json file")
    printable = lesson.get("printableSpec")
    if not isinstance(printable, dict) or "sections" not in printable:
        errs.append("no printableSpec with 'sections'")
        printable = None
    else:
        for s in printable["sections"]:
            if s.get("type") not in SECTION_TYPES: errs.append(f"unknown printable section type {s.get('type')}")
            if s.get("type") == "trace_letter": errs.append("trace_letter is not used in K2 (use letter_find / draw_box; name writing uses trace_name)")
    interactive = lesson.get("interactive")
    if not isinstance(interactive, dict) or not interactive.get("screens"):
        errs.append("no interactive screens")
        interactive = None
    else:
        sc = interactive["screens"]
        if not (6 <= len(sc) <= 12): errs.append(f"interactive has {len(sc)} screens (want 6-12)")
        if sc[-1].get("type") != "done": errs.append("last screen should be done (the calm celebrate line)")
    used = []
    if printable: pics_in(printable, used)
    if interactive:
        # The app also draws two-picture scenes ("cat-on-bed", "hen-and-egg"); the printables don't.
        app_used = []
        pics_in(interactive, app_used)
        used.extend(p for p in app_used if not is_scene(p))
    bad = sorted({p for p in used if p not in PICS and not re.match(r"^(circle|square|triangle|star|heart)-", p)})
    # answers in printables may be numbers/letters; only flag strings that look like picture words
    bad = [b for b in bad if len(b) > 1 and not b.isdigit()]
    if bad: errs.append(f"picture keys not in picture-library.json: {bad}")
    return [f"{json_path}: {e}" for e in errs]

def main(args):
    files = []
    for a in args:
        if os.path.isdir(a):
            for root, _, fs in os.walk(a):
                files += [os.path.join(root, f) for f in fs if re.match(r"k2-u\d\d-l\d\d-.*\.json$", f)]
        else: files.append(a)
    allerr = []
    for f in sorted(files): allerr += check(f)
    print("\n".join(allerr) if allerr else f"OK: {len(files)} lesson file(s) valid")
    return 1 if allerr else 0

if __name__ == "__main__":
    sys.exit(main(sys.argv[1:] or [os.path.join(K2, "units")]))
