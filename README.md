# SmartDoc Web

The web app for SmartDoc's patients, doctors, hospital staff and platform administrators. It is built with React 19, TypeScript, Vite and Tailwind CSS v4, and is fully responsive: a bottom tab bar on phones, a sidebar and two-pane consultation view on tablets and desktops.

> The previous JavaScript version is kept in `legacy/` for reference only.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 — proxies /api and /realtime to the API on :4000
npm run build        # production build in dist/
```

The API ([SmartDoc-BE](../SmartDoc-BE)) must be running. To get demo accounts, run `npm run db:seed` in SmartDoc-BE. It writes the logins and the staff authenticator secrets to `SmartDoc-BE/.seed-credentials.json`.

## Typed API client

Every request and response type is generated from the API's OpenAPI document, so the client can't drift from the server:

```bash
# in SmartDoc-BE
npm run openapi:write
# here
npm run api:types    # regenerates src/api/schema.d.ts
```

## What's where

| Area | Files |
|---|---|
| API client, token refresh, uploads | `src/api/client.ts` |
| Session (access token in memory, refresh via httpOnly cookie) | `src/auth/AuthContext.tsx` |
| Realtime (Socket.IO) | `src/realtime/RealtimeContext.tsx` |
| Consultation (chat, voice notes, photos, emergency banner, payment, calls, doctor panel) | `src/pages/consultation/` |
| Patient: home, consultations, appointments, prescriptions, notifications | `src/pages/patient/PatientPages.tsx` |
| Profile: medical history, hospital consent, data export/delete, security | `src/pages/profile/ProfilePage.tsx` |
| Doctor queue and patient record | `src/pages/clinical/ClinicalPages.tsx` |
| Hospital console: dashboard, cases, patients, team & invites, audit | `src/pages/hospital/HospitalPages.tsx` |
| Platform admin: verification, users, audit | `src/pages/admin/AdminPages.tsx` |
| Voice / video calls (LiveKit, loaded on demand) | `src/components/CallLayer.tsx`, `CallRoom.tsx` |
| Translations (en, pcm, yo, ha, ig) | `src/i18n/` |

## Security notes

- The access token is never written to `localStorage` or `sessionStorage`. The refresh token is an httpOnly, SameSite=strict cookie scoped to `/api/v1/auth`. In production, serve the web app and the API from the same site (for example `app.` and `api.` on one domain) so the cookie is sent.
- Route guards only shape the UI. Every permission is enforced again by the API.
- Staff and admins are sent to authenticator setup until MFA is on.

## Before launch

- Have native speakers review the Pidgin, Yoruba, Hausa and Igbo strings in `src/i18n/nigerian.ts` (they are machine-drafted). Clinician and admin screens are English-only by design and fall back to English.
- Replace the summary privacy notice at `/privacy` with the full notice from your data protection officer.
