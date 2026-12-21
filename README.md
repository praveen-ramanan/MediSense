# MediSense

> Know Your Medicines. Reduce Your Risks.

> **Status: design proposal — not implemented.**
> This repository documents the planned design for MediSense. No application code exists yet; every feature and component described below is planned, not available.

MediSense is a planned medication safety assistant that would help patients and caregivers identify potential drug-drug interactions from prescriptions using a deterministic interaction engine and plain-language explanations.

Unlike systems that rely on LLMs for medical reasoning, MediSense is designed to perform interaction detection through a curated drug interaction dataset. The LLM would be used only to explain verified interactions in a patient-friendly manner.

---

## Problem

Patients taking medicines from multiple doctors or pharmacies often face the risk of harmful drug interactions.

Manually checking every prescription is time-consuming, and most patients have no accessible way to verify potential interactions before taking their medications.

---

## Solution

MediSense is designed to let users:

- Create a patient profile
- Upload or type prescriptions
- Extract medicines using OCR
- Normalize brand names to generic names
- Detect known drug interactions
- Receive easy-to-understand explanations
- Clearly distinguish between known interactions and unknown combinations

---

## Planned Features

- Patient profile management
- Prescription image upload
- OCR-based medicine extraction
- Brand → Generic medicine normalization
- Deterministic drug interaction lookup
- Context-aware plain-language explanations
- Explicit handling of unknown interactions
- Risk-level visualization
- Safety-first design

---

## Planned Tech Stack

### Frontend
- React
- Next.js

### Backend
- FastAPI

### AI
- Gemini API (Explanation only)

### OCR
- Tesseract OCR

### Data Processing
- RapidFuzz
- Brand-to-generic lookup

### Dataset
- Curated Drug Interaction Dataset (JSON/CSV)

---

## Planned Workflow

Patient Profile

↓

Prescription Upload / Manual Entry

↓

OCR

↓

Medicine Name Normalization

↓

Drug Interaction Lookup

↓

Context-Aware Explanation

↓

Risk Report

---

## Project Structure

```
MediSense/
├── backend/                # FastAPI application
│   ├── app/
│   │   ├── main.py         # App entrypoint, CORS, router wiring
│   │   ├── api/routes/     # patients.py, prescriptions.py
│   │   ├── services/       # normalization, interaction engine, OCR, Gemini explanations
│   │   ├── db/              # SQLAlchemy models + session
│   │   ├── schemas/         # Pydantic request/response models
│   │   ├── core/config.py   # Settings loaded from environment/.env
│   │   └── data/             # Curated JSON datasets (interactions, brand→generic)
│   ├── tests/                # pytest suite
│   ├── requirements.txt
│   └── .env.example
├── frontend/                 # Next.js (App Router) + React + Tailwind
│   ├── app/                  # Pages: /, /patients/[id], /reports/[prescriptionId]
│   ├── components/           # PatientForm, PrescriptionForm, RiskReportView, ...
│   ├── lib/api.ts             # Typed fetch client for the backend
│   └── .env.local.example
└── docs/
    ├── KNOWLEDGE_BASE.md          # Concepts, architecture, tradeoffs
    ├── IMPLEMENTATION_WORKFLOW.md # Exact step-by-step build workflow
    └── DEBUGGING_LOG.md           # Real issues hit during development and how they were fixed
```

---

## Getting Started

### Prerequisites

- Python 3.11+ (3.11 recommended; used during development for best wheel availability)
- Node.js 20+ and npm
- (Optional) [Tesseract OCR](https://github.com/tesseract-ocr/tesseract) binary installed separately, only needed for the image-upload flow
- (Optional) A [Google Gemini API key](https://ai.google.dev/), only needed for LLM-generated explanations — without it, the app falls back to deterministic template explanations

### 1. Backend setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS/Linux
pip install -r requirements.txt
copy .env.example .env         # Windows: copy, macOS/Linux: cp
```

Edit `backend/.env` if you have a Gemini API key or a non-default Tesseract path. Then run:

```bash
uvicorn app.main:app --reload --port 8000
```

Verify: open http://localhost:8000/health — should return `{"status":"ok","app":"MediSense"}`. Interactive API docs are at http://localhost:8000/docs.

### 2. Frontend setup

```bash
cd frontend
npm install
copy .env.local.example .env.local   # Windows: copy, macOS/Linux: cp
npm run dev
```

Verify: open http://localhost:3000 — you should see the Patients page.

### 3. Run the tests

```bash
cd backend
venv\Scripts\python -m pytest -v
```

### Environment variables

| Location | Variable | Required | Purpose |
|---|---|---|---|
| `backend/.env` | `GEMINI_API_KEY` | No | Enables LLM-generated explanations; falls back to a template if unset |
| `backend/.env` | `GEMINI_MODEL` | No | Defaults to `gemini-1.5-flash` |
| `backend/.env` | `TESSERACT_CMD` | No (Windows-only, if not on PATH) | Full path to `tesseract.exe` |
| `backend/.env` | `DATABASE_URL` | No | Defaults to a local SQLite file; set for Postgres/MySQL in production |
| `frontend/.env.local` | `NEXT_PUBLIC_API_BASE_URL` | Yes | URL the browser/server use to reach the FastAPI backend |

See `docs/IMPLEMENTATION_WORKFLOW.md` for the full step-by-step build log, including exact commands and the reasoning behind each choice.

---

## Future Scope

- Drug-condition contraindication checking
- Drug-allergy detection
- Medication reminder system
- Doctor dashboard
- Electronic Health Record integration
- Multi-language support

---

## Documentation

- [`docs/KNOWLEDGE_BASE.md`](docs/KNOWLEDGE_BASE.md) — architecture, concepts, and the reasoning behind every major technical decision
- [`docs/IMPLEMENTATION_WORKFLOW.md`](docs/IMPLEMENTATION_WORKFLOW.md) — the exact, ordered steps (and commands) used to build this project from an empty repository
- [`docs/DEBUGGING_LOG.md`](docs/DEBUGGING_LOG.md) — real issues encountered during development, root causes, and fixes

---

## Disclaimer

MediSense is intended as an educational and decision-support tool.

It does **not** replace professional medical advice, diagnosis, or treatment.

Always consult a qualified healthcare professional before making medication decisions.

---

**Interface screenshots** (not produced by code in this repository):

<img width="1236" height="806" alt="image" src="https://github.com/user-attachments/assets/6b10f72b-ad37-4755-a5be-659ffed6a40d" />
<img width="742" height="817" alt="image" src="https://github.com/user-attachments/assets/e994292b-7c78-464a-bdd0-60364db63095" />

