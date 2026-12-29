#!/usr/bin/env python3
"""
Adds the lowest mark for each grade on each paper (the "component" table) from
Cambridge's grade threshold PDFs to the g block of lib/past-paper-meta.json, so
nobody types a number by hand. Used on results day: seo/results-day-runbook.md.

  python3 scripts/add-paper-minimums.py <pdf> [more.pdf ...]           shows what it read, changes nothing
  python3 scripts/add-paper-minimums.py <pdf> [more.pdf ...] --write   adds it
  python3 scripts/add-paper-minimums.py --verify                       checks the marks held against the PDFs on this Mac

Run from the site folder. The PDFs are read by the project's own reader,
../tools/htlib/thresholds.py. A series already held with other numbers is never
overwritten: it stops and says so.
"""
import json
import re
import sys
from pathlib import Path

sys.dont_write_bytecode = True
SITE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SITE.parent / "tools"))
from htlib.thresholds import PAPERS, parse_pdf, pdf_text  # noqa: E402

META = SITE / "lib" / "past-paper-meta.json"
LETTER = {"March": "m", "June": "s", "November": "w"}
CODES = {"7707", "2281", "7115", "0452", "0455", "0450", "9706", "9708", "9609", "0264", "7081"}


def papers_in(pdf, info):
    """{"12": [30, 23, ...]}. In some PDFs the names come out in one line after the numbers, in the same order."""
    if info["components"]:
        return {pv: [c["max"]] + c["grades"] for pv, c in info["components"].items()}
    table = pdf_text(pdf).split("Grade A* does not exist")[0]
    rows = [[int(n) for n in line.split()] for line in table.splitlines() if re.match(r"^\d+( \d+){5,7}$", line.strip())]
    names = re.findall(r"Component (\d{2})\b", table)
    return dict(zip(names, rows)) if rows and len(names) == len(rows) else {}


def read(pdf):
    """("0452_w25", [letters, {"12": [35, 23, ...]}]) from one PDF, or a plain reason it cannot be used."""
    info = parse_pdf(pdf)
    if info["code"] not in CODES or not info["session"]:
        raise SystemExit("%s: cannot tell the syllabus or the series" % pdf)
    month, year = info["session"].split()
    letters = list("ABCDEFG") if info["code"].startswith("0") else list("ABCDE")
    rows = {}
    for pv, (top, *marks) in sorted(papers_in(pdf, info).items()):
        held = [m for m in marks if m is not None]
        if len(marks) != len(letters) or not held or held[0] > top or any(a < b for a, b in zip(held, held[1:])):
            raise SystemExit("%s: paper %s does not read cleanly: %s" % (pdf, pv, [top] + marks))
        rows[pv] = [top] + marks
    if not rows:
        raise SystemExit("%s: no table of papers found" % pdf)
    return "%s_%s%s" % (info["code"], LETTER[month], year[2:]), [letters, rows]


def main(args):
    text = META.read_text(encoding="utf-8")
    meta = json.loads(text)
    dump = lambda m: json.dumps(m, separators=(",", ":"), ensure_ascii=False)
    if dump(meta) != text.rstrip("\n"):
        raise SystemExit("%s is not written the way this script writes it. Nothing changed." % META.name)
    held = meta["g"]

    if args == ["--verify"]:
        papers = wrong = files = 0
        seen = set()
        for pdf in sorted(PAPERS.rglob("*_gt.pdf")):
            key = pdf.stem[:-3]
            if key not in held or key in seen:
                continue
            seen.add(key)
            files += 1
            found = papers_in(pdf, parse_pdf(pdf))
            for pv, row in held[key][1].items():
                papers += 1
                if found.get(pv) != row:
                    wrong += 1
                    print("DIFFERENT %s/%s: held %s, PDF %s" % (key, pv, row, found.get(pv)))
        print("%d papers in %d PDFs checked, %d different. Series held with no PDF here: %s" % (papers, files, wrong, ", ".join(sorted(set(held) - seen)) or "none"))
        return 1 if wrong else 0

    write = "--write" in args
    pdfs = [a for a in args if a != "--write"]
    if not pdfs or any(a.startswith("-") for a in pdfs):
        print(__doc__)
        return 1
    for pdf in pdfs:
        key, block = read(pdf)
        print("%s  letters %s" % (key, " ".join(block[0])))
        for pv, row in block[1].items():
            print("  paper %s  out of %d: %s" % (pv, row[0], " ".join("none" if m is None else str(m) for m in row[1:])))
        if key in held and held[key] != block:
            raise SystemExit("%s is already held with other numbers. Nothing changed." % key)
        held[key] = block
    if write:
        META.write_text(dump(meta) + ("\n" if text.endswith("\n") else ""), encoding="utf-8")
        print("Added to %s." % META.relative_to(SITE))
    else:
        print("Nothing changed. Compare these with the PDF, then run it again with --write.")
    return 0


sys.exit(main(sys.argv[1:]))
