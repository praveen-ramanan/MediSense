"""Builds app/data/label_interactions.csv from US drug labels (openFDA, CC0).

    python scripts/build_label_data.py --labels folder_with_the_openfda_zips

No AI is used. A pair is kept only when the label of one medicine names the other,
or its group, in the interactions or contraindications section, in a sentence that
does not say "no effect". The sentence is stored, so every result can be checked.
Where to get the zips: app/data/SOURCES.md.
"""

import argparse
import csv
import json
import re
import sys
import zipfile
from collections import defaultdict
from collections.abc import Iterator
from functools import lru_cache
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from app.services.ingredients import JOINER, SALTS, aliases, canonical_ingredient  # noqa: E402

DATA = ROOT / "app" / "data"
SECTIONS = ("drug_interactions", "contraindications")
QT_SECTIONS = (*SECTIONS, "boxed_warning", "warnings_and_cautions")
RANK = {"moderate": 1, "major": 2, "contraindicated": 3}
LABELS_PER_DRUG = 3  # the newest ones with different text
# A medicine whose own label says it can lengthen the heart's QT interval.
QT_RISK = re.compile(r"QT(?:c)? (?:interval )?prolong|prolong(?:s|ation of)? the QT|torsade", re.I)
NO_CUE = re.compile(
    r"increas|decreas|reduc|risk|avoid|monitor|caution|contraindicat|potentiat|enhanc|inhibit|induc|prolong|elevat|"
    r"lower|diminish|toxic|adjust|not recommended|should|interfer|impair|additive|exacerbat|greater|bleeding|affect|"
    r"alter|interact|attenuat|block|antagoni|worsen|cause|raise|dose|serious|severe|↑|↓|do not|delay|concentration|"
    r"effect|clearance|absorption|loss|counteract|synerg|hypo|hyper|depress|syndrome|not be (?:given|used|taken)",
    re.I,
)
PASSAGE = 500  # how much text around a mention is read
QUOTE = 320
QT_RULE_TITLE = "Two medicines that affect heart rhythm"
QT_LABELS_NEEDED = 3  # how many labels must name a medicine in such a sentence before we believe it

HYDRATE = re.compile(
    r"\s+(?:anhydrous|(?:mono|di|tri|hemi|sesqui)?hydrate|dimaleate|dimesylate|hydrogen|dinitrate dihydrate|chloride)$"
)
# Words that name a medicine but usually mean a lab value, a food or the body's own hormone in a label.
NOT_A_MENTION = {
    "alcohol", "water", "oxygen", "sodium", "potassium", "calcium", "magnesium", "iron", "zinc", "glucose",
    "dextrose", "lactose", "urea", "histamine", "testosterone", "hydrocortisone", "estradiol", "progesterone",
    "epinephrine", "norepinephrine", "dopamine", "serotonin", "melatonin", "cholesterol", "albumin", "creatinine",
    "gold", "silver", "copper", "aluminum", "fluoride", "phosphate", "chloride", "nitrogen", "carbon dioxide",
    "thrombin", "sodium chloride", "saline", "electrolytes", "benzyl alcohol", "sorbitol", "dimethyl", "elemental iron", "amino acids", "angiotensin ii", "sulfur", "nitric oxide", "hyaluronidase", "secretin", "glycine", "starch",
    *SALTS.split("|"),
}  # fmt: skip
MAO_INHIBITORS = {
    "isocarboxazid", "phenelzine", "selegiline", "tranylcypromine", "rasagiline", "safinamide", "linezolid",
    "methylene blue", "procarbazine",
}  # fmt: skip
# HIV medicines that are given together on purpose. Their labels list what clashes with the combination.
BOOSTERS = {"ritonavir", "cobicistat"}
BOOSTED = {"atazanavir", "darunavir", "fosamprenavir", "indinavir", "lopinavir", "saquinavir", "tipranavir"}
# Partners of one treatment, or two forms of one medicine.
SAME_TREATMENT = [
    {"carbidopa", "levodopa"}, {"benserazide", "levodopa"}, {"sulfamethoxazole", "trimethoprim"},
    {"cabotegravir", "rilpivirine"}, {"fosphenytoin", "phenytoin"}, {"isavuconazole", "isavuconazonium"},
]  # fmt: skip
NO_EFFECT = re.compile(
    r"\bno (?:\w+[ -]){0,6}?(?:effect|effects|change|changes|interaction|interactions|difference|differences|influence|"
    r"impact|evidence|adjustment|adjustments|information|data|alteration|increase|decrease|studies)\b"
    r"|\b(?:did|does|do|was|were|is|are|has|have|had|would|will|may|can)(?: not|n't) (?:\w+ ){0,3}?"
    r"(?:affect|affected|alter|altered|change|changed|influence|influenced|modify|interact|expected|anticipated|likely|"
    r"require|required|necessary|needed|studied|evaluated|known|established|cause|result|impact|inhibit|induce|potentiate|"
    r"observed|significant|significantly|appear|seen|increase|decrease|displace|interfere|differ|clinically)\b"
    r"|\bunlikely\b|\bneither\b|\blittle or no\b|\bwithout (?:\w+ ){0,3}?(?:affecting|adjustment|interaction|effect|change)"
    r"|\bminimal(?:ly)? (?:effect|affect|change)|\b(?:can|may) be (?:safely )?(?:co-?administered|given|used|taken) (?:with|together|concomitantly)"
    r"|\bwithout evidence\b|\bno study\b|\bstudies (?:\w+ ){0,6}?conducted with\b|\bconcomitant medications (?:besides|were|included)"
    r"|\bcombination therapy with\b|\bwhen used in combination\b|\bfor whom\b|\balso apply\b|\bbe treated with\b"
    r"|\brefer to\b|\bsee contraindications\b|\balso has drug interactions\b|\bused concurrently\b|\bfailed to\b|\bcompatible with\b|\bincompatible\b|\bunaffected\b|\bunchanged\b|\bnot (?:clinically|statistically)\b|\bnot to (?:affect|alter|interact)\b",
    re.I,
)
OTHER_WARNING = re.compile(r"confirmatory test|false[- ]positive|trimester|malformation|hypersensitiv|allerg|anaphyla|asthma|urticaria|angioedema", re.I)
INSTEAD = re.compile(r"\b(?:alternatives?|instead|unlike|in contrast|rather than|substitut\w+|switch\w* to)\b", re.I)
TOGETHER = re.compile(
    r"concomitant|concurrent|co-?admin|combin|together|simultaneous|taking|receiving|treated with|use of|use with|"
    r"used with|within \d+ (?:days|hours|weeks)|administered with",
    re.I,
)
EXAMPLES = re.compile(r"e\.\s?g\.|such as|includ|for example|examples|:", re.I)
CONTRA = re.compile(r"\bcontraindicated\b|\bcontraindication\b", re.I)
ONLY_SOME = re.compile(r"\bexcept|\bdiabetes|\bdiabetic|arterial hypertension|\bonly\b|\bPAH\b|neonat|infant|pediatric|children", re.I)
SERIOUS = re.compile(
    r"\bavoid|should not be|not recommended|\bdo not\b(?! exceed)|must not|life[- ]threatening|\bfatal|\bdeath|\bserious|\bsevere(?! renal| hepatic| kidney| liver| or| impairment)|"
    r"torsade|serotonin syndrome|respiratory depression|rhabdomyolysis|hypertensive cris",
    re.I,
)
SENTENCE = re.compile(r"(?<!e\.g\.)(?<!i\.e\.)(?<!\bvs\.)(?<!\bDr\.)(?<!\bSt\.)(?<=[.;•])\s+(?=[A-Z(\d•\[])|(?:(?<=\d\))|(?<=\d \)))\s+(?=[A-Z])")
WORD = re.compile(r"[a-z0-9]+(?:[-'][a-z0-9]+)*")


@lru_cache
def known_ingredients() -> frozenset[str]:
    """Names the app already uses, from the VA list and the Indian brand list."""
    with open(DATA / "va_interactions.csv", encoding="utf-8", newline="") as f:
        known = {r[c] for r in csv.DictReader(f) for c in ("drug_a", "drug_b")}
    with open(DATA / "india_brands.csv", encoding="utf-8", newline="") as f:
        return frozenset(known | {i for r in csv.DictReader(f) for t in r["ingredients"].split("|") for i in t.split(JOINER)})


@lru_cache(maxsize=None)
def drug_name(raw: str) -> str:
    """One name per medicine: "candesartan cilexetil" in a label is "candesartan" in the app."""
    name = canonical_ingredient(raw)
    if name in known_ingredients():
        return name
    while HYDRATE.search(name):
        shorter = canonical_ingredient(HYDRATE.sub("", name))
        if shorter in NOT_A_MENTION or shorter == name:  # "sodium chloride" is the medicine itself
            break
        name = shorter
    head = name.split(" ")[0]
    if len(head) > 6 and head in known_ingredients() and head not in NOT_A_MENTION | {"insulin", "interferon"}:
        return head
    return name


def read_zip(path: Path) -> list[dict]:
    """Prescription labels with one active ingredient. A combination's label does not say which ingredient reacts."""
    kept = []
    with zipfile.ZipFile(path) as z:
        for record in json.loads(z.read(z.namelist()[0]))["results"]:
            fda = record.get("openfda", {})
            drugs = {drug_name(s) for s in fda.get("substance_name", [])}
            if (
                len(drugs) == 1
                and "HUMAN PRESCRIPTION DRUG" in fda.get("product_type", [])
                and record.get("drug_interactions")
            ):
                kept.append(
                    {
                        "drug": drugs.pop(),
                        "date": record.get("effective_time", ""),
                        "id": record["set_id"],
                        **{s: re.sub(r"\s+", " ", " ".join(record.get(s, []))) for s in SECTIONS},
                        "qt": qt_sentences(record),
                    }
                )
    return kept


def qt_sentences(record: dict) -> list[str]:
    """Sentences anywhere on the label about lengthening the heart's QT interval."""
    text = " ".join(re.sub(r"\s+", " ", " ".join(record.get(s, []))) for s in QT_SECTIONS)
    return [s for s in SENTENCE.split(text) if QT_RISK.search(s) and len(s) < 400]


def lengthens_qt(label: dict) -> bool:
    """This medicine's own label warns that it can disturb the heart's rhythm."""
    first_word = re.escape(label["drug"].split(" ")[0])
    return any(re.search(rf"\b{first_word}\b", s, re.I) for s in label["qt"])


def newest(labels: list[dict]) -> list[dict]:
    chosen: list[dict] = []
    for label in sorted(labels, key=lambda r: (r["date"], r["id"]), reverse=True):
        if all(label["drug_interactions"] != c["drug_interactions"] for c in chosen):
            chosen.append(label)
        if len(chosen) == LABELS_PER_DRUG:
            break
    return chosen


def vocabulary(drugs: set[str]) -> dict[str, list[tuple[str, str]]]:
    """phrase -> the medicines it stands for, with the group name when the phrase is a group."""
    known = drugs | known_ingredients()
    phrases = {d: [(d, "")] for d in known if len(d) > 4 and d not in NOT_A_MENTION}
    phrases |= {a: [(d, "")] for a, d in aliases().items() if d in known and len(a) > 4 and d not in NOT_A_MENTION}
    for g in json.loads((DATA / "label_groups.json").read_text(encoding="utf-8")):
        phrases |= {w: [(m, g["group"]) for m in g["members"]] for w in g["words"]}
    return phrases


def mentions(sentence: str, phrases: dict) -> Iterator[tuple[int, int, str, str]]:
    words = [(m.start(), m.end()) for m in WORD.finditer(sentence.lower())]
    low, i = sentence.lower(), 0
    while i < len(words):
        for n in (5, 4, 3, 2, 1):  # the longest phrase wins: "coumarin anticoagulants" before "anticoagulants"
            if i + n <= len(words) and (found := phrases.get(low[words[i][0] : words[i + n - 1][1]])):
                for drug, group in found:
                    yield words[i][0], words[i + n - 1][1], drug, group
                i += n - 1
                break
        i += 1


def around(text: str, start: int, end: int, size: int) -> str:
    """The text near one mention, cut at word borders. Tables arrive as one endless sentence."""
    if len(text) <= size:
        return text.strip()
    left = max(0, min(start - (size - (end - start)) // 2, len(text) - size))
    right = min(len(text), left + size)
    cut = text[left:right]
    if left:
        cut = "… " + cut.split(" ", 1)[-1]
    return cut.rsplit(" ", 1)[0] + " …" if right < len(text) else cut


def grade(section: str, passage: str, near: str, in_table: bool, about_mao: bool) -> str | None:
    if section == "contraindications" or CONTRA.search(near):
        # "X or Y must not be taken with MAO inhibitors" says nothing about X with Y.
        if not TOGETHER.search(passage) or ("mao" in passage.lower() or "monoamine" in passage.lower()) and not about_mao:
            return None
        if ONLY_SOME.search(passage):
            return "major"  # forbidden for some people, not for everyone
        # In a flattened table the word may belong to the row above, so we do not claim "contraindicated".
        return "major" if in_table and section != "contraindications" else "contraindicated"
    return "major" if SERIOUS.search(near) else "moderate"


def pairs_in(label: dict, phrases: dict) -> Iterator[tuple[str, dict]]:
    for section in SECTIONS:
        for sentence in SENTENCE.split(label[section]):
            found = list(mentions(sentence, phrases))
            in_table = len(sentence) > QUOTE or len(re.findall("[↑↓↔]", sentence)) > 1
            named = {drug for _, _, drug, group in found if not group}
            for start, end, other, group in found:
                pair = {label["drug"], other}
                if len(pair) == 1 or pair in SAME_TREATMENT or pair & BOOSTERS and pair & BOOSTED:
                    continue
                passage = around(sentence, start, end, PASSAGE)
                if re.search(r"\b(?:like|as with) (?:all )?other $", sentence[max(0, start - 20) : start], re.I):
                    continue  # "like other NSAIDs, X may ..." describes X
                if re.match(r"[ -](?:antagonist|withdrawal|overdose|dependen|use disorder|addict)", sentence[end:], re.I):
                    continue  # "opioid antagonist" is not an opioid
                if group:
                    members = {d for s, e, d, g in found if (s, e, g) == (start, end, group)}
                    # "ACE inhibitors, including captopril" in the captopril label is about captopril itself.
                    if label["drug"] in members and not re.search(r"\b(?:an)?other\b", sentence[max(0, start - 30) : start], re.I):
                        continue
                    # "warfarin ... enhanced anticoagulant effect" is about warfarin, not about every blood thinner.
                    # Three or more members in one sentence are examples of the group.
                    if 0 < len(members & named) < 3 and other not in named and not EXAMPLES.search(sentence[max(0, start - 60) : end + 60]):
                        continue
                # In a flattened table only the words next to the name belong to its row.
                near = sentence[max(0, start - 100) : end + 150] if in_table else passage
                if NO_EFFECT.search(passage) or OTHER_WARNING.search(passage) or INSTEAD.search(passage):
                    continue
                # A sentence with no word of effect or advice is a list or a leftover, not a warning.
                if not NO_CUE.search(passage):
                    continue
                if severity := grade(section, passage, near, in_table, bool(pair & MAO_INHIBITORS)):
                    yield other, {
                        "severity": severity,
                        "group": group,
                        "label_drug": label["drug"],
                        "label_id": label["id"],
                        "label_date": label["date"],
                        "quote": around(sentence, start, end, QUOTE),
                    }


def main() -> None:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--labels", type=Path, required=True)
    opts = args.parse_args()

    by_drug: dict[str, list[dict]] = defaultdict(list)
    qt: set[str] = set()
    with Pool(2) as pool:  # each zip needs about 3 GB of memory while it is read
        for labels in pool.imap(read_zip, sorted(opts.labels.glob("*.zip"))):
            for label in labels:
                by_drug[label["drug"]].append(label)
                if lengthens_qt(label):
                    qt.add(label["drug"])
    write(by_drug)
    phrases = vocabulary(set(by_drug))
    named = qt_named_by_others((label for labels in by_drug.values() for label in labels), phrases)
    print(f"Heart rhythm: {len(qt)} medicines warn about themselves, {len(named - qt)} more are named by others")
    write_qt_group(qt | named)


def qt_named_by_others(labels: Iterator[dict], phrases: dict) -> set[str]:
    """Medicines that several other labels name in a heart-rhythm sentence.

    Older drugs such as sparfloxacin have no current US label of their own, but newer
    labels still list them as medicines not to combine.
    """
    seen: dict[str, set[str]] = defaultdict(set)
    for label in labels:
        for sentence in label["qt"]:
            for _, _, drug, group in mentions(sentence, phrases):
                if not group and drug != label["drug"]:
                    seen[drug].add(label["drug"])
    return {drug for drug, labels_naming in seen.items() if len(labels_naming) >= QT_LABELS_NEEDED}


def write_qt_group(qt: set[str]) -> None:
    """Puts the medicines found into the heart-rhythm rule of class_rules.json, keeping the rest of the file."""
    path = DATA / "class_rules.json"
    rules = json.loads(path.read_text(encoding="utf-8"))
    rule = next(r for r in rules if r["title"] == QT_RULE_TITLE)
    rule["group_a"] = rule["group_b"] = sorted(set(rule["group_a"]) | qt)
    path.write_text(json.dumps(rules, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Heart rhythm: {len(rule['group_a'])} medicines in the rule")


def write(by_drug: dict[str, list[dict]]) -> None:
    phrases = vocabulary(set(by_drug))
    best: dict[tuple[str, str], dict] = {}
    for drug in sorted(by_drug):
        for label in newest(by_drug[drug]):
            for other, found in pairs_in(label, phrases):
                key = tuple(sorted((drug, other)))
                # The most serious sentence wins, then one that names the medicine itself, then the shortest.
                rank = (RANK[found["severity"]], not found["group"], -len(found["quote"]))
                if key not in best or rank > best[key]["rank"]:
                    best[key] = {**found, "rank": rank}
    fields = ["drug_a", "drug_b", "severity", "group", "label_drug", "label_id", "label_date", "quote"]
    with open(DATA / "label_interactions.csv", "w", encoding="utf-8", newline="") as f:
        out = csv.DictWriter(f, fields, extrasaction="ignore", lineterminator="\n")
        out.writeheader()
        out.writerows({"drug_a": a, "drug_b": b, **found} for (a, b), found in sorted(best.items()))
    print(f"Labels: {len(by_drug)} medicines -> {len(best)} pairs")


if __name__ == "__main__":
    main()
