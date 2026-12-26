# Troubleshooting

Open [AutoApply AI](http://localhost:3001) in Windows. Choose **Try the demo** for a private guest account. Register to return to the same workspace after sign-out.

From Windows PowerShell enter Ubuntu with `wsl.exe -d Ubuntu`. At a prompt like `pranav@Pranav:/mnt/d/...` you are already in Ubuntu. The Linux wsl command can be the unrelated Wsman shell. Run these Bash commands directly.

```bash
cd /mnt/d/Coding/AutoApply-AI-Engine
bash automation/scripts/local-services.sh status
sudo docker ps
ps -C node -o pid,args
curl -fsS http://localhost:8080/ready
curl -fsS http://localhost:3000/api/health
```

HTTP 200 means a service responded. 000 means curl could not connect. Check the dashboard for worker health. The worker has no browser URL. A signed-out request to /api/portal/state should return 401.

## Stop and restart

Press Ctrl+C for a foreground launch. To stop this checkout's background Node services, review the status list and use `bash automation/scripts/local-services.sh stop`. It signals the matching processes owned by your Linux user and leaves PostgreSQL and n8n running. Wait 15 seconds for the worker heartbeat to expire.

To restart this workstation's existing setup, use Ubuntu. If the original containers have stopped, run `sudo docker start autoapply-postgres autoapply-n8n` and wait for database health first.

```bash
cd /mnt/d/Coding/AutoApply-AI-Engine
export PATH=/tmp/autoapply-node22/node_modules/.bin:$PATH
node --version
npm run db:migrate
SERVE_BUILD=true npm run dev
```

If the temporary runtime has expired, select an installed Node 22 release. For development use `npm run dev`. Rebuild changed sources with `npm run build` before serving the production build. See [Compose](DEPLOYMENT.md) for the container alternative.

## n8n workflow is not working

After updating any file under `workflows/n8n/`, **re-import the JSON into the n8n UI** (`Workflows -> ... -> Import from File`) and click **Save**—n8n runs the copy stored in its database, not the JSON file directly.

Common fixes already applied to all four workflow exports (`full_pipeline.json`, `portal_discovery.json`, `job_ingestion.json`, `application_pipeline.json`):

- Replaced hardcoded `http://localhost:3000` URLs with `={{ ($env.ORCHESTRATOR_INTERNAL_URL || 'http://orchestrator:3000') + ... }}`.
- Added the required `x-internal-token: ={{ $env.INTERNAL_TOKEN }}` header on protected orchestrator POST requests.
- Fixed invalid `jsonBody` expressions to valid `={{ JSON.stringify({ ... }) }}` payloads and passed required `masterResumeJson` / `texPath` fields.
- Preserved original job metadata (`company`, `title`, `description`) across nodes using `$('Fetch Jobs').item.json` / `$('Score Job').item.json`.
- Replaced the nonexistent `INSERT INTO job_applications` Postgres node in `full_pipeline.json` with `POST /api/tracking/runs` (stores prepared runs in `automation_runs`).
- Replaced deprecated `n8n-nodes-base.cron` v1 with `n8n-nodes-base.scheduleTrigger` v1.2, and routed the demo branch to a visible **Demo Preview Complete** node.
- Added `N8N_BLOCK_ENV_ACCESS_IN_NODE: "false"`, `ORCHESTRATOR_INTERNAL_URL`, `INTERNAL_TOKEN`, `LINKEDIN_SEARCH_URL`, `SCHEDULER_DRIVER`, and `SCHEDULER_SECRET` pass-throughs to `docker-compose.yml`.

Open **AutoApply Full Pipeline** in n8n and click **Test workflow** (or **Execute step** on **Fetch Jobs**). In demo mode it returns 20 fictional jobs and completes at **Demo Preview Complete** before live POST actions.

| Setup | `ORCHESTRATOR_INTERNAL_URL` inside n8n |
| --- | --- |
| n8n in Docker and Node in Ubuntu WSL | `http://host.docker.internal:3000` |
| All services running in Compose | `http://orchestrator:3000` |

Inside n8n, localhost refers to its own container. The WSL launcher starts a demo-only listener bound to the docker0 address. Start Docker first, then run `npm run dev:api` from the Ubuntu project root with Node 22. Existing containers need the host.docker.internal gateway mapping in docker-compose.yml. The repository workflow export targets the full Compose network.

Check the WSL setup from Ubuntu with this command.

```bash
sudo docker exec autoapply-n8n node -e 'fetch("http://host.docker.internal:3000/api/demo/jobs").then(r=>r.json()).then(j=>console.log(j.length))'
```

For live discovery follow [the scheduler setup](DEPLOYMENT.md). The protected legacy POST /api/jobs/fetch is disabled in demo mode. Do not expose the full API or paste internal tokens into a workflow export.

## Logs

For the background launch on this workstation use Windows PowerShell.

```powershell
$dir = Get-ChildItem -LiteralPath $env:TEMP -Directory -Filter 'autoapply-dev-*' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Get-Content -Path (Join-Path $dir.FullName '*-final.*') -Tail 10
```

In Ubuntu use `tail -n 10 -F /mnt/c/Users/shimp/AppData/Local/Temp/autoapply-dev-*/worker-final.err` instead. Foreground launches log to the terminal.

| Symptom | Check |
| --- | --- |
| Port occupied | Check the process list before starting a second instance. The launcher skips occupied ports. |
| Gateway 503 | Allow time for cold startup on /mnt/d. Check port 3000 and ORCHESTRATOR_URL. |
| Sign-in or 403 | Use localhost consistently. Check NEXTAUTH_URL, INTERNAL_TOKEN, DEMO_MODE and email verification. |
| Local email | Registration shows a verification link. Reset links are private files in .runtime/mail named by the SHA-256 digest of the normalized email. Links expire in 30 minutes. |
| Offline worker | Check PostgreSQL, DATABASE_URL, the migration ledger and worker logs. Restart the worker if needed. |
| Preparation stalled | Check for a paused batch. Abandoned leases expire after ten minutes. Retry preparation after resolving the error. |
| Submission Unverified | Verify receipt with the provider before taking action. Avoid duplicate submission. |
| File rejected | Use a text PDF or DOCX up to 5 MiB. Scanned documents may require manual entry. |
| PDF or Chromium failure | Check pdflatex and install browser dependencies using the [setup guide](../onboarding/LOCAL_SETUP.md). |
