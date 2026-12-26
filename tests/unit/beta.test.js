'use strict';
const { publicAddress, providerFetch, boundedJson } = require('../../packages/portal/src/outbound');
const { limit, BillingProvider } = require('../../packages/portal/src/billing');
const { advice } = require('../../packages/portal/src/assistant');
test('protected destinations and local provider URLs are blocked', () => {
  for (const addr of [
    '127.0.0.1',
    '::ffff:127.0.0.1',
    '::1',
    '169.254.169.254',
    '192.168.1.1',
    'fc00::2',
  ])
    expect(publicAddress(addr)).toBe(false);
  for (const url of [
    'http://example.org',
    'https://127.0.0.1/',
    'https://user@example.org/',
    'https://[::1]/',
  ])
    expect(() => providerFetch(url)).toThrow();
});
test('provider bodies are bounded', async () => {
  await expect(boundedJson(new Response('{"count":2}'), 4)).rejects.toThrow('too large');
});
test('membership stays local', async () => {
  expect(limit('Autopilot')).toBeGreaterThan(0);
  await expect(new BillingProvider().checkout()).rejects.toThrow('disabled');
});
test('coaching uses relevant active listings only', () => {
  const job = {
    data: { title: 'Backend engineer', company: 'Example' },
    analysis: { missing: ['SQL'] },
  };
  expect(advice('backend', [{ ...job, stale: true }, job], { sent: 0, interviews: 0 }).facts).toContain(
    '1 of 1',
  );
});
test('compilation errors propagate without a PDF', async () => {
  jest.resetModules();
  jest.doMock('../../services/pdf-compiler/src/compileLatexToPdf', () => ({
    compileLatexToPdf: jest.fn().mockRejectedValue(Error('test compiler failure')),
  }));
  await expect(
    require('../../packages/portal/src/documents').compile('Name', 'Classic ATS'),
  ).rejects.toThrow('test compiler failure');
});
