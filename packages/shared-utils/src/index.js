'use strict';

const crypto = require('crypto');

// ---------------------------------------------------------------------------
// Hashing
// ---------------------------------------------------------------------------

/**
 * Returns the SHA-256 hex digest of the given string.
 *
 * @param {string} str
 * @returns {string} 64-character hex string
 */
function hashString(str) {
  return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
}

/**
 * Produces a stable deduplication key for a job posting.
 * The key is a SHA-256 hash of the pipe-joined, normalised input fields so
 * that the same logical job always maps to the same key regardless of minor
 * whitespace or casing differences.
 *
 * @param {string} source     - 'linkedin' | 'naukri'
 * @param {string} company    - Company name
 * @param {string} title      - Job title
 * @param {string} [location] - Job location (optional)
 * @param {string|Date|null} [postedAt] - Posting date (optional)
 * @returns {string} 64-character hex dedup key
 */
function generateDedupKey(source, company, title, location = '', postedAt = '') {
  const parts = [
    normalizeString(source),
    normalizeString(company),
    normalizeString(title),
    normalizeString(location),
    postedAt ? formatDate(postedAt) : '',
  ];
  return hashString(parts.join('|'));
}

// ---------------------------------------------------------------------------
// Async helpers
// ---------------------------------------------------------------------------

/**
 * Returns a Promise that resolves after `ms` milliseconds.
 *
 * @param {number} ms
 * @returns {Promise<void>}
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries an async function up to `retries` times on failure.
 *
 * @param {() => Promise<*>} fn          - Async function to call.
 * @param {object}           [options]
 * @param {number}           [options.retries=3]   - Maximum number of additional attempts.
 * @param {number}           [options.delayMs=500] - Base delay between retries (ms).
 * @param {boolean}          [options.backoff=true] - Double the delay on each retry.
 * @returns {Promise<*>} Resolves with the first successful return value.
 * @throws The last encountered error if all attempts are exhausted.
 */
async function retry(fn, { retries = 3, delayMs = 500, backoff = true } = {}) {
  let lastError;
  let currentDelay = delayMs;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await sleep(currentDelay);
        if (backoff) currentDelay *= 2;
      }
    }
  }

  throw lastError;
}

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

/**
 * Returns the ISO 8601 representation of `date`, or `null` if the value is
 * falsy or not a valid date.
 *
 * @param {Date|string|number|null|undefined} date
 * @returns {string|null}
 */
function formatDate(date) {
  if (!date) return null;
  const d = date instanceof Date ? date : new Date(date);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// ---------------------------------------------------------------------------
// String helpers
// ---------------------------------------------------------------------------

/**
 * Truncates `str` to at most `maxLen` characters. If truncated, appends '…'.
 *
 * @param {string} str
 * @param {number} maxLen
 * @returns {string}
 */
function truncate(str, maxLen) {
  const s = String(str);
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + '…';
}

/**
 * Lowercases, trims, and collapses all interior whitespace to a single space.
 *
 * @param {string} str
 * @returns {string}
 */
function normalizeString(str) {
  if (!str) return '';
  return String(str).toLowerCase().trim().replace(/\s+/g, ' ');
}

/**
 * Returns `true` when `str` is a syntactically valid absolute URL (http/https).
 *
 * @param {string} str
 * @returns {boolean}
 */
function isValidUrl(str) {
  try {
    const url = new URL(str);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Parses `value` as a finite number. Returns `fallback` when parsing fails.
 *
 * @param {*}      value
 * @param {number} fallback
 * @returns {number}
 */
function parseNumber(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

// ---------------------------------------------------------------------------
// Array helpers
// ---------------------------------------------------------------------------

/**
 * Splits `arr` into consecutive sub-arrays of length at most `size`.
 *
 * @template T
 * @param {T[]}   arr
 * @param {number} size - Chunk size (must be >= 1).
 * @returns {T[][]}
 */
function chunkArray(arr, size) {
  if (!Array.isArray(arr) || size < 1) return [];
  const chunks = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

module.exports = {
  hashString,
  generateDedupKey,
  sleep,
  retry,
  formatDate,
  truncate,
  normalizeString,
  isValidUrl,
  parseNumber,
  chunkArray,
};
