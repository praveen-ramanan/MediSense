"""One spelling per ingredient, so data from different countries meets.

India writes "Amoxycillin" and "Paracetamol"; the interaction data is American
and writes "amoxicillin" and "acetaminophen". Salts ("metformin hydrochloride")
are the same drug as far as interactions and double doses go.
"""

import json
import re
from functools import lru_cache
from pathlib import Path

JOINER = " + "  # a combination product is stored as "amoxicillin + clavulanic acid"

SALTS = (
    "hydrochloride|hcl|dihydrochloride|hydrobromide|maleate|sodium|na|potassium|calcium|magnesium|mesylate|"
    "besylate|besilate|tartrate|bitartrate|succinate|fumarate|sulfate|sulphate|so4|phosphate|citrate|bisulfate|"
    "bisulphate|acetate|bromide|medoxomil|proxetil|axetil|etexilate|mofetil|oxalate|propionate|dipropionate|"
    "valerate|furoate|xinafoate|trihydrate|diethylamine|epolamine|tromethamine|decanoate|undecanoate|"
    "disoproxil|alafenamide|pivoxil|dipivoxil|nitrate|lactate|gluconate|tosylate|malate|caproate|"
    "carbonate|etabonate|hyclate|phenylpropionate|enanthate|cypionate|trometamol"
)
SALT_RE = re.compile(rf"\s+(?:{SALTS})$")
# Here the second word is the medicine, not a salt: "potassium chloride", "sodium bicarbonate".
MINERAL_RE = re.compile(
    r"^(?:sodium|potassium|calcium|magnesium|aluminum|ammonium|ferrous|ferric|iron|zinc|bismuth|lithium|"
    r"strontium|gallium|silver|copper|methyl)\b"
)
# "Dolo 650 Tablet" -> "dolo 650"
FORM_WORDS = (
    "tablets?|tabs?|capsules?|caps?|injection|syrup|suspension|cream|drops?|ointment|gel|lotion|solution|infusion|"
    "soap|spray|powder|expectorant|kit|shampoo|inhaler|liquid|sachet|suppository|granules|rotacaps?|respules|"
    "patch|gargle|paint|respicaps?|transcaps|oral|eye|ear|nasal|dry|sugar free|strip|orange|mango|strawberry|"
    "pineapple|raspberry|mint"
)
BRAND_NOISE_RE = re.compile(
    rf"\b(?:{FORM_WORDS})\b|\b\d+(?:\.\d+)?\s?(?:mg|mcg|µg|gm|g|ml|iu|units?|%|w/w|w/v)(?:\s?/\s?\d*\.?\d*\s?(?:mg|ml|g|gm))?(?=\s|$)"
)


@lru_cache
def aliases() -> dict[str, str]:
    path = Path(__file__).resolve().parent.parent / "data" / "ingredient_aliases.json"
    return json.loads(path.read_text(encoding="utf-8"))


def canonical_ingredient(name: str) -> str:
    # "Calcitonin (Salmon)" and "Calcitonin Salmon" are the same ingredient.
    name = re.sub(r"\s*\(([^()]*)\)", r" \1", name.lower().replace("sulph", "sulf"))
    name = re.sub(r"\s+", " ", name).strip(" .,-")
    name = re.sub(r"\s*,\s*(?:human|recombinant|live|live attenuated)$", "", name)
    if name in aliases():
        return aliases()[name]
    while not MINERAL_RE.match(name) and SALT_RE.search(name):
        name = SALT_RE.sub("", name)
        if name in aliases():
            return aliases()[name]
    return name


def clean_brand(name: str) -> str:
    name = BRAND_NOISE_RE.sub(" ", name.lower())
    return re.sub(r"\s+", " ", re.sub(r"[()\[\],]", " ", name)).strip(" .,-/")
