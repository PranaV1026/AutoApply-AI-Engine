# AutoApply AI architecture

## Existing engine

The original system exposed an Express orchestrator on port 3000 through an HTTP proxy on 8080. A separate worker polled the public automation_runs table. Scrapers, the normalizer, job analysis, generation, LaTeX compilation and tracking were independent CommonJS modules. The first local database included the original job_applications table alongside n8n tables. None of these legacy records provides a reliable owner.

## Web workspace

```text
Browser
  → Next.js on 3001
      → Auth.js with encrypted session cookie
      → /api/portal/* same-origin request handler
          → API gateway on 8080
              → Express /api/workspace on 3000
                  → PostgreSQL portal schema
                        ↕
                  Background worker
                      → Local LaTeX compiler
                      → Configured AI and job providers in live mode
```

Next.js owns presentation, login and the external API boundary. The gateway preserves the full request path. The portal router checks a server-only internal token and looks up a server-issued, hashed session token. Clients cannot choose an account ID. The gateway and orchestrator each have independent health checks.

The portal schema contains private job records, document text and versions, compiled PDFs, interview details, per-day usage, account settings, per-item activity, batch approvals and queue state. Profile sections and preferences are JSON fields on a user. Saved jobs use a flag on user_jobs. Items serve as both application records and queue entries. Composite ownership keys guard document, batch and job relationships. Deleting an account removes dependent rows. The public engine data remains separate.

## Preparation and approval

1. The server checks availability, plan limits, blocked companies, account ownership, an idempotency key and the unique active application constraint.
2. Workers claim separate items atomically with SKIP LOCKED. A lease protects completion against cancellation and stale workers. Preparation retries have exponential delays and stop after three attempts. Failed records remain visible for manual retry.
3. The worker caches analysis per job and profile revision, orders user-provided facts, builds a letter and compiles both PDFs. Temporary directories are private and removed after use.
4. The user edits drafts, answers requested questions and approves the exact document revisions. The server rechecks versions and records the decision. Approved documents are locked.
5. Demo work receives a simulated receipt. Manual work requires the applicant to finish externally. A configured partner must explicitly acknowledge receipt. Unverifiable results are held for reconciliation and never automatically retried.

## Scheduling

The worker maintains its heartbeat, expires old tokens, handles stale leases, creates interview reminders, and checks for due schedules. The default scheduler is the worker. To use n8n instead, see the [deployment guide](../runbooks/DEPLOYMENT.md). The optional trigger can claim only an already due, enabled schedule. It has no batch approval permission.

## Scaling boundaries

The local deployment uses a single PostgreSQL installation with separate tables for n8n and the application. Move privileged database work, application traffic and n8n to separate roles before an Internet deployment. The web client fetches an account snapshot and polls faster while items are processing. Very large accounts will need cursor-based endpoints and object storage for historical documents.
