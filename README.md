# JANASETU — Civic Services Prototype

A React and TypeScript civic-services prototype with a persistent Express/PostgreSQL API, secure citizen and allowlisted government access, and English, Hindi and Kannada support. It includes Infrastructure under development, ImpactMap, Public meet, complaints, approval workflows, profile editing, notifications, and system/light/dark themes. Demo locations and route data are synthetic.

## Requirements

- Node.js 20 or newer
- PostgreSQL for account and civic-data features (optional for serving the public site)
- npm

## Local setup

1. Copy `.env.example` to `.env` and set a random `SESSION_SECRET` (32+ characters).
2. Install dependencies with `npm ci`. For local PostgreSQL, use Docker Compose or `npm run db:local`. `DATABASE_URL` can also point to a hosted PostgreSQL service. Run `npm run db:migrate`; set demo passwords and run `npm run db:seed-demo` before E2E tests. If `DATABASE_URL` is absent, the site still serves in read-only mode and database-backed actions return a service-unavailable response.
3. Start the client and API:

   ```sh
   npm run dev
   ```

Open http://localhost:5173 to sign in.

## Password recovery

After verifying the account holder’s identity, a database administrator can supply `RESET_EMAIL` and `RESET_PASSWORD` through private environment variables and run `npm run account:reset-password`. This revokes existing sessions. Clear the temporary variables after use.

## Provision a government account

Government users cannot self-register. Set `GOV_NAME`, `GOV_EMAIL`, `GOV_PASSWORD` (12 or more characters), `GOV_DEPARTMENT`, and `GOV_ROLE` in `.env`, then run:

```sh
npm run db:seed-government
```

The command hashes the password and inserts or updates the staff record and allowlist entry in one transaction. Use only authorized credentials; do not commit `.env`.

## Commands

```sh
npm run dev                 # Vite and Express with hot reload
npm run build               # Type-check client/server and build production assets
npm start                   # Express API; serves dist/ when NODE_ENV=production
npm run db:migrate          # Apply the idempotent SQL migration
npm run db:seed-government  # Provision an allowlisted official from environment values
npm run db:seed-demo        # Add fictional demo accounts and civic records
npm run test:e2e            # Exercise auth, approvals, map alerts and persistence
npm test                    # Route logic and translation checks
```

For a Render demo deployment, create a Blueprint from `render.yaml`. It provisions a free PostgreSQL service, builds the app, applies migrations and seeds fictional demo accounts. The web service starts even if the database is unavailable; the site remains browsable, while sign-in and data actions need PostgreSQL. Demo passwords are public and prefilled in the login forms. Never use these demo accounts for real data. Render's free database can be temporary, so use a persistent database for any real deployment.

For another production host, set `NODE_ENV=production`, `APP_URL` to the HTTPS public origin, a strong `SESSION_SECRET`, and `DATABASE_URL` to PostgreSQL. Build with `npm run build`, apply migrations with `npm run db:migrate:prod`, then run `npm start` behind HTTPS. Secure cookies are enabled in production.

## Core flows

- Registration, password login, recovery, allowlisted government access, session security and citizen profile editing.
- Civic submissions routed to departments, approvals and status notifications.
- ImpactMap displays the supplied community street map in a fixed, non-draggable canvas. Road selection, route highlighting, closure advisories and affected-facility analysis remain interactive; distances are synthetic.
- English, Hindi and Kannada translations, profile language preference, and persistent system/light/dark themes.

See [PROJECT_STATUS.md](PROJECT_STATUS.md) for validation and limitations. For deployment, set the production PostgreSQL connection, apply migrations, run `npm run build`, then `npm start` behind HTTPS. The Dockerfile serves the built client from the API container; Docker Compose supplies PostgreSQL for development.
