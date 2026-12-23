"""Splits prescription lines into medicines to review and lines we skipped.

Nothing is dropped silently: skipped lines go back to the user, who can add a
medicine we missed.
"""

import re

from app.schemas.schemas import NormalizedMedicine
from app.services.normalization_service import normalize_medicine_name
from app.services.ocr_service import OcrLine

LOW_CONFIDENCE = 75

FORM_RE = re.compile(
    r"^\s*(?:\(?\d{1,2}[.)]\s*)?(tab(?:let)?s?|cap(?:sule)?s?|syp|syrup|inj(?:ection)?|drops?)\b\.?\s*", re.I
)
NUMBERING_RE = re.compile(r"^\s*(?:\(?\d{1,2}[.)]|[-*•])\s+")
STRENGTH_RE = re.compile(r"(\d+(?:\.\d+)?)\s?(mg|mcg|µg|g|ml|iu|units?)\b", re.I)
# Where the directions start: "1-0-1", "x 5 days", "once daily", "after food"...
DIRECTIONS_RE = re.compile(
    r"\s(?:\d\s?[-–]\s?\d\s?[-–]\s?\d|x\s?\d|once|twice|thrice|daily|nightly|weekly|morning|evening|night|"
    r"after|before|with|od|bd|bid|tds|tid|qid|hs|sos|prn|for)\b.*$",
    re.I,
)
# Header and footer lines. They can contain numbers but never a medicine.
NOT_MEDICINE_RE = re.compile(
    r"^\s*(?:dr\.?\s|patient|name\b|age\b|sex\b|date\b|address|phone|ph\b|mob|reg\b|regd|clinic|hospital|"
    r"diagnosis|weight|height|bp\b|pulse|signature|rx\s*$|℞\s*$|advice|review|next visit)",
    re.I,
)
FORMS = {"tab": "tablet", "cap": "capsule", "syp": "syrup", "syr": "syrup", "inj": "injection", "dro": "drops"}


def parse_line(line: str) -> tuple[str, str, str | None]:
    """'Tab. Coumadin 5 mg 1-0-0' -> ('Coumadin', '5 mg', 'tablet')"""
    form_match = FORM_RE.match(line)
    form = FORMS[form_match.group(1).lower()[:3]] if form_match else None
    rest = line[form_match.end():] if form_match else NUMBERING_RE.sub("", line)
    strength_match = STRENGTH_RE.search(rest)
    if strength_match:
        strength = f"{strength_match.group(1)} {strength_match.group(2).lower()}"
        # The name normally comes first; "5 mg Coumadin" is the exception.
        name = rest[: strength_match.start()].strip() or rest[strength_match.end():]
    else:
        strength, name = "", rest
    name = DIRECTIONS_RE.sub("", " " + name)
    return name.strip(" \t.,:;-–|()[]"), strength, form


def _item(name: str, strength: str, form: str | None, line: OcrLine, match: NormalizedMedicine) -> dict:
    if match.confidence == "unknown":
        status = "red"
    elif match.confidence == "fuzzy" or line.confidence < LOW_CONFIDENCE:
        status = "amber"
    else:
        status = "green"
    return {
        "line": line.text,
        "ocrConfidence": line.confidence,
        "name": name,
        "strength": strength,
        "form": form or "tablet",
        "generic": "" if match.confidence == "unknown" else match.generic_name,
        "suggestion": match.suggestion,
        "confidence": match.confidence,
        "status": status,
    }


def parse_lines(lines: list[OcrLine]) -> tuple[list[dict], list[str]]:
    items: list[dict] = []
    skipped: list[str] = []
    for line in lines:
        text = line.text.strip()
        if not text:
            continue
        name, strength, form = parse_line(text)
        header = NOT_MEDICINE_RE.match(text) is not None
        if len(name) < 3 or header:
            skipped.append(text[:200])
            continue
        match = normalize_medicine_name(name[:120])
        if form or strength or match.confidence != "unknown":
            items.append(_item(name[:120], strength, form, line, match))
        else:
            skipped.append(text[:200])
    return items[:40], skipped[:60]
