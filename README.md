# Automation AI (Separate Project)

Standalone automation project for Namodesi/Goodesi that provides:
- Full web flow checks (guest + authenticated)
- Backend API route auto-discovery from source
- Auto API probing for discovered GET endpoints
- Authenticated API probing using QA login token
- Environment validation before execution
- Pipeline run summary with step durations
- AI-assisted analysis summary (optional)

## 1) Setup

```bash
npm install
npm run pw:install
```

Copy env file and update values:

```bash
copy .env.example .env
```

## 2) Core Commands

- Discover backend routes:
```bash
npm run api:scan
```

- Probe discovered GET APIs:
```bash
npm run api:probe
```

- Probe authenticated APIs:
```bash
npm run api:probe:auth
```

- Validate environment setup:
```bash
npm run env:check
```

- Run guest/full route flow:
```bash
npm run test:web
```

- Run authenticated flow:
```bash
npm run test:auth
```

- Run all web tests:
```bash
npm run test:full
```

- Generate summary (rule-based + optional AI):
```bash
npm run analyze
```

- Generate the standalone dashboard UI:
```bash
npm run report:ui
```

- Open the dashboard in a separate browser panel locally:
```bash
npm run report:serve
```

- Orchestrated end-to-end run:
```bash
npm run run:all
```

## 3) Outputs

Artifacts are written to `reports/`:
- `api-routes.json`
- `api-probe-report.json`
- `api-auth-probe-report.json`
- `playwright-report.json`
- `playwright-html/`
- `pipeline-run.json`
- `analysis-summary.md`
- `dashboard.html`

## 4) Notes

- Credentials are read from `.env` and are not hardcoded in scripts.
- AI analysis requires `OPENAI_API_KEY`; otherwise rule-based summary is still generated.
- API probes are non-destructive (`GET` only).
- `npm run run:all` uses one Playwright suite run so the generated summary and dashboard contain the complete web-test result set.
