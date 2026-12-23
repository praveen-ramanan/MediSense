"""The deterministic checker. No AI decides anything here.

This module is the seam for later work: a chatbot or any other feature that
needs to know about interactions must call `check()` and quote its result.
"""

import csv
import json
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from functools import lru_cache
from itertools import combinations

from app.core.config import get_settings
from app.schemas.schemas import Model, OverallRisk, Severity
from app.services.ingredients import JOINER

SEVERITY_RANK = {"contraindicated": 4, "major": 3, "moderate": 2, "minor": 1}
DATASET_VERSION = "2026.12.3"
DATASET_SOURCE = "MediSense curated dataset"
DATASET_EVIDENCE = "Curated reference, not clinically reviewed"
CLASS_SOURCE = "High-priority interaction list for US health records (Phansalkar 2012), applied by drug group"
CLASS_SOURCE_URL = "https://pmc.ncbi.nlm.nih.gov/articles/PMC3422823/"
LABEL_SOURCE = "US drug label of {drug} (FDA, {year})"
LABEL_SOURCE_URL = "https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={id}"
VA_SOURCE = "US Veterans Affairs, NDF-RT (July 2014)"
VA_SOURCE_URL = (
    "https://evs.nci.nih.gov/ftp1/NDF-RT/Archive/NDF-RT%20Public%20Edition%20Release%20Notes%202014-11-03.txt"
)
VA_LEVEL = {"major": "critical", "moderate": "significant"}
ADVICE = {
    "contraindicated": "The label says not to combine these. Do not start the combination. If you already take both, "
    "call your doctor or pharmacist today and do not stop either one on your own.",
    "major": "Do not start taking these together until a doctor or pharmacist has checked it. "
    "If you already take both, ask them soon and do not stop either one on your own.",
    "moderate": "Ask your doctor or pharmacist whether you need monitoring, a different dose or different timing.",
}
NO_DATA = (
    "We recognise {}, but none of our sources has interaction data for it, so it was not checked. "
    "Ask your pharmacist."
)
SECOND_HAND = (
    "For {} we only have warnings from other medicines' labels or for its whole drug group, not its own data. "
    "Other combinations with it were not checked. Ask your pharmacist."
)
MAYBE_MORE = (
    "Only the ingredients we know were checked. Our brand list records at most two per product: "
    "compare the pack and add any other ingredient as its own medicine."
)


class Finding(Model):
    drug_a: str
    drug_b: str
    severity: Severity
    mechanism: str
    recommendation: str
    evidence_level: str
    source: str
    source_url: str | None = None


class Duplicate(Model):
    """One ingredient that arrives through more than one medicine."""

    ingredient: str
    medicines: list[str]


class NotAssessed(Model):
    name: str
    reason: str


class CheckResult(Model):
    findings: list[Finding]
    duplicates: list[Duplicate]
    no_known_pairs: list[tuple[str, str]]
    not_assessed: list[NotAssessed]
    overall: OverallRisk


@dataclass(frozen=True)
class Medicine:
    name: str
    generic: str
    recognised: bool = True
    reason: str = ""
    maybe_more: bool = False  # the brand list may not name every ingredient

    @property
    def ingredients(self) -> list[str]:
        return self.generic.split(JOINER)


PairKey = frozenset[str]
Rules = Mapping[PairKey, Finding]


def pair_key(drug_a: str, drug_b: str) -> PairKey:
    return frozenset({drug_a.lower().strip(), drug_b.lower().strip()})


@lru_cache
def curated_rules() -> dict[PairKey, Finding]:
    """The small hand-written set, with a reason for every pair. It is also the golden set."""
    with open(get_settings().interaction_dataset_path, encoding="utf-8") as f:
        raw: list[dict] = json.load(f)
    return {
        pair_key(r["drug_a"], r["drug_b"]): Finding(
            drug_a=r["drug_a"].lower().strip(),
            drug_b=r["drug_b"].lower().strip(),
            severity=r["severity"],
            mechanism=r["mechanism"],
            recommendation=r["recommendation"],
            source=r.get("source", DATASET_SOURCE),
            evidence_level=r.get("evidence_level", DATASET_EVIDENCE),
        )
        for r in raw
    }


@lru_cache
def class_rules() -> dict[PairKey, Finding]:
    """Dangerous combinations written once per drug group, e.g. any SSRI with any MAO inhibitor.

    The VA list grades single pairs and misses many of these. Every rule explains itself.
    """
    with open(get_settings().class_rules_path, encoding="utf-8") as f:
        raw: list[dict] = json.load(f)
    return {
        pair_key(a, b): Finding(
            drug_a=a,
            drug_b=b,
            severity=r["severity"],
            mechanism=r["mechanism"],
            recommendation=r["recommendation"],
            source=CLASS_SOURCE,
            source_url=CLASS_SOURCE_URL,
            evidence_level="Group rule written by MediSense, not clinically reviewed",
        )
        for r in raw
        for a in r["group_a"]
        for b in r["group_b"]
        if a != b
    }


@lru_cache
def va_rules() -> dict[PairKey, Finding]:
    """The large imported set. The VA graded each pair but published no reason, and we don't invent one."""
    with open(get_settings().va_interactions_path, encoding="utf-8", newline="") as f:
        return {
            pair_key(r["drug_a"], r["drug_b"]): Finding(
                drug_a=r["drug_a"],
                drug_b=r["drug_b"],
                severity=r["severity"],
                mechanism=f"The VA lists this pair as a {VA_LEVEL[r['severity']]} interaction. "
                "Its list does not say why.",
                recommendation=ADVICE[r["severity"]],
                source=VA_SOURCE,
                source_url=VA_SOURCE_URL,
                evidence_level="Graded by the VA until 2014, not reviewed by MediSense",
            )
            for r in csv.DictReader(f)
        }


@lru_cache
def label_rules() -> dict[PairKey, Finding]:
    """Pairs named in US drug labels. We quote the label; the severity is read from its wording by fixed rules."""
    with open(get_settings().label_interactions_path, encoding="utf-8", newline="") as f:
        return {
            pair_key(r["drug_a"], r["drug_b"]): Finding(
                drug_a=r["drug_a"],
                drug_b=r["drug_b"],
                severity=r["severity"],
                mechanism=f"The label of {r['label_drug']} says: “{r['quote']}”"
                + (
                    f" ({(r['drug_a'] if r['drug_b'] == r['label_drug'] else r['drug_b']).capitalize()} "
                    f"is one of the {r['group']}.)"
                    if r["group"]
                    else ""
                ),
                recommendation=ADVICE[r["severity"]],
                source=LABEL_SOURCE.format(drug=r["label_drug"], year=r["label_date"][:4]),
                source_url=LABEL_SOURCE_URL.format(id=r["label_id"]),
                evidence_level="Quoted from the label. Severity set by MediSense from its wording, not clinically reviewed",
            )
            for r in csv.DictReader(f)
        }


@lru_cache
def prescribed_together() -> frozenset[PairKey]:
    """Pairs given together on purpose, such as the two drugs in one TB tablet.

    Their labels warn about the combination, not against it, so a rule we read from a
    label or wrote for a drug group would be a false alarm.
    """
    with open(get_settings().prescribed_together_path, encoding="utf-8") as f:
        return frozenset(pair_key(*pair) for pair in json.load(f)["pairs"])


@lru_cache
def dataset_rules() -> dict[PairKey, Finding]:
    """All four sets. Where they overlap, the more serious grade wins, then the one that explains itself best."""
    merged = dict(curated_rules())
    for rules in (class_rules(), label_rules(), va_rules()):
        for key, rule in rules.items():
            if key in prescribed_together():
                continue
            if key not in merged or (
                key not in curated_rules() and SEVERITY_RANK[rule.severity] > SEVERITY_RANK[merged[key].severity]
            ):
                merged[key] = rule
    return merged


@lru_cache
def second_hand_drugs() -> frozenset[str]:
    """Medicines that other labels or group rules mention, with no label or VA entry of their own.

    Aceclofenac is one: it gets the NSAID warnings, but silence about anything else means nothing.
    """
    with open(get_settings().label_interactions_path, encoding="utf-8", newline="") as f:
        own_label = {r["label_drug"] for r in csv.DictReader(f)}
    own_data = own_label.union(*va_rules(), *curated_rules())
    return frozenset().union(*dataset_rules()) - own_data


def overall_risk(findings: Iterable[Finding], duplicates: Iterable[Duplicate] = ()) -> OverallRisk:
    top = max((SEVERITY_RANK[f.severity] for f in findings), default=0)
    if any(True for _ in duplicates):
        top = max(top, SEVERITY_RANK["moderate"])  # a double dose is never "no known risk"
    return {0: "none", 1: "low", 2: "moderate"}.get(top, "high")


def find_duplicates(medicines: Iterable[Medicine]) -> list[Duplicate]:
    where: dict[str, list[str]] = {}
    for m in medicines:
        if m.recognised:
            for ingredient in set(m.ingredients):
                where.setdefault(ingredient, []).append(m.name)
    return [Duplicate(ingredient=i, medicines=sorted(n, key=str.lower)) for i, n in sorted(where.items()) if len(n) > 1]


def check(medicines: Iterable[Medicine], rules: Rules | None = None) -> CheckResult:
    """Look up every pair of ingredients from two different medicines, in any order.

    Ingredients inside one combination tablet are not compared with each other:
    they were formulated to be taken together.
    A pair without a rule is listed as "no known interaction", never as safe.
    A medicine we do not recognise, or have no data on, is listed as not
    assessed, never dropped.
    """
    rules = dataset_rules() if rules is None else rules
    medicines = list(medicines)
    recognised = [m for m in medicines if m.recognised]
    pairs = {
        tuple(sorted((a, b)))
        for one, other in combinations(recognised, 2)
        for a in one.ingredients
        for b in other.ingredients
        if a != b
    }

    findings = [
        rules[pair_key(a, b)].model_copy(update={"drug_a": a, "drug_b": b}) for a, b in pairs if pair_key(a, b) in rules
    ]
    findings.sort(key=lambda f: (-SEVERITY_RANK[f.severity], f.drug_a, f.drug_b))

    ingredients = {i for m in recognised for i in m.ingredients}
    second_hand = ingredients & second_hand_drugs()
    undecided = ingredients - {d for f in findings for d in (f.drug_a, f.drug_b)}
    no_data = undecided - {d for key in rules for d in key} if undecided else set()
    # Saying "none found" about a drug we have little or no data on would be false comfort.
    no_known = sorted(p for p in pairs if pair_key(*p) not in rules and not (no_data | second_hand) & set(p))

    not_assessed = [NotAssessed(name=m.name, reason=m.reason) for m in medicines if not m.recognised]
    for m in recognised:
        missing = [i for i in m.ingredients if i in no_data]
        if missing:
            not_assessed.append(NotAssessed(name=m.name, reason=NO_DATA.format(" and ".join(missing))))
        thin = [i for i in m.ingredients if i in second_hand]
        if thin and len(recognised) > 1:
            not_assessed.append(NotAssessed(name=m.name, reason=SECOND_HAND.format(" and ".join(thin))))
        if m.maybe_more:
            not_assessed.append(NotAssessed(name=m.name, reason=MAYBE_MORE))
    not_assessed.sort(key=lambda n: (n.name.lower(), n.reason))

    duplicates = find_duplicates(recognised)
    return CheckResult(
        findings=findings,
        duplicates=duplicates,
        no_known_pairs=no_known,
        not_assessed=not_assessed,
        overall=overall_risk(findings, duplicates),
    )


def run_golden_set(rules: Rules) -> list[dict]:
    """Every curated pair, checked in both orders, against the live rules."""
    results = []
    for expected in curated_rules().values():
        a, b = Medicine(expected.drug_a, expected.drug_a), Medicine(expected.drug_b, expected.drug_b)
        got = [check(pair, rules).findings for pair in ([a, b], [b, a])]
        severities = [f[0].severity if f else None for f in got]
        results.append(
            {
                "pair": f"{expected.drug_a} + {expected.drug_b}",
                "expected": expected.severity,
                "got": severities[0],
                "pass": severities == [expected.severity] * 2,
            }
        )
    return results
