'use strict';

/**
 * Lower-case and combine title + description into one searchable blob.
 * @param {object} job
 * @returns {string}
 */
function makeSearchText(job) {
  return `${job.title || ''} ${job.description || ''}`.toLowerCase();
}

/**
 * Detect the remote-work type from title and description text.
 *
 * @param {string} text - Combined title + description (lower-case)
 * @returns {'remote' | 'hybrid' | 'onsite' | null}
 */
function detectRemoteType(text) {
  if (/\bremote\b|\bwork from home\b|\bwfh\b/.test(text)) {
    // "hybrid remote" should be classified as hybrid.
    if (/\bhybrid\b/.test(text)) return 'hybrid';
    return 'remote';
  }
  if (/\bhybrid\b/.test(text)) return 'hybrid';
  if (/\bin[- ]office\b|\bon[- ]site\b|\bonsite\b/.test(text)) return 'onsite';
  return null;
}

/**
 * Detect seniority level from the job title only.
 *
 * @param {string} title - Job title (lower-case)
 * @returns {'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'manager' | 'director' | 'vp' | null}
 */
function detectSeniorityLevel(title) {
  if (/\bintern\b/.test(title)) return 'intern';
  if (/\b(junior|associate|entry[- ]level|entry level)\b/.test(title)) return 'junior';
  if (/\b(mid[- ]level|mid level|intermediate)\b/.test(title)) return 'mid';
  if (/\b(senior|sr\.?)\b/.test(title)) return 'senior';
  if (/\b(lead|staff)\b/.test(title)) return 'lead';
  if (/\b(manager|mgr)\b/.test(title)) return 'manager';
  if (/\bdirector\b/.test(title)) return 'director';
  if (/\b(vp|vice[- ]president|vice president)\b/.test(title)) return 'vp';
  return null;
}

/**
 * Extract salary-related strings from the job description.
 *
 * Matches patterns such as:
 *   "$120,000", "₹12 LPA", "15 LPA", "10-20 lakh", "competitive CTC"
 *
 * @param {string} description - Raw description text
 * @returns {string[]} Array of distinct matched salary signal strings
 */
function extractSalarySignals(description) {
  if (!description || typeof description !== 'string') return [];

  const patterns = [
    // Dollar / Euro / Pound amounts: $120k, $90,000
    /(?:USD?|€|£|\$)\s*[\d,]+(?:\s*(?:k|K|lakh|lac|LPA|pa|per annum))?/g,
    // Indian LPA format: 10 LPA, 8-12 LPA, 15lpa
    /\b\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:LPA|lpa|lakh(?:\s*per\s*annum)?|lac(?:\s*per\s*annum)?)/g,
    // CTC reference: "competitive CTC", "CTC: 12L"
    /\bCTC\b[^\n.]{0,40}/gi,
    // Rupee symbol amounts: ₹12,00,000
    /₹\s*[\d,]+(?:\s*(?:k|K|lakh|lac|LPA))?/g
  ];

  const signals = new Set();
  for (const pattern of patterns) {
    const matches = description.match(pattern) || [];
    for (const m of matches) {
      const clean = m.replace(/\s+/g, ' ').trim();
      if (clean) signals.add(clean);
    }
  }

  return [...signals];
}

/**
 * Enrich a normalised job with derived metadata fields.
 *
 * Adds:
 *  - `remoteType`      : 'remote' | 'hybrid' | 'onsite' | null
 *  - `seniorityLevel`  : 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'manager' | 'director' | 'vp' | null
 *  - `salarySignals`   : string[]
 *
 * The original job object is not mutated; a new object is returned.
 *
 * @param {object} job - Normalised JobPosting object
 * @returns {object} Enriched copy of the job
 */
function enrichJob(job) {
  if (!job || typeof job !== 'object' || Array.isArray(job)) {
    throw new Error('enrichJob: job must be a non-null object');
  }

  const searchText = makeSearchText(job);
  const titleLower = (job.title || '').toLowerCase();

  const remoteType = detectRemoteType(searchText);
  const seniorityLevel = detectSeniorityLevel(titleLower);
  const salarySignals = extractSalarySignals(job.description || '');

  return {
    ...job,
    remoteType,
    seniorityLevel,
    salarySignals
  };
}

module.exports = {
  enrichJob
};
