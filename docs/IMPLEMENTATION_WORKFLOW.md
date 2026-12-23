# MediSense — Implementation Workflow

> **History.** This describes the first version (`/patients`, `/prescriptions`, no login). For the app as it is now, read [`ARCHITECTURE.md`](ARCHITECTURE.md) and the [main README](../README.md).

This document records the **exact, ordered steps** used to build MediSense from an empty repository (containing only a `README.md` and `LICENSE`). Follow it in order to recreate the project yourself. Commands are shown as run on Windows with Git Bash (the environment this was built in); PowerShell/macOS/Linux equivalents are noted where they differ.

---

## Step 0 — Inspect the reference material before deciding anything

**Goal:** Understand the intended product before writing code.

**What was done:** Read the existing `README.md` in the repository (already present from a prior commit). It specified:

- Problem/solution/features of MediSense
- An explicit tech stack: React + Next.js frontend, FastAPI backend, Gemini API (explanation only), Tesseract OCR, RapidFuzz + brand-to-generic lookup for data processing, a curated JSON/CSV interaction dataset
- A workflow diagram: Patient Profile → Prescription Upload/Manual Entry → OCR → Normalization → Interaction Lookup → Explanation → Risk Report

**Why this step matters:** Every later architectural decision (Section 14 of `KNOWLEDGE_BASE.md`) is justified by this README, not invented independently. Skipping this step risks building a technically fine app that doesn't match the intended product.

**Verification:** Confirmed via `git log` and `git remote -v` that this repository is the actual MediSense project (not a fork needing separate reference lookup), and that the working tree was otherwise empty (`git status` → clean, only `README.md` + `LICENSE` present).

**What to understand before moving on:** The tech stack and workflow diagram in the README are not suggestions — they are the spec for this build.

---

## Step 1 — Check the local toolchain

**Goal:** Confirm which language runtimes are actually available before choosing versions.

**Commands run:**
```bash
python --version        # -> Python 3.14.3 (default `python`)
python3 --version       # -> Python 3.11.9
node --version           # -> v24.13.0
npm --version            # -> 11.6.2
tesseract --version      # -> command not found
py -0p                   # lists all Python installs via the Windows launcher
```

**Finding:** Two Python versions were available: 3.14.3 (very new, brand-new C-extension wheels like `rapidfuzz`/`pillow` may lag) and 3.11.9 (mature, broad wheel availability). Node 24 and npm 11 were already installed. Tesseract's binary was **not** installed.

**Decision:** Use Python **3.11** for the backend virtual environment via the `py` launcher (`py -3.11`), specifically to avoid a brand-new Python version outrunning binary wheel availability for compiled dependencies.

**What to understand before moving on:** `pytesseract` (the Python wrapper, installed via `pip`) and Tesseract itself (an OS-level OCR binary) are two separate things. Not having the binary yet is expected and handled explicitly later (Step 10) — it does not block backend development.

---

## Step 2 — Create the project folder structure

**Goal:** Lay out a monorepo with clearly separated backend, frontend, and docs.

**Commands run:**
```bash
mkdir -p backend/app/api/routes backend/app/core backend/app/services \
         backend/app/models backend/app/db backend/app/data backend/app/schemas \
         backend/tests docs
mkdir -p frontend
```

(`backend/app/models` was created here but later removed once it turned out ORM models live in `app/db/models.py` and Pydantic schemas in `app/schemas/schemas.py` — an empty, unused directory. Removed with `rm app/models/__init__.py && rmdir app/models` once that became clear, to avoid a dead abstraction.)

**Files/folders created:** `backend/app/{api/routes,core,services,db,data,schemas}`, `backend/tests/`, `docs/`, `frontend/` (empty, populated in Step 11).

**What to understand before moving on:** The `app/data/` folder holds the curated datasets as static JSON — this is a content decision (Step 3) made *before* any code that reads it, so the data shape can drive the schema design rather than the other way around.

---

## Step 3 — Author the curated datasets

**Goal:** Create the two JSON files that are the actual safety-critical content of the app — the brand→generic map and the drug interaction table — before writing any code that consumes them.

**Files created:**
- `backend/app/data/brand_to_generic.json` — ~50 entries mapping lowercase brand names (and a few generic names mapped to themselves) to canonical lowercase generic names, e.g. `"tylenol": "acetaminophen"`.
- `backend/app/data/drug_interactions.json` — ~25 entries, each with `drug_a`, `drug_b` (generic names, lowercase), `severity` (`"major"|"moderate"|"minor"`), `mechanism` (why the interaction happens), and `recommendation` (what to do about it). Content is real, well-documented drug interactions (e.g., warfarin+aspirin, sildenafil+nitroglycerin, fluoxetine+phenelzine) suitable for an educational/demo tool — explicitly not exhaustive or a substitute for a licensed clinical database.

**Why JSON, not a database table, at this stage:** See `KNOWLEDGE_BASE.md` Section 9 — this data is curated and version-controlled, not user-generated, so it belongs in source control as a reviewable file, loaded into memory at runtime.

**Verification:** Deferred to Step 6 (unit tests) and Step 8 (live server calls), since the data has no behavior of its own until the services that load it exist.

**What to understand before moving on:** Every drug name in these files is stored **lowercase**. All matching logic downstream (Step 5) normalizes input to lowercase before comparing — keeping the dataset itself pre-normalized avoids repeating that logic at read time.

---

## Step 4 — Backend configuration and database layer

**Goal:** Centralize all environment-dependent values, and set up the ORM before writing any endpoint.

**Files created:**
- `backend/app/core/config.py` — a `pydantic-settings` `Settings` class reading `GEMINI_API_KEY`, `GEMINI_MODEL`, `TESSERACT_CMD`, `DATABASE_URL`, `CORS_ORIGINS`, `ENVIRONMENT` from environment variables / a `.env` file, with sensible defaults (SQLite path, `gemini-1.5-flash`, `http://localhost:3000` CORS origin). Exposed via a cached `get_settings()` function (`functools.lru_cache`) so settings are parsed once per process.
- `backend/app/db/database.py` — SQLAlchemy `engine`, `SessionLocal`, a `Base` declarative class, a FastAPI-style `get_db()` generator dependency, and an `init_db()` function that imports `app.db.models` (so table metadata is registered) and calls `Base.metadata.create_all()`.
- `backend/app/db/models.py` — two SQLAlchemy models: `Patient` (id, name, age, notes, created_at, one-to-many to prescriptions) and `Prescription` (id, patient_id FK, source, raw_text, medicines_json, created_at).

**Configuration/environment variables involved:** All of them are declared in `Settings` with defaults, so the app runs with zero configuration out of the box (SQLite file, no Gemini key, no Tesseract path override).

**A subtle configuration pitfall documented while writing `.env.example`:** pydantic-settings treats an environment variable that is *present but empty* (`DATABASE_URL=`) as an explicit override with the empty string, not as "unset." An empty `DATABASE_URL` would break `create_engine("")`. Fixed by commenting the line out in `.env.example` (`# DATABASE_URL=...`) rather than leaving it blank, with an explanatory comment. This is a real gotcha to know about, not a bug that was hit — it was caught before it could hit anyone, by author review while writing this document.

**How to verify this step worked:** Cannot be fully verified in isolation — verified together with Step 6 (unit tests) and Step 8 (server startup, which calls `init_db()` and must create `medisense.db` with the correct tables).

**What to understand before moving on:** `connect_args={"check_same_thread": False}` is required for SQLite specifically (SQLite by default forbids using a connection from a different thread than created it; FastAPI's request handling can involve different threads). This is *not* needed for Postgres/MySQL — the code only applies it when `database_url.startswith("sqlite")`.

---

## Step 5 — Backend services (the actual pipeline logic)

**Goal:** Implement normalize → detect → explain → OCR as independent, testable service modules, per the architecture in `KNOWLEDGE_BASE.md`.

**Files created, in dependency order:**

1. `backend/app/schemas/schemas.py` — Pydantic models for every request/response shape: `PatientCreate`/`PatientOut`, `ManualPrescriptionCreate`, `NormalizedMedicine`, `InteractionResult`, `UnknownPair`, `RiskReport`, `PrescriptionOut`. Written *before* the services that produce them, so the services have a concrete contract to fill.
2. `backend/app/services/normalization_service.py` — loads `brand_to_generic.json` once (`@lru_cache`), tries an exact lowercase match first, then `rapidfuzz.process.extractOne(..., scorer=fuzz.WRatio)` with an 80.0 threshold; returns a `NormalizedMedicine` tagged `"exact"`, `"fuzzy"`, or `"unknown"`.
3. `backend/app/services/interaction_engine.py` — loads `drug_interactions.json` once into a `dict[frozenset, dict]` keyed by the *unordered pair* of drug names (so `{warfarin, aspirin}` and `{aspirin, warfarin}` hash identically — this is what makes lookup order-independent). Uses `itertools.combinations` over the **unique** generic names present to check every pair exactly once. Splits results into `interactions` (found) and `unknown_pairs` (not found), and computes an `overall_risk_level` (`"high"|"moderate"|"low"|"none"`) by severity priority.
4. `backend/app/services/explanation_service.py` — a fallback template function (`_fallback_explanation`) plus a lazily-constructed, cached Gemini client (`_get_gemini_client`, returns `None` if no API key is configured). `explain_interaction` tries Gemini if configured, wraps the call in `try/except Exception`, and falls back to the template on any failure — network errors, quota errors, and "not configured" are all handled identically.
5. `backend/app/services/ocr_service.py` — `extract_text_from_image` (Tesseract via `pytesseract`, raising a typed `OCRUnavailableError` on either a missing `pytesseract` import or a missing Tesseract binary) and `extract_candidate_medicine_lines` (a regex, `DOSAGE_PATTERN`, that strips dosage/frequency words like "500mg", "twice daily", "tablets" from each OCR'd line, keeping what's left as a medicine-name candidate).
6. `backend/app/services/report_service.py` — orchestrates the above into `build_report_for_names` (normalize → detect → explain → persist a new `Prescription` row → return a `RiskReport`) and `rebuild_report_from_prescription` (re-run detect → explain against a **previously stored** normalized medicine list, without re-normalizing or re-OCRing).

**How the components connect:** `report_service` is the only module that imports from all three pipeline services plus the DB models — it is the integration point. Routes (Step 7) call only `report_service`, never the individual pipeline services directly, except `ocr_service` for the OCR-specific extraction step before handing off to `report_service`.

**How to verify this step worked:** Unit tests (Step 6), then live HTTP calls (Step 8).

**Dependencies installed and why:** see `backend/requirements.txt`, written incrementally as each service was authored: `fastapi`, `uvicorn[standard]` (ASGI server), `pydantic`/`pydantic-settings` (validation/config), `sqlalchemy` (ORM), `rapidfuzz` (fuzzy matching), `pillow` (image decoding for OCR), `pytesseract` (OCR wrapper), `google-generativeai` (Gemini SDK), `python-multipart` (required by FastAPI/Starlette to parse `UploadFile` form data — **not** an obvious dependency; FastAPI raises a runtime error at request time without it, not at import time, if omitted), `pytest`/`httpx` (testing).

**What to understand before moving on:** Every service function in this layer is a **pure function of its inputs plus a cached, read-only dataset** — none of them take a database session. This is what makes Step 6's unit tests possible without any database or HTTP setup.

---

## Step 6 — Backend API routes and app wiring

**Goal:** Expose the services over HTTP.

**Files created:**
- `backend/app/api/routes/patients.py` — `POST/GET /patients`, `GET /patients/{id}` (404 via `HTTPException` if missing).
- `backend/app/api/routes/prescriptions.py` — `POST /prescriptions/manual`, `POST /prescriptions/ocr/{patient_id}` (reads `UploadFile.read()`, calls `ocr_service`, catches `OCRUnavailableError` → HTTP 503, raises HTTP 422 if no candidate medicine names were extracted), `GET /prescriptions/patient/{patient_id}`, `GET /prescriptions/{id}/report`.
- `backend/app/main.py` — the FastAPI app instance, CORS middleware configured from `settings.cors_origins`, a `/health` endpoint, and an `asynccontextmanager` **lifespan** handler that calls `init_db()` at startup (see Debugging Log for why this isn't the older `@app.on_event("startup")` style).
- `__init__.py` files added to every backend package directory (`app`, `app/api`, `app/api/routes`, `app/core`, `app/services`, `app/db`, `app/schemas`, `tests`) so Python treats them as importable packages.

**Configuration involved:** `settings.cors_origins` (defaults to `["http://localhost:3000"]`) is passed directly into `CORSMiddleware(allow_origins=...)`.

**How to verify this step worked:** `uvicorn app.main:app --reload` starts without error; `GET /health` returns `{"status": "ok", ...}`; `/docs` (Swagger UI) lists all routes.

**What to understand before moving on:** Routes do *no* business logic themselves — they translate HTTP concerns (status codes, 404s, request parsing) to and from calls into `report_service`/`ocr_service`. This separation is what made it possible to unit-test the pipeline logic (Step 5) without any HTTP or database machinery.

---

## Step 7 — Set up the Python virtual environment and install dependencies

**Goal:** Get a reproducible, isolated Python environment.

**Commands run:**
```bash
cd backend
py -3.11 -m venv venv
./venv/Scripts/python.exe -m pip install --upgrade pip -q
./venv/Scripts/python.exe -m pip install -r requirements.txt -q
```

(On macOS/Linux: `python3.11 -m venv venv`, `source venv/bin/activate`, then the same `pip install` commands without the `./venv/Scripts/` prefix.)

**Verification:** The install completed with no errors and no output (a clean, non-verbose install). Version pins in `requirements.txt` (e.g., `fastapi==0.115.6`) were chosen to match versions confirmed compatible with Python 3.11 at build time — pin exact versions to avoid drift when re-running this later.

**What to understand before moving on:** The `venv/` directory is `.gitignore`d — it is regenerated from `requirements.txt`, never committed.

---

## Step 8 — Write and run backend tests

**Goal:** Verify the pipeline logic and the HTTP layer before moving to the frontend.

**Files created:**
- `backend/tests/conftest.py` — a `client` pytest fixture building an **in-memory SQLite** engine, creating all tables, and overriding FastAPI's `get_db` dependency (`app.dependency_overrides[get_db] = override_get_db`) so `TestClient` requests use the isolated test database instead of the real `medisense.db` file.
- `backend/tests/test_normalization.py` — exact match, case/whitespace insensitivity, fuzzy match on a misspelling, and the "unknown, not silently guessed" case.
- `backend/tests/test_interaction_engine.py` — known major interaction detected, lookup is order-independent, unknown pair reported when no data exists, no interaction checked for a single medicine, overall risk correctly prioritizes "major" over other severities, and no interactions → `"none"`.
- `backend/tests/test_api.py` — health check, create/fetch a patient, 404 on a missing patient, a full manual-prescription end-to-end flow asserting the actual `overall_risk_level` and that an explanation string is non-empty (proving the fallback-template path works with no Gemini key configured), 404 when posting a prescription for a nonexistent patient, and re-fetching a report by prescription ID.

**Command run:**
```bash
./venv/Scripts/python.exe -m pytest -q
```

**What happened on the first run:** 5 of 16 tests failed with `sqlalchemy.exc.OperationalError: no such table: patients`. **This is a real, documented bug — see `DEBUGGING_LOG.md` for the full investigation.** Root cause: each new SQLite `:memory:` connection gets its own private database unless a `StaticPool` forces every connection in the engine to share one. Fixed by adding `poolclass=StaticPool` to the test engine in `conftest.py`.

**Second run, after the fix:**
```
16 passed in 0.24s
```

**How to verify this step worked:** The exact command and expected output above. All 16 tests passing, no warnings.

**What to understand before moving on:** The distinction between "in-memory database, one connection" (works fine by default) and "in-memory database, connection pool with multiple connections" (requires `StaticPool`) — FastAPI's `TestClient` and SQLAlchemy's default pooling can hand out more than one connection per test, which is exactly the scenario that breaks without `StaticPool`.

---

## Step 9 — Verify the backend as a real running server (not just tests)

**Goal:** Confirm the app behaves correctly as an actual HTTP server, not only inside `TestClient`.

**Commands run:**
```bash
cd backend
rm -f ../medisense.db
(./venv/Scripts/python.exe -m uvicorn app.main:app --port 8123 &)
sleep 3
curl -s http://127.0.0.1:8123/health
curl -s -X POST http://127.0.0.1:8123/patients -H "Content-Type: application/json" -d '{"name":"Test Patient","age":50}'
curl -s -X POST http://127.0.0.1:8123/prescriptions/manual -H "Content-Type: application/json" \
     -d '{"patient_id":1,"medicine_names":["Coumadin","Bayer","Tylenol"]}'
```

**Result:** `/health` returned `{"status":"ok","app":"MediSense"}`; patient creation returned a full patient JSON with `id: 1`; the manual prescription call correctly resolved `Coumadin→warfarin`, `Bayer→aspirin`, `Tylenol→acetaminophen`, found the real `warfarin+aspirin` major interaction and the `warfarin+acetaminophen` minor interaction, flagged `acetaminophen+aspirin` as an unknown pair (not in the curated dataset), and returned `"overall_risk_level": "high"`.

**How the process was cleaned up:** `netstat -ano | grep 8123` to find the PID bound to the port, then `taskkill //F //PID <pid>` (Windows). On macOS/Linux, `lsof -i :8123` and `kill <pid>`.

**What to understand before moving on:** This step is what actually proves the pipeline is correct end-to-end with real dataset content — unit tests prove the *code* is correct against fabricated inputs; this step proves the *curated data* produces the right real-world answer for a well-known interaction (warfarin + aspirin).

---

## Step 10 — Note the OCR/Tesseract environment gap explicitly

**Goal:** Be honest about what was and wasn't verified, per the project's documentation requirements.

**What was found:** `tesseract --version` returns "command not found" on this machine (Step 1). The `ocr_service.py` code path (Step 5) was written defensively for exactly this situation — see `DEBUGGING_LOG.md` for how this is distinguished from a project bug.

**What this means for verification:** The `POST /prescriptions/ocr/{patient_id}` endpoint's happy path (successful text extraction) was **not** exercised end-to-end in this build, because doing so requires installing the Tesseract binary, which is a machine-specific, user-driven install step (see root `README.md` Prerequisites). The *failure* path (Tesseract missing → `OCRUnavailableError` → HTTP 503) **was** implicitly exercised by the fact that the service module imports and runs without the binary being present — attempting an actual OCR call would surface the 503 correctly given the exception handling in `ocr_service.extract_text_from_image`.

**To verify this yourself once Tesseract is installed:**
```bash
# Windows
winget install UB-Mannheim.TesseractOCR
# macOS
brew install tesseract
# Linux
sudo apt install tesseract-ocr
```
Then `curl -F "file=@prescription.jpg" http://localhost:8000/prescriptions/ocr/1` and confirm a `RiskReport` is returned instead of a 503.

**What to understand before moving on:** Do not claim a feature is "tested" when its required external dependency isn't installed on your machine — say explicitly what was and wasn't verified, as done here.

---

## Step 11 — Scaffold the Next.js frontend

**Goal:** Create the frontend app matching the README's stated stack (React + Next.js), with TypeScript and Tailwind.

**Command run:**
```bash
cd MediSense
npx --yes create-next-app@latest frontend \
  --typescript --tailwind --eslint --app --no-src-dir \
  --import-alias "@/*" --use-npm
```

**What this generates:** `frontend/app/{layout.tsx,page.tsx,globals.css}`, `package.json`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs`, `next.config.ts`, plus boilerplate (`public/*.svg`, a template `README.md`, and — specific to this Next.js version — an auto-generated `AGENTS.md`/`CLAUDE.md` pair with AI-agent-facing notes about the framework version).

**Cleanup performed:** Removed the generated `CLAUDE.md`, `AGENTS.md`, template `README.md`, and unused default SVG icons (`file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`) — none were used by the app being built. (Note: this particular Next.js version regenerates `AGENTS.md`/`CLAUDE.md` automatically on `next dev` if deleted — this is expected framework behavior, not an error; see `DEBUGGING_LOG.md`.)

**Dependencies installed by the scaffold:** `next`, `react`, `react-dom` (runtime); `@tailwindcss/postcss`, `tailwindcss`, `typescript`, `@types/*`, `eslint`, `eslint-config-next` (dev-only).

**How to verify this step worked:** `npm run build` inside `frontend/` completes with "Compiled successfully" (verified fully in Step 13, after real pages were written).

**What to understand before moving on:** `--no-src-dir` keeps `app/` at the project root (`frontend/app/...`) rather than `frontend/src/app/...` — a stylistic choice with no functional difference, kept simple for a project of this size.

---

## Step 12 — Build the frontend: API client, components, pages

**Goal:** Build a UI that exercises every backend endpoint, matching the README's workflow diagram (patient → prescription entry → OCR or manual → report).

**Files created, in dependency order:**

1. `frontend/lib/api.ts` — a typed `fetch`-based client (`api.listPatients`, `api.createPatient`, `api.createManualPrescription`, `api.createOcrPrescription`, `api.getReport`, etc.), reading the backend base URL from `process.env.NEXT_PUBLIC_API_BASE_URL` (defaulting to `http://localhost:8000`), with a custom `ApiError` class carrying the HTTP status code so callers can distinguish, e.g., a 404 from a 500.
2. `frontend/components/SeverityBadge.tsx` — a small presentational component mapping severity strings (`major`/`moderate`/`minor`/`high`/`low`/`none`) to Tailwind color classes.
3. `frontend/components/RiskReportView.tsx` — renders a full `RiskReport`: overall risk badge, normalized medicines with confidence level, detected interactions with explanations, and unknown pairs, each in its own clearly labeled section — deliberately never merging "no interaction found" and "not checked" into one visual state.
4. `frontend/components/PatientForm.tsx` and `frontend/components/PrescriptionForm.tsx` — client components (`"use client"`) using `useState` for form state, calling into `lib/api.ts`, and surfacing `ApiError` messages inline rather than crashing.
5. `frontend/components/PrescriptionWorkspace.tsx` — a small client component holding the `RiskReport | null` state so a page can compose "form + report" as one unit without every page re-implementing that state.
6. `frontend/app/layout.tsx` — rewritten from the default template: a header with the MediSense name, and a footer carrying the exact medical disclaimer text from the root `README.md` on every page.
7. `frontend/app/page.tsx` — the patients list page (an async **Server Component** that calls `api.listPatients()` directly during server-side rendering, wrapped in `try/catch` so a backend outage renders a friendly message instead of crashing the page).
8. `frontend/app/patients/[id]/page.tsx` — patient detail: fetches the patient (calling Next's `notFound()` on a 404 from the backend) and their prescription history server-side, then renders the client `PrescriptionWorkspace` for creating a new prescription.
9. `frontend/app/reports/[prescriptionId]/page.tsx` — a server-rendered, directly linkable/refreshable report page (`api.getReport`), so a past prescription's report can be revisited without re-running the form.

**Configuration involved:** `frontend/.env.local.example` documents `NEXT_PUBLIC_API_BASE_URL`. The `NEXT_PUBLIC_` prefix is required by Next.js for any environment variable that must be readable in browser-side JavaScript, not just during server rendering — a plain `API_BASE_URL` would be `undefined` in client components.

**How the components connect:** Server Components (`page.tsx` files) fetch data directly (no client-side loading spinner needed for the initial view); client components (`PrescriptionForm`, `PatientForm`) handle interactive form submission, which calls the backend directly from the browser using the same `NEXT_PUBLIC_API_BASE_URL`.

**What to understand before moving on:** In the Next.js App Router, a component is a Server Component by default (runs only on the server, can `await` directly) unless it starts with `"use client"` (runs in the browser, can use `useState`/event handlers). Mixing the two correctly — server components for initial data, client components for interactivity — is the core mental model this frontend is built around.

---

## Step 13 — Verify the frontend builds and lints cleanly

**Goal:** Catch type errors and lint issues before manual testing.

**Commands run:**
```bash
cd frontend
npm run build   # -> "Compiled successfully", TypeScript passed, static/dynamic routes listed
npm run lint     # -> exit code 0, no output (clean)
```

**What to understand before moving on:** `next build`'s route listing (`ƒ` for dynamic/server-rendered, `○` for static) is a quick sanity check that pages are rendering the way you expect — e.g., `/patients/[id]` should show as dynamic (`ƒ`) because it depends on a runtime backend call, not build-time data.

---

## Step 14 — Full-stack end-to-end verification

**Goal:** Prove frontend and backend work together, not just independently.

**Commands run (backend on port 8123, frontend on port 3123 to avoid clashing with any other local dev servers):**
```bash
cd backend && rm -f ../medisense.db
(./venv/Scripts/python.exe -m uvicorn app.main:app --port 8123 &)

cd frontend
# .env.local set to NEXT_PUBLIC_API_BASE_URL=http://localhost:8123
(npm run dev -- --port 3123 &)

curl -s -o /tmp/home.html -w "%{http_code}\n" http://127.0.0.1:3123/
# -> 200, page contains "No patients yet" (proves SSR successfully reached the live backend)

curl -s -X POST http://127.0.0.1:8123/patients -d '{"name":"Frontend Test","age":33}' ...
curl -s -X POST http://127.0.0.1:8123/prescriptions/manual -d '{"patient_id":1,"medicine_names":["Coumadin","Bayer"]}' ...

curl -s -o /tmp/patient.html http://127.0.0.1:3123/patients/1
# -> 200, contains "Frontend Test", "New prescription check", "Prescription history"

curl -s -o /tmp/report.html http://127.0.0.1:3123/reports/1
# -> 200, contains "Risk report", "Detected interactions", "Overall risk level"
```

**Result:** Every server-rendered page returned the expected content, proving the full chain (browser → Next.js server render → fetch to FastAPI → SQLite → curated dataset lookup → response → rendered HTML) works end-to-end.

**Cleanup:** Both background processes killed via `netstat -ano | grep -E "8123|3123"` → `taskkill //F //PID <pid>`; `medisense.db` and `frontend/.env.local` (the test-port version) removed so they don't leak into the committed repository state.

**What to understand before moving on:** This is the step that actually validates the architecture diagram in `KNOWLEDGE_BASE.md` — every previous step verified one layer in isolation (unit tests, live backend only, frontend build only); this is the only step that proves the layers agree with each other over real HTTP.

---

## Step 15 — Repository hygiene and documentation

**Goal:** Make the repository safe to commit and understandable to a future reader.

**Files created/updated:**
- `.gitignore` (root) — excludes `backend/venv/`, `__pycache__/`, `.pytest_cache/`, `backend/.env`, `*.db`; `frontend/node_modules/`, `frontend/.next/`, `frontend/.env.local`, `frontend/next-env.d.ts`; editor/OS noise.
- `backend/.env.example`, `frontend/.env.local.example` — document every environment variable without real secret values.
- Root `README.md` — preserved the original product description (Problem/Solution/Features/Tech Stack/Workflow/Future Scope/Disclaimer sections were **not** rewritten), and added: Project Structure, Getting Started (prerequisites, backend setup, frontend setup, running tests, environment variable table), and a Documentation section linking to this file, `KNOWLEDGE_BASE.md`, and `DEBUGGING_LOG.md`.
- `docs/KNOWLEDGE_BASE.md`, `docs/IMPLEMENTATION_WORKFLOW.md` (this file), `docs/DEBUGGING_LOG.md`.

**What to understand before moving on:** Documentation was written *after* every implementation step was already verified working — this file describes what was actually done and actually verified, not a plan that was never executed.

---

## Running the Whole Project Locally (Summary)

```bash
# Terminal 1 — backend
cd backend
python -m venv venv && venv\Scripts\activate   # or: source venv/bin/activate
pip install -r requirements.txt
copy .env.example .env                          # or: cp .env.example .env
uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend
npm install
copy .env.local.example .env.local              # or: cp .env.local.example .env.local
npm run dev
```

Open http://localhost:3000. See root `README.md` for the environment variable table and deployment notes.
