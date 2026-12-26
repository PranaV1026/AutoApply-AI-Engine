'use strict';

/**
 * Naukri scraper configuration.
 * All values can be overridden via environment variables.
 */
const config = {
  searchUrl: process.env.NAUKRI_SEARCH_URL || 'https://www.naukri.com/jobs',
  headless: process.env.HEADLESS !== 'false',
  maxJobs: parseInt(process.env.MAX_JOBS || '50', 10),
  timeoutMs: parseInt(process.env.TIMEOUT_MS || '30000', 10),
  maxRetries: parseInt(process.env.MAX_RETRIES || '3', 10),
  retryDelayMs: parseInt(process.env.RETRY_DELAY_MS || '2000', 10),
  outputPath: process.env.OUTPUT_PATH || './output/naukri_jobs.json'
};

module.exports = config;
