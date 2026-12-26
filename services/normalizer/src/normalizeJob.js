'use strict';

/**
 * Collapse repeated whitespace and trim a string.
 * Returns the result or an empty string when value is falsy.
 * @param {unknown} value
 * @returns {string}
 */
function cleanString(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Convert a string to Title Case (first letter of each word capitalised).
 * @param {string} str
 * @returns {string}
 */
function toTitleCase(str) {
  return str.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Normalise a location string — trim, collapse whitespace, remove leading/
 * trailing commas and extraneous punctuation.
 * @param {unknown} value
 * @returns {string | null}
 */
function normalizeLocation(value) {
  if (!value || typeof value !== 'string') return null;
  const cleaned = value
    .replace(/\s+/g, ' ')
    .replace(/^[,\s]+|[,\s]+$/g, '')
    .trim();
  return cleaned || null;
}

/**
 * Attempt to parse a relative date string into an ISO 8601 timestamp.
 * Handles patterns like "3 days ago", "1 week ago", "2 months ago".
 * Returns null when the input cannot be parsed.
 * @param {unknown} raw
 * @returns {string | null}
 */
function parsePostedAt(raw) {
  if (!raw || typeof raw !== 'string') return null;

  // Already looks like an ISO string — return as-is.
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw.trim())) return raw.trim();

  const text = raw.toLowerCase().trim();

  if (text === 'just now' || text === 'today') {
    return new Date().toISOString();
  }

  const match = text.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const unit = match[2];
  const now = new Date();

  switch (unit) {
    case 'second':
      now.setSeconds(now.getSeconds() - amount);
      break;
    case 'minute':
      now.setMinutes(now.getMinutes() - amount);
      break;
    case 'hour':
      now.setHours(now.getHours() - amount);
      break;
    case 'day':
      now.setDate(now.getDate() - amount);
      break;
    case 'week':
      now.setDate(now.getDate() - amount * 7);
      break;
    case 'month':
      now.setMonth(now.getMonth() - amount);
      break;
    case 'year':
      now.setFullYear(now.getFullYear() - amount);
      break;
    default:
      return null;
  }

  return now.toISOString();
}

/**
 * Normalise a raw job object from any scraper into the canonical JobPosting
 * format.
 *
 * Required fields: source, url, title, company.
 * Throws an Error when any required field is missing or empty.
 *
 * @param {object} rawJob - Raw job data returned by a scraper.
 * @returns {{
 *   source: string,
 *   sourceJobId: string | null,
 *   url: string,
 *   title: string,
 *   company: string,
 *   location: string | null,
 *   description: string | null,
 *   postedAt: string | null,
 *   scrapedAt: string,
 *   rawData: object
 * }}
 */
function normalizeJob(rawJob) {
  if (!rawJob || typeof rawJob !== 'object' || Array.isArray(rawJob)) {
    throw new Error('normalizeJob: rawJob must be a non-null object');
  }

  // ---- Required field validation ----
  const source = cleanString(rawJob.source);
  if (!source) throw new Error('normalizeJob: missing required field "source"');

  const url = cleanString(rawJob.url);
  if (!url) throw new Error('normalizeJob: missing required field "url"');

  const title = toTitleCase(cleanString(rawJob.title));
  if (!title) throw new Error('normalizeJob: missing required field "title"');

  const company = cleanString(rawJob.company);
  if (!company) throw new Error('normalizeJob: missing required field "company"');

  // ---- Optional fields ----
  const sourceJobId =
    rawJob.sourceJobId != null ? String(rawJob.sourceJobId).trim() || null : null;

  const location = normalizeLocation(rawJob.location);

  const description =
    rawJob.description && typeof rawJob.description === 'string'
      ? rawJob.description.replace(/\s+/g, ' ').trim() || null
      : null;

  // Accept an already-parsed ISO string or a relative string.
  const postedAt = parsePostedAt(rawJob.postedAt);

  return {
    source,
    sourceJobId,
    url,
    title,
    company,
    location,
    description,
    postedAt,
    scrapedAt: new Date().toISOString(),
    rawData: typeof rawJob.rawData === 'object' && rawJob.rawData !== null
      ? rawJob.rawData
      : {}
  };
}

module.exports = {
  normalizeJob
};
