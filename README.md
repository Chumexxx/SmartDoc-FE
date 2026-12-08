# SmartDoc Web

The web app for SmartDoc: patients, doctors, hospitals and platform administrators in one responsive React app. On phones it has a bottom tab bar and stacked layouts; on tablets and desktops, a sidebar and a two-pane consultation view.

| Repo | What it is |
|---|---|
| [SmartDoc-BE](https://github.com/Chumexxx/SmartDoc-BE) | API, database, AI, triage, jobs: **required** to run this app |
| **SmartDoc-FE** (this one) | React web app |
| [SmartDoc-Mobile](https://github.com/Chumexxx/SmartDoc-Mobile) | Expo app for iOS and Android |

**Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router 7, TanStack Query, openapi-fetch (typed client generated from the API), i18next, Socket.IO, LiveKit.

---

## Getting started

**Prerequisites:** Node.js 24+, and the API running on `http://localhost:4000` (see [SmartDoc-BE](https://github.com/Chumexxx/SmartDoc-BE#getting-started)).

```bash
npm install
npm run dev          # http://localhost:5173, proxies /api and /realtime to the API on :4000
```

For demo accounts, run `npm run db:seed` in SmartDoc-BE. It writes every demo login to `SmartDoc-BE/DEMO_ACCOUNTS.md` (git-ignored), with one shared password that changes on each run. Two-step verification is optional and off on demo accounts; turn it on from Profile → Security to try it.

To point at an API elsewhere, set `VITE_API_URL`, for example `VITE_API_URL=https://api.smartdoc.ng`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` / `npm run lint` | `tsc -b` / ESLint |
| `npm run api:types` | Regenerate `src/api/schema.d.ts` from `../SmartDoc-BE/openapi.json` |
| `npm run test:e2e` | Playwright end-to-end tests |

Development is test-driven: see [CONTRIBUTING.md](CONTRIBUTING.md) for how to write the test first, which kind of test to write, and what CI requires before merging.

## What each role gets

**Patients**
- AI health check in English, Pidgin, Yorùbá, Hausa or Igbo, with voice notes, photos and short videos.
- An emergency banner (call 112) the moment a red flag appears.
- Payment, chat, and voice and video calls with the doctor.
- Appointments, prescriptions (PDF), the medical profile and per-hospital consent.
- Who-viewed-my-record, data export, and account deletion (a confirmation window explains exactly what happens first).

**Doctors**
- Queue and on/off duty.
- Accept a case and use the case sheet: approve or edit the AI handover note, override triage, prescribe, book follow-ups.
- **My patients**: each patient's whole history from every hospital, for as long as the API's care window allows. The page shows why the doctor has access and when it ends.
- **My hospitals** (Profile): a doctor can work with several hospitals on one account, leave any of them, and join another from its invitation.

**Hospitals**
- Live dashboard, cases by triage level, response-time breaches, consenting patients and the doctor roster.
- The hospital's administrators (no separate staff role) invite doctors and co-administrators, verify licences, remove a doctor's access with a reason (their open cases go back to the queue), see former doctors, change settings and fees, read the audit trail, and can close the hospital.

**Admins and the super admin**
- **Overview**: headline counts plus the needs-attention queue (hospitals and licences to verify, cases past their triage target, failed payments), each with an *on time / due soon / overdue* badge.
- **Analytics**: one toolbar for period presets or a custom range, comparison with the previous period or the same period last year, and day/week/month buckets. The settings live in the URL, so views can be bookmarked and shared. Tabs:
  - Overview
  - Clinical: triage mix, red flags, languages, weekday × hour demand
  - Response times: p50/p90 and share within target by triage level, live queue
  - Patient funnel
  - Geography
  - Hospital and doctor tables
  - Revenue

  KPI tiles show the change with an arrow and words, not colour alone. Charts have hover tooltips and legends, and every table can be downloaded as CSV.
- **Verification** of hospitals (with their documents) and MDCN licences.
- **Users**: search; open an account drawer (devices, recent activity, internal notes, sign out everywhere); suspend, reset MFA, delete. The super admin can also make or remove admins. Every action needs a reason.
- **Audit trail**: filters, CSV export, and an integrity check of the hash chain.
- **Support desk**: queue views with counts (mine, unassigned, urgent, overdue, waiting…), filters and bulk actions; each request with replies, saved replies, internal notes, status, priority, assignment and merge; saved-reply management; support performance; the help-centre editor and search insights.

**Everyone**
- **Two-step verification** (recommended, optional): authenticator app, 10 one-time recovery codes, sign-in with a recovery code, new codes, change authenticator, turn off.
- **Help & support**: the help centre (search, topics, articles), a contact form for people who aren't signed in, and in-app requests with attachments, replies, reopening and rating.

## Project layout

Pages never call the API directly. Data flows through three layers:

```
pages / components  →  hooks/ (React Query)  →  services/ (one per API area)  →  api/http.ts
```

| Folder | What lives there |
|---|---|
| `src/api/` | `http.ts`: the typed client, token refresh, uploads, downloads. `errors.ts`: `ApiError`. `schema.d.ts`: generated from the API's OpenAPI document |
| `src/types/` | Shared API types (`Me`, `EncounterDetail`, …) read from the generated schema |
| `src/services/` | Every endpoint call, grouped by area: auth, me, care, hospitals, admin, support, files |
| `src/hooks/` | Queries and mutations with cache keys (`keys.ts`) and invalidation (`mutation.ts`) |
| `src/pages/` | Screens by area: auth, patient, consultation, clinical, hospital, admin (incl. analytics and the support desk), profile, support, help |
| `src/components/` | Shared pieces: app shell and navigation, audit viewer, calls, Markdown, two-step forms and recovery codes |
| `src/auth/`, `src/realtime/` | Session (access token in memory, refresh via httpOnly cookie); Socket.IO |
| `src/ui/`, `src/i18n/` | Design system; translations (en, pcm, yo, ha, ig) |

Routes and role guards are in `src/App.tsx`. Role areas are code-split, so patients on slow networks don't download clinician or admin code.

## Keeping the client in sync with the API

Request and response types come from the API's OpenAPI document, so a breaking API change shows up as a type error here:

```bash
# in SmartDoc-BE
npm run openapi:write
# here
npm run api:types
npm run typecheck
```

## Error reporting

Set `VITE_SENTRY_DSN` when building for staging or production, and the web app reports to Sentry (see `.env.example` for the related settings). Development builds report nothing.

- A crash anywhere in the page shows a friendly recovery screen with a reference id, reloads cleanly, and points to the 112 emergency number.
- Client-side bugs in data loading are reported. Server errors are not, because the API reports its own.
- When the API answers with a 500, the error message shows the server's request id ("Reference: ..."), so support can find the exact log line and Sentry event.
- Privacy: no session replay, request bodies, console output, cookies, or URL query strings and hashes (invite and reset links carry tokens). Users are identified by id and role only.

## Security notes

- The access token is never written to `localStorage` or `sessionStorage`. The refresh token is an httpOnly, SameSite=strict cookie scoped to `/api/v1/auth`. In production, serve the web app and the API from the same site (for example `app.` and `api.` on one domain) so the cookie is sent.
- Route guards only shape the UI. The API enforces every permission again.
- Files open through short-lived signed links, or are fetched with the session token. Nothing is public.

## Before launch

- Have native speakers review the Pidgin, Yorùbá, Hausa and Igbo strings in `src/i18n/nigerian.ts`; they are machine-drafted. Clinician and admin screens are English-only by design.
- Replace the summary privacy notice at `/privacy` with the full notice from your data protection officer.

## Contributors
- [@collaborator1](ulokoblessing32@gmail.com)
- [@collaborator2](adamsabubakrsiddique@gmail.com)
- [@collaborator3](fawwazmakinde47@gmail.com)
- [@collaborator4](obasyemeka@gmail.com)

## License
This project is licensed under the MIT License. See LICENSE for details.
Contact
For questions or support, contact:
Maintainer: Chukwuemeka Obasi (obasyemeka@gmail.com)

GitHub Issues: Open an issue
