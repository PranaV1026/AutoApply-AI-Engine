'use strict';

const { generateCoverLetter } = require('../../../../services/cover-letter-generator/src/generateCoverLetter');
const { env } = require('../config/env');

/**
 * Service wrapper that validates inputs and invokes the cover letter generator.
 *
 * @param {{
 *   jobDescription: string,
 *   masterResumeJson: object,
 *   options?: { applicantName?: string, company?: string, role?: string, tone?: string }
 * }} input
 * @returns {Promise<{subject: string, greeting: string, opening: string, body: string, closing: string, fullText: string}>}
 */
async function generateCoverLetterService(input) {
  if (!input || typeof input !== 'object') {
    const error = new Error('Request body is required');
    error.statusCode = 400;
    throw error;
  }

  const { jobDescription, masterResumeJson, options = {} } = input;

  if (!jobDescription || typeof jobDescription !== 'string' || !jobDescription.trim()) {
    const error = new Error('jobDescription is required and must be a non-empty string');
    error.statusCode = 400;
    throw error;
  }

  if (!masterResumeJson || typeof masterResumeJson !== 'object' || Array.isArray(masterResumeJson)) {
    const error = new Error('masterResumeJson is required and must be a non-null object');
    error.statusCode = 400;
    throw error;
  }

  return generateCoverLetter(jobDescription, masterResumeJson, {
    applicantName: options.applicantName || env.applicantName || undefined,
    company: options.company || undefined,
    role: options.role || undefined,
    tone: options.tone || undefined,
    apiKey: env.openAiApiKey,
    model: env.openAiModel
  });
}

module.exports = {
  generateCoverLetterService
};
