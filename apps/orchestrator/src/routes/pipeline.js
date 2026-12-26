'use strict';

const express = require('express');
const { runPipeline } = require('../services/pipelineService');

const router = express.Router();

/**
 * POST /pipeline/run
 * Body: {
 *   mode?: 'sync' | 'async',           // default 'sync'
 *   source: 'linkedin' | 'naukri',
 *   searchUrl?: string,
 *   masterResumeJson: object,
 *   fitScoreThreshold?: number,         // default 60
 *   autoApply?: boolean,               // default false
 *   applicantName?: string,
 *   applicantEmail?: string,
 *   maxJobs?: number                    // default 10
 * }
 * Returns pipeline results.
 */
router.post('/run', async (req, res, next) => {
  try {
    const {
      mode = 'sync',
      source,
      searchUrl,
      masterResumeJson,
      fitScoreThreshold = 60,
      autoApply = false,
      applicantName,
      applicantEmail,
      maxJobs = 10
    } = req.body || {};

    if (!source || !['linkedin', 'naukri'].includes(source)) {
      const error = new Error('source must be "linkedin" or "naukri"');
      error.statusCode = 400;
      throw error;
    }

    if (!masterResumeJson || typeof masterResumeJson !== 'object' || Array.isArray(masterResumeJson)) {
      const error = new Error('masterResumeJson is required and must be a non-null object');
      error.statusCode = 400;
      throw error;
    }

    const input = {
      mode,
      source,
      searchUrl,
      masterResumeJson,
      fitScoreThreshold: Number(fitScoreThreshold) || 60,
      autoApply: Boolean(autoApply),
      applicantName,
      applicantEmail,
      maxJobs: Number(maxJobs) || 10
    };

    if (mode === 'async') {
      // Fire and forget — respond immediately with an accepted status
      res.status(202).json({ status: 'accepted', message: 'Pipeline started in background' });
      runPipeline(input).catch((err) => {
        console.error('[pipeline] Background pipeline error:', err.message);
      });
      return;
    }

    const result = await runPipeline(input);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
