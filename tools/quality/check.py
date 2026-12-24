"""Flag lessons that read like a template. See docs/lesson-quality.md.

    python3 -I tools/quality/check.py                 # a summary for every level
    python3 -I tools/quality/check.py --lessons g3    # each lesson's flags in a level, unit or lesson
    python3 -I tools/quality/check.py --strict        # fail on any flag in the units listed in rewritten.txt
    python3 -I tools/quality/check.py --strict g3-m06 # fail on any flag in these levels, units or lessons

What it flags in a teacher's edition (each is a sign, not proof, of a lesson written from a template):

- warm-up-first: Day 1 opens with a warm-up or review step instead of a hook.
- stock-steps: Day 1's steps are the stock Warm up, Model, Guided, Close sequence.
- boilerplate: sentences of 8 or more words that also appear in more than 3 other lessons.
- no-game: no hands-on activity with turns and a way to win.
- teddy: the unit uses Teddy in more than one lesson in three (flagged on each Teddy lesson).
- too-long: more words than the level's budget, not counting reading passages and read-alouds.
- repeated-activity: a hands-on activity name used elsewhere in the same level.

Only the units listed in rewritten.txt (or named on the command line) must be clean; the rest are reported.
"""

from __future__ import annotations

import collections
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "content"
REWRITTEN = Path(__file__).resolve().parent / "rewritten.txt"

# Words a teacher's edition may run to, not counting passages, by level.
BUDGET = {"k1": 2000, "k2": 2300, "k3": 2200, "g1": 2100, "g2": 2100, "g3": 2200, "g4": 2200, "g5": 2200,
          "g6": 2600, "g7": 2700, "g8": 2700}
PASSAGE_HEADINGS = {"Reading passage", "Read-aloud", "Read-alouds"}
# Sentences every lesson of a level is meant to share: format instructions, not lesson text.
SHARED_OK = [
    re.compile(p, re.I)
    for p in [
        r"^it builds toward ",
        r"^\*?an optional harder version for a day",
        r"^read the say lines aloud",
        r"^the she says or does line",
        r"^what research says, in plain words",
        r"^what is on the page \(with answers\)",
        r"^\*source:",
        r"^source:",
        r"^\**mastery:",
        r"^no screen needed",
        r"^you need:",
        r"^show them, then let them do the next one themselves",  # K3 math and phonics Questions to ask, required by tests
        r"ies practice guide ncee",  # research citations
        r"^is teddy right\?$",
        # K1 and K2 record-keeping and session-plan lines: the same format on purpose in every lesson.
        r"^session [ab] \(day n\)",
        r"^session a, first round",
        r"^record (it |each try|what you saw )?(on|as|:)",
        r"^record each try",
        r"^(a skill is |the skill is )?secure (only )?(means|when)",
        r"^a skill is \*?\*?secure",
        r"^unit n is exposure only",
        r"^this is the second format for the mastery check",
        r"^this is one look on one day",
        r"^look for it on two different days",
        r"^it is an early step toward ",
        r"^feelings check-in",
        r"^say: how do you feel",
        r"^if a session runs (past|over) n minutes",
        # K1 and K2 unit routines (each unit's movement game and feelings check-in, kept on purpose).
        r"^sessions a and b\.",
        r"^(say: )?which face is you",
        r"^if she picks sad or mad",
        r"^you look happy",
        r"^two sessions of ",
        r"^feelings faces \(",
        r"^play one minute of ",
        r"^sing .* (with motions|at her current level)",
    ]
]
STOCK = {"warm up", "warm-up", "model", "guided", "guided practice", "independent", "close", "wrap-up"}
GAME_TURN = re.compile(r"\b(on your turn|on each turn|take turns|players?|your turn|each turn|turns?)\b", re.I)
GAME_WIN = re.compile(r"\b(wins?|winner|first to|points?|score|keeps? (the|both|it)|most\b|collects?)\b", re.I)


def sentences(text: str) -> list[str]:
    out = []
    for line in text.split("\n"):
        line = line.strip()
        if not line or line.startswith("#") or line.startswith("|"):
            continue
        line = re.sub(r"^[-*>\d.\s]+", "", line)
        for s in re.split(r"(?<=[.!?])\s+", line):
            s = re.sub(r"[*_>\"“”']", "", s).strip()
            if len(s.split()) >= 8:
                out.append(re.sub(r"\d+", "N", s.lower()))
    return out


def split_sections(text: str) -> dict[str, str]:
    parts = re.split(r"^## (.+?)(?:\s*\{#[a-z0-9-]+\})?\s*$", text, flags=re.M)
    return {parts[i].strip(): parts[i + 1] for i in range(1, len(parts) - 1, 2)}


class Lesson:
    def __init__(self, path: Path):
        self.path = path
        self.id = re.match(r"([a-z0-9]+-[a-z0-9]+-[a-z]\d+)", path.name).group(1)  # type: ignore[union-attr]
        self.level = self.id.split("-")[0]
        self.unit = "-".join(self.id.split("-")[:2])
        self.text = path.read_text(encoding="utf-8")
        self.sections = split_sections(self.text)
        body = "\n".join(v for k, v in self.sections.items() if k not in PASSAGE_HEADINGS)
        self.words = len(body.split())
        self.sentences = sentences(body)
        # One "Is Teddy right?" question in Questions to ask is part of the K3 format; Teddy elsewhere counts.
        self.teddy = "Teddy" in "\n".join(v for k, v in self.sections.items() if k not in PASSAGE_HEADINGS and k != "Questions to ask")
        day1 = next((v for k, v in self.sections.items() if k.startswith("Day 1") or k == "Teach it"), "")
        self.steps = [
            re.sub(r"\s*\(.*$", "", m.group(1)).split(":")[0].strip().lower()
            for m in re.finditer(r"^### (?:Step )?\d+\.\s*(.+)$", day1, re.M)
        ]
        hands = next((v for k, v in self.sections.items() if k.lower().startswith("hands-on")), "")
        self.activities = [
            (re.sub(r"\s*\(\d.*$", "", a.split("\n", 1)[0]).strip(), a)
            for a in re.split(r"^### ", hands, flags=re.M)[1:]
        ]
        self.flags: list[str] = []


def load() -> list[Lesson]:
    return [Lesson(p) for p in sorted(CONTENT.glob("*/units/*/lessons/*.md"))]


def analyze(lessons: list[Lesson]) -> None:
    seen: dict[str, set[str]] = collections.defaultdict(set)
    for l in lessons:
        for s in set(l.sentences):
            seen[s].add(l.id)
    by_unit: dict[str, list[Lesson]] = collections.defaultdict(list)
    names: dict[tuple[str, str], set[str]] = collections.defaultdict(set)
    for l in lessons:
        by_unit[l.unit].append(l)
        for name, _ in l.activities:
            names[(l.level, name.lower())].add(l.id)
    for l in lessons:
        hook_next = len(l.steps) > 1 and l.steps[1].startswith("hook")
        # K3 phonics (k3-f) runs a fixed six-part routine on purpose (k3routine.test.ts), so its step names are exempt.
        routine = re.match(r"k3-f\d", l.id) is not None
        if l.steps and re.match(r"(warm[ -]?up|review|quick review)\b", l.steps[0]) and not hook_next and not routine:
            l.flags.append("warm-up-first")
        if len(l.steps) >= 4 and sum(s in STOCK for s in l.steps) >= len(l.steps) - 1:
            l.flags.append("stock-steps")
        shared = [s for s in set(l.sentences) if len(seen[s]) > 4 and not any(p.search(s) for p in SHARED_OK)]
        if shared:
            l.flags.append(f"boilerplate:{len(shared)}")
        if l.activities and not any(GAME_TURN.search(a) and GAME_WIN.search(a) for _, a in l.activities):
            l.flags.append("no-game")
        if l.words > BUDGET.get(l.level, 2200):
            l.flags.append(f"too-long:{l.words}")
        for name, _ in l.activities:
            if len(names[(l.level, name.lower())]) > 1:
                l.flags.append(f"repeated-activity:{name}")
    for unit, ls in by_unit.items():
        if sum(l.teddy for l in ls) * 3 > len(ls) + 0:
            for l in ls:
                if l.teddy:
                    l.flags.append("teddy")


def matches(l: Lesson, targets: list[str]) -> bool:
    return any(l.id == t or l.unit == t or l.level == t or l.id.startswith(t + "-") for t in targets)


def shared_examples(lessons: list[Lesson], l: Lesson) -> list[str]:
    seen = collections.Counter(s for x in lessons for s in set(x.sentences))
    return [s for s in set(l.sentences) if seen[s] > 4 and not any(p.search(s) for p in SHARED_OK)][:3]


def main(argv: list[str]) -> int:
    lessons = load()
    analyze(lessons)
    if "--lessons" in argv:
        targets = [a for a in argv[1:] if not a.startswith("--")]
        for l in lessons:
            if matches(l, targets):
                print(f"{l.id:12} {l.words:5}w  {' '.join(l.flags) or 'clean'}")
                if "-v" in argv:
                    for s in shared_examples(lessons, l):
                        print(f"{'':20}repeated: {s[:100]}")
        return 0
    if "--strict" in argv:
        targets = [a for a in argv[1:] if not a.startswith("--")]
        if not targets and REWRITTEN.exists():
            targets = [t.strip() for t in REWRITTEN.read_text().split() if t.strip() and not t.startswith("#")]
        bad = [l for l in lessons if matches(l, targets) and l.flags]
        for l in bad:
            print(f"{l.path.relative_to(ROOT)}: {' '.join(l.flags)}")
        n = sum(matches(l, targets) for l in lessons)
        print(f"{n - len(bad)} of {n} lessons in {len(targets)} targets are clean")
        return 1 if bad else 0
    print(f"{'level':6} {'lessons':>7} {'clean':>6} {'warmup':>7} {'stock':>6} {'boiler':>7} {'no-game':>8} {'teddy':>6} {'long':>5} {'avg words':>9}")
    for level in sorted({l.level for l in lessons}, key=lambda x: (x[0] != "k", x)):
        ls = [l for l in lessons if l.level == level]
        c = lambda f: sum(any(x.startswith(f) for x in l.flags) for l in ls)  # noqa: E731
        print(
            f"{level:6} {len(ls):7} {sum(not l.flags for l in ls):6} {c('warm-up-first'):7} {c('stock-steps'):6} "
            f"{c('boilerplate'):7} {c('no-game'):8} {c('teddy'):6} {c('too-long'):5} {sum(l.words for l in ls) // len(ls):9}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
