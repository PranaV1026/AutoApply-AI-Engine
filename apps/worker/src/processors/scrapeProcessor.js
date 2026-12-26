'use strict';

const crypto = require('crypto');
const { LinkedInScraper } = require('../../../../services/scraper/linkedin/src/scraper');
const { NaukriScraper } = require('../../../../services/scraper/naukri/src/scraper');
const { getPool } = require('../queue');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a deterministic dedup key for a raw scraped job.
 * Uses source + sourceJobId when available, otherwise a hash of source + url.
 *
 * @param {object} rawJob
 * @returns {string}
 */
function buildDedupKey(rawJob) {
  if (rawJob.sourceJobId) {
    return `${rawJob.source}:${rawJob.sourceJobId}`;
  }
  const content = `${rawJob.source}:${rawJob.url || rawJob.applyLink || ''}`;
  return crypto.createHash('sha256').update(content).digest('hex').slice(0, 40);
}

/**
 * Normalize a raw job object into the canonical `jobs` table shape.
 *
 * @param {object} rawJob
 * @returns {object}
 */
function normalizeJob(rawJob) {
  return {
    source: rawJob.source || 'unknown',
    source_job_id: rawJob.sourceJobId || null,
    title: (rawJob.title || '').trim() || null,
    company: (rawJob.company || '').trim() || null,
    location: (rawJob.location || '').trim() || null,
    description: rawJob.description || null,
    url: rawJob.applyLink || rawJob.url || null,
    posted_at: rawJob.postedAt || rawJob.scrapedAt || null,
    raw_data: rawJob.rawData || null,
    dedup_key: buildDedupKey(rawJob)
  };
}

/**
 * Bulk-insert normalized jobs with dedup.
 * Returns the number of rows actually inserted.
 *
 * @param {object[]} normalized
 * @returns {Promise<number>}
 */
async function insertJobs(normalized) {
  if (normalized.length === 0) return 0;

  const pool = getPool();
  let saved = 0;

  for (const job of normalized) {
    const result = await pool.query(
      `INSERT INTO jobs
         (source, source_job_id, title, company, location, description,
          url, posted_at, raw_data, dedup_key, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
       ON CONFLICT (dedup_key) DO NOTHING`,
      [
        job.source,
        job.source_job_id,
        job.title,
        job.company,
        job.location,
        job.description,
        job.url,
        job.posted_at,
        job.raw_data ? JSON.stringify(job.raw_data) : null,
        job.dedup_key
      ]
    );
    saved += result.rowCount;
  }

  return saved;
}

// ---------------------------------------------------------------------------
// LinkedIn scrape handler
// ---------------------------------------------------------------------------

/**
 * @param {object} run - automation_runs row
 * @returns {Promise<{jobsScraped:number, jobsSaved:number, duplicatesSkipped:number}>}
 */
async function handleLinkedIn(run) {
  const searchUrl = process.env.LINKEDIN_SEARCH_URL;
  if (!searchUrl) {
    throw new Error('LINKEDIN_SEARCH_URL environment variable is required');
  }

  const config = {
    searchUrl,
    headless: process.env.HEADLESS !== 'false',
    maxJobs: parseInt(process.env.LINKEDIN_MAX_JOBS || '25', 10),
    timeoutMs: parseInt(process.env.SCRAPER_TIMEOUT_MS || '45000', 10),
    maxRetries: parseInt(process.env.SCRAPER_MAX_RETRIES || '2', 10),
    retryDelayMs: parseInt(process.env.SCRAPER_RETRY_DELAY_MS || '2000', 10)
  };

  const scraper = new LinkedInScraper(config);
  await scraper.init();

  let rawJobs;
  try {
    rawJobs = await scraper.scrapeJobs();
  } finally {
    await scraper.close();
  }

  const normalized = rawJobs.map((j) => normalizeJob({ ...j, source: 'linkedin' }));
  const saved = await insertJobs(normalized);

  return {
    jobsScraped: rawJobs.length,
    jobsSaved: saved,
    duplicatesSkipped: rawJobs.length - saved
  };
}

// ---------------------------------------------------------------------------
// Naukri scrape handler
// ---------------------------------------------------------------------------

/**
 * @param {object} run - automation_runs row
 * @returns {Promise<{jobsScraped:number, jobsSaved:number, duplicatesSkipped:number}>}
 */
async function handleNaukri(run) {
  const searchUrl = process.env.NAUKRI_SEARCH_URL;
  if (!searchUrl) {
    throw new Error('NAUKRI_SEARCH_URL environment variable is required');
  }

  const config = {
    searchUrl,
    headless: process.env.HEADLESS !== 'false',
    maxJobs: parseInt(process.env.NAUKRI_MAX_JOBS || '25', 10),
    timeoutMs: parseInt(process.env.SCRAPER_TIMEOUT_MS || '45000', 10),
    maxRetries: parseInt(process.env.SCRAPER_MAX_RETRIES || '2', 10),
    retryDelayMs: parseInt(process.env.SCRAPER_RETRY_DELAY_MS || '2000', 10)
  };

  const scraper = new NaukriScraper(config);
  await scraper.init();

  let rawJobs;
  try {
    rawJobs = await scraper.scrapeJobs();
  } finally {
    await scraper.close();
  }

  const normalized = rawJobs
    .filter(Boolean)
    .map((j) => normalizeJob({ ...j, source: 'naukri' }));
  const saved = await insertJobs(normalized);

  return {
    jobsScraped: rawJobs.length,
    jobsSaved: saved,
    duplicatesSkipped: rawJobs.length - saved
  };
}

// ---------------------------------------------------------------------------
// Public interface
// ---------------------------------------------------------------------------

/**
 * Process a scrape run (scrape_linkedin or scrape_naukri).
 *
 * @param {object} run - automation_runs row
 * @returns {Promise<{jobsScraped:number, jobsSaved:number, duplicatesSkipped:number}>}
 */
async function processRun(run) {
  if (run.run_type === 'scrape_linkedin') {
    return handleLinkedIn(run);
  }
  if (run.run_type === 'scrape_naukri') {
    return handleNaukri(run);
  }
  throw new Error(`scrapeProcessor: unsupported run_type "${run.run_type}"`);
}

module.exports = { process: processRun };
