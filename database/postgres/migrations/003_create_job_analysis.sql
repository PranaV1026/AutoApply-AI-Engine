BEGIN;

CREATE TABLE IF NOT EXISTS job_analysis (
  id                  BIGSERIAL PRIMARY KEY,
  job_id              BIGINT       NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  fit_score           NUMERIC(5,2) NOT NULL CHECK (fit_score >= 0 AND fit_score <= 100),
  experience_level    VARCHAR(50),
  skills              JSONB        NOT NULL DEFAULT '[]',
  tools               JSONB        NOT NULL DEFAULT '[]',
  keywords            JSONB        NOT NULL DEFAULT '[]',
  must_have_skills    JSONB        NOT NULL DEFAULT '[]',
  nice_to_have_skills JSONB        NOT NULL DEFAULT '[]',
  missing_skills      JSONB        NOT NULL DEFAULT '[]',
  tailoring_guidance  JSONB        NOT NULL DEFAULT '[]',
  model_version       VARCHAR(100),
  raw_response        JSONB,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_analysis_job_id    ON job_analysis(job_id);
CREATE INDEX IF NOT EXISTS idx_job_analysis_fit_score ON job_analysis(fit_score DESC);

COMMIT;
