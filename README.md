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

For demo accounts, run `npm run db:seed` in SmartDoc-BE. It writes logins and staff authenticator secrets to `SmartDoc-BE/.seed-credentials.json` (git-ignored). Doctors, hospital users and admins must finish two-step verification before they can use the app.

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

## What each role gets

**Patients**
- AI health check in English, Pidgin, Yorùbá, Hausa or Igbo, with voice notes, photos and short videos.
- An emergency banner (call 112) the moment a red flag appears.
- Payment, chat, and voice and video calls with the doctor.
- Appointments, prescriptions (PDF), the medical profile and per-hospital consent.
- Who-viewed-my-record, and data export and deletion.

**Doctors**
- Queue and on/off duty.
- Accept a case and use the case sheet: approve or edit the AI handover note, override triage, prescribe, book follow-ups.
- **My patients**: each patient's whole history from every hospital, for as long as the API's care window allows. The page shows why the doctor has access and when it ends.

**Hospitals**
- Live dashboard, cases by triage level, response-time breaches, consenting patients and the doctor roster.
- **Managers** also invite doctors and staff, change settings and fees, and read the hospital's audit trail.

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

## Project layout

| Area | Files |
|---|---|
| API client, token refresh, uploads, downloads | `src/api/client.ts` (types in `src/api/schema.d.ts`, generated) |
| Session: access token in memory, refresh via httpOnly cookie | `src/auth/AuthContext.tsx` |
| Realtime (Socket.IO) | `src/realtime/RealtimeContext.tsx` |
| Routes and role guards | `src/App.tsx`, `src/components/AppShell.tsx` |
| Consultation: chat, media, emergency banner, payment, calls, doctor panel | `src/pages/consultation/` |
| Patient pages | `src/pages/patient/PatientPages.tsx` |
| Profile: medical history, consent, export and delete, security | `src/pages/profile/ProfilePage.tsx` |
| Doctor queue, my patients, patient record | `src/pages/clinical/` |
| Hospital console | `src/pages/hospital/HospitalPages.tsx` |
| Admin: overview and attention queue, verification, users, audit | `src/pages/admin/AdminPages.tsx` |
| Admin analytics: toolbar, KPI tiles, SVG charts | `src/pages/admin/Analytics.tsx` |
| Audit viewer, shared by admin and hospital | `src/components/AuditViewer.tsx` |
| Calls (LiveKit, loaded on demand) | `src/components/CallLayer.tsx`, `src/components/CallRoom.tsx` |
| Design system: buttons, cards, pills, modals | `src/ui/` |
| Translations (en, pcm, yo, ha, ig) | `src/i18n/` |

Role areas are code-split, so patients on slow networks don't download clinician or admin code.

## Keeping the client in sync with the API

Request and response types come from the API's OpenAPI document, so a breaking API change shows up as a type error here:

```bash
# in SmartDoc-BE
npm run openapi:write
# here
npm run api:types
npm run typecheck
```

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
