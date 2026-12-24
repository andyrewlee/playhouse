#!/usr/bin/env python3
"""Draft a grade 1 to 8 lesson's worksheet spec from its teacher's edition.

    python3 -I tools/worksheets/draft.py g1-m01-l01 ...    print the drafted printableSpec for these lessons
    python3 -I tools/worksheets/draft.py --write g2 ...    write it into lessons that have no worksheet yet
    python3 -I tools/worksheets/draft.py --tidy g2 ...     lay existing specs out one item per line

The draft turns the Day 2: Practice list into numbered items, one for one, so the answer key in the
teacher's edition fits the page: arithmetic becomes an equation with a box, "Say" and "Tell" tasks become
oral items with a Done box, "Write" tasks get writing lines and "Draw" tasks a drawing space; anything
else gets an answer box or lines sized from its answer in the key. A lesson with a Reading passage prints
the passage first. A draft is a starting point: read it, add the pictures the problems need (number lines,
fraction bars, graphs) and render it with render.py.
"""
import argparse, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import render  # noqa: E402

OPS = "+-−×÷"
ARITH = re.compile(r"^[\d\s+\-−×÷().,/$¢]+(=\s*(\?|_+|[\d.,/ ]+))?$")


def practice(md):
    sec = render.practice_section(md) or ""
    q, _, key = sec.partition("**Answer key")
    lines = q.strip().split("\n")
    first = next((i for i, ln in enumerate(lines) if re.match(r"\d+\. ", ln)), len(lines))
    intro = " ".join(ln.strip() for ln in lines[:first] if ln.strip())
    items = [re.sub(r"^\d+\.\s+", "", ln).strip() for ln in lines[first:] if re.match(r"\d+\. ", ln)]
    extra = [ln for ln in lines[first:] if ln.strip() and not re.match(r"\d+\. ", ln)]
    key = key.split("**In the app")[0]
    key = re.split(r"\n\s*\n(?=Then |Next, |After |Play |Open )", key)[0]
    key = re.sub(r"^:\*\*\s*", "", key.strip())
    answers = []
    pos = 0
    for k in range(1, len(items) + 1):
        m = re.compile(rf"(?:^|\s){k}\.\s").search(key, pos)
        if not m:
            answers.append("")
            continue
        nxt = re.compile(rf"(?:^|\s){k + 1}\.\s").search(key, m.end())
        answers.append(key[m.end(): nxt.start() if nxt else len(key)].strip())
        pos = m.end()
    return intro, items, answers, extra


def clean(text):
    return text.replace("—", ", ").strip()


def draft_item(text, answer, lesson):
    t = clean(text)
    low = t.lower()
    is_math = lesson["unit_code"].startswith("M")
    if ARITH.match(t) and any(o in t for o in OPS):
        expr = t if "=" in t else f"{t} = ___"
        expr = re.sub(r"=\s*\?", "= ___", expr)
        return {"type": "equation", "expression": expr}
    if is_math and "___" in t and len(t) < 60 and re.fullmatch(r"[\d\s+\-−×÷()=_.,/<>]+", t):
        return {"type": "equation", "expression": t}
    if re.match(r"^(say|tell|read .*aloud|stand up|act out|explain to|teach|ask )", low):
        return {"type": "oral", "text": t}
    if low.startswith("draw"):
        return {"type": "problem", "text": t, "answer": "space", "space": 1.6}
    if low.startswith("write"):
        n = 4 if re.search(r"paragraph|story|letter|review|report|ending|opinion|essay|piece", low) else 2
        return {"type": "problem", "text": t, "answer": "lines", "lines": n}
    if "___" in t:
        return {"type": "problem", "text": t, "answer": "none"}
    a = re.sub(r"\(.*?\)", "", answer).strip().rstrip(".")
    if is_math and len(a) <= 14:
        item = {"type": "problem", "text": t, "answer": "box"}
        if len(t) > 60:
            item["work"] = 0.9
        return item
    if len(a) <= 14 and len(t) < 90:
        return {"type": "problem", "text": t, "answer": "box"}
    n = max(1, min(4, math.ceil(len(a) / 60)))
    return {"type": "problem", "text": t, "answer": "lines", "lines": n}


def draft(lesson):
    intro, items, answers, extra = practice(lesson["md"])
    ws = {"title": lesson["title"], "instructions_parent": clean(intro), "items": []}
    if render.te_section(lesson["md"], "Reading passage") is not None:
        ws["items"].append({"type": "passage"})
    if extra:
        ws["items"].append({"type": "info", "text": "\n".join(re.sub(r"^\s*[-*]\s+", "", z) for z in extra)})
    ws["items"] += [draft_item(t, a, lesson) for t, a in zip(items, answers)]
    return {"worksheets": [ws]}


def spec_text(lid, spec):
    """The lesson file's printablePdfs and printableSpec lines: one item per line, so a diff shows items."""
    j = lambda v: json.dumps(v, ensure_ascii=False)
    out = [f'  "printablePdfs": [{j(render.pdf_rel(lid))}],', '  "printableSpec": {', '    "worksheets": [']
    wss = spec.get("worksheets") or []
    for wi, ws in enumerate(wss):
        out.append("      {")
        for k, v in ws.items():
            if k != "items":
                out.append(f"        {j(k)}: {j(v)},")
        items = ws.get("items") or []
        out.append('        "items": [')
        out += [f"          {j(it)}" + ("," if i < len(items) - 1 else "") for i, it in enumerate(items)]
        out.append("        ]")
        out.append("      }" + ("," if wi < len(wss) - 1 else ""))
    out += ["    ]", "  },"]
    return "\n".join(out) + "\n"


def write_spec(lesson, spec):
    """Put the spec into the lesson file just before "interactive", leaving every other line as it is."""
    with open(lesson["json_path"], encoding="utf-8") as f:
        text = f.read()
    text = re.sub(r'^  "printablePdfs": .*?(?=^  "interactive": )', "", text, flags=re.M | re.S)
    i = text.index('\n  "interactive": ') + 1
    text = text[:i] + spec_text(lesson["id"], spec) + text[i:]
    json.loads(text)
    with open(lesson["json_path"], "w", encoding="utf-8") as f:
        f.write(text)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("ids", nargs="+")
    ap.add_argument("--write", action="store_true", help="write into lessons with no worksheet yet")
    ap.add_argument("--tidy", action="store_true", help="rewrite existing specs in the one-item-per-line layout")
    a = ap.parse_args(argv)
    levels = [z for z in a.ids if z in render.LEVELS]
    lessons = render.load_lessons(render.CONTENT)
    targets = [lid for lid, L in lessons.items() if L["level"] in levels] + [z for z in a.ids if z in lessons]
    for lid in targets:
        L = lessons[lid]
        if a.tidy:
            if L["spec"].get("worksheets"):
                write_spec(L, L["spec"])
            continue
        spec = draft(L)
        if a.write:
            if L["spec"].get("worksheets"):
                continue
            write_spec(L, spec)
        else:
            print(json.dumps({lid: spec}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
