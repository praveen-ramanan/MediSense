# MediSense website

Next.js 16 (App Router), React 19, Tailwind 4, TypeScript. Start it as described in the [main README](../README.md).

| Path | What |
| --- | --- |
| `app/(site)` | Landing, login, sign-up, password reset |
| `app/(portal)` | Patient `/app/*` and caregiver `/care`, inside one data provider and shell |
| `app/admin` | Staff console |
| `components/app` | Page components |
| `lib/api.ts` | The only place that calls the backend |
| `lib/app/store.tsx` | Loads `/api/state`, reloads after each change and every minute |
| `e2e/` | Playwright browser tests |

The browser calls `/api/*` on this server and `next.config.ts` passes it to FastAPI (`BACKEND_URL`). With one origin the login cookie can be HttpOnly and SameSite, and no CORS is needed. `next build` fixes `BACKEND_URL` into the build, so set it before building.

The interface hides what a person may not do, but only the backend decides.

`npm run e2e` starts its own backend (port 8100, throw-away database) and website (port 3100). `E2E_PYTHON` chooses another Python, `E2E_CHROMIUM` another browser. Map services are replaced by fixed answers.
