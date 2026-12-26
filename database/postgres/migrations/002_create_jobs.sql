BEGIN;

CREATE TABLE IF NOT EXISTS jobs (
  id            BIGSERIAL PRIMARY KEY,
  source        VARCHAR(50)  NOT NULL,
  source_job_id VARCHAR(255),
  url           TEXT         NOT NULL,
  title         VARCHAR(500) NOT NULL,
  company       VARCHAR(500) NOT NULL,
  location      VARCHAR(500),
  description   TEXT,
  posted_at     TIMESTAMPTZ,
  scraped_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  dedup_key     VARCHAR(64)  UNIQUE,
  raw_data      JSONB,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_jobs_source         ON jobs(source);
CREATE INDEX IF NOT EXISTS idx_jobs_company_title  ON jobs(company, title);
CREATE INDEX IF NOT EXISTS idx_jobs_posted_at      ON jobs(posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_dedup_key      ON jobs(dedup_key);

CREATE OR REPLACE FUNCTION set_jobs_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_jobs_updated_at ON jobs;
CREATE TRIGGER trg_jobs_updated_at
BEFORE UPDATE ON jobs
FOR EACH ROW
EXECUTE FUNCTION set_jobs_updated_at();

COMMIT;
