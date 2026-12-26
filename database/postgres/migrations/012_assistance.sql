BEGIN;
CREATE TABLE IF NOT EXISTS portal.ai_calls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 day date NOT NULL DEFAULT CURRENT_DATE, feature text NOT NULL, model text NOT NULL,
 input_tokens integer NOT NULL, output_tokens integer NOT NULL, cost_usd numeric, prompt_version text NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_owner ON portal.ai_calls(owner,day);
CREATE TABLE IF NOT EXISTS portal.contacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 email text NOT NULL, company text NOT NULL, source text NOT NULL, suppressed boolean NOT NULL DEFAULT false,
 UNIQUE(owner,email), UNIQUE(owner,id)
);
CREATE TABLE IF NOT EXISTS portal.outreach (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 contact uuid NOT NULL, job uuid NOT NULL, document uuid, kind text NOT NULL, body text NOT NULL, due_at timestamptz,
 reminded boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(owner,contact) REFERENCES portal.contacts(owner,id),
 FOREIGN KEY(owner,job) REFERENCES portal.user_jobs(owner,id),
 FOREIGN KEY(owner,document) REFERENCES portal.documents(owner,id), UNIQUE(owner,contact,job,kind)
);
CREATE INDEX IF NOT EXISTS outreach_due ON portal.outreach(due_at) WHERE NOT reminded;
COMMIT;
