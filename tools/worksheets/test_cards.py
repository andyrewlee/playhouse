#!/usr/bin/env python3
"""Checks for the card sheets.

    python3 -I tools/worksheets/test_cards.py      (packages/printables runs it in `bun test`)

The words on every card are in the lesson's page, so a changed lesson can't leave old cards behind; each sheet is
listed by its lesson and linked from its Prep; and a fresh drawing matches the committed PDF.
After changing a card file, run `python3 -I tools/worksheets/cards.py <lesson id>`.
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
import cards  # noqa: E402
import render  # noqa: E402

LESSONS = cards.load()
SUM = re.compile(r"[\d,.\s()×÷+\-−/]+")


def words(text):
    """The text as bare words and signs, so marks, capitals and line breaks don't count."""
    text = text.lower().replace("−", "-").replace("’", "'").replace("“", '"').replace("”", '"')
    text = re.sub(r"(?<=[^\W\d])-(?=[^\W\d])", " ", text)
    return " " + " ".join(re.findall(r"[^\W_]+(?:'[^\W_]+)*|[×÷+\-=<>/%$¢°]", text)) + " "


def worked_out(text):
    """The value of a sum such as 6 × 7, or None."""
    if not SUM.fullmatch(text) or not re.search(r"\d", text) or re.search(r"\d\s*\(|\)\s*[\d(]", text):
        return None
    try:
        return eval(re.sub(r"\b0+(?=\d)", "", text.replace(",", "")).replace("×", "*").replace("÷", "/").replace("−", "-"), {"__builtins__": {}})
    except (SyntaxError, ZeroDivisionError):
        return None


def strangers(lesson):
    """What the cards say that the lesson's page doesn't."""
    page, bad = words(lesson["md"]), []
    for one in lesson["sets"]:
        for card in one["cards"]:
            if card["own"] or one.get("numbers") and re.fullmatch(r"[\d,./]+", card["words"]):
                continue
            front, back = card["words"].replace(cards.BLANK, ""), card["behind"]
            sides = [worked_out(z) for z in front.split("=")]
            if len(sides) == 2 and None not in sides and abs(sides[0] - sides[1]) < 1e-9:
                continue
            fact = worked_out(front) if back else None
            if fact is not None and worked_out(back) is not None:
                if abs(fact - worked_out(back)) > 1e-9:
                    bad.append(f"{front} is not {back}")
                continue
            bad += [part for side in (front, back) for part in side.split(" // ") if words(part) not in page and words(part).strip()]
    return bad


class Cards(unittest.TestCase):
    def test_the_words_are_the_lessons_own(self):
        self.assertEqual({lid: bad for lid, L in LESSONS.items() if (bad := strangers(L))}, {})

    def test_every_sheet_is_listed_and_linked(self):
        for lid, L in LESSONS.items():
            with self.subTest(lid):
                self.assertIn(cards.rel(lid), L["pdfs"][1:])
                prep = re.search(r"^## Prep\n(.*?)^## ", L["md"], re.S | re.M)
                self.assertIn(f"](/printables/{L['level']}/{cards.rel(lid)})", prep.group(1))
        drawn = {os.path.basename(f) for f in glob.glob(os.path.join(render.CONTENT, "*", "printables", "lessons", "*-cards-to-cut.pdf"))}
        self.assertEqual(drawn, {os.path.basename(cards.rel(lid)) for lid in LESSONS})

    def test_committed_sheets_are_fresh(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(cards.main(["--out", tmp]), 0)
            for lid, L in LESSONS.items():
                rel = os.path.join(L["level"], cards.rel(lid))
                with self.subTest(lid):
                    self.assertTrue(filecmp.cmp(os.path.join(tmp, rel), os.path.join(render.CONTENT, rel), shallow=False))

    def test_cards_are_never_in_the_order_written(self):
        for lid, L in LESSONS.items():
            for one in L["sets"]:
                if len({c["front"] + c["back"] for c in one["cards"]}) > 2:
                    self.assertNotEqual(cards.mixed(one["cards"], lid + one["name"]), one["cards"], lid)


if __name__ == "__main__":
    unittest.main()
