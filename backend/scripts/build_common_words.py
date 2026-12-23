"""Rebuilds app/data/common_words.txt: everyday words that could be taken for a medicine in a chat question.

    pip install wordfreq        (only needed for this script)
    python scripts/build_common_words.py

Run it after changing the brand list. "Can", "Cold", "Pain" and "Stop" are all brand names in India.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from wordfreq import top_n_list  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.services import question_reader as reader  # noqa: E402
from app.services.normalization_service import indian_brands, known_names  # noqa: E402

# Common words that people really use for the medicine: pan = pantoprazole.
MEDICINES = {
    "pan", "vaccines", "estrogen", "pancreatic", "carbonate", "electrolyte", "glutamate", "tyrosine", "melanin",
    "amphetamines", "adrenalin",
}

# Rarer words that people use to describe a complaint. "Giddy" is sold as ondansetron.
COMPLAINTS = {"giddy", "giddiness", "queasy", "bloated", "itchy", "drowsy", "groggy", "wheezing", "phlegm", "vertigo"}


def main() -> None:
    path = get_settings().common_words_path
    path.write_text("", encoding="utf-8")  # so the old list does not hide words from the new one
    in_brands = {word for name in known_names().keys() | indian_brands().keys() for word in name.split()}
    plain = reader._plain_names()
    clash = {w for w in top_n_list("en", 20_000) if w.isalpha() and w in in_brands and w not in plain}
    # Words that look like a misspelled medicine: "either" and ether.
    clash |= {w for w in top_n_list("en", 40_000) if w not in plain and reader.plain_guess(w)}
    words = sorted((clash | (COMPLAINTS & in_brands)) - MEDICINES)
    path.write_text("\n".join(words) + "\n", encoding="utf-8")
    print(f"{len(words)} words written to {path.name}")


if __name__ == "__main__":
    main()
