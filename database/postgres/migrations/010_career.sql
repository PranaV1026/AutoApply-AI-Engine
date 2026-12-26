BEGIN;
ALTER TABLE portal.user_jobs ADD COLUMN IF NOT EXISTS last_seen timestamptz;
ALTER TABLE portal.user_jobs ADD COLUMN IF NOT EXISTS stale boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS portal.follows (
  owner uuid REFERENCES portal.users ON DELETE CASCADE,
  company text NOT NULL, PRIMARY KEY (owner,company)
);
CREATE TABLE IF NOT EXISTS portal.mail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
  external_id text NOT NULL, subject text NOT NULL, sender text NOT NULL,
  received timestamptz NOT NULL, kind text NOT NULL, item uuid,
  follow_up timestamptz, reminded boolean DEFAULT false,
  FOREIGN KEY (owner,item) REFERENCES portal.items(owner,id),
  UNIQUE (owner,external_id)
);
CREATE INDEX IF NOT EXISTS mail_recent ON portal.mail(owner,received DESC);
COMMIT;
