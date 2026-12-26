'use strict';

const path = require('path');
const { generateTailoredResume } = require('../../../../services/resume-generator/src/generateTailoredResume');
const { renderLatex } = require('../../../../services/resume-generator/src/renderLatex');
const { getPool } = require('../queue');

const { generateCoverLetter } = require('../../../../services/cover-letter-generator/src/generateCoverLetter');
/**
 * Handle a `generate_docs` run.
 *
 * Expected `run.metadata`:
 *   {
 *     job_id: string|number,
 *     master_resume: object   // full master resume JSON
 *   }
 *
 * @param {object} run - automation_runs row
 * @returns {Promise<{ resumeVersionId: string|number, coverLetterId: string|number, texPath: string }>}
 */
async function processRun(run) {
  const metadata = run.metadata || {};
  const jobId = metadata.job_id;
  const masterResume = metadata.master_resume;

  if (!jobId) {
    throw new Error('generateDocsProcessor: run.metadata.job_id is required');
  }
  if (!masterResume || typeof masterResume !== 'object') {
    throw new Error('generateDocsProcessor: run.metadata.master_resume must be a non-null object');
  }

  const pool = getPool();

  // Fetch job description from DB.
  const jobResult = await pool.query(
    'SELECT id, description, title, company FROM jobs WHERE id = $1',
    [jobId]
  );

  if (jobResult.rows.length === 0) {
    throw new Error(`generateDocsProcessor: job not found with id=${jobId}`);
  }

  const job = jobResult.rows[0];

  if (!job.description) {
    throw new Error(`generateDocsProcessor: job id=${jobId} has no description`);
  }

  // --- Generate tailored resume content via AI ---
  const tailoredContent = await generateTailoredResume(masterResume, job.description);

  // --- Render LaTeX .tex file ---
  const texOutputPath = path.resolve(
    process.cwd(),
    'artifacts',
    'resumes',
    String(jobId),
    'resume_v1.tex'
  );

  const { texPath } = renderLatex(masterResume, tailoredContent, texOutputPath);

  // --- Generate cover letter ---

  const coverLetterResult = await generateCoverLetter(job.description, masterResume, { company: job.company, role: job.title });
  const coverLetterText = coverLetterResult.fullText;

  // --- Persist resume_version record ---
  const rvResult = await pool.query(
    `INSERT INTO resume_versions
       (job_id, tex_path, content, version, compile_status, created_at)
     VALUES ($1, $2, $3, 1, 'pending', NOW())
     RETURNING id`,
    [
      jobId,
      texPath,
      JSON.stringify(tailoredContent)
    ]
  );
  const resumeVersionId = rvResult.rows[0].id;

  // --- Persist cover_letter record ---
  const clResult = await pool.query(
    `INSERT INTO cover_letters
       (job_id, resume_version_id, content, created_at)
     VALUES ($1, $2, $3, NOW())
     RETURNING id`,
    [jobId, resumeVersionId, coverLetterText]
  );
  const coverLetterId = clResult.rows[0].id;

  return { resumeVersionId, coverLetterId, texPath };
}

module.exports = { process: processRun };
