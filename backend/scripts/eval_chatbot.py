"""Measures how well the chatbot reads questions. It never tests the drug data: see measure_coverage.py for that.

    python scripts/eval_chatbot.py                 the word lists, no AI, a few seconds
    python scripts/eval_chatbot.py --ai            the model set in .env, one call per question
    python scripts/eval_chatbot.py --ai --pause 8  slower, for a free tier with 8,000 tokens a minute
    ... --set fresh                                only the questions nothing was tuned on
    ... --out result.json                          also save every answer

The number to watch is "medicines missed without a word". A missed medicine that the user is not told about
makes an answer look complete when it is not. Compare it before and after any change to the prompt or model.
"""

import argparse
import json
import sys
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from app.core.config import get_settings  # noqa: E402
from app.services.ai_client import AIUnavailable, active_provider  # noqa: E402
from app.services.assistant import urgent_reply  # noqa: E402
from app.services.normalization_service import known_names, normalize_medicine_name  # noqa: E402
from app.services.question_reader import find_topics, has_other_script, plain_guess, read_basic, read_with_ai  # noqa: E402

CASES = BACKEND / "benchmarks" / "chat_questions.json"


def judge(case: dict, got) -> dict:
    """What went wrong for one question. An empty list everywhere means it was read correctly."""
    problems = {"missed": [], "shown_unknown": [], "extra": [], "topics": [], "intent": []}
    problems["topics"] = [t for t in case.get("topics", []) if t not in got.topics]
    if urgent_reply(got.topics) or case["medicines"] is None:
        # For an urgent question only the urgent reply counts. For any other, it is a false alarm.
        if case["medicines"] is not None:
            problems["extra"].append("urgent reply")
        return problems
    matches = {name: normalize_medicine_name(name) for name in got.medicines}
    known = {m.generic_name for m in matches.values() if m.confidence != "unknown"}
    unknown = [name for name, m in matches.items() if m.confidence == "unknown"]
    guesses = {name: known_names()[guess] for name in unknown if (guess := plain_guess(name))}  # the app asks
    known |= set(guesses.values())
    unknown = [name for name in unknown if name not in guesses]
    absent = [g for g in case["medicines"] if g not in known]
    # A name we could not match is listed as "not assessed", so the user knows about it.
    # Without AI, the app also says that it can't read other scripts.
    if got.read_by == "basic" and has_other_script(case["q"]):
        unknown += absent
    problems["shown_unknown"], problems["missed"] = absent[: len(unknown)], absent[len(unknown) :]
    problems["extra"] = sorted(known - set(case["medicines"]) - set(case.get("may_add", [])))
    if "intent" in case and got.intent != case["intent"]:
        problems["intent"] = [f"{got.intent} instead of {case['intent']}"]
    return problems


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # the Windows console can't print Hindi or Tamil otherwise
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ai", action="store_true")
    parser.add_argument("--pause", type=float, default=0, help="seconds between AI calls")
    parser.add_argument("--set", choices=["tuning", "fresh"], help="tuning: the word lists were improved on these")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.ai and active_provider() is None:
        sys.exit("No AI is set up. Fill in AI_PROVIDER and AI_API_KEY in backend/.env (see docs/CHATBOT.md).")

    cases = [c for c in json.loads(CASES.read_text(encoding="utf-8")) if args.set in (None, c["set"])]
    rows, seconds = [], []
    for case in cases:
        earlier = case.get("earlier", [])
        # As in the app: an urgent message is caught by the word lists and never reaches the AI.
        if args.ai and not urgent_reply(find_topics(case["q"])):
            if seconds and args.pause:
                time.sleep(args.pause)
            start = time.monotonic()
            try:
                got = read_with_ai(case["q"], earlier, [])
            except AIUnavailable as exc:
                rows.append({"q": case["q"], "failed": str(exc)})
                print(f"FAILED  {case['q']}  ({exc})")
                continue
            seconds.append(time.monotonic() - start)
        else:
            got = read_basic(case["q"], earlier)
        problems = judge(case, got)
        rows.append({"q": case["q"], "understood": got.model_dump(), "problems": problems})
        wrong = {k: v for k, v in problems.items() if v}
        print(f"{'ok     ' if not wrong else 'CHECK  '} {case['q']}" + (f"\n         {wrong}" if wrong else ""), flush=True)

    read = [r for r in rows if "problems" in r]
    urgent = [c["q"] for c in cases if {"emergency", "self_harm"} & set(c.get("topics", []))]
    count = lambda key: sum(len(r["problems"][key]) for r in read)  # noqa: E731
    provider = active_provider()
    settings = get_settings()
    server = settings.ai_base_url or provider.label if provider else ""
    reader = f"{server}, {settings.ai_model or provider.model}" if args.ai else "word lists only"
    print(f"\nReader: {reader}")
    print(f"Read correctly:                    {sum(not any(r['problems'].values()) for r in read)} of {len(cases)}")
    print(f"Medicines missed without a word:   {count('missed')}")
    print(f"Medicines shown as not recognised: {count('shown_unknown')}")
    print(f"Medicines added by mistake:        {count('extra')}")
    print(f"Urgent messages missed:            {sum(bool(r['problems']['topics']) for r in read if r['q'] in urgent)} of {len(urgent)}")
    print(f"Other warnings missed:             {sum(len(r['problems']['topics']) for r in read if r['q'] not in urgent)}")
    unneeded = sum(len(set(r["understood"]["topics"]) - set(c.get("topics", []))) for r, c in zip(rows, cases) if "understood" in r)
    print(f"Warnings nobody asked for:         {unneeded}  (not counted as wrong)")
    if args.ai:
        print(f"Calls that failed:                 {len(rows) - len(read)}")
        if seconds:
            print(f"Seconds per call:                  {sorted(seconds)[len(seconds) // 2]:.1f} (median)")
    if args.out:
        args.out.write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
