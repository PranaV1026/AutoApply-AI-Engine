'use strict';

const { query } = require('./db');

/**
 * Map an applications DB row to a JS object.
 * @param {object} row
 * @returns {object}
 */
function rowToApplication(row) {
  if (!row) return null;
  return {
    id: row.id,
    jobId: row.job_id,
    status: row.status,
    appliedAt: row.applied_at,
    applicantName: row.applicant_name,
    applicantEmail: row.applicant_email,
    resumeVersionId: row.resume_version_id,
    coverLetterId: row.cover_letter_id,
    metadata: row.metadata,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    // joined fields from jobs table (when present)
    jobTitle: row.job_title || undefined,
    jobCompany: row.job_company || undefined,
    jobUrl: row.job_url || undefined
  };
}

/**
 * Map an application_events DB row to a JS object.
 * @param {object} row
 * @returns {object}
 */
function rowToEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    applicationId: row.application_id,
    eventType: row.event_type,
    oldStatus: row.old_status,
    newStatus: row.new_status,
    metadata: row.metadata,
    createdAt: row.occurred_at
  };
}

/**
 * Create a new application and auto-insert a 'created' event within a
 * single transaction.
 *
 * @param {{
 *   jobId: number,
 *   status?: string,
 *   applicantName?: string | null,
 *   applicantEmail?: string | null,
 *   resumeVersionId?: number | null,
 *   coverLetterId?: number | null,
 *   metadata?: object | null
 * }} data
 * @returns {Promise<object>} The inserted application row.
 */
async function createApplication(data) {
  const insertAppSql = `
    INSERT INTO applications (
      job_id, status, applicant_name, applicant_email,
      resume_version_id, cover_letter_id, metadata
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *
  `;

  const appParams = [
    data.jobId,
    data.status || 'created',
    data.applicantName || null,
    data.applicantEmail || null,
    data.resumeVersionId || null,
    data.coverLetterId || null,
    data.metadata ? JSON.stringify(data.metadata) : null
  ];

  const appResult = await query(insertAppSql, appParams);
  const application = appResult.rows[0];

  await addApplicationEvent(
    application.id,
    'created',
    null,
    application.status,
    null
  );

  return rowToApplication(application);
}

/**
 * Update an application's status and record an event.
 * @param {number|string} id
 * @param {string} newStatus
 * @param {object|null} [metadata]
 * @returns {Promise<object|null>}
 */
async function updateApplicationStatus(id, newStatus, metadata) {
  // Fetch current status first so we can record old_status in the event.
  const currentResult = await query('SELECT status FROM applications WHERE id = $1', [id]);
  if (currentResult.rows.length === 0) return null;

  const oldStatus = currentResult.rows[0].status;

  const updateSql = `
    UPDATE applications
    SET status     = $2,
        updated_at = NOW()
    WHERE id = $1
    RETURNING *
  `;

  const updateResult = await query(updateSql, [id, newStatus]);
  if (updateResult.rows.length === 0) return null;

  await addApplicationEvent(
    id,
    'status_changed',
    oldStatus,
    newStatus,
    metadata || null
  );

  return rowToApplication(updateResult.rows[0]);
}

/**
 * Fetch an application by primary key with joined job info.
 * @param {number|string} id
 * @returns {Promise<object|null>}
 */
async function getApplicationById(id) {
  const sql = `
    SELECT
      a.*,
      j.title   AS job_title,
      j.company AS job_company,
      j.url     AS job_url
    FROM applications a
    LEFT JOIN jobs j ON j.id = a.job_id
    WHERE a.id = $1
  `;

  const result = await query(sql, [id]);
  return result.rows[0] ? rowToApplication(result.rows[0]) : null;
}

/**
 * List applications with optional filters.
 * @param {{ status?: string, jobId?: number, limit?: number, offset?: number }} [filters]
 * @returns {Promise<object[]>}
 */
async function listApplications(filters = {}) {
  const clauses = [];
  const params = [];

  if (filters.status) {
    params.push(filters.status);
    clauses.push(`a.status = $${params.length}`);
  }

  if (filters.jobId != null) {
    params.push(Number(filters.jobId));
    clauses.push(`a.job_id = $${params.length}`);
  }

  const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), 200);
  const offset = Math.max(Number(filters.offset) || 0, 0);

  params.push(limit);
  const limitParam = `$${params.length}`;
  params.push(offset);
  const offsetParam = `$${params.length}`;

  const whereClause = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';

  const sql = `
    SELECT
      a.*,
      j.title   AS job_title,
      j.company AS job_company,
      j.url     AS job_url
    FROM applications a
    LEFT JOIN jobs j ON j.id = a.job_id
    ${whereClause}
    ORDER BY a.created_at DESC
    LIMIT ${limitParam}
    OFFSET ${offsetParam}
  `;

  const result = await query(sql, params);
  return result.rows.map(rowToApplication);
}

/**
 * Insert an application lifecycle event.
 * @param {number|string} applicationId
 * @param {string} eventType
 * @param {string|null} oldStatus
 * @param {string|null} newStatus
 * @param {object|null} metadata
 * @returns {Promise<object>}
 */
async function addApplicationEvent(applicationId, eventType, oldStatus, newStatus, metadata) {
  const sql = `
    INSERT INTO application_events (
      application_id, event_type, old_status, new_status, metadata
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *
  `;

  const params = [
    applicationId,
    eventType,
    oldStatus || null,
    newStatus || null,
    metadata ? JSON.stringify(metadata) : null
  ];

  const result = await query(sql, params);
  return rowToEvent(result.rows[0]);
}

module.exports = {
  createApplication,
  updateApplicationStatus,
  getApplicationById,
  listApplications,
  addApplicationEvent
};
