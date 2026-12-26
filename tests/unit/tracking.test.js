'use strict';

// ---------------------------------------------------------------------------
// Mock the db module before requiring jobApplicationRepository
// ---------------------------------------------------------------------------
jest.mock('../../services/tracking/src/db', () => ({
  query: jest.fn(),
  closePool: jest.fn()
}));

const db = require('../../services/tracking/src/db');
const {
  insertApplication,
  updateApplicationStatus,
  fetchApplications,
  ALLOWED_STATUSES
} = require('../../services/tracking/src/jobApplicationRepository');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeRow(overrides = {}) {
  return {
    id: 1,
    company: 'Acme Corp',
    role: 'Software Engineer',
    score: 85.0,
    status: 'applied',
    resumePath: '/path/to/resume.pdf',
    appliedAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides
  };
}

// ---------------------------------------------------------------------------
// insertApplication
// ---------------------------------------------------------------------------
describe('insertApplication', () => {
  beforeEach(() => {
    db.query.mockReset();
  });

  test('inserts and returns the application row', async () => {
    const row = makeRow();
    db.query.mockResolvedValueOnce({ rows: [row] });

    const result = await insertApplication({
      company: 'Acme Corp',
      role: 'Software Engineer',
      score: 85,
      status: 'applied',
      resumePath: '/path/to/resume.pdf'
    });

    expect(db.query).toHaveBeenCalledTimes(1);
    expect(result).toEqual(row);
  });

  test('throws when company is missing', async () => {
    await expect(
      insertApplication({ company: '', role: 'Engineer', score: 80, status: 'applied', resumePath: '/r.pdf' })
    ).rejects.toThrow('company is required');
    expect(db.query).not.toHaveBeenCalled();
  });

  test('throws when role is missing', async () => {
    await expect(
      insertApplication({ company: 'Acme', role: '  ', score: 80, status: 'applied', resumePath: '/r.pdf' })
    ).rejects.toThrow('role is required');
    expect(db.query).not.toHaveBeenCalled();
  });

  test('throws when resumePath is missing', async () => {
    await expect(
      insertApplication({ company: 'Acme', role: 'Engineer', score: 80, status: 'applied', resumePath: '' })
    ).rejects.toThrow('resumePath is required');
    expect(db.query).not.toHaveBeenCalled();
  });

  test('throws when score is out of range', async () => {
    await expect(
      insertApplication({ company: 'Acme', role: 'Engineer', score: 150, status: 'applied', resumePath: '/r.pdf' })
    ).rejects.toThrow('score must be a number between 0 and 100');
  });

  test('throws when score is negative', async () => {
    await expect(
      insertApplication({ company: 'Acme', role: 'Engineer', score: -1, status: 'applied', resumePath: '/r.pdf' })
    ).rejects.toThrow('score must be a number between 0 and 100');
  });

  test('accepts score of 0 (boundary)', async () => {
    db.query.mockResolvedValueOnce({ rows: [makeRow({ score: 0 })] });
    await expect(
      insertApplication({ company: 'Acme', role: 'Engineer', score: 0, status: 'applied', resumePath: '/r.pdf' })
    ).resolves.toBeDefined();
  });

  test('accepts score of 100 (boundary)', async () => {
    db.query.mockResolvedValueOnce({ rows: [makeRow({ score: 100 })] });
    await expect(
      insertApplication({ company: 'Acme', role: 'Engineer', score: 100, status: 'applied', resumePath: '/r.pdf' })
    ).resolves.toBeDefined();
  });

  test('throws when appliedAt is an invalid date', async () => {
    await expect(
      insertApplication({
        company: 'Acme',
        role: 'Engineer',
        score: 80,
        status: 'applied',
        resumePath: '/r.pdf',
        appliedAt: 'not-a-date'
      })
    ).rejects.toThrow(/appliedAt must be a valid date/);
  });
});

// ---------------------------------------------------------------------------
// normalizeStatus / invalid status values
// ---------------------------------------------------------------------------
describe('ALLOWED_STATUSES and status validation', () => {
  beforeEach(() => {
    db.query.mockReset();
  });

  test('ALLOWED_STATUSES contains expected values', () => {
    expect(ALLOWED_STATUSES.has('applied')).toBe(true);
    expect(ALLOWED_STATUSES.has('interview')).toBe(true);
    expect(ALLOWED_STATUSES.has('rejected')).toBe(true);
    expect(ALLOWED_STATUSES.has('offer')).toBe(true);
    expect(ALLOWED_STATUSES.has('saved')).toBe(true);
  });

  test('insertApplication rejects invalid status', async () => {
    await expect(
      insertApplication({
        company: 'Acme',
        role: 'Engineer',
        score: 80,
        status: 'ghost',
        resumePath: '/r.pdf'
      })
    ).rejects.toThrow(/status must be one of/);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('updateApplicationStatus rejects invalid status', async () => {
    await expect(updateApplicationStatus(1, 'invalid_status')).rejects.toThrow(
      /status must be one of/
    );
    expect(db.query).not.toHaveBeenCalled();
  });

  test('updateApplicationStatus rejects invalid id', async () => {
    await expect(updateApplicationStatus(-1, 'applied')).rejects.toThrow(
      /id must be a positive integer/
    );
  });

  test('updateApplicationStatus accepts valid id and status', async () => {
    const row = makeRow({ status: 'interview' });
    db.query.mockResolvedValueOnce({ rows: [row] });
    const result = await updateApplicationStatus(1, 'interview');
    expect(result).toEqual(row);
  });
});

// ---------------------------------------------------------------------------
// fetchApplications
// ---------------------------------------------------------------------------
describe('fetchApplications', () => {
  beforeEach(() => {
    db.query.mockReset();
  });

  test('fetches with no filters', async () => {
    const rows = [makeRow(), makeRow({ id: 2 })];
    db.query.mockResolvedValueOnce({ rows });

    const result = await fetchApplications();
    expect(result).toHaveLength(2);
    expect(db.query).toHaveBeenCalledTimes(1);
  });

  test('builds correct SQL with status filter', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });

    await fetchApplications({ status: 'applied' });

    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain('status = $');
    expect(params).toContain('applied');
  });

  test('builds correct SQL with company filter', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });

    await fetchApplications({ company: 'Acme' });

    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain('company ILIKE $');
    expect(params).toContain('Acme');
  });

  test('combines multiple filters', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });

    await fetchApplications({ status: 'applied', company: 'Acme' });

    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toContain('status = $');
    expect(sql).toContain('company ILIKE $');
    expect(params).toContain('applied');
    expect(params).toContain('Acme');
  });

  test('clamps limit to 200 max', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    await fetchApplications({ limit: 9999 });
    const [, params] = db.query.mock.calls[0];
    expect(params).toContain(200);
  });

  test('clamps limit to 1 min', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    await fetchApplications({ limit: 0 });
    const [, params] = db.query.mock.calls[0];
    expect(params).toContain(1);
  });

  test('uses default limit of 50 when not specified', async () => {
    db.query.mockResolvedValueOnce({ rows: [] });
    await fetchApplications();
    const [, params] = db.query.mock.calls[0];
    expect(params).toContain(50);
  });

  test('rejects invalid status in filters', async () => {
    await expect(fetchApplications({ status: 'bogus' })).rejects.toThrow(
      /status must be one of/
    );
    expect(db.query).not.toHaveBeenCalled();
  });
});
