'use strict';

const path = require('path');

// Load .env from project root before any other imports that read env vars.
const { demo }=require('../../../packages/portal/src/env');
const portalWorker = require('../../../packages/portal/src/worker');

const { claimNextJob, markCompleted, markFailed, closePool } = require('./queue');

const scrapeProcessor = require('./processors/scrapeProcessor');
const analyzeProcessor = require('./processors/analyzeProcessor');
const generateDocsProcessor = require('./processors/generateDocsProcessor');
const compileProcessor = require('./processors/compileProcessor');
const applyProcessor = require('./processors/applyProcessor');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const POLL_INTERVAL_MS = parseInt(process.env.WORKER_POLL_INTERVAL_MS || '10000', 10);
const WORKER_ID = process.env.WORKER_ID || `worker-${process.pid}`;

// ---------------------------------------------------------------------------
// Processor registry
// ---------------------------------------------------------------------------

const PROCESSORS = {
  scrape_linkedin: scrapeProcessor,
  scrape_naukri: scrapeProcessor,
  analyze_jd: analyzeProcessor,
  generate_docs: generateDocsProcessor,
  compile_pdf: compileProcessor,
  auto_apply: applyProcessor
};

// ---------------------------------------------------------------------------
// Structured logging helpers
// ---------------------------------------------------------------------------

function log(level, message, extra = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    worker: WORKER_ID,
    message,
    ...extra
  };
  if (level === 'error') {
    process.stderr.write(JSON.stringify(entry) + '\n');
  } else {
    process.stdout.write(JSON.stringify(entry) + '\n');
  }
}

function logInfo(message, extra) { log('info', message, extra); }
function logWarn(message, extra) { log('warn', message, extra); }
function logError(message, extra) { log('error', message, extra); }

// ---------------------------------------------------------------------------
// Full pipeline: run all steps in sequence for one job
// ---------------------------------------------------------------------------

/**
 * Run the full pipeline for a job identified in run.metadata.job_id.
 * Steps: analyze_jd → generate_docs → compile_pdf → auto_apply
 *
 * Each step is run directly (not enqueued) to keep the pipeline synchronous
 * within a single worker cycle.
 *
 * @param {object} run - the pipeline_full automation_runs row
 * @returns {Promise<object>}
 */
async function runFullPipeline(run) {
  const metadata = run.metadata || {};

  logInfo('pipeline_full: starting', { runId: run.id, jobId: metadata.job_id });

  // Step 1: Analyze JD
  const analyzeRun = { ...run, run_type: 'analyze_jd', metadata };
  const analyzeResult = await analyzeProcessor.process(analyzeRun);
  logInfo('pipeline_full: analyze_jd done', { runId: run.id, ...analyzeResult });

  // Step 2: Generate docs
  const generateRun = { ...run, run_type: 'generate_docs', metadata };
  const generateResult = await generateDocsProcessor.process(generateRun);
  logInfo('pipeline_full: generate_docs done', { runId: run.id, ...generateResult });

  // Step 3: Compile PDF
  const compileRun = {
    ...run,
    run_type: 'compile_pdf',
    metadata: {
      ...metadata,
      resume_version_id: generateResult.resumeVersionId
    }
  };
  const compileResult = await compileProcessor.process(compileRun);
  logInfo('pipeline_full: compile_pdf done', { runId: run.id, ...compileResult });

  // Step 4: Auto apply (only if application_id is provided).
  let applyResult = null;
  if (metadata.application_id) {
    const applyRun = {
      ...run,
      run_type: 'auto_apply',
      metadata: {
        ...metadata,
        application_id: metadata.application_id
      }
    };
    applyResult = await applyProcessor.process(applyRun);
    logInfo('pipeline_full: auto_apply done', { runId: run.id, ...applyResult });
  }

  return {
    analyzeResult,
    generateResult,
    compileResult,
    applyResult
  };
}

// ---------------------------------------------------------------------------
// Single job processor
// ---------------------------------------------------------------------------

/**
 * Claim and process one job from the queue.
 * Returns true if a job was found and processed, false if the queue was empty.
 *
 * @returns {Promise<boolean>}
 */
async function processNextJob() {
  const run = await claimNextJob();

  if (!run) {
    return false; // Nothing to do this cycle.
  }

  logInfo('job_start', { runId: run.id, runType: run.run_type });
  const startedAt = Date.now();

  try {
    let result;

    if (run.run_type === 'pipeline_full') {
      result = await runFullPipeline(run);
    } else {
      const processor = PROCESSORS[run.run_type];
      if (!processor) {
        throw new Error(`No processor registered for run_type="${run.run_type}"`);
      }
      result = await processor.process(run);
    }

    const elapsedMs = Date.now() - startedAt;
    await markCompleted(run.id, result);

    logInfo('job_complete', {
      runId: run.id,
      runType: run.run_type,
      elapsedMs,
      result
    });
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    await markFailed(run.id, err.message);

    logError('job_failed', {
      runId: run.id,
      runType: run.run_type,
      elapsedMs,
      error: err.message,
      stack: err.stack
    });
  }

  return true;
}

// ---------------------------------------------------------------------------
// Poll loop
// ---------------------------------------------------------------------------

let shuttingDown = false;
let pollTimer = null;

async function poll() {
  if (shuttingDown) return;

  try {
    const processed = await processNextJob();

    if (!processed) {
      // Queue was empty — wait the full interval before next check.
      logInfo('queue_empty', { nextPollMs: POLL_INTERVAL_MS });
    }
    // If a job was processed, poll immediately for the next one.
  } catch (err) {
    // Unexpected queue-level error (e.g. DB unreachable).
    logError('poll_error', { error: err.message, stack: err.stack });
  }

  if (!shuttingDown) {
    pollTimer = setTimeout(poll, POLL_INTERVAL_MS);
  }
}

// ---------------------------------------------------------------------------
// Graceful shutdown
// ---------------------------------------------------------------------------

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;

  logInfo('shutdown_initiated', { signal });

  if (pollTimer) clearTimeout(pollTimer);

  try {
    await stopPortal();
    await closePool();
    logInfo('shutdown_complete');
  } catch (err) {
    logError('shutdown_error', { error: err.message });
  }

  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Catch unhandled promise rejections so the worker doesn't silently die.
process.on('unhandledRejection', (reason) => {
  logError('unhandled_rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined
  });
});

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

const stopPortal = portalWorker.start();
logInfo('worker_start', {
  pid: process.pid,
  pollIntervalMs: POLL_INTERVAL_MS,
  registeredTypes: Object.keys(PROCESSORS).concat(['pipeline_full'])
});

// Never consume legacy submission tasks in a simulated workspace.
if (!demo && process.env.ENABLE_LEGACY_WORKER==='true') poll();
