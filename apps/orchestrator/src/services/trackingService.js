'use strict';

const tracking = require('../../../../services/tracking/src/index');

/**
 * List jobs with optional source/limit/offset filters.
 * @param {{ source?: string, limit?: number, offset?: number }} filters
 */
async function listJobs(filters = {}) {
  const { source, limit = 50, offset = 0 } = filters;
  return tracking.getJobsBySource(source, limit, offset);
}

/**
 * Get job details (with latest analysis) by ID.
 * @param {number|string} id
 */
async function getJobDetails(id) {
  const [job, analysis] = await Promise.all([
    tracking.getJobById(id),
    tracking.getAnalysisByJobId(id)
  ]);
  return { job, analysis };
}

/**
 * List applications with optional status/limit filters.
 * @param {{ status?: string, limit?: number, offset?: number }} filters
 */
async function listApplications(filters = {}) {
  return tracking.listApplications(filters);
}

/**
 * Update an application's status.
 * @param {number|string} id
 * @param {string} newStatus
 * @param {object|null} metadata
 */
async function updateApplicationStatus(id, newStatus, metadata) {
  if (!newStatus || typeof newStatus !== 'string') {
    const error = new Error('newStatus is required');
    error.statusCode = 400;
    throw error;
  }
  return tracking.updateApplicationStatus(id, newStatus, metadata);
}

/**
 * List analyses above a given fit score threshold.
 * @param {{ threshold?: number, limit?: number }} filters
 */
async function listAnalysesAboveThreshold(filters = {}) {
  const threshold = Number(filters.threshold) || 60;
  const limit = Number(filters.limit) || 50;
  return tracking.getJobsAboveThreshold(threshold, limit);
}

/**
 * Create a new automation run (enqueue a job).
 * @param {{ runType: string, jobId?: number, applicationId?: number, metadata?: object }} data
 */
async function createAutomationRun(data) {
  if (!data || !data.runType) {
    const error = new Error('runType is required');
    error.statusCode = 400;
    throw error;
  }
  return tracking.createRun(data.runType, data.jobId, data.applicationId, data.metadata);
}

/**
 * Get the status of a single automation run.
 * @param {number|string} id
 */
async function getRunStatus(id) {
  const run = await tracking.getRunById(id);
  if (!run) {
    const error = new Error(`Run ${id} not found`);
    error.statusCode = 404;
    throw error;
  }
  return run;
}

module.exports = {
  listJobs,
  getJobDetails,
  listApplications,
  updateApplicationStatus,
  listAnalysesAboveThreshold,
  createAutomationRun,
  getRunStatus
};
