'use strict';

const { query } = require('./db');

/**
 * Map a DB row (snake_case) to a JS job object (camelCase).
 * @param {object} row
 * @returns {object}
 */
function rowToJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    sourceJobId: row.source_job_id,
    url: row.url,
    title: row.title,
    company: row.company,
    location: row.location,
    description: row.description,
    postedAt: row.posted_at,
    scrapedAt: row.scraped_at,
    dedupKey: row.dedup_key,
    rawData: row.raw_data,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Insert a normalized job into the `jobs` table.
 * Uses ON CONFLICT (dedup_key) DO NOTHING so duplicate scrapes are silently
 * ignored. Returns the inserted row or null when a duplicate was detected.
 *
 * @param {{
 *   source: string,
 *   sourceJobId?: string | null,
 *   url: string,
 *   title: string,
 *   company: string,
 *   location?: string | null,
 *   description?: string | null,
 *   postedAt?: string | null,
 *   scrapedAt?: string,
 *   dedupKey: string,
 *   rawData?: object
 * }} job
 * @returns {Promise<object|null>}
 */
async function insertJob(job) {
  const sql = `
    INSERT INTO jobs (
      source, source_job_id, url, title, company,
      location, description, posted_at, scraped_at,
      dedup_key, raw_data
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (dedup_key) DO NOTHING
    RETURNING *
  `;

  const params = [
    job.source,
    job.sourceJobId || null,
    job.url,
    job.title,
    job.company,
    job.location || null,
    job.description || null,
    job.postedAt || null,
    job.scrapedAt || new Date().toISOString(),
    job.dedupKey,
    job.rawData ? JSON.stringify(job.rawData) : '{}'
  ];

  const result = await query(sql, params);
  return result.rows[0] ? rowToJob(result.rows[0]) : null;
}

/**
 * Fetch a single job by primary key.
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
async function getJobById(id) {
  const sql = `SELECT * FROM jobs WHERE id = $1`;
  const result = await query(sql, [id]);
  return result.rows[0] ? rowToJob(result.rows[0]) : null;
}

/**
 * Fetch jobs filtered by source with pagination.
 * @param {string} source
 * @param {number} [limit=50]
 * @param {number} [offset=0]
 * @returns {Promise<object[]>}
 */
async function getJobsBySource(source, limit = 50, offset = 0) {
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  const sql = `
    SELECT * FROM jobs
    WHERE ($1::text IS NULL OR source = $1)
    ORDER BY scraped_at DESC
    LIMIT $2 OFFSET $3
  `;

  const result = await query(sql, [source || null, safeLimit, safeOffset]);
  return result.rows.map(rowToJob);
}

/**
 * Partially update a job row.
 * Only the keys present in `updates` are written.
 * Accepted keys: title, company, location, description, postedAt, rawData.
 *
 * @param {number|string} id
 * @param {object} updates
 * @returns {Promise<object|null>}
 */
async function updateJob(id, updates) {
  const allowedColumns = {
    title: 'title',
    company: 'company',
    location: 'location',
    description: 'description',
    postedAt: 'posted_at',
    rawData: 'raw_data'
  };

  const setClauses = [];
  const params = [id];

  for (const [jsKey, dbCol] of Object.entries(allowedColumns)) {
    if (Object.prototype.hasOwnProperty.call(updates, jsKey)) {
      let value = updates[jsKey];
      if (jsKey === 'rawData' && value && typeof value === 'object') {
        value = JSON.stringify(value);
      }
      params.push(value);
      setClauses.push(`${dbCol} = $${params.length}`);
    }
  }

  if (setClauses.length === 0) {
    return getJobById(id);
  }

  const sql = `
    UPDATE jobs
    SET ${setClauses.join(', ')}, updated_at = NOW()
    WHERE id = $1
    RETURNING *
  `;

  const result = await query(sql, params);
  return result.rows[0] ? rowToJob(result.rows[0]) : null;
}

/**
 * Count jobs with optional source and dateFrom filters.
 * @param {{ source?: string, dateFrom?: string }} [filters]
 * @returns {Promise<number>}
 */
async function countJobs(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.source) {
    params.push(filters.source);
    clauses.push(`source = $${params.length}`);
  }

  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    clauses.push(`scraped_at >= $${params.length}`);
  }

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `SELECT COUNT(*)::int AS count FROM jobs ${whereClause}`;

  const result = await query(sql, params);
  return result.rows[0].count;
}

module.exports = {
  insertJob,
  getJobById,
  getJobsBySource,
  updateJob,
  countJobs
};
