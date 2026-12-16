# GramSetu — Independent Panchayat Portal

React + Tailwind CSS frontend, Express API, PostgreSQL + PostGIS, Google OpenID Connect and authenticated Cloudinary images. This is a standalone port of the existing GramSetu app; it does not require a ChatGPT account. Hindi and English, complaint reporting with optional GPS/photo, status workflow, repair photo, private admin fund ledger with audit entries, maintenance expenses with transactional accounting, Panchayat configuration, ward assignments, scorecard, meetings, and notices are retained. No demonstration or production records are bundled.

## Deployment status

This is the Vercel-only application source. React/Vite static assets and the Express API share the same HTTPS origin. `/api/*` is routed to one Vercel Function. PostgreSQL is external durable storage, preferably Neon via Vercel Marketplace; Cloudinary stores authenticated photos; Google provides OAuth. Render is not required. The build and local integration tests pass against PGlite (embedded PostgreSQL), with mocked Google token exchange and image storage. Live Vercel routing, real Google/Cloudinary credentials, Neon PostGIS setup and DNS must be configured and acceptance-tested; no real records are bundled. The old site remains unchanged.

## Deployment through Vercel

### 1. Import GitHub repository

Go to https://vercel.com/new and sign in with GitHub. Import `Sumit-Yadav2611/Apna-GramSetu`. Select framework **Vite** and root directory `.`. The committed `vercel.json` sets `npm ci`, `npm run vercel:build`, `dist` output and same-origin API routing. Use Node 22+. Deploy once to reserve the exact production Vercel URL. A deployment without provider configuration serves the frontend but returns a 503 for API requests; this is intentional, never a demo login. Copy the actual HTTPS production origin (no trailing slash). Do not share with residents yet.

### 2. PostgreSQL via Vercel Marketplace (Neon)

From Vercel Dashboard → Storage/Marketplace, create or connect a Neon PostgreSQL project and attach it to your Vercel project. Review costs, plan, region, backups and data retention before authorizing provisioning. Set `DATABASE_URL` to the pooled Neon connection string (some integrations inject it automatically). Optionally set `DATABASE_URL_UNPOOLED` to the direct connection string used for migrations. Keep database variables server-only and production-scoped. PostGIS must be supported by your database. The production build applies ordered transactional SQL migrations with an advisory transaction lock including `CREATE EXTENSION postgis`; a build with missing credentials skips migrations. Never connect previews to the production DB. If PostGIS setup fails, resolve it before using the app.

### 3. Google OAuth

Open https://console.cloud.google.com/ → create/select project → Google Auth Platform. Configure truthful app branding and privacy notice (the included `/privacy.html` is a starting point; add appropriate operator-specific contact and retention details). Use External audience for villagers. Request only `openid`, `email`, `profile`; create Web application OAuth client. Use your **exact** Vercel production origin as the authorized JavaScript origin and `<YOUR_VERCEL_ORIGIN>/api/auth/google/callback` as the authorized redirect URI. Google Cloud must approve/publish the consent configuration for ordinary village users as applicable; start with trusted test users. Never share the client secret in chat or commit it to GitHub. The server validates Google ID tokens, verified email, nonce, PKCE and state; it assigns admin status by verified email, not by client role selection.

### 4. Cloudinary

Sign in at https://console.cloudinary.com/. Obtain its cloud name, API key and API secret for your chosen environment. Store them only in Vercel's environment variables. Photos use `authenticated` asset type and backend delivery after checking a user session; signed media URLs are never exposed to the frontend.

### 5. Add Vercel production environment variables

Project → Settings → Environment Variables. Enter these as **server-only** values, not public `VITE_` variables. Never put actual secrets in GitHub.

| Name | Value |
|---|---|
| `DATABASE_URL` | Pooled Neon PostgreSQL connection URL |
| `DATABASE_URL_UNPOOLED` | Optional direct URL for build migrations |
| `PUBLIC_ORIGIN` | Exact HTTPS Vercel production origin, without trailing slash |
| `GRAMSETU_ADMIN_EMAIL` | Verified Google email of the Panchayat admin |
| `GOOGLE_CLIENT_ID` | Google OAuth Web client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Web client secret |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

Redeploy Production after adding variables. Confirm build logs show migration success and `/api/health` returns `{"ok":true}`. Verify Google sign-in with trusted test accounts and the role-specific acceptance tests below. Do not disable the exact-origin write protection. Function rate limits are instance-local; add Vercel Firewall/monitoring and review capacity before a real public rollout. The app compresses images and validates bounded input to respect function payload limits. Review Vercel and Neon costs/usage limitations.

### 6. Register and connect apnagramsetu.in

Register the domain if available using an accredited registrar; check https://www.registry.in/ and renewal pricing. In Vercel → Project Settings → Domains, add `apnagramsetu.in` after purchase. Enter the exact DNS records Vercel shows in your registrar dashboard, wait for HTTPS and DNS verification. Add `https://apnagramsetu.in` and `https://apnagramsetu.in/api/auth/google/callback` to Google OAuth. Set production `PUBLIC_ORIGIN=https://apnagramsetu.in`, redeploy, and retest sign-in, uploads and mutations from a new tab. Keep the old working portal during cutover; do not assume the new domain is live before ownership and DNS verification.

## Role-based acceptance test (use a staging database / test accounts before rollout)

- **Administrator:** sign in with `GRAMSETU_ADMIN_EMAIL`; in Panchayat settings enter verified village/district/state/ward count. Add one ward member by their verified Google email and correct ward. There is no public admin registration or client-side role selector.
- **Resident:** use another Google account. Submit a real/staging complaint with optional photo and consented GPS; check status, notices, meetings and scorecard; verify no funds/maintenance records are returned or visible.
- **Ward member:** correct ward can move Pending -> In Progress -> Resolved and must attach a repair photo. Other wards' status updates are rejected. No fund access or publishing announcements.
- **Admin:** add/edit an allocation and record verified expenses, check available balance and maintenance inclusion; over-budget and improper spending edits fail. Publish an all-resident meeting and a ward-only notice; check appropriate audiences. Cancel meeting/archive notice and check visibility.
- Test Hindi/English, mobile photo selection, loading, login expiration and logout. Verify old sessions cannot make writes and failed network requests aren't automatically retried.

## Existing data and governance

The source port creates a new PostgreSQL database; it **does not** migrate the old Sites D1 database, R2 assets, or ChatGPT account IDs. Old complaint ownership cannot safely be matched to Google accounts by guessing. Before switching residents from the working old portal, obtain an authorized owner export of existing tables and images, build a verified identity mapping, import with original record IDs and audit timestamps, reconcile financial totals and counts, and test a rollback. Do not upload any personal records to GitHub or share them in chat. Keep the existing portal available until a controlled cutover. This app is not official government software; obtain Panchayat approval, user privacy notice, data-retention policy, backups, operational monitoring and review before collecting real personal data at scale. No payment processing, SMS or WhatsApp delivery is implemented; notices are in-app.

## Run locally (Windows/VS Code)

Install Node 22+ and Docker Desktop (or a PostgreSQL installation that supports PostGIS). In PowerShell:

```powershell
npm ci
$env:LOCAL_POSTGRES_PASSWORD = "<choose a strong local password>"
docker compose up -d
Copy-Item .env.example .env
```

In `.env`, update the database URL password, admin email and Google/Cloudinary values. Register `http://localhost:5173` and `http://localhost:5173/api/auth/google/callback` in the Google development OAuth client. Run separate terminals:

```bash
npm run dev:server
npm run dev
```

Open http://localhost:5173. `npm test` uses an isolated embedded PostgreSQL DB and never writes to real production. No dummy authentication option exists in the running app.

## References

- Google OIDC: https://developers.google.com/identity/openid-connect/openid-connect
- Vercel rewrites: https://vercel.com/docs/routing/rewrites
- Vercel Express: https://vercel.com/docs/frameworks/backend/express
- Vercel Postgres Marketplace: https://vercel.com/docs/postgres
- Cloudinary authenticated media: https://cloudinary.com/documentation/control_access_to_media
