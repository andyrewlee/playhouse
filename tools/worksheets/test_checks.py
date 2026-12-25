#!/usr/bin/env python3
"""Checks for the pages a child works on alone in a check.

    python3 -I tools/worksheets/test_checks.py      (packages/printables runs it in `bun test`)

A fresh drawing matches each committed PDF, so a changed question can't leave an old page behind; every page is
linked from the check it belongs to, and every such link has a page; and no answer is printed.
After changing a check, run `python3 -I tools/worksheets/checks.py`.
"""
import filecmp
import glob
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
import checks  # noqa: E402
import render  # noqa: E402

PAGES = checks.load_pages()


class Checks(unittest.TestCase):
    def test_committed_pages_are_fresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(checks.main(["--out", tmp]), 0, "a page was drawn with a warning")
            for pid, page in PAGES.items():
                rel = os.path.join(page["level"], "printables", "checks", pid + ".pdf")
                with self.subTest(pid):
                    self.assertTrue(filecmp.cmp(os.path.join(tmp, rel), os.path.join(render.CONTENT, rel), shallow=False))

    def test_every_page_is_linked_and_every_link_has_a_page(self):
        linked = set()
        for f in glob.glob(os.path.join(render.CONTENT, "*", "**", "*.md"), recursive=True):
            for path in re.findall(r"\]\(/printables/([^)]+)\)", checks.read(f)):
                self.assertTrue(os.path.exists(os.path.join(render.CONTENT, path)), f"{f} links to {path}")
                linked.add(path)
        for pid, page in PAGES.items():
            self.assertIn(f"{page['level']}/printables/checks/{pid}.pdf", linked)
            self.assertIn(f"/{pid}.pdf", checks.read(page["src"]), f"{pid} is linked from its own check")

    def test_no_answer_is_printed(self):
        kinds = {"problems": checks.problems_of, "questions": checks.questions_of, "own": checks.own_of,
                 "task": checks.task_of, "item": checks.task_of, "texts": checks.texts_of}
        for pid, page in PAGES.items():
            md = checks.read(page["src"])
            for sheet in page["sheets"]:
                for piece in next(f for k, f in kinds.items() if k in sheet)(md, sheet):
                    self.assertNotIn("Answer:", str(piece.item), pid)


if __name__ == "__main__":
    unittest.main()
