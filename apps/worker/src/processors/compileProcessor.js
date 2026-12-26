'use strict';

const path = require('path');
const { compileLatexToPdf } = require('../../../../services/pdf-compiler/src/compileLatexToPdf');
const { getPool } = require('../queue');

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------

/**
 * Handle a `compile_pdf` run.
 *
 * Expected `run.metadata`:
 *   {
 *     resume_version_id: string|number
 *   }
 *
 * @param {object} run - automation_runs row
 * @returns {Promise<{ pdfPath: string, compileStatus: 'success'|'failed' }>}
 */
async function processRun(run) {
  const metadata = run.metadata || {};
  const resumeVersionId = metadata.resume_version_id;

  if (!resumeVersionId) {
    throw new Error('compileProcessor: run.metadata.resume_version_id is required');
  }

  const pool = getPool();

  // Fetch the resume_version row to get the .tex path and job_id.
  const rvResult = await pool.query(
    'SELECT id, job_id, tex_path FROM resume_versions WHERE id = $1',
    [resumeVersionId]
  );

  if (rvResult.rows.length === 0) {
    throw new Error(`compileProcessor: resume_version not found with id=${resumeVersionId}`);
  }

  const resumeVersion = rvResult.rows[0];

  if (!resumeVersion.tex_path) {
    throw new Error(
      `compileProcessor: resume_version id=${resumeVersionId} has no tex_path`
    );
  }

  const jobId = resumeVersion.job_id;

  // Output PDF directory.
  const pdfOutputDir = path.resolve(
    process.cwd(),
    'artifacts',
    'pdfs',
    String(jobId)
  );

  let pdfPath;
  let compileStatus;
  let compileLog;

  try {
    const result = await compileLatexToPdf(resumeVersion.tex_path, {
      outputDir: pdfOutputDir,
      timeoutMs: parseInt(process.env.PDFLATEX_TIMEOUT_MS || '60000', 10),
      runs: 1
    });

    pdfPath = result.pdfPath;
    compileStatus = 'success';

    // Read the log file for storage (best-effort).
    try {
      const fs = require('fs');
      compileLog = fs.readFileSync(result.logPath, 'utf8').slice(0, 8000);
    } catch {
      compileLog = null;
    }
  } catch (err) {
    compileStatus = 'failed';
    compileLog = err.message.slice(0, 8000);

    // Update record to reflect failure before re-throwing.
    await pool.query(
      `UPDATE resume_versions
          SET compile_status = $2,
              compile_log    = $3,
              updated_at     = NOW()
        WHERE id = $1`,
      [resumeVersionId, compileStatus, compileLog]
    );

    throw err;
  }

  // Update resume_version with PDF path, status, and log.
  await pool.query(
    `UPDATE resume_versions
        SET pdf_path       = $2,
            compile_status = $3,
            compile_log    = $4,
            updated_at     = NOW()
      WHERE id = $1`,
    [resumeVersionId, pdfPath, compileStatus, compileLog]
  );

  return { pdfPath, compileStatus };
}

module.exports = { process: processRun };
