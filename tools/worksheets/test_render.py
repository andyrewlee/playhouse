#!/usr/bin/env python3
"""Checks for the grade 1 to 8 worksheets.

    python3 -I tools/worksheets/test_render.py      (packages/printables runs it in `bun test`)

Every grade 1 to 8 lesson has a worksheet spec and lists its PDF; the worksheet has one numbered item for
each Day 2: Practice problem, so the teacher's edition's answer key fits it; every item and picture is one
render.py draws; and a fresh render matches the committed PDF byte for byte, so a stale page can't ship.
After changing a spec, run `python3 -I tools/worksheets/render.py <id>`.
"""
import glob
import multiprocessing
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # no __pycache__ next to the tools
import draft  # noqa: E402
import render  # noqa: E402

LESSONS = render.load_lessons(render.CONTENT)
MAX_PAGES = {0: 3, 1: 3, 2: 3, 3: 4, 4: 4, 5: 4, 6: 4, 7: 4, 8: 4}   # not counting pages that are mostly the reading passage
REQUIRED = {"equation": ("expression", "expressions"), "vertical": ("numbers", "top"), "problem": (),
            "choice": ("choices",), "oral": ("text",), "write": ("text",), "match": ("left",),
            "passage": (), "info": ("text", "visual", "title")}


def all_text(x):
    if isinstance(x, str):
        yield x
    elif isinstance(x, dict):
        for v in x.values():
            yield from all_text(v)
    elif isinstance(x, list):
        for v in x:
            yield from all_text(v)


def draw_one(lid):
    """Draws one worksheet: whether the committed page is the same, whether it is too long, and any warnings."""
    L = LESSONS[lid]
    render.WARNINGS.clear()
    state = "same"
    with tempfile.TemporaryDirectory() as out:
        path = os.path.join(out, f"{lid}.pdf")
        render.render_worksheet_pdf(L, path)
        committed = os.path.join(render.CONTENT, L["level"], render.pdf_rel(lid))
        if not os.path.exists(committed):
            state = "missing"
        else:
            with open(path, "rb") as a, open(committed, "rb") as b:
                if a.read() != b.read():
                    state = "stale"
    items = L["spec"]["worksheets"][0].get("items") or []
    has_passage = any(it.get("type") == "passage" for it in items)
    too_long = render.page_count(L) > MAX_PAGES[L["grade"]] + (2 if has_passage else 0)
    return lid, state, too_long, [f"{lid}: {w}" for w in render.WARNINGS]


# A picture or map to label is a lesson's second page: packages/printables/src/lesson-labels.ts draws and tests it.
TO_LABEL = re.compile(r"-(picture|map)-to-label$")


def label_pdfs(lid, L):
    if not L["spec"].get("pages"):
        return []
    return [p for p in L["pdfs"] if TO_LABEL.sub("", p[:-4]) + ".pdf" == render.pdf_rel(lid) != p][:1]


CARDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cards")


class Specs(unittest.TestCase):
    def test_every_lesson_has_a_worksheet_and_lists_its_pdf(self):
        self.assertGreater(len(LESSONS), 500)
        bad = [lid for lid, L in LESSONS.items()
               if len(L["spec"].get("worksheets") or []) != 1
               or [p for p in L["pdfs"] if not p.endswith("-cards-to-cut.pdf")]     # test_cards.py checks those
               != [render.pdf_rel(lid)] + label_pdfs(lid, L)]
        self.assertEqual(bad, [])

    def test_one_numbered_item_for_each_practice_problem(self):
        bad = []
        for lid, L in LESSONS.items():
            _, problems, _, _ = draft.practice(L["md"])
            n = render.numbered_count(L["spec"]["worksheets"][0])
            if n != len(problems):
                bad.append(f"{lid}: {n} numbered items, {len(problems)} practice problems")
        self.assertEqual(bad, [])

    def test_items_and_visuals_are_ones_render_draws(self):
        bad = []
        for lid, L in LESSONS.items():
            ws = L["spec"]["worksheets"][0]
            if not ws.get("title") or not ws.get("instructions_parent"):
                bad.append(f"{lid}: title and instructions_parent are required")
            for i, it in enumerate(ws.get("items") or []):
                t = it.get("type")
                if t not in REQUIRED:
                    bad.append(f"{lid} item {i + 1}: unknown type {t}")
                    continue
                if REQUIRED[t] and not any(it.get(k) for k in REQUIRED[t]):
                    bad.append(f"{lid} item {i + 1}: {t} needs {' or '.join(REQUIRED[t])}")
                if t == "problem" and it.get("answer", "lines") not in ("box", "lines", "space", "none"):
                    bad.append(f"{lid} item {i + 1}: answer {it.get('answer')}")
                if t == "passage" and render.te_section(L["md"], it.get("section", "Reading passage")) is None:
                    bad.append(f"{lid} item {i + 1}: no {it.get('section', 'Reading passage')} section")
                vis = it.get("visual")
                for v in vis if isinstance(vis, list) else ([vis] if vis else []):
                    if not isinstance(v, dict) or v.get("kind") not in render.VISUALS:
                        bad.append(f"{lid} item {i + 1}: unknown visual {v}")
            if any("—" in z for z in all_text(ws)):
                bad.append(f"{lid}: em dash")
        self.assertEqual(bad, [])


class Faults(unittest.TestCase):
    def warned(self, *items):
        render.WARNINGS.clear()
        render.check_spec({"id": "g3-m01-l01", "spec": {"worksheets": [{"items": list(items)}]}})
        out = [w.split(": ", 1)[1] for w in render.WARNINGS]
        render.WARNINGS.clear()
        return out

    def test_a_field_or_value_nothing_draws_is_a_warning(self):
        faults = [({"kind": "clock", "hours": 3, "size": 1}, "clock has a field nothing draws: hours"),
                  ({"kind": "number-line", "from": 0, "to": 5, "marks": [7]}, "number-line from 0 to 5 has no place for 7"),
                  ({"kind": "shapes", "shapes": ["star"]}, "unknown shape star"),
                  ({"kind": "coordinate", "size": 5, "points": [{"x": 6, "y": 1}]}, "the grid has no place for (6, 1)"),
                  ({"kind": "bar-graph", "labels": ["a"], "values": [9], "max": 8}, "a bar is taller than the graph's 8"),
                  ({"kind": "pie"}, "unknown visual kind pie")]
        for visual, said in faults:
            self.assertEqual(self.warned({"type": "problem", "text": "How many?", "visual": visual}), [said])
        self.assertEqual(self.warned({"type": "problem", "text": "How many?", "picture": "cat"}), ["problem has a field nothing draws: picture"])

    def test_a_picture_nobody_drew_is_a_warning(self):
        render.WARNINGS.clear()
        self.assertIsNotNone(render.picture("cat"))
        self.assertEqual(render.WARNINGS, [])
        self.assertIsNone(render.picture("unicycle"))
        self.assertEqual(render.WARNINGS, ["no picture called unicycle"])
        render.WARNINGS.clear()

    def test_a_short_sum_stays_on_one_line_for_new_readers(self):
        text = render.for_new_readers({"text": "Dmitri says the columns are 5 + 5 + 5. Now 13 - 6 = ___"})["text"]
        self.assertEqual([z[1] for z in render.tokens(text) if z[0] == "word"][5:], ["5 + 5 + 5.", "Now", "13 \u2212 6 = "])

    def test_a_blank_for_a_word_is_longer_for_new_readers(self):
        said = lambda text: render.for_new_readers({"text": text})["text"]
        self.assertEqual(said("The dogs ___ at night. (bark, barks)"), "The dogs ____ at night. (bark, barks)")
        for text in ("8 + ___ = 14", "___ (a) A sentence to mark", "The dogs _____ at night."):
            self.assertEqual(said(text).replace(render.GLUE, " "), text)

    def test_words_that_point_at_a_drawing_need_one(self):
        ask = {"type": "problem", "text": "What is this shape called?"}
        self.assertEqual(len(self.warned(ask)), 1)
        self.assertEqual(self.warned({**ask, "visual": {"kind": "shapes", "shapes": ["hexagon"]}}), [])


class Pages(unittest.TestCase):
    def test_fresh_render_matches_the_committed_pdfs_and_draws_cleanly(self):
        stale, missing, long_, warnings = [], [], [], []
        # Four at a time: there are more than a thousand to draw.
        with multiprocessing.get_context("spawn").Pool(min(4, os.cpu_count() or 1)) as pool:
            for lid, state, too_long, warned in pool.imap_unordered(draw_one, list(LESSONS), chunksize=16):
                if state == "missing":
                    missing.append(lid)
                elif state == "stale":
                    stale.append(lid)
                if too_long:
                    long_.append(lid)
                warnings += warned
        self.assertEqual(warnings, [])
        self.assertEqual(missing, [], "run python3 -I tools/worksheets/render.py")
        self.assertEqual(stale, [], "run python3 -I tools/worksheets/render.py")
        self.assertEqual(long_, [], "trim these worksheets")

    def test_no_stray_pdfs(self):
        stray = []
        for lv in render.LEVELS:
            for p in glob.glob(os.path.join(render.CONTENT, lv, "printables", "lessons", "*.pdf")):
                lid = os.path.basename(p)[:-4]
                if lv == "k3" and lid[3] not in "sh":   # content/k3/tools draws Kindergarten's other pages
                    continue
                card = lid.removesuffix("-cards-to-cut")   # drawn by cards.py from cards/<lesson>.txt, see test_cards.py
                if card != lid and card in LESSONS and os.path.exists(os.path.join(CARDS, card + ".txt")):
                    continue
                own = TO_LABEL.sub("", lid)
                if own not in LESSONS or (own != lid and not label_pdfs(own, LESSONS[own])):
                    stray.append(os.path.relpath(p, render.CONTENT))
        self.assertEqual(stray, [])


if __name__ == "__main__":
    unittest.main()
