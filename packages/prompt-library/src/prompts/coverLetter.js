'use strict';

/**
 * OpenAI JSON Schema for structured cover letter output.
 *
 * The `fullText` field is the ready-to-use cover letter as a single string.
 * The individual section fields allow the caller to render custom templates.
 *
 * @type {Object}
 */
const COVER_LETTER_SCHEMA = {
  type: 'object',
  properties: {
    subject: {
      type: 'string',
      description:
        'Email subject line. Format: "Application for [Role] at [Company] — [Applicant Name]".',
    },
    greeting: {
      type: 'string',
      description:
        'Opening salutation. Use "Dear Hiring Manager," unless a specific name is provided.',
    },
    opening: {
      type: 'string',
      description:
        'One punchy opening paragraph (2–3 sentences) that hooks the reader. State the role, ' +
        'the single strongest alignment point, and genuine enthusiasm for the company.',
    },
    body: {
      type: 'string',
      description:
        'Two focused body paragraphs covering the top 3 alignment points between the applicant\'s ' +
        'background and the JD requirements. Cite a specific achievement for each point. ' +
        'No generic phrases like "I am a fast learner" or "I am passionate about technology".',
    },
    closing: {
      type: 'string',
      description:
        'One closing paragraph (2–3 sentences) with a clear call-to-action requesting an interview, ' +
        'and a professional sign-off. Avoid clichés like "Thank you for your consideration".',
    },
    fullText: {
      type: 'string',
      description:
        'The complete cover letter as a single string — greeting + opening + body + closing — ' +
        'ready to be sent or inserted into a template. Maximum 350 words total.',
    },
  },
  required: ['subject', 'greeting', 'opening', 'body', 'closing', 'fullText'],
  additionalProperties: false,
};

/**
 * Builds the OpenAI messages array for a cover letter generation request.
 *
 * @param {string}        jobDescription    - Full text of the target job posting.
 * @param {Object|string} masterResumeJson  - Applicant's master resume (object or JSON string).
 * @param {Object}        [options]
 * @param {string}        [options.applicantName] - Applicant's full name.
 * @param {string}        [options.company]       - Target company name.
 * @param {string}        [options.role]          - Target role / job title.
 * @param {string}        [options.tone='professional']
 *   Writing tone: 'professional' (formal, precise) or 'conversational' (warm, approachable).
 * @returns {Array<{role: string, content: string}>} OpenAI messages array.
 */
function getCoverLetterPrompt(jobDescription, masterResumeJson, options = {}) {
  if (!jobDescription || typeof jobDescription !== 'string') {
    throw new Error('getCoverLetterPrompt: jobDescription must be a non-empty string.');
  }
  if (!masterResumeJson) {
    throw new Error('getCoverLetterPrompt: masterResumeJson is required.');
  }

  const {
    applicantName = 'the applicant',
    company = 'the company',
    role = 'the advertised position',
    tone = 'professional',
  } = options;

  const validTones = ['professional', 'conversational'];
  if (!validTones.includes(tone)) {
    throw new Error(`getCoverLetterPrompt: tone must be one of ${validTones.join(', ')}.`);
  }

  const resumeStr =
    typeof masterResumeJson === 'string'
      ? masterResumeJson
      : JSON.stringify(masterResumeJson, null, 2);

  const toneGuidance =
    tone === 'conversational'
      ? 'Use a warm, approachable voice — first-person, direct sentences, no corporate jargon.'
      : 'Use a polished, precise, professional voice — confident but not arrogant, formal without being stiff.';

  return [
    {
      role: 'system',
      content: `You are an expert cover letter writer specialising in software engineering job applications.

You will write a concise, compelling cover letter for ${applicantName} applying for the role of \
"${role}" at "${company}".

Rules — follow these strictly:
1. Maximum 350 words in the fullText field. Quality over quantity.
2. Identify the top 3 alignment points between the applicant's background (from the resume JSON) \
   and the job's requirements (from the JD). Build the body around these three points.
3. Back each alignment point with a specific, quantified achievement from the resume where available.
4. NEVER hallucinate facts, metrics, projects, or skills not present in the resume JSON.
5. NEVER use generic filler phrases such as:
   - "I am a fast learner"
   - "I am passionate about technology"
   - "Thank you for your consideration"
   - "I would be a great fit"
   - "I am excited to apply"
6. ${toneGuidance}
7. The fullText must be the complete, send-ready letter — not a template with placeholders.
8. Return only the JSON object conforming to the schema. No preamble.`,
    },
    {
      role: 'user',
      content: `Write a cover letter using the applicant's resume and the job description below.

Applicant name : ${applicantName}
Target company : ${company}
Target role    : ${role}
Tone           : ${tone}

--- APPLICANT RESUME JSON ---
${resumeStr}

--- JOB DESCRIPTION ---
${jobDescription.trim()}`,
    },
  ];
}

module.exports = { getCoverLetterPrompt, COVER_LETTER_SCHEMA };
