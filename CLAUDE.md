# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Current status (update at the end of each step)

- **Done and merged:** step 1 (auth and roles), step 2 (full schema and demo seed), step 3 (listings management, PR #4), PR #1 (this file), PR #2 (Vitest + Playwright tests, `/verify` skill, login-redirect and font fixes), PR #3 (this status section). See README for the step list.
- **In review:** PR #5 (`feat/seed-photos`, seed uploads demo hotel photos; the user will add the image files to it). Step 4, bookings (branch `feat/bookings`): bookings list with views/search, create (multi-room), change dates/guests, confirm/check in/check out/cancel/no-show, room assignment, payments, history.
- **Next:** step 5, analytics. Wait for the user to say go before starting it.
- **Photos need `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`** in `.env`; without them the photos page says storage isn't set up and the photo e2e test is skipped.
- **Known limit:** photo uploads go through a server action (32 MB limit in `next.config.ts`). Vercel caps request bodies at about 4.5 MB, so before deploying, switch to signed direct-to-Supabase uploads (`createSignedUploadUrl`).
- **Known, intentionally not fixed:** `npm audit` reports 3 high findings, all from `effect` inside the dev-only `prisma` CLI. The suggested fix downgrades to Prisma 6, so don't apply it; wait for an upstream Prisma release.
- **Claude Code plugins** (enabled at local scope for this project): `frontend-design`, `playwright`, `skill-creator`. If the Playwright MCP server fails to connect ("Connection closed"), Claude Code was probably started before Node was on PATH: restart Claude Code. That's separate from the repo's own `npm run test:e2e`.

## Workflow

- Every change goes on a branch off up-to-date `main`, then a PR. `main` is protected: PR required, CI ("Lint, typecheck, build") must pass, no direct or force pushes. Squash-merge only.
- Open the PR and fix CI failures, but never merge. The user merges.
- PR bodies say what changed and how it was verified (commands run and what was checked in the running app).
- Never commit `.env` and never print its values. Before pushing changes that touch config, grep the staged diff for secret values.

## Verifying changes

Use the `/verify` skill (`.claude/skills/verify`) before every commit or PR. In short:

1. `npm run lint`, `npm run typecheck`, `npm test`. Typecheck runs `next typegen` first because `PageProps`/`LayoutProps` route types are generated.
2. `npm run test:e2e`: Playwright against a production build on port 3100, using the seeded Supabase DB and `.env`. Not run in CI. Many bugs here only appear at runtime (prerender errors, `next start`-only auth failures, router behaviour), so don't skip it.
3. Exercise whatever else changed in the running app. Extend `e2e/` for user-facing flows.

- Unit tests sit next to the code (`lib/**/*.test.ts`) and must not need the DB. Add them for calculation logic: analytics metrics (step 5) and the forecast model (step 7).
- Test real UI flows through the forms, not via Auth.js's REST endpoints. Server-action redirects behave differently from plain HTTP: a redirect to the current page is only a refresh, so the proxy's bounce never runs.

Hydration warnings mentioning `bis_skin_checked` come from the Bitdefender browser extension. They're not app bugs; don't suppress them.

## Next.js 16 (Cache Components on)

- `proxy.ts` is the middleware (Next 16 rename). It only does optimistic redirects from the JWT role.
- `cacheComponents: true` makes `next build` fail if request-time data (cookies, `auth()`, DB queries, `new Date()`) is read outside `<Suspense>` in a prerenderable route. Patterns used here:
  - Per-user areas (`/dashboard`, `/admin`) export `const instant = false` on both layout and page.
  - Mostly-static pages stream the session-dependent part inside `<Suspense>` (see `app/page.tsx`, login form).
- Every protected **page** calls `requireRole(...)` from `lib/auth-guards.ts` before querying, not just its layout. Layouts and pages render in parallel, so a layout check doesn't stop the page's queries.
- The `react-hooks/purity` lint rule rejects `Date.now()`/`new Date()` in components. Put time-based queries in `lib/` data functions (e.g. `lib/platform-stats.ts`).
- Forms posting to server actions use `ActionForm`/`Field` from `components/forms.tsx`. It submits via `onSubmit` + `startTransition` because React resets uncontrolled `<form action>` forms after every action, which wipes what the user typed when validation fails.
- Hotel pages use `getHotelAccess(hotelId)` (404 if the user can't see the hotel); server actions use `getHotelEditAccess(hotelId)` and must also check that any child id (room type, room, rate plan, photo) belongs to that hotel.
- `notFound()` in a streamed page keeps HTTP status 200 (the shell has already been sent), so e2e tests check the not-found text, not the status.
- Next keeps the previous page mounted but hidden for back/forward. In Playwright, assert absence with `toBeHidden()` or `filter({ visible: true })`, not `toHaveCount(0)`, right after a navigation.
- Room types own `totalUnits` = number of physical `Room` rows. Adding/removing rooms adjusts `DailyRate.unitsAvailable` for nights from today; bookings (step 4) must decrement it too.
- Bookings: pure rules (status transitions, pricing, availability, cancellation terms) are in `lib/bookings.ts`; queries in `lib/booking-data.ts`; actions in `app/(owner)/dashboard/hotels/actions/bookings.ts`. Booking actions use `getHotelDeskAccess` (front desk staff can work bookings but not edit the listing).
- Invariant: `DailyRate.unitsAvailable` = rooms of the type − active `BookingRoom`s that night. Creating or redating a booking takes units with a conditional `updateMany` (`unitsAvailable >= n`, not closed) in the same transaction, so concurrent bookings can't oversell; cancel and no-show give them back. Anything else that adds or removes active stays must keep this.
- Booking "today" is the hotel's local date (`todayIn(hotel.timezone)`), not UTC: check-in, no-show and the arrivals/departures views depend on it.
- Next keeps the previous page mounted (hidden), so two pages using the same input `id` can make a `<label>` point at the hidden one. Give fields on pages that link to each other distinct ids (e.g. `booking-checkIn`).
- shadcn here is the `base-nova` style on `@base-ui/react` (not Radix): no `asChild`; style links with `buttonVariants()`.

## Auth

- `auth.config.ts` is DB-free (JWT strategy, callbacks that put `id` and `role` on the token). `proxy.ts` must import only this file; importing `auth.ts` would pull Prisma into the proxy.
- `auth.ts` adds the Prisma adapter, credentials provider, and Google (enabled only when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set).
- `next start` outside Vercel needs `AUTH_TRUST_HOST=true`, or every auth request fails with `UntrustedHost`. `npm run dev` and Vercel don't need it.
- Role landing pages: `homeFor()` in `lib/roles.ts`. Hotel visibility: `hotelAccessWhere()` in `lib/hotels.ts` (admins see all, others see hotels they're a `HotelMember` of; owners have a member row too).

## Prisma 7 + Supabase

- The client is generated to `lib/generated/prisma` (gitignored, regenerated on `postinstall`). Import from `@/lib/generated/prisma/client` or `.../enums`, never `@prisma/client`.
- `DATABASE_URL` = transaction pooler (6543, `?pgbouncer=true`), used by the app (`lib/db.ts`). `DIRECT_URL` = session pooler (5432), used by the Prisma CLI and the seed via `prisma.config.ts`. Prisma 7 reads the URL from `prisma.config.ts`, not `schema.prisma`.
- Some rules live only in migration SQL: the `BookingRoom_no_overlap` exclusion constraint (no overlapping active stays per room) and CHECK constraints on dates, ratings, prices and rate bounds. Never drop them.
- For a migration with hand-written SQL: `npx prisma migrate dev --name x --create-only`, append the SQL, run `npx prisma migrate dev`, then confirm no drift with `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (expect "empty migration").
- Money is `Decimal(10,2)`; convert with `Number()` only for display. Stay dates are `@db.Date`, so build them as UTC midnight.
- The `allowScripts` block in `package.json` whitelists install scripts for exact versions (prisma, @prisma/engines, esbuild). Update it when bumping those packages, or the engines won't install.
- Deploy (Vercel): apply migrations with `npm run db:deploy` (uses `DIRECT_URL`); the build itself never touches the DB.

## Seed

`npm run db:seed` (~40s) upserts the admin and deletes and recreates only data owned by `@demo.example.com` accounts, so rerunning it is safe. All demo amounts are USD. The Midtown Loft hotel has a planted trend (wifi complaints rise in the last 90 days) for the AI review digest to find. Keep that when editing the seed.

## Windows environment

- Shells opened before Node was installed may not find `node`/`npm`. Prepend `C:\Program Files\nodejs` to `PATH` for the command.
- `.claude/skills` and `.windsurf/skills` are junctions to `.agents/skills`. Only `.agents/` is committed.
