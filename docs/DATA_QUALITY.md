# How good is the medicine data?

Measured with `backend/scripts/measure_coverage.py` on 2026-12-23. Step 0 is the 25-pair version, step 1 added VA data, group rules and Indian brands, step 2 added US drug labels, step 3 cleaned the label pairs and rebuilt the heart-rhythm rule.

Each exam is also measured on **medicines in use today**: pairs where both medicines have a current US label or are sold in India. The full number counts pairs such as astemizole with cocaine, which no user can be taking.

| Exam | Result | Step 0 | Step 2 | Step 3 (now) | Now, in use today |
| --- | --- | --- | --- | --- | --- |
| **384 drug pairs marked in FDA labels** by the US National Library of Medicine | found | 1.3% | 64.6% | 64.3% | **82.7%** |
| | "none found" | 3.6% | 13.5% | 13.8% | 17.3% |
| | not assessed | 95.1% | 21.9% | 21.9% | 0% |
| **1,150 high-priority dangerous pairs** (ONC) | found | 0.4% | 66.9% | **72.6%** | 83.0% |
| | "none found" | 0.5% | 29.6% | **23.9%** | 13.3% |
| **1,961 low-priority pairs** (ONC) | shown as major or worse | 0% | 1.7% | 1.9% | 2.6% |
| **70 common Indian brands** | right | 4.3% | 91.4% | 91.4% | — |

## What changed in step 3

1. **The heart-rhythm rule is now built from the labels.** `build_label_data.py` collects every medicine whose own label warns that it can lengthen the QT interval (104), plus those named in such a sentence by at least three other labels (8 more, such as cisapride). The rule went from 29 to 120 medicines and is rebuilt with the data, instead of being a hand-written list.
2. **651 label pairs were dropped.** Their sentence had no word of effect or advice, so it was a table leftover such as "Lorazepam Similar to diazepam."
3. **Medicines prescribed together on purpose no longer raise warnings.** Rifampicin with isoniazid is one TB tablet, but each label warns about the other. `prescribed_together.json` lists 40 such pairs; a curated rule still wins.
4. **The exams are now split by whether a medicine is still in use.** 115 of the 121 remaining high-priority misses involve cocaine, sevoflurane, sparfloxacin or flecainide, which no current US label describes as a rhythm risk.

## Known weaknesses

- **Nothing is clinically reviewed.** Severities come from fixed text rules.
- **Reading 70 random label pairs by eye, about 5 were wrong.** That check was done by an AI assistant, not a pharmacist.
- **The ONC exam is no longer independent.** Its misses guided the group rules. The NLM label exam is the fair one, and even that now overlaps our source.
- **We became slightly louder.** More low-priority pairs show as major. Watch this number: too many warnings teach people to ignore them.
- **The Indian brand list's origin is unconfirmed.** See `backend/app/data/SOURCES.md`.
- Aceclofenac, nimesulide and etoricoxib have no US label. They get the painkiller group warnings and stay listed as not fully assessed.

## How the label reader can go wrong

| Failure | Example found in testing | Guard |
| --- | --- | --- |
| "No effect" read as an effect | "did not affect the exposure of warfarin" | sentence dropped |
| Pointer read as a ban | omeprazole label: "see the contraindications of amoxicillin" | dropped, plus a test for pairs prescribed together |
| Wrong row of a table | tables arrive as one long sentence | only nearby words set the severity |
| Group too wide | "warfarin ... anticoagulant effect" applied to every blood thinner | only the named medicine is kept |
| A list of names read as a warning | "Lorazepam Similar to diazepam." | the sentence must carry a word of effect or advice |

## Next improvements, in order

1. Have a pharmacist review the pairs shown as contraindicated, then the ten hand-written rules.
2. Find evidence for sparfloxacin and flecainide, the two remaining misses that Indian patients can actually be taking.
3. After any data change, run the script and compare it with this table. A higher "none found" is a step back, even when "found" also rises.
