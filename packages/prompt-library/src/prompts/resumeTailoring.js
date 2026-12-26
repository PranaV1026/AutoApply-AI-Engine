'use strict';

/**
 * OpenAI JSON Schema for structured resume tailoring output.
 *
 * The output drives `resume_versions.content` and populates the LaTeX template.
 *
 * @type {Object}
 */
const RESUME_TAILORING_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description:
        'A 2–3 sentence professional summary written in first-person, tailored to the specific role. ' +
        'Lead with the applicant\'s most relevant experience, mention one or two key achievements, ' +
        'and close with what they bring to this particular position. No generic filler.',
    },
    skills: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Curated list of skills to feature prominently. Order them by relevance to the job description — ' +
        'must-have skills first, then nice-to-have, then transferable. Include only skills the applicant ' +
        'actually possesses (as listed in their master resume).',
    },
    experience: {
      type: 'array',
      description:
        'Work experience entries, each rewritten with bullet points that highlight achievements most ' +
        'relevant to the target job. Use strong action verbs, include metrics where available, and ' +
        'mirror keywords from the job description.',
      items: {
        type: 'object',
        properties: {
          company:    { type: 'string', description: 'Employer name — do not alter.' },
          title:      { type: 'string', description: 'Job title — do not alter.' },
          startDate:  { type: 'string', description: 'Start date string — do not alter.' },
          endDate:    { type: 'string', description: 'End date string or "Present" — do not alter.' },
          bullets: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Up to 5 achievement-focused bullet points per role, reordered and rewritten to ' +
              'maximise relevance to the target job description.',
          },
        },
        required: ['company', 'title', 'startDate', 'endDate', 'bullets'],
        additionalProperties: false,
      },
    },
    projects: {
      type: 'array',
      description:
        'Projects from the master resume that are most relevant to the job. ' +
        'Descriptions should be rewritten to surface keywords from the JD.',
      items: {
        type: 'object',
        properties: {
          name:        { type: 'string', description: 'Project name — do not alter.' },
          description: { type: 'string', description: 'Rewritten 1–3 sentence description.' },
          technologies:{
            type: 'array',
            items: { type: 'string' },
            description: 'Technologies used — include JD keywords where truthfully applicable.',
          },
          url: {
            type: 'string',
            description: 'Project URL or repository link — do not alter.',
          },
        },
        required: ['name', 'description', 'technologies'],
        additionalProperties: false,
      },
    },
  },
  required: ['summary', 'skills', 'experience', 'projects'],
  additionalProperties: false,
};

/**
 * Builds the OpenAI messages array for a resume tailoring request.
 *
 * @param {Object|string} masterResumeJson
 *   The applicant's full master resume, either as a parsed object or a JSON
 *   string. Must contain `skills`, `experience`, and `projects` arrays.
 * @param {string} jobDescription
 *   Full text of the target job posting.
 * @returns {Array<{role: string, content: string}>} OpenAI messages array.
 */
function getResumeTailoringPrompt(masterResumeJson, jobDescription) {
  if (!masterResumeJson) {
    throw new Error('getResumeTailoringPrompt: masterResumeJson is required.');
  }
  if (!jobDescription || typeof jobDescription !== 'string') {
    throw new Error('getResumeTailoringPrompt: jobDescription must be a non-empty string.');
  }

  const resumeStr =
    typeof masterResumeJson === 'string'
      ? masterResumeJson
      : JSON.stringify(masterResumeJson, null, 2);

  return [
    {
      role: 'system',
      content: `You are an elite resume writer and career coach specialising in software engineering roles.

Your task is to tailor a candidate's master resume JSON to a specific job description. You must:

1. Write a compelling 2–3 sentence professional summary that directly addresses the role's core requirements.
2. Reorder and curate the skills list so must-have skills from the JD appear first.
3. Rewrite experience bullet points to emphasise achievements most relevant to the target role — \
   use the STAR method (Situation, Task, Action, Result) where possible, and incorporate JD keywords \
   naturally. Do NOT invent facts, metrics, or experience that does not appear in the master resume.
4. Select and rewrite the most relevant projects; omit irrelevant ones. Again, do not fabricate details.
5. Mirror the exact phrasing of important keywords from the job description wherever truthful.

Constraints:
- Never hallucinate experience, skills, tools, or metrics not present in the master resume.
- Maintain all company names, job titles, and dates exactly as given.
- Return only the JSON object — no preamble, no explanation.`,
    },
    {
      role: 'user',
      content: `Tailor the following master resume JSON to the job description below. \
Return a JSON object that conforms to the provided schema.

--- MASTER RESUME JSON ---
${resumeStr}

--- JOB DESCRIPTION ---
${jobDescription.trim()}`,
    },
  ];
}

module.exports = { getResumeTailoringPrompt, RESUME_TAILORING_SCHEMA };
