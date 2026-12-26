'use strict';

const { query } = require('./db');

/**
 * Map an automation_runs DB row to a JS object.
 * @param {object} row
 * @returns {object}
 */
function rowToRun(row) {
  if (!row) return null;
  return {
    id: row.id,
    runType: row.run_type,
    status: row.status,
    jobId: row.job_id,
    applicationId: row.application_id,
    metadata: row.metadata,
    errorMessage: row.error_message,
    claimedAt: row.claimed_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

/**
 * Insert a new automation run in 'pending' state.
 * @param {string} runType
 * @param {number|null} [jobId]
 * @param {number|null} [applicationId]
 * @param {object|null} [metadata]
 * @returns {Promise<object>}
 */
async function createRun(runType, jobId, applicationId, metadata) {
  const sql = `
    INSERT INTO automation_runs (run_type, status, job_id, application_id, metadata)
    VALUES ($1, 'pending', $2, $3, $4)
    RETURNING *
  `;

  const params = [
    runType,
    jobId || null,
    applicationId || null,
    metadata ? JSON.stringify(metadata) : null
  ];

  const result = await query(sql, params);
  return rowToRun(result.rows[0]);
}

/**
 * Atomically claim one pending run using SELECT ... FOR UPDATE SKIP LOCKED.
 * Returns the claimed run or null if no pending runs exist.
 * @returns {Promise<object|null>}
 */
async function claimPendingRun() {
  const sql = `
    UPDATE automation_runs
    SET status     = 'running',
        claimed_at = NOW(),
        updated_at = NOW()
    WHERE id = (
      SELECT id
      FROM automation_runs
      WHERE status = 'pending'
      ORDER BY created_at ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  `;

  const result = await query(sql, []);
  return result.rows[0] ? rowToRun(result.rows[0]) : null;
}

/**
 * Mark a run as completed and store result metadata.
 * @param {number|string} id
 * @param {object|null} [metadata]
 * @returns {Promise<object|null>}
 */
async function completeRun(id, metadata) {
  const sql = `
    UPDATE automation_runs
    SET status       = 'completed',
        completed_at = NOW(),
        updated_at   = NOW(),
        metadata     = COALESCE($2::jsonb, metadata)
    WHERE id = $1
    RETURNING *
  `;

  const result = await query(sql, [id, metadata ? JSON.stringify(metadata) : null]);
  return result.rows[0] ? rowToRun(result.rows[0]) : null;
}

/**
 * Mark a run as failed and record the error message.
 * @param {number|string} id
 * @param {string} errorMessage
 * @returns {Promise<object|null>}
 */
async function failRun(id, errorMessage) {
  const sql = `
    UPDATE automation_runs
    SET status        = 'failed',
        error_message = $2,
        completed_at  = NOW(),
        updated_at    = NOW()
    WHERE id = $1
    RETURNING *
  `;

  const result = await query(sql, [id, errorMessage || 'Unknown error']);
  return result.rows[0] ? rowToRun(result.rows[0]) : null;
}

/**
 * Fetch a single run by primary key.
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
async function getRunById(id) {
  const result = await query('SELECT * FROM automation_runs WHERE id = $1', [id]);
  return result.rows[0] ? rowToRun(result.rows[0]) : null;
}

/**
 * List runs with optional filters.
 * @param {{ runType?: string, status?: string, limit?: number }} [filters]
 * @returns {Promise<object[]>}
 */
async function listRuns(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.runType) {
    params.push(filters.runType);
    clauses.push(`run_type = $${params.length}`);
  }

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`status = $${params.length}`);
  }

  const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), 200);
  params.push(limit);

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const sql = `
    SELECT * FROM automation_runs
    ${whereClause}
    ORDER BY created_at DESC
    LIMIT $${params.length}
  `;

  const result = await query(sql, params);
  return result.rows.map(rowToRun);
}

module.exports = {
  createRun,
  claimPendingRun,
  completeRun,
  failRun,
  getRunById,
  listRuns
};
