#!/usr/bin/env python3
"""Checks for render.py, the K3 worksheet renderer.

    python3 -I tools/test_render.py      (from the k3 folder; packages/printables runs it in `bun test`)

Worksheet picture keys are in assets/picture-words.json and lesson manipulatives are in printables/catalog.json.
Every lesson with worksheets in its printableSpec gets a worksheet PDF, and a fresh render matches the
committed printables/lessons/<id>.pdf byte for byte (reportlab runs in invariant mode), so a stale
worksheet can't ship unnoticed. After changing a lesson's printableSpec, run `python3 -I tools/render.py <id>`.
"""
import glob
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # no __pycache__ next to the tools
import render  # noqa: E402

K3 = os.path.dirname(HERE)


class Loading(unittest.TestCase):
    def test_lessons_carry_their_unit_code_and_strand(self):
        lessons = render.load_lessons(os.path.join(K3, "units"))
        self.assertGreater(len(lessons), 150)
        m = lessons["k3-m08-l06"]
        self.assertEqual((m["unit"], m["unit_code"], m["strand"]), ("k3-m08", "M08", "math"))
        self.assertEqual(render.lesson_label(m), "M08 Lesson 6")
        self.assertEqual(lessons["k3-r01-l01"]["strand"], "reading-writing")
        self.assertEqual(lessons["k3-c01-l01"]["strand"], "computing")


class Faults(unittest.TestCase):
    def test_what_would_be_left_off_the_page_is_a_fault(self):
        for item, said in (
            ({"type": "count-write", "picture": "apple", "count": 3, "color": "red"}, "does not print the field 'color'"),
            ({"type": "circle-picture", "prompt": "Circle it.", "pictures": ["apple", "no-such-thing"]}, "no picture for"),
            ({"type": "shapes", "prompt": "Color it.", "shapes": [{"shape": "octagon"}]}, "no drawing for the shape"),
            ({"type": "fill-frame", "prompt": "Color 7.", "number": 7, "frame": "five"}, "does not fit"),
            ({"type": "free-text", "text": "How many are in the picture? ____"}, "nothing is drawn"),
            ({"type": "maze", "prompt": "Find the way."}, "is not one the renderer draws"),
        ):
            faults = render.item_faults(item)
            self.assertTrue(any(said in f for f in faults), f"{item}: {faults}")
        self.assertEqual(render.item_faults({"type": "count-write", "picture": "apple", "count": 3}), [])


class Sizes(unittest.TestCase):
    def test_a_number_sentence_with_boxes_stays_on_one_line(self):
        rows = render.prompt_rows("Draw 6 flowers. Color some pink and some blue. Write: 6 = __ + __", 505)
        self.assertEqual(rows[-1], ["6", "=", None, "+", None])
        self.assertTrue(render.has_boxes("7 = 5 + __"))
        self.assertFalse(render.has_boxes("Write: I like ___."))

    def test_rows_to_write_on_and_boxes_to_draw_in_are_never_too_small(self):
        item = {"type": "draw-box", "prompt": "Draw it.", "lines": 2}
        least = render.item_floor_height(item, 505, render.item_min_height(item, 505, render.item_pref_height(item, 505)))
        self.assertGreaterEqual(least - render.prompt_height("Draw it.", 505), 72 + 2 * 44)

    def test_a_line_to_read_keeps_its_wide_gaps_boxes_and_pictures(self):
        self.assertEqual(render.read_tokens("I  see pic:cat __"), [["I"], ["see", "pic:cat", None]])


class EveryWorksheet(unittest.TestCase):
    def test_every_spec_prints_all_it_says(self):
        faults = [f"{lid} item {i}: {fault}"
                  for lid, lesson in render.load_lessons(os.path.join(K3, "units")).items()
                  for ws in lesson["printable"].get("worksheets", [])
                  for i, it in enumerate(ws.get("items", []), 1) for fault in render.item_faults(it)]
        self.assertEqual(faults, [])

    def test_picture_keys_and_printable_ids_exist(self):
        with open(os.path.join(K3, "printables", "catalog.json"), encoding="utf-8") as f:
            catalog = {p["id"] for p in json.load(f)["printables"]}
        unknown = []
        for lid, lesson in render.load_lessons(os.path.join(K3, "units")).items():
            for ws in lesson["printable"].get("worksheets", []):
                for it in ws.get("items", []):
                    unknown += [f"{lid}: picture {k}" for k in render.item_pictures(it) if k not in render.PICTURES]
        for path in sorted(glob.glob(os.path.join(K3, "units", "[!sh]*", "lessons", "*.json"))):
            with open(path, encoding="utf-8") as f:
                lesson = json.load(f)
            unknown += [f"{lesson['id']}: printable {m}" for m in lesson.get("manipulatives", []) if m not in catalog]
        self.assertEqual(unknown, [])

    def test_fresh_render_matches_the_committed_pdfs(self):
        lessons = render.load_lessons(os.path.join(K3, "units"))
        stale, missing = [], []
        render.WARNINGS.clear()
        with tempfile.TemporaryDirectory() as out:
            for lid, lesson in lessons.items():
                if not lesson["printable"].get("worksheets"):
                    continue
                path = os.path.join(out, f"{lid}.pdf")
                self.assertTrue(render.render_worksheet_pdf(lesson, path), lid)
                committed = os.path.join(K3, "printables", "lessons", f"{lid}.pdf")
                if not os.path.exists(committed):
                    missing.append(lid)
                    continue
                with open(path, "rb") as a, open(committed, "rb") as b:
                    if a.read() != b.read():
                        stale.append(lid)
        self.assertEqual(render.WARNINGS, [])
        self.assertEqual(missing, [], "run python3 -I tools/render.py")
        self.assertEqual(stale, [], "run python3 -I tools/render.py")


if __name__ == "__main__":
    unittest.main()
