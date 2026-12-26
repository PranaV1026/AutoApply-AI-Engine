# Private deployment

The current setup runs the application in Ubuntu WSL with PostgreSQL and n8n in Docker. Follow [Local setup](../onboarding/LOCAL_SETUP.md) to run that configuration. The full Compose alternative below is intended for an isolated machine or after stopping conflicting services. Keep existing volumes and back up the database before changes.

## Compose

From the project root in Ubuntu with Node 22 and Docker Compose v2, prepare the environment once.

```bash
test -e .env || cp .env.example .env
npm run setup
```

Keep existing credentials on an initialized database. For new installations set unique URL-safe PostgreSQL credentials and a matching DATABASE_URL in .env. Review .env.portal against .env.portal.example. Setup generates independent NEXTAUTH_SECRET and INTERNAL_TOKEN values. Use the following command to start the full stack.

```bash
sudo docker compose up -d --build
```

PostgreSQL health gates the migration task. It exits successfully after applying pending SQL in order. The orchestrator and worker wait for migrations. Web uses the gateway through container DNS. Confirm health and open [the website](http://localhost:3001).

```bash
sudo docker compose ps -a
sudo docker compose logs --tail 30 migrate worker
curl -fsS http://localhost:8080/ready
```

Use `sudo docker compose stop` to pause the stack and `sudo docker compose start` to resume. Retain the postgres_data and n8n_data volumes. Test upgrades against a restored backup before changing a shared database. Use new forward migrations for SQL changes.

## Live configuration

Use a separate private environment and fresh accounts. Set DEMO_MODE=false consistently across services, LOCAL_MAIL=false and NEXTAUTH_URL to the exact site origin. Restart affected services after changes. Use HTTPS for shared environments and expose only Next.js behind a reverse proxy. Review [security](../SECURITY.md) first.

| Feature | Configuration |
| --- | --- |
| Verification and reset | SMTP_URL and MAIL_FROM on the orchestrator |
| Optional Google login | GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on web, GOOGLE_CLIENT_ID on the orchestrator. Register the site origin followed by /api/auth/callback/google |
| AI | OPENAI_API_KEY on orchestrator and worker, OPENAI_MODEL for supported calls |
| Manual discovery | Paste a company, title and job description with an optional original HTTPS link |
| Partner discovery | JOB_FEED_URL must be an authorized HTTPS GET endpoint returning a JSON array with id, company, title, url, location and description. Use stable string IDs. |
| Optional job boards | ENABLED_SOURCES accepts LinkedIn,Naukri with LINKEDIN_SEARCH_URL and NAUKRI_SEARCH_URL on their respective HTTPS subdomains. Use only permitted sources. Install Chromium where connectors run. |
| Partner submission | SUBMISSION_URL and PROVIDER_TOKEN for a trusted, tested partner. This token is also used for the configured feed. Jobs without partner IDs require manual completion. |
| Limits | LIMIT_FREE, LIMIT_PRO and LIMIT_PREMIUM set daily quotas by operation. PORTAL_CONCURRENCY controls one to four concurrent tasks per worker process. Payments remain disabled. |

The partner receives an HTTPS JSON POST with a bearer token, the application UUID as Idempotency-Key, job id, answers and files containing name and base64 content. Require provider deduplication and a 2xx JSON response with confirmed equal to true and a nonempty receipt string. Ambiguous results enter **Submission Unverified**. Verify externally before taking further action.

## Optional n8n discovery

The default scheduler runs inside the worker. On the Compose network set SCHEDULER_DRIVER=n8n on worker and orchestrator and generate an independent SCHEDULER_SECRET. Import the [inactive workflow](../../workflows/n8n/exports/portal_discovery.json). Configure HTTP Header Auth with x-scheduler-secret and the same secret. Its internal POST target is http://orchestrator:3000/api/scheduler/tick. Each trigger claims at most one due schedule from the database. Activate only after testing. To switch back deactivate the trigger and reset the driver to worker. The workflow cannot approve applications.

## Administration

There is no default administrator login. A database owner may designate a verified registered user in the intended environment. Replace the example email with an existing demo login for local testing.

```sql
UPDATE portal.users SET role='admin'
WHERE email='operator@example.invalid' AND verified AND demo AND NOT disabled
RETURNING id;
```

Sign in again and open /admin. Keep live and demo administration separate.
