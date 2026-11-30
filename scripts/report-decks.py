"""Copy the app's flashcard counts per syllabus topic into lib/report-decks.json,
for the monthly report's study plan. Run from site/ after the app's decks change."""
import glob, json

LEVELS = {"O Level / IGCSE": ["IGCSE and O Level"], "AS and A Level": ["AS", "A2"]}
out = {}
for f in sorted(glob.glob("../mobile-1.2/src/data/decks/*.json")):
    d = json.load(open(f))
    for level in LEVELS[d["level"]]:
        out[f"{d['subject']}|{level}"] = {k: len(v) for k, v in d["topics"].items() if v}
json.dump(out, open("lib/report-decks.json", "w"), separators=(",", ":"), sort_keys=True)
print(f"{len(out)} decks written")
