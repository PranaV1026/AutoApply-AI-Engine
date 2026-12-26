'use strict';

const { query } = require('./db');

/**
 * Map a resume_versions DB row to a JS object.
 * @param {object} row
 * @returns {object}
 */
function rowToResumeVersion(row) {
  if (!row) return null;
  return {
    id: row.id,
    jobId: row.job_id,
    applicationId: row.application_id,
    tailoredContent: row.content,
    latexSource: row.latex_source,
    pdfPath: row.pdf_path,
    compileStatus: row.compile_status,
    compileLog: row.compile_log,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Map a cover_letters DB row to a JS object.
 * @param {object} row
 * @returns {object}
 */
function rowToCoverLetter(row) {
  if (!row) return null;
  return {
    id: row.id,
    jobId: row.job_id,
    applicationId: row.application_id,
    content: row.content,
    fullText: row.full_text,
    applicantName: row.applicant_name,
    company: row.company,
    role: row.role,
    tone: row.tone,
    createdAt: row.created_at
  };
}

/**
 * Insert a new resume version record.
 * @param {{
 *   jobId: number,
 *   applicationId?: number | null,
 *   tailoredContent?: object | null,
 *   latexSource?: string | null,
 *   pdfPath?: string | null,
 *   compileStatus?: string
 * }} data
 * @returns {Promise<object>}
 */
async function insertResumeVersion(data) {
  const sql = `
    INSERT INTO resume_versions (
      job_id, application_id, content,
      latex_source, pdf_path, compile_status
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING *
  `;

  const params = [
    data.jobId,
    data.applicationId || null,
    JSON.stringify(data.tailoredContent || {}),
    data.latexSource || null,
    data.pdfPath || null,
    data.compileStatus || 'pending'
  ];

  const result = await query(sql, params);
  return rowToResumeVersion(result.rows[0]);
}

/**
 * Update the compile status, PDF path, and compile log of a resume version.
 * @param {number|string} id
 * @param {string} status - 'success' | 'failed' | 'pending'
 * @param {string|null} pdfPath
 * @param {string|null} compileLog
 * @returns {Promise<object|null>}
 */
async function updateResumeVersionCompileStatus(id, status, pdfPath, compileLog) {
  const sql = `
    UPDATE resume_versions
    SET compile_status = $2,
        pdf_path       = $3,
        compile_log    = $4,
        updated_at     = NOW()
    WHERE id = $1
    RETURNING *
  `;

  const result = await query(sql, [id, status, pdfPath || null, compileLog || null]);
  return result.rows[0] ? rowToResumeVersion(result.rows[0]) : null;
}

/**
 * Fetch a resume version by primary key.
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
async function getResumeVersionById(id) {
  const result = await query('SELECT * FROM resume_versions WHERE id = $1', [id]);
  return result.rows[0] ? rowToResumeVersion(result.rows[0]) : null;
}

/**
 * Insert a new cover letter record.
 * @param {{
 *   jobId: number,
 *   applicationId?: number | null,
 *   content?: object | null,
 *   fullText?: string | null,
 *   applicantName?: string | null,
 *   company?: string | null,
 *   role?: string | null,
 *   tone?: string | null
 * }} data
 * @returns {Promise<object>}
 */
async function insertCoverLetter(data) {
  const sql = `
    INSERT INTO cover_letters (
      job_id, application_id, content, full_text,
      applicant_name, company, role, tone
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
  `;

  const params = [
    data.jobId,
    data.applicationId || null,
    data.content ? JSON.stringify(data.content) : data.fullText || '',
    data.fullText || null,
    data.applicantName || null,
    data.company || null,
    data.role || null,
    data.tone || null
  ];

  const result = await query(sql, params);
  return rowToCoverLetter(result.rows[0]);
}

/**
 * Fetch a cover letter by primary key.
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
async function getCoverLetterById(id) {
  const result = await query('SELECT * FROM cover_letters WHERE id = $1', [id]);
  return result.rows[0] ? rowToCoverLetter(result.rows[0]) : null;
}

/**
 * Return all resume versions and cover letters associated with a given job.
 * @param {number|string} jobId
 * @returns {Promise<{ resumeVersions: object[], coverLetters: object[] }>}
 */
async function getDocumentsByJobId(jobId) {
  const [rvResult, clResult] = await Promise.all([
    query('SELECT * FROM resume_versions WHERE job_id = $1 ORDER BY created_at DESC', [jobId]),
    query('SELECT * FROM cover_letters WHERE job_id = $1 ORDER BY created_at DESC', [jobId])
  ]);

  return {
    resumeVersions: rvResult.rows.map(rowToResumeVersion),
    coverLetters: clResult.rows.map(rowToCoverLetter)
  };
}

module.exports = {
  insertResumeVersion,
  updateResumeVersionCompileStatus,
  getResumeVersionById,
  insertCoverLetter,
  getCoverLetterById,
  getDocumentsByJobId
};
