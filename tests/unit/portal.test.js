'use strict';
const { match, extract, fingerprint } = require('../../packages/portal/src/matching');
const { sample } = require('../../packages/portal/src/demo');
const { read, profile } = require('../../packages/portal/src/parse');
const { drafts, latex } = require('../../packages/portal/src/documents');
const { safeLink } = require('../../packages/portal/src/discovery');
const { zipSync, strToU8 } = require('fflate');
const { listJobs } = require('../../apps/orchestrator/src/services/trackingService');
const tracking = require('../../services/tracking/src');
test('unfiltered listing reads all sources and respects pagination', async () => {
  const query = jest.spyOn(tracking, 'getJobsBySource').mockResolvedValueOnce([{ source: 'linkedin' }]);
  expect(await listJobs({ offset: 5, limit: 2 })).toHaveLength(1);
  expect(query).toHaveBeenCalledWith(undefined, 2, 5);
  query.mockRestore();
});
test('manual duplicates are independent of source', () => {
  const j = sample(1);
  expect(fingerprint(j)).toBe(fingerprint({ ...j, company: j.company.toUpperCase(), source: 'Other' }));
});
test('unique fictional listings', () =>
  expect(new Set(Array.from({ length: 72 }, (_, i) => fingerprint(sample(i)))).size).toBe(72));
test('matches known skills without giving credit for partial words', () => {
  const m = match({ skills: 'JavaScript, SQL' }, {}, { description: 'Java and SQL.' });
  expect(m.parts.Skills).toBe(50);
  expect(m.parts.Experience).toBeNull();
  expect(m.missing).toEqual(['Java']);
  expect(extract('Node.js and React.')).toEqual(expect.arrayContaining(['Node.js', 'React']));
});
test('unknown requirements stay unknown', () =>
  expect(match({}, {}, { description: 'a role' }).score).toBeNull());
test('draft uses approved facts and job details', async () => {
  const d = await drafts(
    {
      demo: true,
      profile: { name: 'Alex', email: 'alex@example.test', skills: 'React, TypeScript' },
      preferences: {},
    },
    sample(2),
    { matched: ['TypeScript'] },
  );
  expect(d.resume).toContain('TypeScript, React');
  expect(d.resume).not.toContain('Python');
  expect(d.letter).toContain('Stacklane');
});
test('LaTeX escapes metacharacters', () => {
  expect(latex('50% & {data} \\hello', 'Classic ATS')).toContain(
    '50\\% \\& \\{data\\} \\textbackslash{}hello',
  );
});
test('extracts plain text from a DOCX without storing the archive', async () => {
  const data = zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8(
      '<w:document><w:p><w:t>Alex Doe</w:t></w:p><w:p><w:t>alex@example.test</w:t></w:p></w:document>',
    ),
  });
  const t = profile(await read(Buffer.from(data)));
  expect(t.profile.email).toBe('alex@example.test');
  expect(t.profile.name).toBe('Alex Doe');
});
test('invalid uploads fail', async () => expect(read(Buffer.from('invalid'))).rejects.toThrow());
test('extracts real-world categorized resume fields including location, bare linkedin, experience, education, and years', () => {
  const sampleResume = [
    'Jordan Rivera',
    'Pune, India • jordan@example.test • +91 9000000000 • linkedin.com/in/jordan-rivera',
    'Professional Summary',
    'Data analytics engineer skilled in Python, SQL, AWS, and reconciliation.',
    'Skills',
    'Programming Languages: Python, SQL, Bash',
    'Cloud & Data Engineering: AWS S3, Lambda, Redshift, PySpark, Apache Spark, Parquet',
    'Monitoring & Delivery: CloudWatch, Prometheus, Grafana, Apache Airflow, GitHub, Linux',
    'Databases & Caching: PostgreSQL, MySQL, MongoDB, Redis',
    'Professional Experience',
    'Acme Systems | Software Engineer | 2024 - Present',
    'Built Python data validation pipelines.',
    'Education',
    'B.E. Computer Engineering',
    'Example Institute of Technology',
    'CGPA: 8.3/10 | 2020 - 2024',
  ].join('\n');
  const { profile: parsed } = profile(sampleResume);
  expect(parsed.name).toBe('Jordan Rivera');
  expect(parsed.email).toBe('jordan@example.test');
  expect(parsed.location).toBe('Pune, India');
  expect(parsed.linkedin).toBe('https://linkedin.com/in/jordan-rivera');
  expect(parsed.phone).toBe('+91 9000000000');
  expect(parsed.summary).toContain('Data analytics engineer');
  expect(parsed.experience).toContain('Acme Systems');
  expect(parsed.education).toContain('CGPA: 8.3/10');
  expect(parsed.skills).toContain('PySpark');
  expect(parsed.skills).toContain('Prometheus');
  expect(parsed.skills).toContain('Apache Airflow');
  expect(parsed.skills).toContain('Data Validation');
  expect(parsed.years).toBeTruthy();
});
test.each([
  'file:///private',
  'javascript:alert(1)',
  'http://example.com',
  'https://user:pass@example.com',
])('rejects unsupported links %s', (url) => expect(() => safeLink(url)).toThrow());
