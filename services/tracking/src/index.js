const { closePool } = require('./db');
const {
  insertApplication,
  updateApplicationStatus,
  fetchApplications,
  ALLOWED_STATUSES
} = require('./jobApplicationRepository');
const jobRepo = require('./jobRepository');
const analysisRepo = require('./analysisRepository');
const documentRepo = require('./documentRepository');
const lifecycleRepo = require('./applicationLifecycleRepository');
const runRepo = require('./automationRunRepository');

module.exports = {
  // Legacy job_applications table
  insertApplication,
  updateApplicationStatus,
  fetchApplications,
  ALLOWED_STATUSES,
  closePool,
  // jobs table
  ...jobRepo,
  // job_analysis table
  ...analysisRepo,
  // resume_versions and cover_letters tables
  ...documentRepo,
  // applications and application_events tables
  ...lifecycleRepo,
  // automation_runs table
  ...runRepo
};
