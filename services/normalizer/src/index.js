'use strict';

const { normalizeJob } = require('./normalizeJob');
const { generateDedupKey, isDuplicate, deduplicateJobs } = require('./dedup');
const { enrichJob } = require('./enrichJob');

/**
 * Process an array of raw job objects returned by any scraper.
 *
 * Steps:
 *  1. Normalize each raw job into the canonical JobPosting schema.
 *  2. Attach a deterministic `dedupKey` to each job.
 *  3. Enrich each job with derived metadata (remoteType, seniorityLevel, salarySignals).
 *  4. Deduplicate the resulting array (keep first occurrence).
 *
 * @param {object[]} rawJobs
 * @returns {Promise<{ jobs: object[], duplicatesRemoved: number, errors: string[] }>}
 */
async function processRawJobs(rawJobs) {
  if (!Array.isArray(rawJobs)) {
    throw new Error('processRawJobs: rawJobs must be an array');
  }

  const errors = [];
  const normalized = [];

  // Step 1 + 2: Normalize and key each job.
  for (let i = 0; i < rawJobs.length; i += 1) {
    try {
      const job = normalizeJob(rawJobs[i]);
      job.dedupKey = generateDedupKey(job);
      normalized.push(job);
    } catch (err) {
      const label = rawJobs[i]
        ? `[${rawJobs[i].source || 'unknown'}] "${rawJobs[i].title || 'untitled'}" (index ${i})`
        : `index ${i}`;
      errors.push(`Normalize error at ${label}: ${err.message}`);
    }
  }

  // Step 3: Enrich.
  const enriched = normalized.map((job) => {
    try {
      return enrichJob(job);
    } catch (err) {
      errors.push(`Enrich error for "${job.title}": ${err.message}`);
      return job;
    }
  });

  // Step 4: Deduplicate.
  const deduped = deduplicateJobs(enriched);
  const duplicatesRemoved = enriched.length - deduped.length;

  return {
    jobs: deduped,
    duplicatesRemoved,
    errors
  };
}

module.exports = {
  normalizeJob,
  generateDedupKey,
  isDuplicate,
  deduplicateJobs,
  enrichJob,
  processRawJobs
};
