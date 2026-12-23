"""Measures how often MediSense misses, and how often it is wrong. Run it before and after a data change.

    python scripts/measure_coverage.py --exams folder_with_the_three_lists

The FDA label pairs are the fair exam: nobody looked at them while building the
data. The ONC high-priority list shaped app/data/class_rules.json, so a good score
there only shows that the rules work. Where to download the lists:
app/data/SOURCES.md. Without --exams only the brand and spelling checks run.
"""

import argparse
import csv
import random
import re
import sys
from collections import Counter
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "app" / "data"
sys.path.insert(0, str(ROOT))

from app.services.interaction_engine import Medicine, check  # noqa: E402
from app.services.normalization_service import indian_brands  # noqa: E402
from app.services.normalization_service import normalize_medicine_name  # noqa: E402

SEED = 7


@lru_cache
def in_use() -> frozenset[str]:
    """Medicines a user could be taking now: on a current US label, or sold in India.

    Many pairs in the exams are between medicines that were withdrawn years ago
    (astemizole, cisapride) or are never dispensed to a patient (cocaine, sevoflurane).
    Missing those costs no user anything, so they are counted apart.
    """
    with open(DATA / "label_interactions.csv", encoding="utf-8", newline="") as f:
        names = {r["label_drug"] for r in csv.DictReader(f)}
    for lists in indian_brands().values():
        for text in lists:
            names.update(text.split(" + "))
    return frozenset(names)


def resolve(name: str) -> tuple[str, str]:
    match = normalize_medicine_name(name)
    return match.confidence, match.generic_name


def severity(a: str, b: str) -> str:
    """What a user would see for this pair: a severity, "none found" or "not assessed"."""
    meds = []
    for name in (a, b):
        confidence, generic = resolve(name)
        meds.append(Medicine(name, generic, confidence != "unknown"))
    result = check(meds)
    if result.findings:
        return result.findings[0].severity
    return "not assessed" if result.not_assessed else "none found"


def onc_high(folder: Path) -> set[frozenset[str]]:
    with open(folder / "ONC_High_Priority_Mapped.csv", encoding="utf-8-sig") as f:
        rows = [line.strip().split("$") for line in f if line.strip()]
    return {frozenset((r[0].lower(), r[2].lower())) for r in rows}


def onc_low(folder: Path) -> set[frozenset[str]]:
    with open(folder / "ONC_Non_Interuptive_List_Mapped_Formatted.csv", encoding="utf-8-sig", newline="") as f:
        return {frozenset((r[2].lower(), r[7].lower())) for r in csv.reader(f) if len(r) > 7}


def nlm_labels(folder: Path) -> set[frozenset[str]]:
    """Drug pairs that US National Library of Medicine staff marked in FDA labels. Never used to tune the data."""
    with open(folder / "NLMCorpus_Mapped.csv", encoding="utf-8-sig") as f:
        rows = [line.strip().split("$") for line in f if line.strip()]
    return {
        frozenset((r[0].lower(), r[3].lower())) for r in rows if r[1] == r[4] == "Drug" and r[6] == "true"
    }


def typo(word: str, rng: random.Random) -> str:
    """One slip: a letter dropped, doubled, swapped with the next one, or replaced."""
    spots = [i for i, ch in enumerate(word) if ch.isalpha() and i > 0]
    i, letters = rng.choice(spots), "abcdefghijklmnopqrstuvwxyz"
    return {
        "drop": word[:i] + word[i + 1 :],
        "double": word[:i] + word[i] + word[i:],
        "swap": word[: i - 1] + word[i] + word[i - 1] + word[i + 1 :],
        "replace": word[:i] + rng.choice(letters) + word[i + 1 :],
    }[rng.choice(["drop", "double", "swap", "replace"])]


def show(title: str, counts: Counter) -> None:
    total = sum(counts.values())
    print(f"\n{title} ({total})")
    for label, n in counts.most_common():
        print(f"  {label:<44}{n:>6}  {n / total:6.1%}")


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--exams", type=Path)
    args.add_argument("--list-problems", action="store_true")
    opts = args.parse_args()
    problems: list[str] = []

    if opts.exams:
        for title, pairs in (
            ("ONC high-priority pairs: found?", onc_high(opts.exams)),
            ("ONC low-priority pairs: how loud are we?", onc_low(opts.exams)),
            ("FDA label pairs marked by the NLM: found?", nlm_labels(opts.exams)),
        ):
            counts, counts_in_use = Counter(), Counter()
            for pair in sorted(pairs, key=sorted):
                if len(pair) == 2:
                    seen = severity(*sorted(pair))
                    counts[seen] += 1
                    if pair <= in_use():
                        counts_in_use[seen] += 1
                    if title.startswith("ONC high") and seen == "none found" and pair <= in_use():
                        problems.append("missed: " + " + ".join(sorted(pair)))
            show(title, counts)
            show(title + " [only medicines in use today]", counts_in_use)

    with open(ROOT / "benchmarks" / "indian_brands.csv", encoding="utf-8", newline="") as f:
        expected = {r["brand"]: set(r["ingredients"].split(" + ")) for r in csv.DictReader(f)}
    counts = Counter()
    for brand, truth in expected.items():
        match = normalize_medicine_name(brand)
        got = set(match.generic_name.split(" + "))
        if match.confidence == "unknown":
            label = "unknown (reported as not assessed)"
        elif got == truth:
            label = "right"
        elif got < truth:
            label = "incomplete, user is told" if getattr(match, "note", None) else "INCOMPLETE, SILENT"
        else:
            label = "WRONG"
        counts[label] += 1
        if label != "right":
            problems.append(f"{label}: {brand} -> {match.generic_name} {match.reason or ''}")
    show("Common Indian brands", counts)

    rng, counts = random.Random(SEED), Counter()
    for brand, truth in expected.items():
        if resolve(brand)[0] == "unknown":
            continue
        want = resolve(brand)[1]
        for _ in range(8):
            wrong_name = re.sub(r"^[A-Za-z]+", lambda m: typo(m[0].lower(), rng), brand)
            if wrong_name.lower() == brand.lower():
                continue
            confidence, got = resolve(wrong_name)
            if confidence == "unknown":
                label = "unknown (reported as not assessed)"
            elif got == want:
                label = "right"
            else:
                label = "wrong, but the user must confirm it" if confidence == "fuzzy" else "WRONG, SILENT"
                problems.append(f"{label}: {wrong_name} -> {got}, meant {brand}")
            counts[label] += 1
    show("Brands with one spelling mistake", counts)

    if opts.list_problems:
        print("\n" + "\n".join(problems))


if __name__ == "__main__":
    main()
