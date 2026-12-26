'use strict';

const path = require('path');

// Load .env from project root before anything else.
require('../../../packages/portal/src/env');

const http = require('http');
const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.GATEWAY_PORT || '8080', 10);
const ORCHESTRATOR_URL = process.env.ORCHESTRATOR_URL || 'http://localhost:3000';
const NODE_ENV = process.env.NODE_ENV || 'development';

// ---------------------------------------------------------------------------
// Rate limiter — simple in-memory counter per IP, max 100 req/min
// ---------------------------------------------------------------------------

/** @type {Map<string, { count: number, resetAt: number }>} */
const rateLimitStore = new Map();
const RATE_LIMIT_MAX = parseInt(process.env.RATE_LIMIT_MAX || '100', 10);
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // 1 minute

// Periodically prune expired entries to prevent unbounded memory growth.
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitStore) {
    if (entry.resetAt < now) rateLimitStore.delete(ip);
  }
}, RATE_LIMIT_WINDOW_MS);

/**
 * Express middleware that enforces per-IP rate limiting.
 *
 * @param {express.Request} req
 * @param {express.Response} res
 * @param {express.NextFunction} next
 */
function rateLimitMiddleware(req, res, next) {
  const ip = req.get('x-internal-token') === process.env.INTERNAL_TOKEN && req.get('x-portal-session') || req.socket.remoteAddress || 'unknown';
  const now = Date.now();

  let entry = rateLimitStore.get(ip);

  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateLimitStore.set(ip, entry);
  }

  entry.count += 1;

  res.setHeader('X-RateLimit-Limit', RATE_LIMIT_MAX);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, RATE_LIMIT_MAX - entry.count));
  res.setHeader('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

  if (entry.count > RATE_LIMIT_MAX) {
    return res.status(429).json({
      error: 'Too Many Requests',
      message: `Rate limit exceeded. Max ${RATE_LIMIT_MAX} requests per minute.`,
      retryAfterMs: Math.max(0, entry.resetAt - now)
    });
  }

  return next();
}

// ---------------------------------------------------------------------------
// Request ID middleware
// ---------------------------------------------------------------------------

/**
 * Attach a unique X-Request-ID header to every incoming request.
 */
function requestIdMiddleware(req, res, next) {
  const requestId =
    req.headers['x-request-id'] ||
    `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  req.requestId = requestId;
  res.setHeader('X-Request-ID', requestId);
  next();
}

// ---------------------------------------------------------------------------
// Response time middleware
// ---------------------------------------------------------------------------

/**
 * Record the time to the first response headers, including proxied responses.
 */
function responseTimeMiddleware(req, res, next) {
  const startedAt = process.hrtime.bigint();

  const writeHead = res.writeHead;
  res.writeHead = function (...args) {
    const elapsedNs = process.hrtime.bigint() - startedAt;
    const elapsedMs = Number(elapsedNs) / 1e6;
    res.setHeader('X-Response-Time', `${elapsedMs.toFixed(2)}ms`);
    return writeHead.apply(this, args);
  };

  next();
}

// ---------------------------------------------------------------------------
// Request logging middleware
// ---------------------------------------------------------------------------

/**
 * Log method, path, status code, and duration for every request.
 */
function requestLoggerMiddleware(req, res, next) {
  const startedAt = Date.now();

  res.on('finish', () => {
    const elapsedMs = Date.now() - startedAt;
    const entry = {
      timestamp: new Date().toISOString(),
      service: 'api-gateway',
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      elapsedMs,
      ip: req.ip || req.socket.remoteAddress
    };
    process.stdout.write(JSON.stringify(entry) + '\n');
  });

  next();
}

// ---------------------------------------------------------------------------
// Upstream health probe (for /ready)
// ---------------------------------------------------------------------------

/**
 * Ping the orchestrator's /api/health endpoint.
 * Resolves true if the upstream responds 2xx, false otherwise.
 *
 * @returns {Promise<boolean>}
 */
function pingUpstream() {
  return new Promise((resolve) => {
    const url = new URL('/api/health', ORCHESTRATOR_URL);
    const isHttps = url.protocol === 'https:';
    const transport = isHttps ? require('https') : http;

    const req = transport.get(
      { hostname: url.hostname, port: url.port || (isHttps ? 443 : 80), path: url.pathname, timeout: 4000 },
      (res) => {
        res.resume(); // drain
        resolve(res.statusCode >= 200 && res.statusCode < 300);
      }
    );

    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

// ---------------------------------------------------------------------------
// Express app
// ---------------------------------------------------------------------------

const app = express();

// Trust the first proxy hop (needed for req.ip in containerised environments).
app.set('trust proxy', 1);

// Restrict browser origins. The web server proxies authenticated requests.
const corsOptions =
  { origin: process.env.CORS_ORIGIN || false, credentials: true };

app.use(cors(corsOptions));

// Core middleware.
app.use(requestIdMiddleware);
app.use(responseTimeMiddleware);
app.use(requestLoggerMiddleware);
app.use(rateLimitMiddleware);

// ---------------------------------------------------------------------------
// Health & readiness endpoints
// ---------------------------------------------------------------------------

app.get('/health', (_req, res) => {
  res.status(200).json({
    service: 'api-gateway',
    status: 'ok',
    upstream: ORCHESTRATOR_URL,
    timestamp: new Date().toISOString()
  });
});

app.get('/ready', async (_req, res) => {
  const upstreamReady = await pingUpstream();
  const status = upstreamReady ? 200 : 503;

  res.status(status).json({
    service: 'api-gateway',
    ready: upstreamReady,
    upstream: ORCHESTRATOR_URL,
    timestamp: new Date().toISOString()
  });
});

// ---------------------------------------------------------------------------
// Proxy: forward all /api/* traffic to the orchestrator
// ---------------------------------------------------------------------------

const apiProxy = createProxyMiddleware({
  // Match at the root so Express preserves the /api prefix upstream.
  pathFilter: (pathname) => pathname === '/api' || pathname.startsWith('/api/'),
  target: ORCHESTRATOR_URL,
  changeOrigin: true,
  // Pass the request ID through to the upstream service.
  on: {
    proxyReq: (proxyReq, req) => {
      proxyReq.setHeader('X-Request-ID', req.requestId || '');
      proxyReq.setHeader('X-Forwarded-By', 'api-gateway');
    },
    error: (err, req, res) => {
      const log = {
        timestamp: new Date().toISOString(),
        level: 'error',
        service: 'api-gateway',
        requestId: req.requestId,
        message: 'Upstream proxy error',
        upstream: ORCHESTRATOR_URL,
        error: err.message
      };
      process.stderr.write(JSON.stringify(log) + '\n');

      if (!res.headersSent) {
        res.status(502).json({
          error: 'Bad Gateway',
          message: 'The upstream orchestrator service is unavailable.',
          upstream: ORCHESTRATOR_URL
        });
      }
    }
  }
});

app.use(apiProxy);

// ---------------------------------------------------------------------------
// Catch-all 404
// ---------------------------------------------------------------------------

app.use((_req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested gateway route does not exist.'
  });
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------

const server = http.createServer(app);

server.listen(PORT, process.env.BIND_HOST || '127.0.0.1', () => {
  const entry = {
    timestamp: new Date().toISOString(),
    level: 'info',
    service: 'api-gateway',
    message: 'API Gateway started',
    port: PORT,
    upstream: ORCHESTRATOR_URL,
    env: NODE_ENV
  };
  process.stdout.write(JSON.stringify(entry) + '\n');
});

// Graceful shutdown.
function shutdown(signal) {
  const log = {
    timestamp: new Date().toISOString(),
    level: 'info',
    service: 'api-gateway',
    message: 'Shutting down',
    signal
  };
  process.stdout.write(JSON.stringify(log) + '\n');

  server.close(() => {
    process.exit(0);
  });

  // Force-exit after 10 s if connections are lingering.
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = { app, server };
