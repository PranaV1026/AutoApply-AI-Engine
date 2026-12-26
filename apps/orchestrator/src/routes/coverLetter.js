'use strict';

const express = require('express');
const { generateCoverLetterService } = require('../services/coverLetterService');

const router = express.Router();

/**
 * POST /cover-letter/generate
 * Body: {
 *   jobDescription: string,
 *   masterResumeJson: object,
 *   options?: { applicantName, company, role, tone }
 * }
 * Returns the generated cover letter JSON.
 */
router.post('/generate', async (req, res, next) => {
  try {
    const { jobDescription, masterResumeJson, options } = req.body || {};

    const result = await generateCoverLetterService({
      jobDescription,
      masterResumeJson,
      options
    });

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
