# MediSense frontend

Next.js 16 + React 19 + Tailwind 4. Glass-style, colourful UI for the MediSense drug-interaction checker.

## Run

```bash
npm install
cp .env.local.example .env.local   # point at your FastAPI backend
npm run dev                  # http://localhost:3000
```

No backend handy (or the backend breaks during a demo)? Run the mock API instead. Its interaction data is **fake** and only for UI work:

```bash
npm run mock-api             # http://localhost:8000, then npm run dev in another terminal
```

## Two modes

**1. Spec mockup (default, no backend needed).** Every page from the product spec, clickable, with sample data. A yellow "Demo mockup" bar is on every app page. Data lives in this browser's `localStorage` (key `medisense:demo:v1`); "Reset demo data" in the account menu restores it. Interaction checks run a deterministic engine in the browser on the **same JSON dataset as the backend** (`lib/demo/data/`).

| Route | Page |
| --- | --- |
| `/` | Landing, how it works, safety and limits, pricing |
| `/register`, `/login` | Sign-up (consents, password strength, email verify step, profile), log in, forgot password |
| `/app` | Home: next dose countdown, today's medicines, latest report, needs attention |
| `/app/medications` | Current and past medicines, autocomplete, fuzzy-match confirmation, check button blocked until every match is confirmed |
| `/app/prescriptions/new` | Scan: upload or sample, processing, review screen with green / amber / red chips. Nothing is checked until the user confirms |
| `/app/reports`, `/app/reports/[id]` | Report list with trend and filters; report with known / "no interaction found in our dataset" / not assessed, mechanism, guidance, source, ruleset version, seek-help block, safety statement, copy and PDF |
| `/app/reminders` | Today's timeline, dose times, push / email / snooze, caregiver missed-dose alerts |
| `/app/profile` | Personal and medical info, family profiles (plan limits), caregiver grants, consents, access log, export, delete |
| `/app/billing` | Plans, trial, UPI AutoPay or card (demo), invoices |
| `/care` | Caregiver dashboard: all managed profiles, adherence today, alerts, expiring access |
| `/admin` | Admin console: users (masked), subscriptions, rules with two-person approval, golden set, audit log, content, support, system health. All sample data |
| `/app/pharmacies` | Extra, not in the spec: nearby pharmacies with walking ETA |

**2. Live API (`/live`).** The original pages wired to the FastAPI backend through `lib/api.ts` (`/live`, `/live/patients/[id]`, `/live/reports/[id]`). Old `/patients/...`, `/reports/...` and `/pharmacies` links redirect there.

Large text and high contrast toggles are in the top bar. Touch targets are at least 44 px.

## Safety behaviour

- Never says a combination is "safe": "no known interactions" always notes it is not a guarantee.
- "Only one medicine" appears only when exactly one medicine was given. Several medicines with fewer than two recognized gets a warning instead.
- Unrecognized medicines are called out because the report is incomplete for them.
- FastAPI 422 validation errors are shown as readable text (`Name: Field required`), not `[object Object]`.

## Quality checks

```bash
npm test          # Vitest + Testing Library (77 tests, incl. golden set over all 25 dataset pairs)
npm run lint
npm run typecheck
npm run build
```

Tests cover the report view (mechanism/recommendation shown, empty-state messages, severity sort and filter, copy summary), API error parsing, input validation, geo maths and Overpass parsing, and the dose schedule (next dose, rollover to tomorrow, missed doses, persistence).

## Environment

| Variable | Default |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8000` |
| `NEXT_PUBLIC_OVERPASS_URL` | `https://overpass-api.de/api/interpreter` |
