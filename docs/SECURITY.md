# Security and privacy

## Local controls

- Next.js handles Auth.js cookies and forwards only allowed portal actions. Mutations require the configured origin and JSON. The orchestrator checks a server-only token and derives the owner from an unexpired server-side session. Database operations use scoped queries and composite ownership keys. Admin operations check the role independently.
- Passwords use salted scrypt. Session and recovery tokens are stored as digests. Verification and reset links expire in 30 minutes and are single use. Sessions expire after 12 hours or 30 days when remembered. Password resets revoke existing sessions. Google sign-in checks verified email and stores the subject identifier.
- PDF and DOCX uploads have a 5 MiB limit and signature checks. A short-lived process extracts text. The portal compiles escaped text in fixed LaTeX templates with a timeout and shell escape disabled. Private PDF downloads require current session and ownership checks. Temporary compiler directories are removed.
- Approval records the job, document revisions, answers, method and time. The worker checks approved versions for live submissions. Unique active applications, request keys and leased work prevent duplicate processing. An uncertain result needs reconciliation. A request already sent cannot be recalled.
- Demo accounts use fictional records and simulated receipts. Legacy automation stays disabled by default. Review generated text and external links. A model cannot authorize a submission.

## Retention

The worker clears expired tokens. Guest records persist after logout. Delete the guest account in Settings before leaving if needed. Account deletion cascades through portal data. It does not remove external records, backups, downloads or local mail previews. Export contains document text, history and account records. Download PDFs separately. Restrict access to .runtime, credentials, logs and test databases. Check Windows file permissions for mounted WSL directories.

## Before a public launch

Keep internal APIs, PostgreSQL and n8n private. Use TLS, separate database roles, encrypted backups and storage, secret injection, credential rotation, restricted egress and distinct demo and live environments. Disable local email previews. Review data sent to job and AI providers.

Add distributed per-account and provider limits, isolated document and browser execution, malware scanning, retention rules, monitoring, and alerts. Review CSP, streaming body limits and reverse proxy configuration. Run independent accessibility and security reviews, restore and load tests, and provider sandbox exercises. The local functional checks do not certify public deployment readiness.


## Controlled beta changes

The private stack has a Caddy access gate, automatic HTTPS configuration, internal service networks and a separate runtime database login. Keep the database cluster exclusive to this installation. The runtime role has data access across portal tables. Authorization still depends on application-level ownership checks. There is no database row-level policy or tamper-proof operator audit. Review permissions before expanding access.

The web proxy enforces origin checks and body limits. Provider transport rejects non-HTTPS destinations, redirects, literal IPs, nonstandard ports and private DNS answers, and limits reads. Apply independent egress restrictions on the host. Browser discovery and partner sending require explicit flags and remain disabled in the private stack. Confirmation binds selected document versions. A pause cannot recall a request already received externally.

Product metrics require optional analytics consent, except operational counts used for service management. Withdrawal deletes activity days and removes the participant from product aggregates. Feedback remains available for support. Contact suppression blocks new drafts and reminders for that user. It does not erase the saved data. Do not collect private addresses or send unsolicited messages. Only approved provider data should leave the service. Review user exports and account deletion against backup expiry. Implement a deletion and retention schedule before inviting customers.

For India, have counsel assess applicable obligations and commencement dates against the [MeitY enforcement timeline](https://www.meity.gov.in/documents/act-and-policies/enforcement-timeline-for-the-dpdp-act-2025-gDOxUjMtQWa) and [published rules](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf). Review [Google mail scope requirements](https://developers.google.com/workspace/gmail/api/auth/scopes) before enabling Gmail. The beta notice is a product description, with legal, provider and independent security review outstanding.

The production dependency audit returned zero findings at verification. The full development tree retained 18 moderate findings. Docker builds currently install development dependencies too. Trim release images and scan the actual containers before hosting. The local Docker containers inherited older broad port bindings. Restrict firewall access and reconcile them with the loopback Compose configuration before using sensitive data.

## Invite-only beta controls (`1.0.0-beta.1`)

- When `INVITE_ONLY_BETA=true` (and `DEMO_MODE=false`), `POST /api/portal/account/register` atomically validates and increments `portal.beta_invites` (`revoked = false`, `uses < max_uses`, unexpired) before creating the user row.
- `GET /api/portal/account/config` exposes only `{ demo, inviteOnly, version }` publicly.
- Waitlist overview in `/admin` omits private email addresses. Aggregated CSV export prefixes formula-leading cells (`= + - @ \t \r`) to prevent spreadsheet formula injection and omits emails and résumé contents.
- Product analytics events in `portal.analytics_events` are strictly gated by `analytics_consent = true` and accept only safe event names and route strings.
