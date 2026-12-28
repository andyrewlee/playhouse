"""Check rewritten lesson files keep the structure the repo's tests and importer rely on.

    python3 -I tools/quality/structure.py [--base REF] <level, unit or lesson id> ...

Compares each lesson and unit activities file with its version at REF (default HEAD, so run it before you
commit), and checks:
- the same ## headings in the same order;
- Day 1 steps: 4 to 6 '### Step N. Part: what (M min)' lines in grade levels and K3 (K1/K2 keep their numbered parts);
- Questions to ask has the five labels; the practice or knowledge assessment answer key is there (grades);
- no em dash; grade levels never call the learner she/he;
- the number of numbered practice items in grades matches the worksheet spec's numbered items;
- no markdown line shape (list, numbered item, sub-heading, table, quote) that no other lesson in the level
  uses in that section, since the canonical writer has to carry it back unchanged;
- JSON still parses, and only 'materials', 'printableSpec' and 'vocabulary' changed;
- activities.md keeps its activity count, and each activity keeps its Goes with and Standards lines.
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE = "HEAD"
LABELS = ["Warm-up:", "Ask, don't tell:", "If your child is stuck:", "When they get it right:", "Come back to it:"]
UNNUMBERED = {"passage", "info"}
ALLOWED_JSON_KEYS = {"materials", "printableSpec", "vocabulary"}


SOCRATIC = [
    r"how do (?:you|we|i) know",
    r"what do you think (?:will|is going to) happen|what will happen",
    r"\bis (?:it|that|this|he|she|they|[a-z]+(?: [a-z]+){0,3}) right\?",
    r"\bwhy\b[^.?!\n]{0,80}\?",
    r"\bwhat if\b",
    r"\bshow me\b",
]
BIG_IDEAS = [
    "computers perceive the world using sensors",
    "computers keep a picture of the world and use it to reason",
    "computers can learn from data",
    "computers need many kinds of knowledge to talk with people",
    "ai can help or harm people",
]


def git_show(rel: str) -> str | None:
    r = subprocess.run(["git", "-C", str(ROOT), "show", f"{BASE}:{rel}"], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def headings(t: str) -> list[str]:
    return re.findall(r"^## (.+)$", t, re.M)


def section(t: str, name: str) -> str:
    m = re.search(r"^## " + re.escape(name) + r".*?\n(.*?)(?=^## |\Z)", t, re.S | re.M)
    return m.group(1) if m else ""


SHAPE = re.compile(r"(#{3,6} |\s*[-*] |\s*\d+\. |\||> )")
_level_shapes: dict[str, set] = {}


def shapes(t: str) -> set:
    sec, out = None, set()
    for line in t.splitlines():
        if line.startswith("## "):
            sec = line[3:].strip()
            continue
        m = SHAPE.match(line)
        if m:
            out.add((sec, m.group(1).strip()[:3], len(line) - len(line.lstrip())))
    return out


def level_shapes(level: str) -> set:
    if level not in _level_shapes:
        seen: set = set()
        for q in ROOT.glob(f"content/{level}/units/*/lessons/*.md"):
            old = git_show(str(q.relative_to(ROOT)))
            if old:
                seen |= shapes(old)
        _level_shapes[level] = seen
    return _level_shapes[level]


def check_md(p: Path) -> list[str]:
    errs = []
    rel = str(p.relative_to(ROOT))
    t = p.read_text(encoding="utf-8")
    old = git_show(rel)
    level = p.name.split("-")[0]
    grade = level.startswith("g")
    if old is not None and headings(old) != headings(t):
        errs.append(f"headings changed: {headings(t)}")
    if "\u2014" in t:
        errs.append("em dash")
    # mirrors k2soc.test.ts: a lesson with a computing screen names PK.CS in "If it's easy"
    easy = lambda s: next((b for b in re.split(r"^## ", s, flags=re.M) if b.startswith("If it's easy")), "")
    if old is not None and "PK.CS" in easy(old) and "PK.CS" not in easy(t):
        errs.append("If it's easy lost its PK.CS line (k2soc.test.ts needs it)")
    if old is not None and old != t:
        for sec, kind, indent in sorted(shapes(t) - level_shapes(level), key=str):
            errs.append(f"'{kind}' line (indent {indent}) in {sec}: no other {level} lesson has one there")
    q = section(t, "Questions to ask")
    for lab in LABELS:
        if lab not in q:
            errs.append(f"Questions to ask lacks {lab}")
    # Mirrors of packages/content tests that need node_modules (coverage.ts, cs-twist, k3math).
    prompts = sum(len(re.findall(r, t, re.I)) for r in SOCRATIC)
    if prompts < 2:
        errs.append(f"{prompts} questioning prompts (coverage.ts wants 2: how do you know, why ...?, what if, show me, is ... right?, what will happen)")
    tw = section(t, "Computer science twist").strip()
    if tw:
        note = tw.split("\n")[0]
        if not (re.match(r"^\*[^*].*\*$", note) and (re.search(r"\b(?:1[AB]|2)-[A-Z]{2}-\d{2}\b", note) or any(i in note.lower() for i in BIG_IDEAS))):
            errs.append("twist's first line must be one italic line naming a CSTA code or an AI4K12 big-idea phrase")
        acts = re.findall(r"^### .+\((\d+) min\)$", tw, re.M)
        if len(acts) != 1 or not 2 <= int(acts[0]) <= 8 or any(k not in tw for k in ("**You need:**", "**Say:**", "**Look for:**")):
            errs.append("twist must be one ### activity of 2 to 8 min with **You need:**, **Say:** and **Look for:**")
    if re.match(r"k3-f\d", p.name):
        for need in ("Is Teddy right?", "Show them, then let them do the next one themselves."):
            if need not in q:
                errs.append(f'k3found: Questions to ask needs "{need}"')
        if not re.search(r"what do you think|why|how do you know", q, re.I):
            errs.append("k3found: Questions to ask needs what do you think / why / how do you know")
        if re.search("[\u2013\u2014]", q):
            errs.append("k3found: dash in Questions to ask")
        hs = headings(t)
        if "Prep" in hs and hs.index("Questions to ask") != hs.index("Prep") + 1:
            errs.append("k3found: Questions to ask must come right after Prep")
        day1 = next((section(t, h) for h in hs if h.startswith("Day 1")), "")
        parts, total = [], 0
        for block in re.split(r"^### ", day1, flags=re.M)[1:]:
            head, _, body = block.partition("\n")
            m = re.match(r"^Step \d+\. ([^:]+):\s*(.*?)\s*\((\d+) min\)$", head.strip())
            parts.append(m.group(1) if m else head)
            mins = int(m.group(3)) if m else 0
            total += mins
            if not m or not m.group(2) or not 1 <= mins <= 6 or "**Do:**" not in body or "**Say:**" not in body:
                errs.append(f"k3routine: step '{head.strip()}' needs a what, 1 to 6 min, **Do:** and **Say:**")
        if parts != ["Review sounds", "New today", "Blend", "Build or spell", "Read", "Quick check"]:
            errs.append(f"k3routine: Day 1 parts must be the six-part routine, got {parts}")
        if not 13 <= total <= 16:
            errs.append(f"k3routine: Day 1 is {total} min (13 to 16)")
    qc = section(t, "Quick check")
    rule = re.search(r"\*\*Mastery:\*\*\s*(\d+) of (\d+)", qc)
    if rule and (level == "k3" or grade) and not re.search(r"\*\*Mastery:\*\*[^\n]*\bquestions\b", qc):
        n = len([x for x in qc.split("\n") if re.match(r"^\d+\. ", x) and not re.match(r"^\d+\. Bonus\b", x, re.I)])
        if n != int(rule.group(2)):
            errs.append(f"quick check has {n} items, Mastery says of {rule.group(2)}")
    if re.match(r"k3-m\d", p.name):
        if not re.search(r'Teddy says[^"]*Is Teddy right\?|Teddy [^"]*Is Teddy right\?', q):
            errs.append('k3math: Questions to ask needs a quoted Teddy mistake ending "Is Teddy right?"')
        if not re.search(r"What do you think|How do you know|Why", q):
            errs.append("k3math: Questions to ask needs What do you think / How do you know / Why")
        if "Show them, then let them do the next one themselves." not in q:
            errs.append('k3math: "If your child is stuck" needs "Show them, then let them do the next one themselves."')
        if "your child" not in q:
            errs.append('k3math: Questions to ask must say "your child"')
        w = len(re.sub(r"\*\*[^*]+:\*\*", "", q).split())
        if not 120 <= w <= 200:
            errs.append(f"k3math: Questions to ask is {w} words (120 to 200)")
    if grade or level == "k3":
        day1 = next((section(t, h) for h in headings(t) if h.startswith("Day 1")), "")
        steps = re.findall(r"^### Step \d+\. .+\(\d+ min\)$", day1, re.M)
        if not 4 <= len(steps) <= 6:
            errs.append(f"{len(steps)} Day 1 steps in the '### Step N. Part: what (M min)' form")
        if grade:
            body = "\n".join(section(t, h) for h in headings(t) if h != "Reading passage")
            if re.search(r"\bIf she\b|\bShe says\b|\bher own\b|\bhis own\b", body):
                errs.append("she/he for the learner")
            knowledge = re.match(r"g[1-8]-[sh]\d", p.name)
            heading = "Day 3: Show what you know" if knowledge else "Day 2: Practice"
            assessment = section(t, heading)
            if "**Answer key:**" not in assessment:
                errs.append(f"no **Answer key:** in {heading}")
            n_md = len(re.findall(r"^\d+\. ", assessment.split("**Answer key:**")[0], re.M))
            js = p.with_suffix(".json")
            try:
                spec = json.loads(js.read_text())["printableSpec"]["worksheets"]
                n_ws = sum(1 for w in spec for i in w["items"] if i.get("type") not in UNNUMBERED)
                if n_ws != n_md:
                    errs.append(f"practice has {n_md} items, worksheet has {n_ws}")
            except Exception as e:  # noqa: BLE001
                errs.append(f"worksheet spec: {e}")
    return errs


KEEP_STRINGS = {"id", "standards", "lessons", "answer", "type", "kind", "correct"}


def _blank(v, key: str = ""):
    if isinstance(v, dict):
        return {k: _blank(x, k) for k, x in v.items()}
    if isinstance(v, list):
        return [_blank(x, key) for x in v]
    if isinstance(v, str) and key not in KEEP_STRINGS:
        return ""
    return v


def check_unit_json(p: Path) -> list[str]:
    try:
        new = json.loads(p.read_text())
    except Exception as e:  # noqa: BLE001
        return [f"bad JSON: {e}"]
    old_t = git_show(str(p.relative_to(ROOT)))
    if old_t is not None and _blank(json.loads(old_t)) != _blank(new):
        return ["unit.json changed beyond the wording of its text"]
    return []


def check_json(p: Path) -> list[str]:
    rel = str(p.relative_to(ROOT))
    try:
        new = json.loads(p.read_text())
    except Exception as e:  # noqa: BLE001
        return [f"bad JSON: {e}"]
    old_t = git_show(rel)
    if old_t is None:
        return []
    old = json.loads(old_t)
    changed = {k for k in set(old) | set(new) if old.get(k) != new.get(k)}
    # A check's wording may change (a renamed game it points to); its ids, standards, answers and shape may not.
    if "checks" in changed and _blank(old.get("checks")) == _blank(new.get("checks")):
        changed.discard("checks")
    bad = changed - ALLOWED_JSON_KEYS
    return [f"JSON fields changed that this job must not touch: {sorted(bad)}"] if bad else []


def activities(t: str) -> list[tuple[str, str, str]]:
    out = []
    for block in re.split(r"^## ", t, flags=re.M)[1:]:
        head = block.splitlines()[0].strip()
        if head.lower() == "about these activities":
            continue
        goes = re.search(r"^\*\*Goes with:\*\*.*$", block, re.M)
        std = re.search(r"^\*\*Standards:\*\*.*$", block, re.M)
        out.append((head, goes.group(0) if goes else "", std.group(0) if std else ""))
    return out


def check_activities(p: Path) -> list[str]:
    t = p.read_text(encoding="utf-8")
    old = git_show(str(p.relative_to(ROOT)))
    errs = ["em dash"] if "\u2014" in t else []
    if old is None or old == t:
        return errs
    a, b = activities(old), activities(t)
    if len(a) != len(b):
        errs.append(f"{len(b)} activities, was {len(a)}")
    if sorted(x[1:] for x in a) != sorted(x[1:] for x in b):
        errs.append("Goes with / Standards lines changed")
    had_goes = {h for h, g, _ in a if g}
    had_std = {h for h, _, s in a if s}
    if any((h in had_goes and not g) or (h in had_std and not s) for h, g, s in b):
        errs.append("an activity lacks its Goes with or Standards line")
    # K1 and K2 activities carry their metadata as bold bullets (Lessons, Skills, Strand) or a **Skill:** line instead.
    meta = lambda s: sorted(l.strip() for l in s.splitlines() if re.match(r"^\s*(- )?\*\*(Lessons|Skills?|Strand|Standards?|Time|Ages?)\b[^*]*:\*\*", l))
    if meta(old) != meta(t):
        errs.append("activity metadata lines (Lessons, Skills, Strand, Standards) changed")
    if "/k3/" in str(p):  # mirrors k3.test.ts and k3cs.test.ts
        blocks = [x for x in re.split(r"^## ", t, flags=re.M)[1:] if x.splitlines()[0].strip().lower() != "about these activities"]
        kcode = re.compile(r"\b(?:RL|RI|RF|W|SL|L)\.K\.\d|\bK\.(?:CC|OA|NBT|MD|G)\.")
        for x in blocks:
            if not kcode.search(x):
                errs.append(f"k3: activity '{x.splitlines()[0].strip()}' names no K standard code")
        if "/c01-" in str(p):
            if any("PK.CS" not in x for x in blocks):
                errs.append("k3cs: every activity must name PK.CS")
            if "Robot Grown-Up" not in [x.splitlines()[0].strip() for x in blocks]:
                errs.append("k3cs: keep the activity named Robot Grown-Up")
    return errs


def main(argv: list[str]) -> int:
    global BASE
    targets = argv[1:]
    if targets[:1] == ["--base"]:
        BASE, targets = targets[1], targets[2:]
    files = []
    for p in sorted(ROOT.glob("content/*/units/*/lessons/*")):
        lid = re.match(r"([a-z0-9]+-[a-z0-9]+-[a-z]\d+)", p.name)
        if lid and any(lid.group(1) == t or lid.group(1).startswith(t + "-") for t in targets):
            files.append(p)
    for p in sorted(ROOT.glob("content/*/units/*/unit.json")) + sorted(ROOT.glob("content/*/units/*/activities.md")):
        uid = f"{p.parts[-4]}-{p.parts[-2].split('-')[0]}"
        if any(uid == t or uid.startswith(t + "-") for t in targets):
            files.append(p)
    bad = 0
    for p in files:
        errs = check_unit_json(p) if p.name == "unit.json" else check_activities(p) if p.name == "activities.md" else check_md(p) if p.suffix == ".md" else check_json(p) if p.suffix == ".json" else []
        for e in errs:
            print(f"{p.name}: {e}")
        bad += bool(errs)
    print(f"{len(files)} files checked, {bad} with problems")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
