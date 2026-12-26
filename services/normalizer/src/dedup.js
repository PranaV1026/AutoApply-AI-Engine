'use strict';

const crypto = require('crypto');

/**
 * Generate a deterministic SHA-256 deduplication key for a normalised job.
 *
 * The key is derived from the combination of:
 *   source :: company (lowercase) :: title (lowercase) :: location :: postedAt
 *
 * @param {{ source: string, company: string, title: string, location?: string | null, postedAt?: string | null }} job
 * @returns {string} Hex-encoded SHA-256 hash
 */
function generateDedupKey(job) {
  if (!job || typeof job !== 'object') {
    throw new Error('generateDedupKey: job must be a non-null object');
  }

  const source = (job.source || '').toLowerCase();
  const company = (job.company || '').toLowerCase();
  const title = (job.title || '').toLowerCase();
  const location = (job.location || '').toLowerCase();
  const postedAt = job.postedAt || '';

  const raw = `${source}::${company}::${title}::${location}::${postedAt}`;
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

/**
 * Check whether an equivalent job already exists in the given array.
 * Equality is determined by comparing dedup keys.
 *
 * @param {object[]} jobs - Array of jobs that already have a `dedupKey` field.
 * @param {object} newJob - The candidate job (must have a `dedupKey` field).
 * @returns {boolean}
 */
function isDuplicate(jobs, newJob) {
  if (!Array.isArray(jobs)) {
    throw new Error('isDuplicate: jobs must be an array');
  }
  if (!newJob || typeof newJob !== 'object') {
    throw new Error('isDuplicate: newJob must be a non-null object');
  }

  const key = newJob.dedupKey || generateDedupKey(newJob);
  return jobs.some((j) => (j.dedupKey || generateDedupKey(j)) === key);
}

/**
 * Remove duplicate jobs from an array.
 * The first occurrence of each unique dedup key is kept; subsequent
 * occurrences are discarded.
 *
 * @param {object[]} jobs
 * @returns {object[]} Array with duplicates removed
 */
function deduplicateJobs(jobs) {
  if (!Array.isArray(jobs)) {
    throw new Error('deduplicateJobs: jobs must be an array');
  }

  const seen = new Set();
  const result = [];

  for (const job of jobs) {
    const key = job.dedupKey || generateDedupKey(job);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(job);
    }
  }

  return result;
}

module.exports = {
  generateDedupKey,
  isDuplicate,
  deduplicateJobs
};
