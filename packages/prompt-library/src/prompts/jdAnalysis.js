'use strict';

/**
 * OpenAI JSON Schema for structured JD analysis output.
 *
 * Maps to the `job_analysis` table columns (minus fit_score and missing_skills,
 * which are computed post-analysis using the applicant's master resume).
 *
 * @type {Object}
 */
const JD_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    skills: {
      type: 'array',
      items: { type: 'string' },
      description:
        'All technical and soft skills explicitly mentioned or strongly implied by the job description.',
    },
    tools: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Specific tools, frameworks, platforms, or technologies referenced in the job description (e.g. React, PostgreSQL, Kubernetes).',
    },
    experienceLevel: {
      type: 'string',
      enum: ['internship', 'entry', 'junior', 'mid', 'senior', 'staff', 'principal', 'lead', 'manager', 'director', 'executive'],
      description:
        'The experience level implied by the job posting. Choose the single best-fit value from the enum.',
    },
    keywords: {
      type: 'array',
      items: { type: 'string' },
      description:
        'High-value ATS keywords drawn directly from the job description — titles, domain terms, methodologies, and certifications.',
    },
    mustHaveSkills: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Skills listed as required, mandatory, or essential. These are non-negotiable for the role.',
    },
    niceToHaveSkills: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Skills listed as preferred, a plus, or beneficial but not explicitly required.',
    },
  },
  required: [
    'skills',
    'tools',
    'experienceLevel',
    'keywords',
    'mustHaveSkills',
    'niceToHaveSkills',
  ],
  additionalProperties: false,
};

/**
 * Builds the OpenAI messages array for a job-description analysis request.
 *
 * The system message instructs the model to act as an expert technical
 * recruiter. The user message contains the raw job description. The caller
 * should pass the returned array directly to `openai.chat.completions.create`
 * with `response_format: { type: 'json_schema', json_schema: { ... } }`.
 *
 * @param {string} jobDescription - Full text of the job posting.
 * @returns {Array<{role: string, content: string}>} OpenAI messages array.
 */
function getJdAnalysisPrompt(jobDescription) {
  if (!jobDescription || typeof jobDescription !== 'string') {
    throw new Error('getJdAnalysisPrompt: jobDescription must be a non-empty string.');
  }

  return [
    {
      role: 'system',
      content: `You are an expert technical recruiter and resume strategist with deep knowledge \
of software engineering hiring across all levels.

Your task is to analyse the provided job description and extract structured information \
that will be used to tailor a candidate's resume and cover letter.

Guidelines:
- Be exhaustive: extract every skill, tool, and keyword present in the JD, even if implied.
- Separate "must-have" (required/mandatory/essential) from "nice-to-have" (preferred/plus/beneficial).
- "tools" should list concrete technologies (e.g. "React", "AWS Lambda", "dbt"), not abstract \
  skills like "communication".
- "keywords" should be ATS-optimised: exact phrases from the JD that an applicant should mirror \
  verbatim where truthful.
- Infer the experience level from context (years of experience, seniority mentions, scope of \
  responsibilities). Pick only one value.
- Return valid JSON that conforms exactly to the provided schema. No explanatory text outside \
  the JSON object.`,
    },
    {
      role: 'user',
      content: `Analyse the following job description and return a JSON object conforming to the schema.

--- JOB DESCRIPTION START ---
${jobDescription.trim()}
--- JOB DESCRIPTION END ---`,
    },
  ];
}

module.exports = { getJdAnalysisPrompt, JD_ANALYSIS_SCHEMA };
