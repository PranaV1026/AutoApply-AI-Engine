BEGIN;
ALTER TABLE portal.users ADD COLUMN IF NOT EXISTS analytics_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS confirmed_profile integer;
ALTER TABLE portal.items ADD COLUMN IF NOT EXISTS manual_at timestamptz;
ALTER TABLE portal.user_jobs ADD COLUMN IF NOT EXISTS closes_on date;
CREATE TABLE IF NOT EXISTS portal.feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
  request_key uuid NOT NULL, category text NOT NULL, rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
  comment text NOT NULL CHECK(length(comment)<=1500), minutes integer CHECK(minutes BETWEEN 0 AND 1440),
  status text NOT NULL DEFAULT 'New' CHECK(status IN ('New','Reviewing','Planned','Resolved')),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(owner,request_key)
);
CREATE INDEX IF NOT EXISTS feedback_owner ON portal.feedback(owner,created_at DESC);
CREATE TABLE IF NOT EXISTS portal.activity_days (
 owner uuid REFERENCES portal.users ON DELETE CASCADE, day date NOT NULL DEFAULT CURRENT_DATE,
 PRIMARY KEY(owner,day)
);
CREATE INDEX IF NOT EXISTS activity_day ON portal.activity_days(day);
CREATE TABLE IF NOT EXISTS portal.bookmarks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 query text NOT NULL, filters jsonb NOT NULL, UNIQUE(owner,query,filters)
);
CREATE TABLE IF NOT EXISTS portal.assistance (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES portal.users ON DELETE CASCADE,
 topic text NOT NULL, question text NOT NULL, answer text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assistance_owner ON portal.assistance(owner,created_at DESC);
CREATE TABLE IF NOT EXISTS portal.operations (
 demo boolean PRIMARY KEY, paused boolean NOT NULL DEFAULT false
);
INSERT INTO portal.operations(demo) VALUES(true),(false) ON CONFLICT DO NOTHING;
COMMIT;
