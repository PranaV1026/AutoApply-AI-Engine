BEGIN;
-- The original tables predate ownership. Never assign their contents to new accounts.
CREATE SCHEMA IF NOT EXISTS portal;
CREATE TABLE IF NOT EXISTS portal.users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL, demo boolean NOT NULL,
 password_hash text, google_id text UNIQUE, verified boolean NOT NULL DEFAULT false,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('member','admin')),
 disabled boolean NOT NULL DEFAULT false, plan text NOT NULL DEFAULT 'Free',
 profile jsonb NOT NULL DEFAULT '{}', preferences jsonb NOT NULL DEFAULT '{}',
 automation jsonb NOT NULL DEFAULT '{}', step int NOT NULL DEFAULT 1,
 profile_version int NOT NULL DEFAULT 1, next_run timestamptz, last_run timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(email,demo)
);
CREATE TABLE IF NOT EXISTS portal.sessions (
 digest text PRIMARY KEY, owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 expires timestamptz NOT NULL, kind text NOT NULL DEFAULT 'session'
);
CREATE INDEX IF NOT EXISTS session_owner ON portal.sessions(owner, kind);
CREATE TABLE IF NOT EXISTS portal.user_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 fingerprint text NOT NULL, data jsonb NOT NULL, saved boolean DEFAULT false, ignored boolean DEFAULT false,
 analysis jsonb, version int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner,fingerprint), UNIQUE(owner,id)
);
CREATE TABLE IF NOT EXISTS portal.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('resume','letter')), title text NOT NULL, body text NOT NULL,
 template text NOT NULL DEFAULT 'Classic ATS', versions jsonb NOT NULL DEFAULT '[]', pdf bytea,
 job uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner,job) REFERENCES portal.user_jobs(owner,id), UNIQUE(owner,id)
);
CREATE TABLE IF NOT EXISTS portal.batches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 request_key uuid NOT NULL, paused boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner,request_key), UNIQUE(owner,id)
);
CREATE TABLE IF NOT EXISTS portal.items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 job uuid NOT NULL, batch uuid NOT NULL, resume uuid, letter uuid,
 status text NOT NULL DEFAULT 'Preparing', notes text DEFAULT '', answers text DEFAULT '',
 archived boolean DEFAULT false, error text, attempts int DEFAULT 0, stage text DEFAULT 'prepare',
 available_at timestamptz DEFAULT now(), lease uuid, locked_at timestamptz, approved jsonb,
 method text NOT NULL, receipt text, submitted_at timestamptz, created_at timestamptz DEFAULT now(),
 updated_at timestamptz DEFAULT now(), UNIQUE(owner,id),
 FOREIGN KEY(owner,job) REFERENCES portal.user_jobs(owner,id),
 FOREIGN KEY(owner,batch) REFERENCES portal.batches(owner,id),
 FOREIGN KEY(owner,resume) REFERENCES portal.documents(owner,id),
 FOREIGN KEY(owner,letter) REFERENCES portal.documents(owner,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_application ON portal.items(owner,job) WHERE status <> 'Cancelled';
CREATE INDEX IF NOT EXISTS queue_ready ON portal.items(available_at) WHERE status IN ('Preparing','Applying');
CREATE TABLE IF NOT EXISTS portal.interviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 job uuid, starts_at timestamptz NOT NULL, data jsonb NOT NULL, reminded boolean DEFAULT false,
 FOREIGN KEY(owner,job) REFERENCES portal.user_jobs(owner,id)
);
CREATE INDEX IF NOT EXISTS interview_time ON portal.interviews(owner,starts_at);
CREATE TABLE IF NOT EXISTS portal.events (
 id bigserial PRIMARY KEY, owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 item uuid, kind text NOT NULL, message text NOT NULL, metadata jsonb DEFAULT '{}',
 seen boolean DEFAULT false, created_at timestamptz DEFAULT now(),
 FOREIGN KEY(owner,item) REFERENCES portal.items(owner,id)
);
CREATE INDEX IF NOT EXISTS event_time ON portal.events(owner,created_at DESC);
CREATE TABLE IF NOT EXISTS portal.usage (
 owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE, day date DEFAULT CURRENT_DATE,
 kind text, amount int DEFAULT 0, PRIMARY KEY(owner,day,kind)
);
CREATE TABLE IF NOT EXISTS portal.workers (
 id text PRIMARY KEY, beat timestamptz DEFAULT now()
);
COMMIT;
