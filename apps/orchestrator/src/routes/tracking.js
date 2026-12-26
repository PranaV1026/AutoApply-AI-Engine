'use strict';

const express = require('express');
const {
  listJobs,
  getJobDetails,
  listApplications,
  updateApplicationStatus,
  listAnalysesAboveThreshold,
  createAutomationRun,
  getRunStatus
} = require('../services/trackingService');

const router = express.Router();

/**
 * GET /tracking/jobs
 * Query: source, limit, offset
 */
router.get('/jobs', async (req, res, next) => {
  try {
    const { source, limit, offset } = req.query;
    const jobs = await listJobs({
      source: source || undefined,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0
    });
    res.status(200).json({ jobs });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /tracking/jobs/:id
 * Returns job details with latest analysis.
 */
router.get('/jobs/:id', async (req, res, next) => {
  try {
    const details = await getJobDetails(req.params.id);
    if (!details.job) {
      return res.status(404).json({ error: `Job ${req.params.id} not found` });
    }
    res.status(200).json(details);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /tracking/applications
 * Query: status, limit, offset
 */
router.get('/applications', async (req, res, next) => {
  try {
    const { status, limit, offset } = req.query;
    const applications = await listApplications({
      status: status || undefined,
      limit: limit ? Number(limit) : 50,
      offset: offset ? Number(offset) : 0
    });
    res.status(200).json({ applications });
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /tracking/applications/:id/status
 * Body: { status: string, metadata?: object }
 */
router.patch('/applications/:id/status', async (req, res, next) => {
  try {
    const { status, metadata } = req.body || {};
    const updated = await updateApplicationStatus(req.params.id, status, metadata);
    if (!updated) {
      return res.status(404).json({ error: `Application ${req.params.id} not found` });
    }
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /tracking/analyses
 * Query: threshold (minFitScore), limit
 */
router.get('/analyses', async (req, res, next) => {
  try {
    const { threshold, limit } = req.query;
    const analyses = await listAnalysesAboveThreshold({
      threshold: threshold ? Number(threshold) : 60,
      limit: limit ? Number(limit) : 50
    });
    res.status(200).json({ analyses });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /tracking/runs
 * Body: { runType: string, jobId?: number, applicationId?: number, metadata?: object }
 */
router.post('/runs', async (req, res, next) => {
  try {
    const run = await createAutomationRun(req.body || {});
    res.status(201).json(run);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /tracking/runs/:id
 * Returns run status.
 */
router.get('/runs/:id', async (req, res, next) => {
  try {
    const run = await getRunStatus(req.params.id);
    res.status(200).json(run);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
