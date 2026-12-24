"""Replace string values in a lesson JSON file without reformatting it.

    python3 -I tools/quality/replace_text.py <file.json> <old> <new> [<old> <new> ...]

Each <old> is a whole JSON string value (as the parsed text, not JSON-escaped). It must appear exactly once
in the file. The file's layout is kept as it is, and the result must still parse.
"""

import json
import sys


def main(argv: list[str]) -> int:
    if len(argv) < 4 or len(argv) % 2 != 0:
        print(__doc__)
        return 2
    path = argv[1]
    text = open(path, encoding="utf-8").read()
    for old, new in zip(argv[2::2], argv[3::2]):
        a = json.dumps(old, ensure_ascii=False)
        b = json.dumps(new, ensure_ascii=False)
        n = text.count(a)
        if n != 1:
            print(f"{path}: {a} appears {n} times, expected 1", file=sys.stderr)
            return 1
        text = text.replace(a, b)
    json.loads(text)
    open(path, "w", encoding="utf-8").write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
