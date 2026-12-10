# AI Hotel Dashboard

A multi-hotel platform dashboard. Hotel owners list properties and manage rooms, rates and bookings; staff work the front desk; platform admins approve listings and oversee everything. AI features (planned) summarise guest review sentiment and forecast demand to suggest room rates.

**Stack:** Next.js 16 (App Router, Cache Components) · TypeScript · PostgreSQL on Supabase · Prisma 7 · Auth.js v5 · Tailwind CSS 4 + shadcn/ui

## Status

| Step | | |
|---|---|---|
| 1 | Setup, logins and roles | ✅ |
| 2 | Full database schema + demo data | ✅ |
| 3 | Listings management (hotels, room types, rate plans, photos, rate calendar) | ✅ |
| 4 | Bookings (list, detail, create/modify/cancel, room assignment) | |
| 5 | Analytics (occupancy, ADR, RevPAR, revenue) | |
| 6 | Reviews + AI sentiment (Claude) | |
| 7 | Demand forecasting + suggested pricing | |
| 8 | Admin panel, guest booking flow, payments | |

## Getting started

Requires Node.js 24+ and a Supabase project (or any PostgreSQL 15+ database).

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then fill it in (see below)
npm run db:deploy           # create the tables
npm run db:seed             # admin account + demo hotels, bookings and reviews
npm run dev                 # http://localhost:3000
```

### Environment variables

| Variable | What it's for |
|---|---|
| `DATABASE_URL` | Supabase **transaction pooler** URL (port 6543, `?pgbouncer=true`). Used by the app. |
| `DIRECT_URL` | Supabase **session pooler** URL (port 5432). Used by Prisma for migrations and seeding. |
| `AUTH_SECRET` | Signs login sessions. Generate with `npx auth secret`. |
| `AUTH_TRUST_HOST` | `true` when running `next start` yourself (Vercel sets it automatically). |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Optional. Enables "Continue with Google". |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | The platform admin the seed creates. |
| `SEED_DEMO_PASSWORD` | Shared password for the demo accounts. |
| `SUPABASE_URL` | Supabase project URL (Project Settings → Data API). For hotel photos. |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase `service_role` or secret key (Project Settings → API Keys). Server-only; the `hotel-photos` bucket is created on first upload. |

Paste the database password into the URLs **without** the `[ ]` from Supabase's `[YOUR-PASSWORD]` placeholder.

### Demo accounts

After seeding, these log in with `SEED_DEMO_PASSWORD`:

| Email | Role | Sees |
|---|---|---|
| `maya@demo.example.com` | Owner | Harbourline Hotel (Sydney), Coral Bay Resort (Bali) |
| `kenji@demo.example.com` | Owner | Old Town Inn (Kyoto), Seaside Guesthouse (Lisbon, awaiting approval) |
| `lena@demo.example.com` | Owner | Midtown Loft Hotel (New York), Alpine Lodge (Queenstown) |
| `tom@demo.example.com` | Staff (manager) | Harbourline Hotel |
| `aisha@demo.example.com` | Staff (front desk) | Midtown Loft Hotel |
| `guest@demo.example.com` | Guest | — |

The seed is re-runnable: it only deletes and recreates data belonging to `@demo.example.com` accounts. Demo amounts are all in USD. Hotel photos are uploaded from `prisma/seed/photos/` when the Supabase keys are set (see the README in that folder).

## Scripts

| Command | |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` · `npm run typecheck` · `npm test` | Lint, types and unit tests (Vitest). All run in CI on every push and pull request |
| `npm run test:e2e` | Browser tests (Playwright) against a production build. Needs a seeded database and `.env`, so local only. First run: `npx playwright install chromium` |
| `npm run db:migrate` | Create + apply a migration after editing `prisma/schema.prisma` |
| `npm run db:deploy` | Apply existing migrations (fresh database, CI, production) |
| `npm run db:seed` | Seed admin + demo data |
| `npm run db:studio` | Browse the database |

## Project layout

```
app/(auth)/            login, register, auth server actions
app/(owner)/dashboard/ owner & staff area
  hotels/[hotelId]/    one hotel: profile, rooms & rates, calendar, photos
  hotels/actions/      server actions for listings (each re-checks hotel access)
components/forms.tsx   ActionForm/Field: server-action forms that keep input on errors
app/(admin)/admin/     platform admin area
app/api/auth/          Auth.js route handler
auth.ts, auth.config.ts  Auth.js setup (auth.config.ts is DB-free, used by proxy.ts)
proxy.ts               route protection by role (Next.js 16's name for middleware)
lib/                   db client, auth guards, data access
prisma/schema.prisma   database schema
prisma/migrations/     migrations, including hand-written SQL constraints
prisma/seed.ts         admin + demo data generator (prisma/seed/ holds its data)
```

### Database rules enforced in SQL

Some rules can't be expressed in `schema.prisma`, so they live in the migration SQL:

- **No double-booking:** an exclusion constraint stops two active stays overlapping in the same physical room. Back-to-back stays are allowed, and cancelled or no-show bookings free the room.
- Check-out after check-in, ratings 1–5, no negative prices or inventory, room rates within their min/max bounds.

## Notes

- Protected pages check the user's role on the server as well as in `proxy.ts`, because layouts and pages render in parallel.
- Who can change a listing: admins, and the hotel's owners and managers. Front desk staff see it read-only. Only owners (and admins) can submit a draft for review or delete it.
- The Bitdefender browser extension adds `bis_skin_checked` attributes that cause a harmless hydration warning in development.
