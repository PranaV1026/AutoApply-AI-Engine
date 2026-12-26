BEGIN;

CREATE TABLE IF NOT EXISTS resume_versions (
  id             BIGSERIAL   PRIMARY KEY,
  job_id         BIGINT      REFERENCES jobs(id) ON DELETE SET NULL,
  tex_path       TEXT,
  pdf_path       TEXT,
  content        JSONB       NOT NULL DEFAULT '{}',
  version        INTEGER     NOT NULL DEFAULT 1,
  compile_status VARCHAR(50) NOT NULL DEFAULT 'pending',
  compile_log    TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_resume_versions_job_id ON resume_versions(job_id);

CREATE TABLE IF NOT EXISTS cover_letters (
  id         BIGSERIAL   PRIMARY KEY,
  job_id     BIGINT      REFERENCES jobs(id) ON DELETE SET NULL,
  content    TEXT        NOT NULL,
  format     VARCHAR(50) NOT NULL DEFAULT 'markdown',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cover_letters_job_id ON cover_letters(job_id);

COMMIT;
