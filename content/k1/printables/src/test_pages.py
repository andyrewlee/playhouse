#!/usr/bin/env python3
"""Draws each Pre-K 3 lesson page into a temporary folder and fails on any warning: a key the generator does not
know, a picture it has no drawing for, or a line shorter than the lesson asks for.

    python3 -I test_pages.py      (GitHub runs it on each push)

No emoji font is needed: a gray square stands in for each picture, so this does not say whether a committed
PDF is up to date.
"""
import contextlib
import io
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True  # no __pycache__ next to the tools
os.environ["K1_FONTS"] = os.path.join(HERE, "..", "..", "..", "..", "packages", "printables", "assets", "fonts")
import k1print  # noqa: E402
import lesson_pages  # noqa: E402


class Pages(unittest.TestCase):
    def test_every_lesson_page_draws_without_a_warning(self):
        from PIL import Image
        with tempfile.TemporaryDirectory() as out:
            square = os.path.join(out, "square.png")
            Image.new("RGBA", (128, 128), (200, 200, 200, 255)).save(square)
            k1print.emoji_png = lesson_pages.emoji_png = lambda glyph: square
            said = io.StringIO()
            with contextlib.redirect_stdout(said):
                lesson_pages.main(["--out", out])
        lines = said.getvalue().splitlines()
        self.assertGreater(sum(line.startswith("OK") for line in lines), 60)
        self.assertEqual([line for line in lines if line.startswith(("WARN", "FAIL"))], [])


if __name__ == "__main__":
    unittest.main()
