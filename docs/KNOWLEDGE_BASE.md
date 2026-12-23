# MediSense — Knowledge Base

> **History.** This describes the first version (`/patients`, `/prescriptions`, no login). For the app as it is now, read [`ARCHITECTURE.md`](ARCHITECTURE.md) and the [main README](../README.md). The reasoning in sections 1, 5, 6 and 14 still holds.

This document explains the *reasoning* behind MediSense, not just its code. It is written so that you can recreate the project from scratch and understand **why** each piece exists, not only **what** it does. Read `IMPLEMENTATION_WORKFLOW.md` alongside this for the exact build sequence.

---

## 1. What MediSense Is and the Problem It Solves

MediSense is a medication-safety assistant. A patient (or caregiver) enters the medicines they are taking — either by typing names or by uploading a photo of a prescription — and MediSense tells them:

1. What each medicine actually is (resolving brand names like "Tylenol" to the generic drug "acetaminophen").
2. Whether any pair of those medicines has a **known, documented** interaction.
3. How severe that interaction is (major / moderate / minor).
4. A plain-language explanation of *why* the interaction matters and what to do about it.
5. Which drug pairs have **no data** in the system — explicitly, so the absence of a warning is never mistaken for a guarantee of safety.

The problem it solves: patients who see multiple doctors or use multiple pharmacies often end up with a combined medicine list that no single doctor has reviewed. Manually checking every pair of drugs against clinical references is impractical for a layperson. MediSense automates the *lookup*, while being explicit about the difference between "checked and safe," "checked and risky," and "not checked at all."

The single most important design principle, stated directly in the project's own README, is:

> "Unlike systems that rely on LLMs for medical reasoning, MediSense performs interaction detection through a curated drug interaction dataset. The LLM is used only to explain verified interactions in a patient-friendly manner."

Every architectural decision below traces back to that sentence.

---

## 2. Overall System Architecture

MediSense is a three-tier web application:

```
┌─────────────────────┐      HTTP/JSON      ┌──────────────────────────┐
│   Next.js frontend   │ ───────────────────▶│      FastAPI backend     │
│  (React, App Router) │◀─────────────────── │                          │
└─────────────────────┘                      │  ┌────────────────────┐ │
                                              │  │ Normalization      │ │
                                              │  │ (RapidFuzz)        │ │
                                              │  ├────────────────────┤ │
                                              │  │ Interaction Engine │ │
                                              │  │ (deterministic     │ │
                                              │  │  JSON lookup)      │ │
                                              │  ├────────────────────┤ │
                                              │  │ Explanation Service│─┼──▶ Gemini API (optional)
                                              │  │ (Gemini or fallback│ │
                                              │  │  template)         │ │
                                              │  ├────────────────────┤ │
                                              │  │ OCR Service        │─┼──▶ Tesseract binary (optional)
                                              │  │ (pytesseract)      │ │
                                              │  └────────────────────┘ │
                                              │           │              │
                                              │           ▼              │
                                              │   SQLAlchemy + SQLite    │
                                              │  (patients, prescriptions)│
                                              └──────────────────────────┘
```

The backend is a **pipeline**, not a single monolithic handler: every request to check a prescription flows through the same four stages in the same order — normalize → detect → explain → persist. This is deliberate: each stage has a single responsibility and can be tested, replaced, or reasoned about independently (see Section 14, Tradeoffs).

---

## 3. Major Components and How They Interact

| Component | Responsibility | Depends on |
|---|---|---|
| `normalization_service.py` | Turn free-text medicine names (brand, generic, misspelled) into a canonical generic name | `data/brand_to_generic.json`, RapidFuzz |
| `interaction_engine.py` | Deterministically check every unique pair of generic names against the curated dataset | `data/drug_interactions.json` |
| `explanation_service.py` | Convert a *verified* interaction record into a plain-language sentence | Gemini API (optional), fallback template |
| `ocr_service.py` | Extract raw text from an uploaded prescription image, then heuristically split it into medicine-name candidates | Tesseract binary via `pytesseract` |
| `report_service.py` | Orchestrates the pipeline (normalize → detect → explain), persists the prescription, and rebuilds reports on demand | all of the above + the database layer |
| `api/routes/patients.py` | CRUD for patient profiles | SQLAlchemy models |
| `api/routes/prescriptions.py` | Manual entry endpoint, OCR upload endpoint, report retrieval endpoint | `report_service.py`, `ocr_service.py` |
| Next.js frontend | Patient management UI, prescription entry (manual + upload), risk report rendering | Backend REST API only (no direct DB or dataset access) |

**Interaction flow for one request** (manual entry):

1. Frontend `PrescriptionForm` posts `{patient_id, medicine_names}` to `POST /prescriptions/manual`.
2. The route confirms the patient exists (404 if not), then calls `report_service.build_report_for_names`.
3. `normalization_service` resolves each name to a generic drug + confidence level.
4. `interaction_engine` computes every unique pair of the *resolved* generic names and looks each up in the curated dataset — pairs with no record become `unknown_pairs`, never silently dropped.
5. `explanation_service` attaches a plain-language explanation to each *found* interaction only. Unknown pairs are never sent to the LLM, because there is nothing verified to explain.
6. The prescription (source, raw text if any, normalized medicine list) is persisted to SQLite.
7. A `RiskReport` JSON object is returned and rendered by `RiskReportView` in the frontend.

For an OCR upload, the only difference is an extra step before normalization: the image bytes go through `ocr_service.extract_text_from_image` (Tesseract) and `extract_candidate_medicine_lines` (regex-based heuristic splitting) to produce the same `list[str]` of candidate names that manual entry produces natively. Everything downstream is identical — this is why OCR and manual entry share the same `report_service` function.

---

## 4. Technologies, Frameworks, and Libraries Used

| Layer | Choice | Why |
|---|---|---|
| Backend framework | **FastAPI** | Async-capable, automatic OpenAPI docs (`/docs`), native Pydantic integration for request/response validation — matches the README's stated stack |
| Data validation | **Pydantic v2** (via FastAPI) + **pydantic-settings** | Type-safe request/response schemas and environment-variable configuration with almost no boilerplate |
| ORM / persistence | **SQLAlchemy 2.0** (declarative, typed) + **SQLite** | Zero-install relational storage adequate for patient/prescription records; SQLAlchemy keeps a migration path to Postgres open |
| Fuzzy matching | **RapidFuzz** | C++-backed, fast, MIT-licensed fuzzy string matching for brand→generic normalization — explicitly named in the README |
| OCR | **Tesseract OCR** via **pytesseract** | Free, offline, no per-image API cost; explicitly named in the README |
| Image handling | **Pillow** | Required by pytesseract to load arbitrary uploaded image formats |
| LLM explanations | **Google Gemini API** (`google-generativeai` SDK) | Explicitly named in the README; used *only* to phrase already-verified facts, never to decide what those facts are |
| Frontend framework | **Next.js 16 (App Router)** + **React 19** | Server-side rendering for fast initial loads and simple data fetching in Server Components; explicitly named in the README |
| Styling | **Tailwind CSS v4** | Utility-first styling with no separate CSS files to maintain, fast to iterate on for a small number of pages |
| Language | **TypeScript** (frontend), **Python 3.11** (backend) | Type safety on both sides of the HTTP boundary reduces an entire class of integration bugs |
| Testing | **pytest** + FastAPI's `TestClient` (httpx) | Standard Python testing stack; `TestClient` allows full-stack API tests without a running server process |

---

## 5–6. Important Concepts, and Why Each Is Needed

**Deterministic lookup vs. LLM inference.** The interaction engine is a plain dictionary lookup over a curated JSON file — no model, no probability, no "hallucination" surface. This matters because a false negative (missing a real interaction) or false positive (inventing one) in a medical-safety tool is a serious harm. A lookup table is either right or empty; it is never *confidently wrong* the way a generative model can be. LLMs are excellent at *phrasing* but unreliable at *recalling exact facts* — so MediSense uses the LLM only downstream of a verified fact.

**Brand-to-generic normalization.** Interaction data is authored in terms of generic drug names (there is one "warfarin," but dozens of country- and manufacturer-specific brand names). Without normalization, "Coumadin" and "warfarin" would be treated as two unrelated substances and a real interaction would be missed. Normalization is therefore a *safety-critical* preprocessing step, not cosmetic — this is why it happens before interaction lookup, and why unmatched names are marked `"unknown"` instead of guessed.

**Fuzzy matching with a threshold.** Prescriptions (especially OCR'd ones) contain typos and OCR misreads ("Tylenoll", "Advi1"). Exact-match-only lookup would fail on realistic input. RapidFuzz's `WRatio` scorer with an 80% threshold (`normalization_service.FUZZY_MATCH_THRESHOLD`) balances catching near-misses against wrongly matching two different real drug names that happen to look similar. The threshold is a tunable safety parameter, not an arbitrary constant.

**Explicit "unknown" state.** Every medicine that fails to match and every drug pair with no interaction record is surfaced to the user as `unknown`, never silently dropped or treated as "no interaction found = safe." This is the single most important UX/safety decision in the app and is enforced structurally: `find_interactions()` returns two separate lists (`interactions`, `unknown_pairs`), and the frontend renders both.

**Idempotent, replayable pipeline.** Because normalization is deterministic given the dataset, and the dataset is versioned as a static JSON file, a stored prescription's normalized medicine list can be replayed through `find_interactions` and `explain_interactions` again later (`rebuild_report_from_prescription`) without re-running OCR or re-calling the LLM for the raw input — only for generating the same explanations. This is why the database stores the *normalized* medicine list (`medicines_json`), not just the raw input.

---

## 7. Data Flow Through the System

```
Manual text  ──┐
               ├──▶ list[str] of raw medicine names
OCR image    ──┘        │
                         ▼
              normalize_medicine_list()
                         │  (RapidFuzz against brand_to_generic.json)
                         ▼
              list[NormalizedMedicine]  ──▶ persisted as medicines_json
                         │
                         ▼
              find_interactions()
                         │  (lookup against drug_interactions.json)
              ┌──────────┴───────────┐
              ▼                      ▼
   list[InteractionResult]   list[UnknownPair]
              │
              ▼
     explain_interactions()
        (Gemini API call per interaction, or fallback template)
              │
              ▼
           RiskReport  ──▶  HTTP JSON response  ──▶  React RiskReportView
```

Nothing about a drug's *identity* or *interaction status* is ever decided inside the LLM call — the LLM receives already-resolved `drug_a`, `drug_b`, `severity`, `mechanism`, and `recommendation` fields and is instructed not to introduce new facts.

---

## 8. Important APIs, Services, and Integrations

| Integration | Type | Failure mode if unavailable |
|---|---|---|
| Google Gemini API | External HTTP API, optional | `explanation_service` catches all exceptions and any missing API key, returning a deterministic template sentence instead. The app never 500s because of Gemini being down or unconfigured. |
| Tesseract OCR binary | Local external binary (not a Python package), optional | `ocr_service.extract_text_from_image` raises a typed `OCRUnavailableError` with an actionable install message; the route converts this to HTTP 503, not a raw 500. Manual entry is completely unaffected. |
| Internal REST API | FastAPI, required | This is the only integration the frontend depends on. It is fully self-hosted, so "unavailable" only means the backend process isn't running — the frontend home page (`app/page.tsx`) catches this and renders a specific "backend not reachable" message instead of crashing the SSR render. |

Backend routes, grouped by resource:

- `GET /health` — liveness check
- `POST /patients`, `GET /patients`, `GET /patients/{id}` — patient profile CRUD (no update/delete implemented; not required by the product scope)
- `POST /prescriptions/manual` — typed medicine list → `RiskReport`
- `POST /prescriptions/ocr/{patient_id}` — image upload → `RiskReport`
- `GET /prescriptions/patient/{patient_id}` — prescription history for a patient
- `GET /prescriptions/{id}/report` — re-fetch/rebuild a report for a past prescription

---

## 9. Database/Storage Concepts

MediSense stores two entities: `Patient` and `Prescription` (see `app/db/models.py`). The **interaction and brand datasets are not stored in the database** — they live as static JSON files under `app/data/` and are loaded once per process via `functools.lru_cache`.

This split matters: patient/prescription data is *user-generated, mutable, and grows over time* — a relational database is the right tool. The interaction dataset is *curated, versioned, and changes only when a maintainer reviews and edits it* — treating it as code-reviewed data (JSON in version control) rather than as database rows means:

- Changes to medical interaction data go through the same review process (git diff, PR) as code changes.
- The dataset can be inspected and audited by simply opening a file, with no database access needed.
- There's no risk of a runtime bug silently corrupting the safety-critical dataset.

SQLite was chosen over Postgres/MySQL for local development and this project's scope: it requires no separate server process, ships as a single file, and SQLAlchemy's abstraction means switching `DATABASE_URL` to a Postgres connection string is the only change needed to move to a "real" database in production (see Tradeoffs, Section 14).

`Prescription.medicines_json` stores the **normalized** medicine list (not just raw input) as a JSON-encoded string column rather than a separate child table. This is a deliberate denormalization: the list is always read and written as a single unit (never queried by individual medicine), so a relational join would add complexity with no benefit.

---

## 10. Security and Privacy Considerations

MediSense handles data that is sensitive by nature (a patient's medication list), even though this build has no authentication layer (out of scope for the stated product; see Limitations). Considerations actually implemented:

- **CORS is explicitly restricted** (`app/core/config.py: cors_origins`) to the known frontend origin rather than left wide open (`*`), so the API cannot be casually called from arbitrary third-party pages in a browser context.
- **No secrets in source control.** `GEMINI_API_KEY` and any future credentials are read from environment variables via `pydantic-settings`, loaded from a `.env` file that is explicitly `.gitignore`d. `.env.example` documents required variables without real values.
- **Input validation at the boundary.** Every request body is a typed Pydantic model (`PatientCreate`, `ManualPrescriptionCreate`) — FastAPI rejects malformed input (wrong types, missing required fields, out-of-range age) before it reaches application code.
- **The LLM is never given free-rein over medical claims.** Because only verified, dataset-backed interactions are sent to Gemini for explanation, there is no path by which a prompt-injected or hallucinated medical claim can reach the user's risk report — the worst a compromised or misbehaving LLM call can do is produce an oddly-worded (but factually bounded) sentence, which is why the prompt explicitly says "do not add any new facts."
- **Explicit non-goals** (would be required before any real deployment with real patient data): authentication/authorization, encryption at rest, audit logging, HIPAA-grade access controls. This project is a learning/demo build; see the Disclaimer in the root README, and Limitations below.

---

## 11. Error Handling Concepts

The guiding rule: **a missing optional integration must degrade gracefully; the deterministic core (normalization + interaction lookup) must never silently fail.**

- `explanation_service.explain_interaction` wraps the Gemini call in a bare `except Exception` and falls back to a template. This is one of the few places a broad exception catch is justified: a third-party network call has many failure modes (timeout, auth error, quota, malformed response), and *none* of them should turn into a 500 for the user — the explanation is a "nice to have" layer over a fact that's already been computed correctly.
- `ocr_service` raises a **specific, typed** exception (`OCRUnavailableError`) rather than letting `pytesseract`'s `TesseractNotFoundError` (or an `ImportError` if the package itself is missing) bubble up as an opaque 500. The route layer (`prescriptions.py`) catches this one specific type and returns HTTP 503 with the original actionable message — callers can distinguish "OCR isn't set up" from "something is broken."
- Resource-not-found (missing patient, missing prescription) is handled with FastAPI's `HTTPException(status_code=404)` at the route layer, immediately after a `db.get()` — not deep inside a service function, so services stay free of HTTP-specific concerns and remain independently testable.
- Pydantic validation errors (bad request shape) are handled automatically by FastAPI and return HTTP 422 with a field-level error body — no custom code needed, which is itself a reason FastAPI + Pydantic was chosen over a framework requiring hand-written validation.

---

## 12. Testing Concepts

The backend test suite (`backend/tests/`) is organized by what it tests, not by which file it tests:

- `test_normalization.py` — unit tests for the fuzzy-matching logic in isolation (no DB, no HTTP).
- `test_interaction_engine.py` — unit tests for the deterministic lookup, including order-independence (`warfarin+aspirin` must equal `aspirin+warfarin`) and correct severity prioritization.
- `test_api.py` — integration tests through FastAPI's `TestClient`, exercising real HTTP routes end-to-end against an isolated in-memory SQLite database (see `conftest.py`).

**Why an in-memory database per test, not mocks.** Mocking the ORM layer would mean the tests no longer verify that models, schemas, and routes actually agree with each other. A real (if ephemeral) SQLite database, created fresh via `Base.metadata.create_all()` for every test function and torn down after, gives genuine end-to-end confidence at negligible cost (SQLite's `:memory:` mode is effectively free). See `DEBUGGING_LOG.md` for the `StaticPool` requirement this uncovered.

**Why Gemini and Tesseract are not called in tests.** Neither is configured in the test environment (no API key set, no binary installed), and the code is written so that's fine: `explanation_service` falls back to its deterministic template whenever no key is configured, so `test_api.py`'s end-to-end test can assert `report["interactions"][0]["explanation"]` is non-empty without needing real credentials. OCR is not covered by automated tests in this build because it requires the Tesseract binary as an external dependency; it was instead verified manually (see `IMPLEMENTATION_WORKFLOW.md`).

The frontend has no automated test suite in this build (see Limitations) — it was verified through `next build`, `next lint`, and manual end-to-end checks against a running backend (documented in `IMPLEMENTATION_WORKFLOW.md`). For a project this size, the backend (where all the safety-critical logic lives) is where automated tests earn their cost; a component-testing framework (Vitest + React Testing Library, or Playwright for e2e) is the natural next addition before the frontend grows further.

---

## 13. Deployment Concepts

This build targets **local development**, but every configuration choice was made to keep a path to production open without rework:

- **12-factor configuration.** All environment-specific values (database URL, API keys, CORS origins) come from environment variables, never hardcoded, via `pydantic-settings`. The same code runs in dev and prod; only the `.env` differs.
- **Stateless backend process.** The FastAPI app holds no in-memory session state (datasets are loaded read-only and cached with `lru_cache`); this means it can be horizontally scaled behind a load balancer, or deployed as a single container, without code changes.
- **Database swap-in.** Because SQLAlchemy is the only thing that talks to the database, switching `DATABASE_URL` from `sqlite:///...` to `postgresql://...` (with the `psycopg2` or `psycopg` driver added to `requirements.txt`) is the entire migration for the storage layer.
- **Frontend/backend independence.** The frontend only ever calls the backend through `NEXT_PUBLIC_API_BASE_URL` — it can be deployed to a static/edge host (e.g., Vercel) while the backend runs elsewhere (e.g., a container on Render/Fly.io/AWS), as long as CORS on the backend allows the deployed frontend origin.
- **What production would still need** (explicitly out of scope for this build): a WSGI/ASGI process manager (e.g., `gunicorn` with `uvicorn` workers), HTTPS termination, a managed Postgres instance, structured logging/observability, and secrets management (a vault or platform-native secret store instead of a `.env` file). See root `README.md` for a concrete recommended deployment procedure.

---

## 14. Important Engineering Tradeoffs

### 14.1 Deterministic dataset lookup vs. LLM-based interaction detection

- **Alternatives:** (a) ask an LLM directly "do these drugs interact and how severely," (b) call a live third-party drug-interaction API (e.g., a commercial clinical database), (c) curated static dataset + deterministic lookup (chosen).
- **Chosen:** (c).
- **Why:** Medical safety claims must be auditable and reproducible. An LLM asked the same question twice can give different answers, can hallucinate a severity level, and offers no way to trace *why* it said what it said. A static, version-controlled dataset means every claim in the app can be traced to a specific JSON entry that a human reviewed.
- **Advantages:** 100% reproducible, auditable via `git blame`, no external cost/latency/rate-limit for the safety-critical path, works fully offline.
- **Disadvantages:** Coverage is limited to what's curated (this build ships ~25 real, well-documented interaction pairs and ~50 brand mappings as a demonstrative dataset, explicitly not exhaustive). Expanding coverage requires manual curation effort, not just "asking the model more questions."
- **When another choice is better:** A production clinical tool would prefer (b) — integrating a licensed, continuously-updated clinical interaction database (e.g., First Databank, Lexicomp) — trading a licensing cost for comprehensive, professionally maintained coverage. Option (a) is essentially never appropriate for a safety-critical yes/no medical determination.

### 14.2 LLM used only for explanation, with a deterministic fallback

- **Alternatives:** (a) no LLM at all — show only the raw mechanism/recommendation text from the dataset, (b) LLM required, app fails if unconfigured, (c) LLM optional with automatic template fallback (chosen).
- **Chosen:** (c).
- **Why:** The dataset's `mechanism`/`recommendation` fields are already accurate but written in a fairly clinical register. An LLM can rephrase them more warmly for a layperson. Making it optional means the app is fully functional, testable, and demoable with zero external API keys — an important property for a learning project meant to be rebuilt independently.
- **Advantages:** Zero-config functionality out of the box; no test flakiness from network calls; graceful degradation under Gemini outages or quota limits.
- **Disadvantages:** Explanation quality/tone varies depending on whether Gemini is configured (template text is more mechanical). Requires the `explanation_service` to maintain two code paths.
- **When another choice is better:** If explanation quality is a core product differentiator and the target users always have API access provisioned, requiring the LLM (b) simplifies the code at the cost of availability.

### 14.3 SQLite vs. Postgres/MySQL for persistence

- **Alternatives:** SQLite (chosen), Postgres, MySQL, or no database at all (flat files/JSON for patient records).
- **Chosen:** SQLite via SQLAlchemy.
- **Why:** Zero setup for a learning/demo project — no separate server process to install, configure, or keep running. SQLAlchemy's engine abstraction means this is not a dead-end: `DATABASE_URL` is the only thing that needs to change to move to Postgres.
- **Advantages:** Instant local setup, single-file database is trivial to inspect/reset/back up during development, no network dependency.
- **Disadvantages:** Not suitable for concurrent multi-writer production traffic (SQLite serializes writes at the file level); no built-in replication/backup tooling; not viable if the app is deployed across multiple stateless containers unless the SQLite file is on shared, properly-locked storage (generally not recommended).
- **When another choice is better:** Any real multi-user deployment, especially one deployed as multiple backend replicas, should use Postgres from the start.

### 14.4 RapidFuzz threshold-based fuzzy matching vs. exact-match-only or full NLP/embedding matching

- **Alternatives:** (a) exact string match only, (b) RapidFuzz threshold matching (chosen), (c) embedding-based semantic similarity (e.g., a sentence-transformer model).
- **Chosen:** (b).
- **Why:** Prescriptions realistically contain typos and OCR errors, so (a) would fail too often on real input. (c) is significant overkill for matching against a small, curated vocabulary of drug names — it would add a model dependency, GPU/CPU cost, and non-determinism for a problem that character-level fuzzy matching solves well.
- **Advantages:** Fast (RapidFuzz is C++-backed), no model weights to ship, deterministic given the same dataset, tunable via a single threshold constant.
- **Disadvantages:** Can still mismatch two genuinely different but visually similar drug names (a known limitation of any fuzzy string method); the 80% threshold is a heuristic, not derived from a formal error-rate analysis.
- **When another choice is better:** At a much larger vocabulary size (thousands of drug names, multiple languages, or highly abbreviated clinical shorthand), an embedding-based or hybrid approach may reduce mismatches that pure edit-distance similarity produces.

### 14.5 Tesseract (local OCR) vs. a cloud OCR API (e.g., Google Vision, AWS Textract)

- **Alternatives:** Tesseract via `pytesseract` (chosen), a cloud OCR API.
- **Chosen:** Tesseract, per the README's stated stack.
- **Why:** Free, runs entirely offline, no per-image cost or external data transfer of a (potentially sensitive) prescription photo.
- **Advantages:** No API key, no cost, no network dependency, keeps prescription images from ever leaving the user's machine/server.
- **Disadvantages:** Materially lower accuracy than commercial cloud OCR on messy handwriting or low-quality photos; requires a separate binary install per OS (not just a `pip install`), which is a real onboarding friction point (documented in `DEBUGGING_LOG.md` and `IMPLEMENTATION_WORKFLOW.md`).
- **When another choice is better:** A production product that needs to reliably read handwritten prescriptions (Tesseract is weak at handwriting) would likely need a cloud OCR/handwriting-recognition API, accepting the cost and privacy tradeoff of sending images to a third party (with a signed data processing agreement, for health data).

### 14.6 Monorepo (single Git repository, two independent apps) vs. separate repositories

- **Alternatives:** one repo with `backend/` and `frontend/` folders (chosen), two separate repositories with independent versioning.
- **Chosen:** monorepo.
- **Why:** The project is small enough that coordinated changes (e.g., a new API field used immediately by the frontend) benefit from being reviewed and committed together; there's no independent release cadence or separate team ownership that would justify splitting them.
- **Advantages:** One `git clone` gets the whole project; documentation (this `docs/` folder) naturally covers both sides without cross-repo links; simpler for a learning project to navigate.
- **Disadvantages:** Backend and frontend dependency installs and CI pipelines must be scoped per-folder rather than running against the repo root; slightly more setup noise if the two apps ever needed fully independent deployment schedules.
- **When another choice is better:** If backend and frontend were owned by different teams with different release cycles, or if the backend needed to serve multiple independent frontends, separate repositories (or a proper monorepo tool like Nx/Turborepo) would be worth the added process.

---

## Concepts You Should Understand Before Recreating This Project

- What a REST API request/response cycle looks like, and why request/response *shapes* are declared as Pydantic models rather than raw dicts.
- Why "generic name" vs. "brand name" matters for a drug database (many-to-one mapping).
- What fuzzy string matching is and what a similarity score threshold trades off (recall vs. precision).
- Why a lookup table is more trustworthy than a generative model for a factual yes/no determination.
- The difference between a Python **package** (`pytesseract`) and an OS-level **binary** (`tesseract.exe`) — installing one does not install the other.
- What environment variables are for, and why `.env` files are excluded from version control while `.env.example` is committed.
- What CORS is and why a backend must explicitly allow a frontend's origin.
- The difference between a unit test (one function, no I/O) and an integration test (real HTTP call through the whole stack), and why this project has both.
- Why SQLite's `:memory:` mode requires connection pooling awareness (`StaticPool`) to behave correctly across multiple connections — see `DEBUGGING_LOG.md`.
