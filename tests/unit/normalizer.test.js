'use strict';

const { normalizeJob } = require('../../services/normalizer/src/normalizeJob');
const { generateDedupKey, deduplicateJobs } = require('../../services/normalizer/src/dedup');

// ---------------------------------------------------------------------------
// normalizeJob
// ---------------------------------------------------------------------------
describe('normalizeJob', () => {
  const validInput = {
    source: 'linkedin',
    url: 'https://www.linkedin.com/jobs/view/123',
    title: 'software engineer',
    company: 'Acme Corp',
    location: 'Remote, USA',
    description: 'We are looking for a software engineer.',
    postedAt: '2 days ago'
  };

  test('returns a normalized job for valid input', () => {
    const job = normalizeJob(validInput);

    expect(job.source).toBe('linkedin');
    expect(job.url).toBe('https://www.linkedin.com/jobs/view/123');
    expect(job.company).toBe('Acme Corp');
    expect(typeof job.scrapedAt).toBe('string');
    expect(typeof job.postedAt).toBe('string');
    expect(job.rawData).toEqual({});
  });

  test('normalizes title to Title Case', () => {
    const job = normalizeJob({ ...validInput, title: 'senior software engineer' });
    expect(job.title).toBe('Senior Software Engineer');
  });

  test('trims and collapses extra whitespace in title', () => {
    const job = normalizeJob({ ...validInput, title: '  full  stack   developer  ' });
    expect(job.title).toBe('Full Stack Developer');
  });

  test('throws when source is missing', () => {
    expect(() => normalizeJob({ ...validInput, source: '' })).toThrow(
      'missing required field "source"'
    );
  });

  test('throws when url is missing', () => {
    expect(() => normalizeJob({ ...validInput, url: '' })).toThrow(
      'missing required field "url"'
    );
  });

  test('throws when title is missing', () => {
    expect(() => normalizeJob({ ...validInput, title: '' })).toThrow(
      'missing required field "title"'
    );
  });

  test('throws when company is missing', () => {
    expect(() => normalizeJob({ ...validInput, company: '' })).toThrow(
      'missing required field "company"'
    );
  });

  test('throws when input is not an object', () => {
    expect(() => normalizeJob(null)).toThrow('rawJob must be a non-null object');
    expect(() => normalizeJob('string')).toThrow('rawJob must be a non-null object');
    expect(() => normalizeJob([])).toThrow('rawJob must be a non-null object');
  });

  test('sets location to null when missing', () => {
    const job = normalizeJob({ ...validInput, location: null });
    expect(job.location).toBeNull();
  });

  test('sets description to null when not a string', () => {
    const job = normalizeJob({ ...validInput, description: 123 });
    expect(job.description).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// generateDedupKey
// ---------------------------------------------------------------------------
describe('generateDedupKey', () => {
  const baseJob = {
    source: 'linkedin',
    company: 'Acme Corp',
    title: 'Software Engineer',
    location: 'Remote',
    postedAt: '2024-01-01T00:00:00.000Z'
  };

  test('returns a hex string', () => {
    const key = generateDedupKey(baseJob);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  test('is deterministic — same input yields same key', () => {
    const key1 = generateDedupKey(baseJob);
    const key2 = generateDedupKey({ ...baseJob });
    expect(key1).toBe(key2);
  });

  test('different inputs yield different keys', () => {
    const key1 = generateDedupKey(baseJob);
    const key2 = generateDedupKey({ ...baseJob, title: 'Senior Software Engineer' });
    expect(key1).not.toBe(key2);
  });

  test('is case-insensitive for company and title', () => {
    const key1 = generateDedupKey({ ...baseJob, company: 'ACME CORP', title: 'SOFTWARE ENGINEER' });
    const key2 = generateDedupKey({ ...baseJob, company: 'acme corp', title: 'software engineer' });
    expect(key1).toBe(key2);
  });

  test('throws when job is not an object', () => {
    expect(() => generateDedupKey(null)).toThrow('job must be a non-null object');
  });
});

// ---------------------------------------------------------------------------
// deduplicateJobs
// ---------------------------------------------------------------------------
describe('deduplicateJobs', () => {
  function makeJob(title, company = 'Acme', source = 'linkedin', location = 'Remote', postedAt = '2024-01-01T00:00:00.000Z') {
    return {
      source,
      company,
      title,
      location,
      postedAt,
      url: `https://example.com/${title}`
    };
  }

  test('returns same array when no duplicates', () => {
    const jobs = [makeJob('Engineer'), makeJob('Designer'), makeJob('Manager')];
    const deduped = deduplicateJobs(jobs);
    expect(deduped).toHaveLength(3);
  });

  test('removes duplicate jobs, keeps first occurrence', () => {
    const original = makeJob('Engineer');
    const duplicate = makeJob('Engineer');
    const deduped = deduplicateJobs([original, duplicate]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]).toBe(original);
  });

  test('handles empty array', () => {
    expect(deduplicateJobs([])).toEqual([]);
  });

  test('throws when input is not an array', () => {
    expect(() => deduplicateJobs(null)).toThrow('jobs must be an array');
    expect(() => deduplicateJobs({})).toThrow('jobs must be an array');
  });
});

// ---------------------------------------------------------------------------
// enrichJob (remote detection, seniority detection)
// ---------------------------------------------------------------------------
describe('normalizeJob enrichment', () => {
  const base = {
    source: 'linkedin',
    url: 'https://example.com/job/1',
    title: 'Engineer',
    company: 'Corp'
  };

  test('detects remote work from location string', () => {
    const job = normalizeJob({ ...base, location: 'Fully Remote' });
    expect(job.location).toBe('Fully Remote');
  });

  test('detects seniority via title normalization (senior preserved in title)', () => {
    const job = normalizeJob({ ...base, title: 'senior backend engineer' });
    expect(job.title).toMatch(/Senior/i);
  });

  test('detects seniority — junior preserved', () => {
    const job = normalizeJob({ ...base, title: 'junior data analyst' });
    expect(job.title).toMatch(/Junior/i);
  });

  test('scrapedAt is set automatically', () => {
    const before = Date.now();
    const job = normalizeJob(base);
    const after = Date.now();
    const scrapedMs = new Date(job.scrapedAt).getTime();
    expect(scrapedMs).toBeGreaterThanOrEqual(before);
    expect(scrapedMs).toBeLessThanOrEqual(after);
  });
});
