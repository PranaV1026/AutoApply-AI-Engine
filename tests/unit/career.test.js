'use strict';
const { match } = require('../../packages/portal/src/matching');
const { classify, boards } = require('../../packages/portal/src/careers');
test('uses annual rupees, notice limits, role and workplace preferences', () => {
  const { parts } = match(
    { skills: 'SQL' },
    { titles: 'Data Engineer', mode: 'Remote', notice: '30 days', currency: 'INR', salaryMin: '600000' },
    {
      title: 'Data Engineer',
      skills: ['SQL'],
      description: 'SQL',
      mode: 'Hybrid',
      salary: 7,
      noticeDays: 15,
    },
  );
  expect(parts['Annual pay']).toBe(100);
  expect(parts['Notice period']).toBe(0);
  expect(parts['Target role']).toBe(100);
  expect(parts['Work arrangement']).toBe(0);
  expect(
    match({}, { currency: 'USD', salaryMin: '10000' }, { description: '', salary: 5 }).parts[
      'Annual pay'
    ],
  ).toBeNull();
});
test('job board configuration only accepts provider slugs', () => {
  const previous = process.env.CAREER_BOARDS;
  process.env.CAREER_BOARDS = JSON.stringify([
    { slug: 'https://untrusted.invalid', provider: 'Lever', company: 'Example' },
  ]);
  expect(boards()).toEqual([]);
  if (previous === undefined) delete process.env.CAREER_BOARDS;
  else process.env.CAREER_BOARDS = previous;
});
test('message classification is a suggestion only', () => {
  expect(classify('Technical interview with Example')).toBe('Interview');
  expect(classify('Unfortunately your coding test was unsuccessful')).toBe('Rejection');
  expect(classify('Coding test invite')).toBe('Assessment');
});
test('Gmail preview requests metadata only and never sends messages', async () => {
  const ts = require('typescript');
  const src = require('fs').readFileSync('apps/web/src/lib/gmail.ts', 'utf8');
  const compiled = ts.transpileModule(src, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  const lib = {};
  const sdk = {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (opts) => ({
            requestAccessToken: () => opts.callback({ access_token: 'test-only' }),
          }),
        },
      },
    },
  };
  const calls = [];
  const get = async (url, opts) => {
    calls.push([url, opts.method || 'GET']);
    return Response.json(
      calls.length === 1
        ? { messages: [{ id: 'fixture' }] }
        : {
            internalDate: '100000',
            payload: {
              headers: [
                { name: 'Subject', value: 'Interview' },
                { name: 'From', value: 'Team' },
              ],
            },
          },
    );
  };
  require('vm').runInNewContext(compiled, { exports: lib, window: sdk, fetch: get, AbortSignal });
  const items = await lib.gmail('fixture');
  expect(items[0].subject).toBe('Interview');
  expect(calls.map((c) => c[1])).toEqual(['GET', 'GET']);
  expect(calls[1][0]).toContain('format=metadata');
});
