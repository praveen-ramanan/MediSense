# MediSense: current design

`KNOWLEDGE_BASE.md` explains the ideas behind the interaction check. This page describes how the app works now.

## One request

```
browser ── /api/* ──▶ Next.js (3000) ── rewrite ──▶ FastAPI (8000) ──▶ SQLite
                                                     ├─ Tesseract (photo to text)
                                                     ├─ Gemini (optional rewording of reports)
                                                     └─ Groq or another AI (optional, reads chat questions)
```

## From prescription to report

1. `ocr_service.read_image` or typed text gives lines. `prescription_parser` keeps those that look like medicines and shows the rest as skipped.
2. `normalization_service` maps each name to a generic: exact, fuzzy or unknown.
3. The user reviews. For each item the browser sends back the generic that the user saw. If the server would now match something else, it answers 409 and nothing is checked.
4. `interaction_engine.check` splits combination products into ingredients, looks up every pair from two different medicines (including those on the current list) and flags an ingredient that appears twice. A drug without any interaction data is "not assessed", never "none found".
5. `report_service` saves the result as a snapshot with the ruleset version. Later rule changes never alter an old report.

## Who may do what

| | Own profile | Shared profile | Rules, users, tickets |
| --- | --- | --- | --- |
| Patient | everything | – | – |
| Caregiver | their own | what the grant allows: view, edit medicines, add prescriptions, tick doses | – |
| Staff | – | – | yes, with masked emails and no health data |

- `get_access` in `app/api/deps.py` is the single gate for profile data. No access answers 404, so ids cannot be probed. A missing right answers 403.
- A grant ends when it is revoked, expires, or the owner withdraws the caregiver consent or is suspended.
- Sessions are random tokens. The database holds only their SHA-256, the browser holds an HttpOnly cookie. Passwords use scrypt.
- Requests that change data must come from our own origin (CSRF guard). Five wrong passwords pause login for that email for 15 minutes.

## Rules

`dataset_rules` joins four files: `drug_interactions.json` (25 curated pairs, also the golden set), `class_rules.json` (dangerous drug groups), `label_interactions.csv` (pairs quoted from US drug labels) and `va_interactions.csv` (large, no reasons). Curated pairs always win; otherwise the more serious grade wins. A test checks that no severity is lowered, with one listed exception. Pairs listed in `prescribed_together.json` (one TB tablet, a boosted HIV pair) ignore label and group rules, because those labels describe the combination rather than warn against it. A medicine known only from other labels or its group (`second_hand_drugs`, for example aceclofenac) gets those warnings and is still listed as not fully assessed. Staff add rules as drafts; another person must approve. Publishing first runs the golden set in both orders and refuses a rule that changes a result.

## Where the next features plug in

| Feature | Place |
| --- | --- |
| More data | another loader joined in `dataset_rules`; record its licence in `app/data/SOURCES.md` |
| AI prescription reader | another `read_image` that returns the same lines; the review step stays |

## Chatbot

`POST /api/profiles/{id}/chat` reads a question, runs `interaction_engine.check` with the current list and answers from the result. AI is optional and only reads the question. The design, the setup and the measurements are in [CHATBOT.md](CHATBOT.md).

## Known limits

- About 26,000 pairs, not clinically reviewed. The label data is current; the VA part stops in 2014. Pairs only: no dose, food, allergy or disease checks.
- Reminders need an open tab. Email is not connected.
- The login limiter counts in memory, so it resets on restart and suits one backend process.
- Tables are created on start; there are no migrations. A later change to an existing table needs Alembic or a new database file.
- SQLite is fine for one server; use Postgres (`DATABASE_URL`) for more.
