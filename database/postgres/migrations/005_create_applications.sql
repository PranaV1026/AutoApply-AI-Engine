BEGIN;

CREATE TABLE IF NOT EXISTS applications (
  id                 BIGSERIAL   PRIMARY KEY,
  job_id             BIGINT      NOT NULL REFERENCES jobs(id),
  resume_version_id  BIGINT      REFERENCES resume_versions(id),
  cover_letter_id    BIGINT      REFERENCES cover_letters(id),
  status             VARCHAR(50) NOT NULL DEFAULT 'draft',
  applied_at         TIMESTAMPTZ,
  source             VARCHAR(50) NOT NULL DEFAULT 'manual',
  notes              TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_job_id     ON applications(job_id);
CREATE INDEX IF NOT EXISTS idx_applications_status     ON applications(status);
CREATE INDEX IF NOT EXISTS idx_applications_applied_at ON applications(applied_at DESC);

CREATE OR REPLACE FUNCTION set_applications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_applications_updated_at ON applications;
CREATE TRIGGER trg_applications_updated_at
BEFORE UPDATE ON applications
FOR EACH ROW
EXECUTE FUNCTION set_applications_updated_at();

COMMIT;
