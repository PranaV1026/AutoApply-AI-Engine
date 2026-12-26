# HTTP API

The browser uses the same-origin Next.js application. Authentication uses Auth.js at `/api/auth/*`. Site pages include `/register`, `/verify-email`, `/login`, `/forgot-password` and `/reset-password`.

The following table uses paths relative to `/api/portal/`. Use the application session cookie for private operations. POST requests must include the site's exact Origin and JSON content type. Internal service keys and database credentials stay on the server. A public account request cannot specify an application owner.

| Verb | Path | Input or result |
| --- | --- | --- |
| POST | account/register | name, email and password of 10–150 characters |
| POST | account/verify | Single-use code from the verification link |
| POST | account/forgot | Email address |
| POST | account/reset | Single-use code and password |
| GET | state | Current profile, preferences, jobs, documents, applications, batches, interviews, usage, service status and recent history |
| POST | parse | name and bytes containing base64 PDF or DOCX up to 5 MiB |
| POST | profile | profile and preferences string maps plus onboarding step 1 through 6 |
| POST | import | title, company, description, optional location, mode, question and HTTPS link in url |
| POST | discover | Configured source name from state.sources |
| POST | mark | jobs UUID array and saved or ignored boolean |
| POST | analyze | jobs UUID array |
| POST | generate | job UUID, kind of resume or letter, optional tone, base résumé ID and style instructions |
| POST | document | title, body, kind, template, optional id and job |
| GET | versions/{id} | Document history |
| GET | pdf/{id} | Authorized binary PDF attachment |
| POST | prepare | jobs UUID array and unique request UUID in key. Returns batch id |
| POST | batch | batch UUID, action of pause, resume, cancel, retry or approve. Item actions include items UUID array |
| POST | item | id, optional notes, answers, manual status or archived flag |
| POST | interview | UTC date in ISO format, data string map, optional job and id |
| POST | remove-interview | Interview id |
| POST | practice | Job id in job |
| POST | automation | enabled, source, frequency, maximum, prepare and analyze |
| POST | read | Mark notifications read |
| POST | disconnect | Remove the Google identity when password access exists |
| GET | export | Authenticated JSON attachment with records and document history |
| POST | delete | Explicit confirm string DELETE |
| GET | admin | Administrator-only usage, accounts, queue and recent activity types |
| POST | admin | Member id, plan and disabled boolean. Administrator-only |

Approval also requires `confirmed: true` and a `revisions` object mapping each selected résumé and letter UUID to its exact updated_at timestamp from state. Obtain fresh copies if the API returns 409. Never retry an uncertain external submission.

State and UI contracts live in [types.ts](../../apps/web/src/lib/types.ts). The router validates requests with Zod. Typical errors include HTTP 400 for invalid fields, 401 for missing or expired sessions, 403 for denied access, 404 for inaccessible records, 409 for duplicate or stale updates, 429 for limits and 503 for unavailable dependencies. The error body normally contains an error message.

The internal health endpoints are GET /api/health on 3000, GET /health and GET /ready on 8080. The remaining legacy endpoints require the internal service token and legacy mutations are disabled in demo mode.


## Controlled beta additions

Use the authenticated browser prefix `/api/portal/`. POST requests require a same-origin JSON body. User identity comes from the server session. Refresh GET state after mutations.

| POST suffix | Body and behavior |
| --- | --- |
| consent | analytics boolean. Withdrawal removes daily records |
| activity | Empty object. A single day is recorded only with consent |
| feedback | key UUID, category, rating 1–5, comment up to 1500 characters, minutes nullable 0–1440. Repeated keys are ignored |
| triage | Admin only. Feedback id, category and status New, Reviewing, Planned or Resolved |
| pause | Admin only. paused boolean applies to the current demo or live mode |
| search | query and filters map or remove UUID. Up to 30 saved entries |
| assistant | question 3–800 characters or remove UUID. State contains the latest 20 entries. Export includes full history |
| outreach | job UUID, email, source, publicContact true, kind, body 10–4000 characters, optional document UUID and due ISO timestamp. Alternatively suppress with a contact UUID. Never sends mail |
| automation | Existing settings. Free permits daily and weekly. Elevated plans allow six-hour schedules. Per-run preparation limits are 1, 3 and 5 for Free, Pro and Autopilot or legacy Premium |

GET state includes entitlements, saved searches, feedback, consent, coaching, contacts, drafts, service availability and pause status. GET admin adds metrics and the latest 100 triage records with unresolved reports first. Disabled accounts lose sessions. GET export includes personal information. Do not share it in support tickets.
