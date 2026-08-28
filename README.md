# DataJam Web

Hosted cloud backend and CX intelligence portal for [DataJam](https://github.com/ParhamSaeedNia/datajam).

This app provides Google sign-in, API key management, event ingestion, customer identity resolution, insights, actions, automations, journey analytics, reports, and data health monitoring.

## Local setup

Create a Postgres database:

```bash
createdb datajam
```

Copy environment variables:

```bash
cp .env.example .env.local
```

Fill in `.env.local`:

```bash
DATABASE_URL="postgresql://localhost:5432/datajam"
GOOGLE_CLIENT_ID="..."
GOOGLE_CLIENT_SECRET="..."
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

Run the app:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Portal

Sign in at `/portal` to create an API key, then use the hosted product UI:

| Area | Routes |
|------|--------|
| Monitor | `/portal/command-center`, `/portal/notifications` |
| Understand | `/portal/customers`, `/portal/journey`, `/portal/segments`, `/portal/insights` |
| Act & Learn | `/portal/actions`, `/portal/automations`, `/portal/playbooks` |
| Analyze | `/portal/reports` |
| Manage | `/portal/data-health`, `/portal/integrations`, `/portal/settings` |

## SDK cloud mode

Point the DataJam SDK at this app to store sync data and tracking events in Postgres instead of local SQLite:

```ts
import { DataJam } from "datajam";

const datajam = new DataJam({
  stripeSecretKey: process.env.STRIPE_SECRET_KEY,
  apiKey: process.env.DATAJAM_API_KEY,
  cloudUrl: process.env.DATAJAM_CLOUD_URL ?? "http://localhost:3000",
});

await datajam.init();
await datajam.sync({ full: true });
```

In cloud mode, `datajam.dashboard()` returns the hosted portal URL instead of starting a local server.

## Cloud API

Authenticated with `Authorization: Bearer <api_key>`:

- `POST /api/v1/events` — ingest page views, clicks, and custom events
- `POST /api/v1/identify` — link anonymous visitors to known users
- `GET /api/v1/me` — validate API key
- `POST /api/v1/sync-runs` — Stripe sync lifecycle
- `PUT /api/v1/checkpoints` — sync cursor storage
- `POST /api/v1/raw-objects` — raw Stripe objects
- `POST /api/v1/normalized-records` — normalized Stripe records

## Next.js integration

Run this app on port `3000` and your Next.js product on another port (e.g. `3001`).

1. Create an API key in `/portal`
2. Add server-side proxy routes in your Next app (`/api/datajam/events`, `/api/datajam/identify`)
3. Initialize `datajam/browser` in your root layout
4. Call `identify(userId, traits)` after login

See `/docs` in this app for examples.

## Scripts

```bash
npm run dev
npm run build
npm run lint
node scripts/e2e-test.mjs   # smoke test against running dev server
```

## Deployment

This app requires a server host with Postgres (Vercel, Render, Railway, Fly.io, etc.). It cannot run on GitHub Pages because it uses OAuth, API routes, and a database.
