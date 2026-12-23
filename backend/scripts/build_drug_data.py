"""Rebuilds the generated files in app/data from their original sources.

    python scripts/build_drug_data.py --ndfrt NDF-RT_XML.zip --brands indian_medicine_data.csv

You only need this to update the data; the results are committed. Where to get
the two inputs, and their licences: app/data/SOURCES.md.
"""

import argparse
import csv
import io
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.services.ingredients import JOINER, canonical_ingredient, clean_brand  # noqa: E402

DATA = Path(__file__).resolve().parent.parent / "app" / "data"
# The VA uses two levels. We never invent a "contraindicated" or "minor" from them.
SEVERITY = {"Critical": "major", "Significant": "moderate"}
RANK = {"moderate": 1, "major": 2}

PAIR_A, PAIR_B = "C28014424378796", "C28022918810072"  # links from an interaction to its two ingredients


def va_pairs(xml_zip: Path) -> dict[tuple[str, str], str]:
    names: dict[str, str] = {}
    raw: list[tuple[str, str, str]] = []
    skipped = defaultdict(int)
    with zipfile.ZipFile(xml_zip) as z:
        member = next(n for n in z.namelist() if n.endswith("_TDE.xml"))
        for line in io.TextIOWrapper(z.open(member), encoding="utf-8"):
            if not line.startswith("<conceptDef>"):
                continue
            name, code = re.match(r"<conceptDef><name>(.*?)</name><code>(.*?)</code>", line).groups()
            names[code] = name
            if not name.endswith("[VA Drug Interaction]"):
                continue
            severity = re.search(r"<name>C60</name><value>([^<]+)<", line)
            status = re.findall(r"<value>\d+\^\d+\^(\w+)<", line)
            a = re.search(rf"<name>{PAIR_A}</name><value>([^<]+)<", line)
            b = re.search(rf"<name>{PAIR_B}</name><value>([^<]+)<", line)
            if not (severity and a and b):
                skipped["not a pair"] += 1
            elif status and status[-1] != "Active":
                skipped["withdrawn by the VA"] += 1
            else:
                raw.append((a[1], b[1], SEVERITY[severity[1]]))
    pairs: dict[tuple[str, str], str] = {}
    for a, b, severity in raw:
        key = tuple(sorted(canonical_ingredient(re.sub(r"\s*\[[^\]]*\]$", "", names[c])) for c in (a, b)))
        if key[0] == key[1]:
            skipped["same ingredient after removing salts"] += 1
            continue
        # Two salts of one drug can be graded differently. Keep the more serious grade.
        if RANK[severity] > RANK.get(pairs.get(key, ""), 0):
            pairs[key] = severity
    print(f"VA: {len(raw)} active pairs -> {len(pairs)} after merging salts; skipped {dict(skipped)}")
    return pairs


def brands(path: Path) -> dict[str, set[str]]:
    """brand -> the ingredient lists sold under it. More than one means the name alone is not enough."""
    found: dict[str, set[str]] = defaultdict(set)
    heads: dict[str, set[str]] = defaultdict(set)
    rows = 0
    with open(path, encoding="utf-8", newline="") as f:
        csv.field_size_limit(10**9)
        for row in csv.DictReader(f):
            rows += 1
            parts = [re.sub(r"\s*\([^()]*\)\s*$", "", row[c]).strip() for c in ("short_composition1", "short_composition2")]
            ingredients = sorted({canonical_ingredient(p) for p in parts if p})
            brand = clean_brand(row["name"])
            if not ingredients or len(brand) < 3 or brand.isdigit():
                continue
            text = JOINER.join(ingredients)
            found[brand].add(text)
            head = re.split(r" (?=\d)", brand)[0]
            if head != brand and len(head) >= 3:
                heads[head].add(text)
    # "Dolo" alone stands for every "Dolo <number>".
    for head, texts in heads.items():
        found[head] |= texts
    print(f"Brands: {rows} products -> {len(found)} names, {sum(len(v) > 1 for v in found.values())} ambiguous")
    return found


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--ndfrt", type=Path, required=True)
    args.add_argument("--brands", type=Path, required=True)
    opts = args.parse_args()

    with open(DATA / "va_interactions.csv", "w", encoding="utf-8", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["drug_a", "drug_b", "severity"])
        out.writerows([a, b, s] for (a, b), s in sorted(va_pairs(opts.ndfrt).items()))
    with open(DATA / "india_brands.csv", "w", encoding="utf-8", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["brand", "ingredients"])
        out.writerows([name, "|".join(sorted(texts))] for name, texts in sorted(brands(opts.brands).items()))


if __name__ == "__main__":
    main()
