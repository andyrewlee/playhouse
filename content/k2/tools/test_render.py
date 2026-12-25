#!/usr/bin/env python3
"""Checks each Pre-K 4 lesson's student page against what render_printables.py can draw.

    python3 -I tools/test_render.py      (from the k2 folder; GitHub runs it on each push)

No emoji font is needed: pictures are looked up by name and not drawn, so this does not say whether a
committed PDF is up to date.
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # no __pycache__ next to the tools
import render_printables as R  # noqa: E402


def named(key):
    if key not in R.PICS:
        raise R.SpecError(f"picture '{key}' is not in assets/picture-library.json")
    return None, 100, 100


R.pic = named


def faults(section):
    return R.build_blocks({"page_title": "T", "instructions_for_parent": "", "sections": [section]}, "t")[1]


class Sections(unittest.TestCase):
    def test_every_lesson_page_can_be_drawn_as_written(self):
        found, n = [], 0
        for path in R.find_lessons([R.UNITS]):
            lesson, _, spec = R.extract_spec(path)
            n += 1
            found += [f"{lesson}: {fault}" for fault in R.build_blocks(spec, lesson)[1]]
        self.assertGreater(n, 70)
        self.assertEqual(found, [])

    def test_a_field_the_page_does_not_draw_is_an_error(self):
        self.assertIn("does not draw color", faults({"type": "draw_box", "prompt": "Draw.", "color": "red"})[0])
        group = {"picture": "apple", "count": 2, "layout": "circle"}
        self.assertIn("does not draw items.layout", faults({"type": "count_and_write", "prompt": "Count.", "items": [group]})[0])
        self.assertEqual(faults({"type": "draw_box", "prompt": "Draw.", "lines": 1}), [])


if __name__ == "__main__":
    unittest.main()
