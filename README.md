# MediSense

> Know your medicines. Reduce your risks.

MediSense helps patients and family caregivers check whether medicines can be taken together. You keep a medicine list or scan a prescription, **confirm what was read**, and get a report with each known interaction, why it happens and where the information comes from.

The check is a lookup in a curated dataset, never an AI guess. AI (optional) only rewords findings that are already verified and reads chat questions. A pair that is not in the dataset is reported as "No interaction found in our dataset; this does not guarantee safety", and an unknown medicine is listed as "not assessed".

> **Status: student project that runs on your own computer.** The dataset has about 30,000 interaction pairs, picked out of US drug labels by fixed rules or taken from a US government list that stopped in 2014, and has **not** been clinically reviewed. Do not use it for real medical decisions.

## Start it

**Windows:** double-click `start.bat`. It installs what is missing, creates demo accounts, starts both servers and opens http://localhost:3000/login.

**By hand** (Python 3.11+, Node.js 20.9+):

```bash
# Terminal 1
cd backend
python -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
python -m app.seed               # demo accounts, optional
uvicorn app.main:app --port 8000

# Terminal 2
cd frontend
npm install
npm run dev                      # http://localhost:3000
```

Photo reading needs the free Tesseract program: `winget install UB-Mannheim.TesseractOCR`. Without it you can type the prescription lines.

### Demo accounts

Password for all: `Demo-pass-2026`. The login page has one-click buttons for them.

| Portal | Email | What to look at |
| --- | --- | --- |
| Patient | `asha@example.com` | Three family profiles; Lakshmi's report has a major finding |
| Caregiver | `karthik@example.com` | Lakshmi's profile, shared with view and tick-dose rights |
| Staff | `meera@medisense.example` | Wrote a rule and cannot approve it herself |
| Staff | `rahul@medisense.example` | Second reviewer: approves and publishes that rule |

`python -m app.seed --reset` puts them back to the start.

## What it does

- **Three portals**: patient `/app`, caregiver `/care`, staff `/admin`. The server checks every request, not only the page.
- **Medicine list** with brand-to-generic matching. A fuzzy match must be confirmed before it can enter a check.
- **220,000 Indian product names** matched to ingredients. A name with several meanings is never guessed. The name list is an optional file (`backend/app/data/india_brands.csv`) that the public repo leaves out until its licence is settled; without it, most Indian brands are "not assessed".
- **Double-dose warning** when two medicines share an ingredient, such as Dolo 650 and Combiflam.
- **Prescription scan**: photo or typed lines, a review screen, then a check against the current list too. Photos are never stored.
- **Ask MediSense**, a chatbot that answers from the checker and names its sources. Optional AI reads the question, never the answer. Setup: [docs/CHATBOT.md](docs/CHATBOT.md).
- **Reports** are saved snapshots with the ruleset version, printable and searchable.
- **Reminders** while the site is open in a tab, daily ticks, late doses shown to caregivers.
- **Caregiver sharing** by one-time code, with limited rights, an end date and instant revoke.
- **Staff console**: rules need two different people, and a rule that changes a reviewed pair cannot be published.
- **Pharmacy finder** on a street map (OpenStreetMap).
- **Privacy**: consents, access log, data export, account deletion.

**Not real yet:** billing is a labelled demo (no payment), no email is sent (reset links are printed in the backend window), no notifications when the site is closed.

## Test it

```bash
cd backend  && venv\Scripts\python -m pytest -q     # rules, access rights, sessions, scan
cd frontend && npm test && npm run lint && npm run typecheck
cd frontend && npx playwright install chromium      # once
cd frontend && npm run e2e                          # real browser, own ports and database
```

## How good is the data?

See [docs/DATA_QUALITY.md](docs/DATA_QUALITY.md) for the measurements and [SOURCES.md](backend/app/data/SOURCES.md) for origins and licences.

## Folders

```
MediSense/
├── start.bat      one-click start for Windows
├── backend/       FastAPI, SQLite, datasets (app/data), tests
├── frontend/      Next.js website, unit tests, browser tests (e2e/)
└── docs/          ARCHITECTURE.md (current design), CHATBOT.md, older build notes
```

Settings are optional: see `backend/.env.example` and `frontend/.env.example`.

## Disclaimer

MediSense is a medication information and decision-support tool. It does not diagnose, prescribe or replace advice from your doctor or pharmacist.
