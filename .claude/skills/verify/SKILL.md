---
name: verify
description: Verify changes in this repo before committing or opening a PR. Runs lint, typecheck, unit tests, the production build and the Playwright browser tests against the seeded Supabase DB, then checks the specific pages that changed. Use after finishing a change, before `git commit`/`gh pr create`, or when the user asks to verify, test or check the app.
---

# Verify a change

Run every step and report the results honestly. Don't open a PR while anything fails, unless the user agrees to a known failure.

On Windows shells started before Node was installed, prefix commands with `$env:Path = "C:\Program Files\nodejs;" + $env:Path;` (PowerShell) or `export PATH="/c/Program Files/nodejs:$PATH"` (bash).

## 1. Static checks and unit tests (fast; CI runs these too)

```
npm run lint
npm run typecheck
npm test
```

## 2. Browser tests against a production build

```
npm run test:e2e
```

- Builds the app, runs `next start` on port 3100 and drives Chromium through `e2e/*.spec.ts`. It needs `.env` with the `SEED_*` values and a seeded database. Run `npm run db:seed` first if the demo accounts are missing.
- If port 3100 is already serving an **old** build, the tests reuse it. Stop that server first so the run uses your changes.
- On failure, read `test-results/<test>/error-context.md` and the screenshot before changing code. Distinguish app bugs from test bugs, and say which one it was.
- If `Executable doesn't exist`: run `npx playwright install chromium`.

## 3. Check what actually changed

The suites cover login, roles and dashboards. For anything else you touched (a new page, form or query):

- Add or extend a Playwright spec in `e2e/` when the behaviour is user-facing and will matter later. Prefer that to a throwaway script.
- Otherwise, exercise it once: run `npx next start -p 3123`, log in as the relevant demo account (`maya@`, `kenji@`, `lena@`, `tom@`, `aisha@`, `guest@demo.example.com`; password `SEED_DEMO_PASSWORD` in `.env`; admin from `SEED_ADMIN_*`), and check the page renders the right data. Take a screenshot for anything visual.
- For schema or migration changes: run the drift check from CLAUDE.md and confirm the hand-written SQL constraints still exist.

## 4. Report

List each step with pass or fail, the test counts, anything skipped and why, and any bug found (app or test) and how it was fixed. Put the same summary in the PR's "Verification" section.
