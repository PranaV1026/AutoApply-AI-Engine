'use strict';

const { applyToJob } = require('../../../../services/auto-apply/src/applyToJob');
const { getPool } = require('../queue');

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------

/**
 * Handle an `auto_apply` run.
 *
 * Expected `run.metadata`:
 *   {
 *     application_id: string|number
 *   }
 *
 * Reads application + job + resume from DB, runs the browser-based apply
 * flow, updates the application status and appends an application_event.
 *
 * @param {object} run - automation_runs row
 * @returns {Promise<{ success: boolean, applicationId: string|number }>}
 */
async function processRun(run) {
  const metadata = run.metadata || {};
  const applicationId = metadata.application_id;

  if (!applicationId) {
    throw new Error('applyProcessor: run.metadata.application_id is required');
  }

  const pool = getPool();

  // Fetch application with joined job and latest resume version.
  const appResult = await pool.query(
    `SELECT
       a.id            AS application_id,
       a.job_id,
       a.status        AS application_status,
       j.url           AS job_url,
       j.title         AS job_title,
       j.company       AS job_company,
       rv.pdf_path,
       rv.id           AS resume_version_id
     FROM applications a
     JOIN jobs j ON j.id = a.job_id
     LEFT JOIN resume_versions rv
       ON rv.job_id = a.job_id
      AND rv.compile_status = 'success'
     WHERE a.id = $1
     ORDER BY rv.created_at DESC
     LIMIT 1`,
    [applicationId]
  );

  if (appResult.rows.length === 0) {
    throw new Error(`applyProcessor: application not found with id=${applicationId}`);
  }

  const app = appResult.rows[0];

  if (!app.job_url) {
    throw new Error(`applyProcessor: job for application id=${applicationId} has no URL`);
  }

  if (!app.pdf_path) {
    throw new Error(
      `applyProcessor: no compiled PDF found for application id=${applicationId}. ` +
      'Run compile_pdf first.'
    );
  }

  // Retrieve applicant info from environment (set during worker startup).
  const applicantName = process.env.APPLICANT_NAME || '';
  const applicantEmail = process.env.APPLICANT_EMAIL || '';

  if (!applicantName || !applicantEmail) {
    throw new Error(
      'applyProcessor: APPLICANT_NAME and APPLICANT_EMAIL environment variables are required'
    );
  }

  // Run the browser-based apply flow.
  const applyResult = await applyToJob({
    jobUrl: app.job_url,
    applicantName,
    applicantEmail,
    resumePdfPath: app.pdf_path,
    headless: process.env.HEADLESS !== 'false',
    delayMinMs: parseInt(process.env.DELAY_MIN_MS || '600', 10),
    delayMaxMs: parseInt(process.env.DELAY_MAX_MS || '1800', 10)
  });

  const newStatus = applyResult.success ? 'applied' : 'apply_failed';
  const eventType = applyResult.success ? 'applied' : 'apply_failed';

  // Update application status.
  await pool.query(
    `UPDATE applications
        SET status     = $2,
            updated_at = NOW()
      WHERE id = $1`,
    [applicationId, newStatus]
  );

  // Insert application_event record.
  await pool.query(
    `INSERT INTO application_events
       (application_id, event_type, metadata, occurred_at)
     VALUES ($1, $2, $3, NOW())`,
    [
      applicationId,
      eventType,
      JSON.stringify({
        elapsedMs: applyResult.elapsedMs || null,
        error: applyResult.error || null,
        jobUrl: app.job_url,
        resumeVersionId: app.resume_version_id
      })
    ]
  );

  return {
    success: applyResult.success,
    applicationId
  };
}

module.exports = { process: processRun };
