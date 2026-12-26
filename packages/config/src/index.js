'use strict';

const path = require('path');

// Load .env from the repository root (two levels above packages/config/src/).
// dotenv.config() is a no-op when the variable is already set, so it is safe
// to call multiple times.
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

/**
 * Safely parses an integer from an environment variable.
 *
 * @param {string|undefined} value
 * @param {number} fallback
 * @returns {number}
 */
function parseEnvInt(value, fallback) {
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Safely parses a boolean from an environment variable.
 * Treats 'false', '0', and '' as false; everything else as true.
 *
 * @param {string|undefined} value
 * @param {boolean} fallback
 * @returns {boolean}
 */
function parseEnvBool(value, fallback) {
  if (value === undefined || value === null) return fallback;
  return value.toLowerCase() !== 'false' && value !== '0' && value !== '';
}

/**
 * Reads all environment variables, validates required fields, and returns a
 * typed configuration object.
 *
 * Throws an error if `OPENAI_API_KEY` is absent in a production environment.
 *
 * @returns {{
 *   port: number,
 *   nodeEnv: string,
 *   openaiApiKey: string,
 *   openaiModel: string,
 *   databaseUrl: string|undefined,
 *   postgresHost: string,
 *   postgresPort: number,
 *   postgresDb: string,
 *   postgresUser: string,
 *   postgresPassword: string,
 *   linkedinSearchUrl: string|undefined,
 *   naukriSearchUrl: string|undefined,
 *   applicantName: string|undefined,
 *   applicantEmail: string|undefined,
 *   headless: boolean,
 *   delayMinMs: number,
 *   delayMaxMs: number,
 *   maxJobsPerRun: number,
 *   fitScoreThreshold: number,
 *   maxApplicationsPerDay: number,
 *   artifactsPath: string
 * }}
 */
function loadConfig() {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const openaiApiKey = process.env.OPENAI_API_KEY || '';

  if (!openaiApiKey && nodeEnv === 'production') {
    throw new Error(
      'OPENAI_API_KEY is required in production but was not set. ' +
      'Set the environment variable before starting the service.'
    );
  }

  return {
    port:                 parseEnvInt(process.env.PORT, 3000),
    nodeEnv,

    // OpenAI
    openaiApiKey,
    openaiModel:          process.env.OPENAI_MODEL || 'gpt-4.1-mini',

    // Database — either a full connection string or individual parts
    databaseUrl:          process.env.DATABASE_URL || undefined,
    postgresHost:         process.env.POSTGRES_HOST || 'localhost',
    postgresPort:         parseEnvInt(process.env.POSTGRES_PORT, 5432),
    postgresDb:           process.env.POSTGRES_DB   || 'autoapply',
    postgresUser:         process.env.POSTGRES_USER || 'postgres',
    postgresPassword:     process.env.POSTGRES_PASSWORD || 'postgres',

    // Job sources
    linkedinSearchUrl:    process.env.LINKEDIN_SEARCH_URL || undefined,
    naukriSearchUrl:      process.env.NAUKRI_SEARCH_URL   || undefined,

    // Applicant identity
    applicantName:        process.env.APPLICANT_NAME  || undefined,
    applicantEmail:       process.env.APPLICANT_EMAIL || undefined,

    // Scraper behaviour
    headless:             parseEnvBool(process.env.HEADLESS, true),
    delayMinMs:           parseEnvInt(process.env.DELAY_MIN_MS, 500),
    delayMaxMs:           parseEnvInt(process.env.DELAY_MAX_MS, 2000),
    maxJobsPerRun:        parseEnvInt(process.env.MAX_JOBS_PER_RUN, 50),

    // Pipeline thresholds
    fitScoreThreshold:    parseEnvInt(process.env.FIT_SCORE_THRESHOLD, 60),
    maxApplicationsPerDay:parseEnvInt(process.env.MAX_APPLICATIONS_PER_DAY, 10),

    // File system
    artifactsPath:        process.env.ARTIFACTS_PATH || './artifacts',
  };
}

// Module-level singleton — loaded once, shared across all importers.
let _cachedConfig = null;

/**
 * Returns the cached config, building it on first call.
 *
 * @returns {ReturnType<loadConfig>}
 */
function getConfig() {
  if (!_cachedConfig) {
    _cachedConfig = loadConfig();
  }
  return _cachedConfig;
}

module.exports = { loadConfig, getConfig };
