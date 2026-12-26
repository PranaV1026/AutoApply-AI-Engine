'use strict';
const { Agent } = require('undici');
const dns = require('node:dns');
const ip = require('ipaddr.js');
const { fail } = require('./db');

function publicAddress(value) {
  try {
    return ip.process(value).range() === 'unicast';
  } catch {
    return false;
  }
}
// Resolve and filter inside the connection itself. No second DNS lookup for the connection.
const dispatcher = new Agent({
  connect: {
    lookup(host, options, done) {
      dns.lookup(host, { all: true, verbatim: true, family: options.family || 0 }, (err, list) => {
        if (err || !list?.length || !list.every((x) => publicAddress(x.address)))
          return done(Error('Provider address unavailable'));
        if (options.all) return done(null, list);
        done(null, list[0].address, list[0].family);
      });
    },
  },
  connections: 4,
});
function providerFetch(value, opts = {}) {
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    url.hostname === 'localhost' ||
    ip.isValid(url.hostname.replace(/^\[|\]$/g, ''))
  )
    fail('Use the approved provider HTTPS host.');
  return fetch(url.href, {
    ...opts,
    redirect: 'error',
    dispatcher,
    signal: opts.signal || AbortSignal.timeout(12000),
  });
}
async function boundedJson(response, max = 4 * 1024 * 1024) {
  if (!response.body) fail('Empty provider response.', 502);
  const parts = [];
  let size = 0;
  for await (const block of response.body) {
    size += block.length;
    if (size > max) fail('Provider response too large.', 502);
    parts.push(block);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}
module.exports = { providerFetch, boundedJson, publicAddress };
