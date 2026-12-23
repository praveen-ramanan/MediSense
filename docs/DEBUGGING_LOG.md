# MediSense — Debugging Log

This is a record of real issues encountered while building MediSense, in the order they occurred. Each entry follows: Symptom → Error message → Initial suspicion → Investigation → Root cause → Fix → Verification → General lesson. Issues caused by the local environment (rather than the project's code) are labeled explicitly.

---

## Issue 1: `sqlalchemy.exc.OperationalError: no such table` in API tests only

**Category:** Project bug (test infrastructure), not environment.

**Symptom:** Running `pytest -q` in `backend/` produced `16` collected tests, but the 5 tests in `test_api.py` all failed, while the 11 tests in `test_normalization.py` and `test_interaction_engine.py` passed.

**Error message:**
```
sqlalchemy.exc.OperationalError: (sqlite3.OperationalError) no such table: patients
[SQL: INSERT INTO patients (name, age, notes, created_at) VALUES (?, ?, ?, ?)]
```

**What was initially suspected:** That `Base.metadata.create_all(bind=engine)` in the test fixture (`conftest.py`) wasn't being called before the test ran, or that the dependency override (`app.dependency_overrides[get_db]`) wasn't taking effect and requests were hitting the real (uninitialized) production engine instead of the test engine.

**Investigation:** Added no debug prints — the traceback itself was enough once read carefully: `create_all()` clearly *did* run (no error there), and the dependency override clearly *was* active (the error came from the fixture's own `sqlite:///:memory:` engine, not the real `medisense.db` path). The actual clue was that the failure was an `INSERT` failing to find a table that `create_all()` should have just created — meaning the `INSERT` was happening against a *different* database connection than the one `create_all()` ran against.

**Root cause:** SQLite's `sqlite:///:memory:` creates a **new, separate, empty in-memory database for every new connection** by default. SQLAlchemy's default connection pool for a non-memory engine can open more than one physical connection over the lifetime of an `Engine` object. `Base.metadata.create_all(bind=engine)` used one connection to create the tables; a later request (via `TestClient`, through the `get_db` dependency) checked out a *different* connection from the pool — which, for `:memory:`, meant a brand-new, empty database with no `patients` table at all.

**Fix:** Added `poolclass=StaticPool` to the test engine's `create_engine()` call in `backend/tests/conftest.py`:
```python
engine = create_engine(
    "sqlite:///:memory:",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
```
`StaticPool` keeps exactly one underlying connection alive for the lifetime of the engine and hands that same connection out to every caller, so `create_all()` and every subsequent request share the same in-memory database.

**Verification:** Re-ran `pytest -q`; all 16 tests passed (`16 passed in 0.24s`), with no other changes made.

**General lesson:** `sqlite:///:memory:` is only safe to use across multiple requests/connections when paired with `StaticPool` (or, alternatively, `sqlite:///file:memdb1?mode=memory&cache=shared&uri=true` — the shared-cache URI form). This is a well-known SQLAlchemy/SQLite interaction, but it is easy to miss because a *single-connection* smoke test (e.g., calling functions directly in a Python REPL) would never surface it — it only appears once something (like FastAPI's `TestClient`) can route different logical calls through a connection pool that may open more than one physical connection.

---

## Issue 2: `DeprecationWarning: on_event is deprecated` in test output

**Category:** Project code quality issue, not environment. Not a failure, but flagged and fixed rather than ignored, per the "don't silently fix, and don't silently ignore warnings either" spirit of this log.

**Symptom:** After fixing Issue 1, `pytest -q` passed all tests but printed two `DeprecationWarning`s pointing at `app/main.py:26` and into FastAPI's own `applications.py`.

**Error message:**
```
app\main.py:26
  DeprecationWarning:
      on_event is deprecated, use lifespan event handlers instead.
      Read more about it in the FastAPI docs for Lifespan Events.
    @app.on_event("startup")
```

**What was initially suspected:** Nothing suspicious functionally — the tests passed — but a deprecation warning left in place tends to become a real break on a future FastAPI upgrade, so it was worth fixing immediately rather than deferring.

**Investigation:** Checked the FastAPI documentation reference in the warning itself, which points to the `lifespan` parameter of the `FastAPI()` constructor as the replacement for `@app.on_event("startup")`/`@app.on_event("shutdown")`.

**Root cause:** `app/main.py` was originally written using the older, now-deprecated `@app.on_event("startup")` decorator to call `init_db()` when the app starts.

**Fix:** Replaced it with an `asynccontextmanager`-based `lifespan` function passed to `FastAPI(..., lifespan=lifespan)`:
```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield

app = FastAPI(..., lifespan=lifespan)
```

**Verification:** Re-ran `pytest -q` — all 16 tests still passed, and the deprecation warnings no longer appeared in the output. Also re-verified the live server (`uvicorn app.main:app`) still created `medisense.db` correctly on startup (Step 9 of `IMPLEMENTATION_WORKFLOW.md`).

**General lesson:** Deprecation warnings surfaced by test output are cheap to fix immediately (they name the exact replacement API) and expensive to fix later (once the deprecated API is actually removed in a future major version and the failure is a hard crash instead of a warning). Treat a clean, warning-free test run as part of "the step actually worked," not an optional nice-to-have.

---

## Issue 3: Tesseract OCR binary not available in the development environment

**Category:** Environment issue (local machine), explicitly **not** a project bug.

**Symptom:** `tesseract --version` at a shell prompt returned `command not found`.

**Error message:**
```
/usr/bin/bash: line 1: tesseract: command not found
```

**What was initially suspected:** N/A — this was discovered proactively during the Step 1 toolchain check (`IMPLEMENTATION_WORKFLOW.md`), before any OCR code was written, not as a failure encountered while testing existing code.

**Investigation:** Confirmed this is expected: Tesseract is a separate OS-level binary (not a Python package) that `pip install pytesseract` does **not** install — `pytesseract` is only a thin wrapper that shells out to the `tesseract` executable. On Windows specifically, it is not bundled with Python or Node and must be installed via a separate installer (or `winget`/Chocolatey) and, if not added to `PATH` automatically, pointed to explicitly.

**Root cause:** This machine's environment simply does not have the Tesseract binary installed — a one-time setup step that is the responsibility of whoever runs the project locally, not something the codebase can install for itself (installing OS-level binaries is out of scope for a `pip install`/`npm install` workflow, and silently shelling out to a package manager as a side effect of running the app would be a surprising, risky thing for the app to do on its own).

**Fix (applied at the code level, since the binary itself cannot be installed by the assistant without the user's explicit action):**
1. `ocr_service.py` was written so that a missing `pytesseract` import *or* a missing Tesseract binary raises a single, specific, typed exception (`OCRUnavailableError`) with an actionable message that names the exact install command per OS (`winget install UB-Mannheim.TesseractOCR`, `brew install tesseract`, `apt install tesseract-ocr`) and mentions the `TESSERACT_CMD` environment variable as an escape hatch if the binary is installed but not on `PATH`.
2. The `POST /prescriptions/ocr/{patient_id}` route catches exactly this exception type and converts it to an HTTP `503 Service Unavailable` with that message, rather than letting a raw, unhandled exception surface as an opaque `500 Internal Server Error`.
3. `README.md` and `IMPLEMENTATION_WORKFLOW.md` list Tesseract as an **optional** prerequisite, explicit about which feature (image upload) it gates, and note that the manual-entry flow is entirely unaffected by its absence.

**Verification:** The manual-entry pipeline (normalization → interaction lookup → explanation) was fully verified end-to-end (Steps 8–9, 14 of `IMPLEMENTATION_WORKFLOW.md`) without Tesseract present, confirming the OCR dependency is genuinely optional and doesn't block the rest of the app. The OCR *failure* path (missing binary → clean 503) is exercised by construction — the code imports and runs correctly with the binary absent, it simply cannot reach the success path without it. The OCR *success* path was **not** verified on this machine and is explicitly called out as unverified in `IMPLEMENTATION_WORKFLOW.md` Step 10 — install Tesseract and re-run the curl example there to complete that verification yourself.

**General lesson (and the one most worth remembering for the recreation):** When a project depends on an external OS-level binary, always: (a) check for it early, before writing the code that needs it, so its absence is a known, planned-for condition rather than a surprise; (b) fail with a specific, actionable error type at the point of use, not a generic exception; (c) make sure every other feature of the app keeps working when that one optional dependency is missing; and (d) be explicit in documentation about exactly what was, and was not, verified as a result. Do not claim a feature "works" when its required external tool was never actually present to test against.

---

## Issue 4: `create-next-app` scaffolds unfamiliar `AGENTS.md`/`CLAUDE.md` agent-instruction files

**Category:** Environment/tooling behavior (specific to the installed Next.js version), not a project bug — noted here because it was surprising and worth recording for the recreation.

**Symptom:** After running `npx create-next-app@latest ...`, the generated `frontend/` folder contained an `AGENTS.md` and a `CLAUDE.md` (the latter just containing `@AGENTS.md`, an import reference) — files not part of a typical, older Next.js scaffold, containing instructions aimed at AI coding agents about this Next.js version being new enough that training-data assumptions about its APIs may be stale.

**What was initially suspected:** That these were accidentally committed leftovers from an unrelated template, safe to delete outright.

**Investigation:** Deleted both files, then later ran `npm run dev` for the full-stack verification step (Step 14) — the files reappeared. Checked the file path referenced inside `AGENTS.md` itself (`node_modules/next/dist/server/lib/generate-agent-files.js`), confirming this is a genuine, first-party feature of this Next.js release: the dev server regenerates these files on every `next dev` invocation.

**Root cause:** Not a bug at all — this specific Next.js version ships a feature that (re)writes `AGENTS.md`/`CLAUDE.md` on every `next dev` run, specifically to warn AI coding assistants that the installed framework version may postdate their training data and that they should consult the bundled docs (`node_modules/next/dist/docs/`) before assuming an older API surface is still correct.

**Fix:** None needed functionally. Decision made: leave the files in place (don't fight a self-regenerating file) rather than deleting them a second time, since the file's own comment notes that committing it avoids a perpetual uncommitted diff. This is a documentation note, not a code fix.

**Verification:** `npm run build` and `npm run lint` both passed cleanly regardless of these files' presence, confirming they have no effect on the actual application build.

**General lesson:** When scaffolding tooling produces unfamiliar generated files, investigate what generated them (often named directly in the file, as here) before deleting — some are genuinely regenerated on every run, and repeatedly deleting them just produces repeated no-op diffs. This is also a broader reminder that framework versions move faster than any static knowledge base: always be willing to check a package's own bundled docs (`node_modules/<pkg>/dist/docs/` here) when something about its behavior looks unfamiliar.

---

## Issue 5: A generic name typed directly was "unknown"

**Symptom:** "clarithromycin" was not recognised, so clarithromycin + simvastatin, a major interaction, was silently not checked.
**Root cause:** Names were matched against brand names only. A generic was found only when some brand mapped to it with a similar spelling.
**Fix:** `normalization_service` matches against brands, generics and every drug named in a rule.
**Prevention:** A test checks that every drug in the rules is recognised exactly.

## Issue 6: Photo reading took 0.4 s alone and over 10 s on a busy computer

**Symptom:** The browser test for the sample photo timed out while other tests ran.
**Root cause:** Tesseract starts one thread per core, and those threads wait for each other when the CPU is busy.
**Fix:** `OMP_THREAD_LIMIT=1`. Alone it is just as fast.

## Issue 7: A photo over 10 MB gave "Internal Server Error"

**Root cause:** Next.js cuts off request bodies at 10 MB when it passes them on, so the backend never got the whole request and could not send its own message.
**Fix:** `proxyClientMaxBodySize: "20mb"` in `next.config.ts`. The backend still refuses files over 10 MB, with a readable message.

---

## Non-Issues Worth Recording (Decisions Made Proactively, Not Failures Hit)

These were **not** debugged failures — they are documented here only to distinguish "we avoided this" from "this broke and got fixed," per the instruction to be honest about what actually happened.

- **Python version choice.** `python --version` on this machine resolved to a brand-new 3.14.3. Rather than attempt an install with it and potentially hit missing pre-built wheels for compiled dependencies (`rapidfuzz`, `pillow`), Python 3.11.9 (also available via the `py` launcher) was chosen proactively for the backend virtual environment. No actual install failure was observed with 3.14 — it was never attempted, precisely to avoid the risk.
- **Empty-string environment variable override.** While writing `backend/.env.example`, it was noted (not discovered via a runtime failure) that `pydantic-settings` treats a present-but-empty `DATABASE_URL=` line as an explicit override with the empty string, which would break `create_engine("")`. The example file comments the line out by default, with an explanation, to prevent this from ever becoming a real issue for someone following the setup instructions.
