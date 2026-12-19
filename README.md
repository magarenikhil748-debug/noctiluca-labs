# Noctiluca Labs

> Branding, websites, CRMs, and automation for businesses that want to go online and run smoothly.

This repository holds the static website (`index.html`, `/css`, `/js`, `/assets`) and the Vercel serverless lead endpoint (`api/lead.js`) backed by Neon Postgres and Resend.

## Environment variables

Copy `.env.example` to `.env` for local runs and configure the same five variables in your Vercel project settings (names only—never commit secrets):

- `DATABASE_URL` — Neon Postgres connection string
- `RESEND_API_KEY` — Resend API key for owner email notifications
- `LEAD_TO_EMAIL` — Destination inbox for new enquiries
- `LEAD_FROM_EMAIL` — Verified sender address (or `onboarding@resend.dev` for Resend account-owner testing)
- `IP_HASH_SALT` — Random secret salt used to SHA-256 hash client IP addresses for hourly rate limiting

## Database setup

Create the `leads` table and rate-limit index before deploying or testing form submissions:

```bash
npm install
npm run migrate
```

(`npm run migrate` executes `node scripts/migrate.mjs`, applying `db/schema.sql`.)

## Local development

```bash
npm start
```

Runs `server.mjs` on `http://127.0.0.1:4280/` (with security headers, `api/lead.js` wired locally, and `--lan` support via `npm run start:lan`).

## Deployment (Vercel)

1. Ensure `vercel.json` keeps `"framework": null` (static assets + `/api/lead.js` serverless function, with security/cache headers and `/hero.html` → `/` redirect).
2. Set the five environment variables listed above in the Vercel Dashboard for Production and Preview environments.
3. Run `npm run migrate` against your Neon database.
4. Deploy with `vercel --prod` or push the target branch to trigger a Vercel deployment.

## Contact

- Email: [magarenikhil748@gmail.com](mailto:magarenikhil748@gmail.com)
- WhatsApp: [+91 91723 35894](https://wa.me/919172335894)
