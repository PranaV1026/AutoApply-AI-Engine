BEGIN;

CREATE TABLE IF NOT EXISTS application_events (
  id             BIGSERIAL    PRIMARY KEY,
  application_id BIGINT       NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  event_type     VARCHAR(100) NOT NULL,
  old_status     VARCHAR(50),
  new_status     VARCHAR(50),
  metadata       JSONB,
  occurred_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_application_events_application_id ON application_events(application_id);

CREATE TABLE IF NOT EXISTS automation_runs (
  id             BIGSERIAL    PRIMARY KEY,
  run_type       VARCHAR(100) NOT NULL,
  status         VARCHAR(50)  NOT NULL DEFAULT 'pending',
  job_id         BIGINT       REFERENCES jobs(id),
  application_id BIGINT       REFERENCES applications(id),
  error_message  TEXT,
  metadata       JSONB,
  started_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  completed_at   TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_automation_runs_status_run_type ON automation_runs(status, run_type);

COMMIT;
