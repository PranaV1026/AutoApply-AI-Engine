'use strict';

const { getJdAnalysisPrompt, JD_ANALYSIS_SCHEMA }         = require('./prompts/jdAnalysis');
const { getResumeTailoringPrompt, RESUME_TAILORING_SCHEMA } = require('./prompts/resumeTailoring');
const { getCoverLetterPrompt, COVER_LETTER_SCHEMA }         = require('./prompts/coverLetter');

module.exports = {
  getJdAnalysisPrompt,
  JD_ANALYSIS_SCHEMA,
  getResumeTailoringPrompt,
  RESUME_TAILORING_SCHEMA,
  getCoverLetterPrompt,
  COVER_LETTER_SCHEMA,
};
