# Local setup on Windows and Ubuntu

Use Ubuntu WSL for Node, TeX and Docker. Use your Windows browser for the website. Keep dependencies for this checkout on one operating system.

## Open the project

From Windows PowerShell, enter Ubuntu with the following command.

```powershell
wsl.exe -d Ubuntu
```

If the prompt already looks like `pranav@Pranav:/mnt/d/...`, you are in Ubuntu. Run the remaining commands directly there.

```bash
cd /mnt/d/Coding/AutoApply-AI-Engine
node --version
npm --version
```

Use Node 22.13 or newer in the Node 22 series and npm 10. For the current workstation the isolated runtime can be selected while it remains installed.

```bash
export PATH=/tmp/autoapply-node22/node_modules/.bin:$PATH
```

On another machine, install Node 22 with your preferred version manager. The temporary path is optional. The root setup command creates .env.portal only if absent and generates independent local application secrets. Retain your existing .env.

```bash
test -e .env || cp .env.example .env
npm ci
npm run setup
```

The host runtime needs TeX Live and browser libraries. A fresh Ubuntu setup can install them with the following commands.

```bash
sudo apt-get install texlive-latex-recommended texlive-latex-extra
npx playwright install --with-deps chromium
```

## Start the services

For local development with the database and n8n running in Docker, check for existing containers first. If the two containers already exist and are healthy, skip the Compose startup line.

```bash
sudo docker compose ps
sudo docker compose up -d postgres n8n
npm run db:migrate
npm run dev
```

If Docker is available without sudo, the same Compose commands work as your normal user. Wait for PostgreSQL to be healthy before migrating. Migrations use a ledger and a transaction. They do not reset the database. If a port is occupied the launcher skips it. Verify the process is part of this project.

Open [AutoApply AI](http://localhost:3001) and choose **Try the demo**. Use localhost consistently for session and origin checks. The first development compile can be slow on a mounted Windows drive.

Start individual components with `npm run dev:api`, `npm run dev:worker` and `npm run dev:web`. To use a production build locally, run `npm run build` followed by `SERVE_BUILD=true npm run dev`. Stop the foreground launcher with Ctrl+C. See the [troubleshooting guide](../runbooks/TROUBLESHOOTING.md) for background sessions.

## Optional demo data

Guest sign-in creates a new private seeded account with 72 fictional listings and 32 historical applications. Registration creates an independent demo workspace with 40 listings. `npm run db:seed` provisions another isolated fixture for database inspection. It does not assign records to an existing account.

## Tests

Use an unused local test database. The integration test requires a name starting with autoapply_test_. To test using a specially created database, set DATABASE_URL only for that test command.

```bash
npm test
npm run typecheck
npm run lint
npm run build
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/autoapply_test_local" DEMO_MODE=true npm run test:integration
npm run test:e2e
```

The browser test creates a separate autoapply_test_ui database on local PostgreSQL and uses ports 3100, 3101 and 8180. The database role needs permission to create a test database. It exercises the production build, uploads a generated test PDF and writes screenshots under .runtime. Test databases are retained locally for inspection. No live employer connection is used.
