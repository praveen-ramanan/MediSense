import path from "node:path";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { defineConfig } from "@playwright/test";

// Own ports and a throw-away database, so a test run never touches your data
// and can run while `npm run dev` is open.
const WEB = "http://localhost:3100";
const API = "http://127.0.0.1:8100";
const backend = path.resolve(__dirname, "../backend");
const python =
  process.env.E2E_PYTHON ??
  ["venv/Scripts/python.exe", "venv/bin/python"].map((p) => path.join(backend, p)).find((p) => existsSync(p)) ??
  "python";
// Playwright loads this file again in each worker; the variable keeps one folder per run.
const dbDir = (process.env.E2E_DB_DIR ??= mkdtempSync(path.join(tmpdir(), "medisense-e2e-")));
const dbUrl = `sqlite:///${path.join(dbDir, "e2e.db").replaceAll("\\", "/")}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 2,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: WEB,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    launchOptions: { executablePath: process.env.E2E_CHROMIUM || undefined },
  },
  webServer: [
    {
      command: `"${python}" -m app.seed && "${python}" -m uvicorn app.main:app --port 8100`,
      cwd: backend,
      url: `${API}/health`,
      env: { DATABASE_URL: dbUrl, FRONTEND_URL: WEB, CORS_ORIGINS: JSON.stringify([WEB]), GEMINI_API_KEY: "", AI_PROVIDER: "" },
    },
    {
      command: "npx next build && npx next start -p 3100",
      url: WEB,
      timeout: 240_000,
      env: { BACKEND_URL: API },
    },
  ],
});
