'use strict';

const { Pool } = require('pg');

let pool = null;

// ---------------------------------------------------------------------------
// Pool management
// ---------------------------------------------------------------------------

/**
 * Return the singleton pg.Pool, creating it on first call.
 * Requires DATABASE_URL environment variable.
 *
 * @returns {import('pg').Pool}
 */
function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Missing DATABASE_URL environment variable');
  }

  pool = new Pool({ connectionString });

  pool.on('error', (err) => {
    console.error(
      JSON.stringify({ level: 'error', source: 'pg-pool', message: err.message })
    );
  });

  return pool;
}

/**
 * Gracefully close the pool and reset the singleton.
 *
 * @returns {Promise<void>}
 */
async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

// ---------------------------------------------------------------------------
// Job queue operations
// ---------------------------------------------------------------------------

/**
 * Claim the next pending job using SELECT ... FOR UPDATE SKIP LOCKED.
 * Returns the claimed row or null when the queue is empty.
 *
 * @returns {Promise<object|null>}
 */
async function claimNextJob() {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(`
      UPDATE automation_runs
         SET status     = 'running',
             started_at = NOW()
       WHERE id = (
         SELECT id
           FROM automation_runs
          WHERE status = 'pending'
          ORDER BY created_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED
       )
      RETURNING *
    `);

    await client.query('COMMIT');
    return result.rows[0] || null;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Mark a run as completed and attach optional result metadata.
 *
 * @param {string|number} id
 * @param {object} [metadata={}]
 * @returns {Promise<void>}
 */
async function markCompleted(id, metadata = {}) {
  await getPool().query(
    `UPDATE automation_runs
        SET status       = 'completed',
            completed_at = NOW(),
            metadata     = $2
      WHERE id = $1`,
    [id, JSON.stringify(metadata)]
  );
}

/**
 * Mark a run as failed and record the error message.
 *
 * @param {string|number} id
 * @param {string} errorMessage
 * @returns {Promise<void>}
 */
async function markFailed(id, errorMessage) {
  await getPool().query(
    `UPDATE automation_runs
        SET status        = 'failed',
            completed_at  = NOW(),
            error_message = $2
      WHERE id = $1`,
    [id, String(errorMessage)]
  );
}

/**
 * Insert a new pending automation run.
 *
 * @param {string} runType
 * @param {string|number|null} jobId
 * @param {string|number|null} applicationId
 * @param {object} [metadata={}]
 * @returns {Promise<object>} - the newly created row
 */
async function enqueueJob(runType, jobId, applicationId, metadata = {}) {
  const result = await getPool().query(
    `INSERT INTO automation_runs
       (run_type, job_id, application_id, metadata, status, created_at)
     VALUES ($1, $2, $3, $4, 'pending', NOW())
     RETURNING *`,
    [runType, jobId || null, applicationId || null, JSON.stringify(metadata)]
  );
  return result.rows[0];
}

module.exports = {
  getPool,
  closePool,
  claimNextJob,
  markCompleted,
  markFailed,
  enqueueJob
};
