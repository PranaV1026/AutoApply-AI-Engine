'use strict';

const { query } = require('./db');

/**
 * Map a DB row to a JS analysis object.
 * @param {object} row
 * @returns {object}
 */
function rowToAnalysis(row) {
  if (!row) return null;
  return {
    id: row.id,
    jobId: row.job_id,
    fitScore: row.fit_score,
    skills: row.skills,
    tools: row.tools,
    experienceLevel: row.experience_level,
    keywords: row.keywords,
    summary: row.summary,
    rawResponse: row.raw_response,
    createdAt: row.created_at
  };
}

/**
 * Insert a job analysis record.
 * @param {{
 *   jobId: number,
 *   fitScore: number,
 *   skills?: string[],
 *   tools?: string[],
 *   experienceLevel?: string,
 *   keywords?: string[],
 *   summary?: string,
 *   rawResponse?: object
 * }} analysis
 * @returns {Promise<object>}
 */
async function insertAnalysis(analysis) {
  const sql = `
    INSERT INTO job_analysis (
      job_id, fit_score, skills, tools,
      experience_level, keywords, summary, raw_response
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING *
  `;

  const params = [
    analysis.jobId,
    analysis.fitScore,
    JSON.stringify(analysis.skills || []),
    JSON.stringify(analysis.tools || []),
    analysis.experienceLevel || null,
    JSON.stringify(analysis.keywords || []),
    analysis.summary || null,
    analysis.rawResponse ? JSON.stringify(analysis.rawResponse) : null
  ];

  const result = await query(sql, params);
  return rowToAnalysis(result.rows[0]);
}

/**
 * Get the most recent analysis for a given job.
 * @param {number|string} jobId
 * @returns {Promise<object|null>}
 */
async function getAnalysisByJobId(jobId) {
  const sql = `
    SELECT * FROM job_analysis
    WHERE job_id = $1
    ORDER BY created_at DESC
    LIMIT 1
  `;

  const result = await query(sql, [jobId]);
  return result.rows[0] ? rowToAnalysis(result.rows[0]) : null;
}

/**
 * Return analyses (joined with jobs) where fit_score >= threshold.
 * @param {number} fitScoreThreshold
 * @param {number} [limit=50]
 * @returns {Promise<object[]>}
 */
async function getJobsAboveThreshold(fitScoreThreshold, limit = 50) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);

  const sql = `
    SELECT
      ja.*,
      j.title        AS job_title,
      j.company      AS job_company,
      j.location     AS job_location,
      j.url          AS job_url,
      j.source       AS job_source
    FROM job_analysis ja
    JOIN jobs j ON j.id = ja.job_id
    WHERE ja.fit_score >= $1
    ORDER BY ja.fit_score DESC, ja.created_at DESC
    LIMIT $2
  `;

  const result = await query(sql, [fitScoreThreshold, safeLimit]);
  return result.rows.map((row) => ({
    ...rowToAnalysis(row),
    job: {
      id: row.job_id,
      title: row.job_title,
      company: row.job_company,
      location: row.job_location,
      url: row.job_url,
      source: row.job_source
    }
  }));
}

/**
 * List analyses with optional score range and pagination filters.
 * @param {{ minScore?: number, maxScore?: number, limit?: number, offset?: number }} [filters]
 * @returns {Promise<object[]>}
 */
async function listAnalyses(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.minScore != null) {
    params.push(Number(filters.minScore));
    clauses.push(`fit_score >= $${params.length}`);
  }

  if (filters.maxScore != null) {
    params.push(Number(filters.maxScore));
    clauses.push(`fit_score <= $${params.length}`);
  }

  const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), 200);
  const offset = Math.max(Number(filters.offset) || 0, 0);

  params.push(limit);
  const limitParam = `$${params.length}`;
  params.push(offset);
  const offsetParam = `$${params.length}`;

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const sql = `
    SELECT * FROM job_analysis
    ${whereClause}
    ORDER BY fit_score DESC, created_at DESC
    LIMIT ${limitParam}
    OFFSET ${offsetParam}
  `;

  const result = await query(sql, params);
  return result.rows.map(rowToAnalysis);
}

module.exports = {
  insertAnalysis,
  getAnalysisByJobId,
  getJobsAboveThreshold,
  listAnalyses
};
