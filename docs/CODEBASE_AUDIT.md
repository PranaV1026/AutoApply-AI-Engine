# Pre-beta audit · 20 December 2026

Baseline HEAD 20829e9cf8d2d83b662142edd893f44d8286d488 on main. The worktree already contained modified, untracked and deleted paths. A private source snapshot in .runtime/pre-beta.zip precedes this iteration on beta/controlled-release-20261220. The existing index and unrelated edits were preserved. A clone of the current HEAD alone lacks the web workspace and migrations.

## Verified baseline

The native Ubuntu launcher had five Node services including the bridge feed and worker. The Next.js homepage, Express health, gateway readiness and n8n readiness responded 200. Docker hosts PostgreSQL and n8n. Port availability alone does not verify worker progress. Prior browser checks exercised guest and registered flows in separate databases. Repeat these against the release candidate.

| Area | Evidence and gaps at audit |
| --- | --- |
| Identity | Auth.js session lookup, scrypt and owner-scoped SQL exist. Developer previews bypass real mail delivery. Shared proxy limits can throttle unrelated sign-ins. Implicit linking based on verified Google email deserves review. |
| Ingestion | Manual descriptions, partner JSON and two configured employer boards. Scheduled polling and per-user fingerprints exist. No universal job portal authorization. Previously fetched boards mark missing IDs stale. No expiry checks on imported closing dates. Server fetches need explicit response limits and destination controls. |
| Matching and content | Deterministic scores, model JSON, profile versions, templates, document edits and PDF compilation. Demo data is fictional. Generation lacks verified per-model cost records. Text parsing has no OCR. |
| Submission | Leased items, revision checks, batch approvals, explicit manual statuses and separate ambiguous outcomes. Partner test uses a local stub. Legacy browser actions stay disabled. |
| Communication | Gmail header preview is user-initiated. No stored refresh tokens. Manual reminders and interview records. No Outlook connection, calendar sync or delivery authority. |
| Validation | No feedback or consented retention table. Admin counts limited to 200 user rows. Large workspace responses include all document bodies, with polling. No evidence of public deployment, scale testing or customer validation. |
| Operations | Local Compose and CI exist. Full host exposure of older running Docker ports differs from checked-in loopback bindings. No public HTTPS ingress, restore drill, verified object storage or dedicated production configuration. Initial npm audit --omit=dev reported 11 dependency findings including one critical. |
 
Release blockers include safe production settings, dependency remediation, real mail and provider authorization, operations tests and privacy review. The final report distinguishes subsequent repairs from this baseline.
