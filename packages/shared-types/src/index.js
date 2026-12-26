'use strict';

/**
 * @module @autoapply/shared-types
 *
 * This module exports JSDoc typedef stubs and domain constants that other
 * packages import for documentation, IntelliSense, and runtime validation.
 * No TypeScript — every type is expressed purely through JSDoc.
 */

// ---------------------------------------------------------------------------
// Domain constants
// ---------------------------------------------------------------------------

/**
 * All valid lifecycle statuses for an Application record.
 * @type {string[]}
 */
const APPLICATION_STATUSES = [
  'draft',
  'ready',
  'applied',
  'interview',
  'rejected',
  'offer',
];

/**
 * All valid run_type values for an AutomationRun record.
 * @type {string[]}
 */
const RUN_TYPES = [
  'scrape_linkedin',
  'scrape_naukri',
  'analyze_jd',
  'generate_docs',
  'compile_pdf',
  'auto_apply',
  'pipeline_full',
];

// ---------------------------------------------------------------------------
// JSDoc typedefs (no runtime value — purely for documentation & IDE support)
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} JobPosting
 * Canonical normalised job posting stored in the `jobs` table.
 *
 * @property {number}      id           - Auto-incremented primary key.
 * @property {string}      source       - Origin platform: 'linkedin' | 'naukri'.
 * @property {string|null} sourceJobId  - Platform's own job identifier.
 * @property {string}      url          - Canonical URL of the job posting.
 * @property {string}      title        - Job title.
 * @property {string}      company      - Hiring company name.
 * @property {string|null} location     - Job location (city, remote, etc.).
 * @property {string|null} description  - Full job description text.
 * @property {Date|null}   postedAt     - When the job was originally posted.
 * @property {Date}        scrapedAt    - When the scraper ingested the posting.
 * @property {string|null} dedupKey     - SHA-256 hex hash used for deduplication.
 */

/**
 * @typedef {Object} RawJobEvent
 * Raw event emitted by a scraper before normalisation.
 *
 * @property {string}      source       - Origin platform: 'linkedin' | 'naukri'.
 * @property {string|null} sourceJobId  - Platform's own job identifier.
 * @property {string}      url          - URL of the job posting.
 * @property {string}      title        - Job title as scraped.
 * @property {string}      company      - Company name as scraped.
 * @property {string|null} location     - Location as scraped.
 * @property {string|null} description  - Description text as scraped.
 * @property {Date|null}   postedAt     - Posting date parsed from the page.
 * @property {Object}      rawData      - Original unmodified scraper payload.
 */

/**
 * @typedef {Object} JobAnalysis
 * LLM-generated analysis of a job description, linked to a JobPosting.
 *
 * @property {number}   jobId              - Foreign key to jobs.id.
 * @property {number}   fitScore           - 0–100 relevance score.
 * @property {string|null} experienceLevel - e.g. 'junior' | 'mid' | 'senior'.
 * @property {string[]} skills             - All skills extracted from the JD.
 * @property {string[]} tools              - Tools / technologies mentioned.
 * @property {string[]} keywords           - Important keywords for ATS.
 * @property {string[]} mustHaveSkills     - Non-negotiable requirements.
 * @property {string[]} niceToHaveSkills   - Preferred but not required skills.
 * @property {string[]} missingSkills      - Skills the applicant lacks.
 * @property {string[]} tailoringGuidance  - Actionable resume tailoring tips.
 * @property {string|null} modelVersion    - The LLM model identifier used.
 */

/**
 * @typedef {Object} ResumeVersion
 * A single compiled version of the applicant's resume for a given job.
 *
 * @property {number}      id             - Auto-incremented primary key.
 * @property {number|null} jobId          - Associated job, if targeted.
 * @property {string|null} texPath        - Path to the source .tex file.
 * @property {string|null} pdfPath        - Path to the compiled .pdf file.
 * @property {Object}      content        - Structured content: {skills, experience, projects}.
 * @property {number}      version        - Monotonic version counter (starts at 1).
 * @property {string}      compileStatus  - 'pending' | 'success' | 'failed'.
 * @property {string|null} compileLog     - stdout/stderr from the LaTeX compiler.
 */

/**
 * @typedef {Object} CoverLetter
 * A generated cover letter associated with a job application.
 *
 * @property {number}      id      - Auto-incremented primary key.
 * @property {number|null} jobId   - Associated job.
 * @property {string}      content - Cover letter body text.
 * @property {string}      format  - Output format: 'markdown' | 'plaintext' | 'html'.
 */

/**
 * @typedef {Object} Application
 * Tracks the full lifecycle of a job application.
 *
 * @property {number}      id               - Auto-incremented primary key.
 * @property {number}      jobId            - Associated job (required).
 * @property {number|null} resumeVersionId  - Resume used for this application.
 * @property {number|null} coverLetterId    - Cover letter used for this application.
 * @property {string}      status           - One of APPLICATION_STATUSES.
 * @property {Date|null}   appliedAt        - When the application was submitted.
 * @property {string}      source           - 'manual' | 'auto'.
 * @property {string|null} notes            - Free-text notes.
 */

/**
 * @typedef {Object} AutomationRun
 * Audit record for every pipeline execution.
 *
 * @property {number}      id             - Auto-incremented primary key.
 * @property {string}      runType        - One of RUN_TYPES.
 * @property {string}      status         - 'pending' | 'running' | 'completed' | 'failed'.
 * @property {number|null} jobId          - Associated job, if applicable.
 * @property {number|null} applicationId  - Associated application, if applicable.
 * @property {string|null} errorMessage   - Error detail when status is 'failed'.
 * @property {Object|null} metadata       - Arbitrary run-specific data.
 * @property {Date}        startedAt      - When the run was initiated.
 * @property {Date|null}   completedAt    - When the run finished (success or failure).
 */

// ---------------------------------------------------------------------------
// Stub objects — importable placeholders (no real data, just type anchors)
// ---------------------------------------------------------------------------

/** @type {JobPosting} */
const JobPosting = {};

/** @type {RawJobEvent} */
const RawJobEvent = {};

/** @type {JobAnalysis} */
const JobAnalysis = {};

/** @type {ResumeVersion} */
const ResumeVersion = {};

/** @type {CoverLetter} */
const CoverLetter = {};

/** @type {Application} */
const Application = {};

/** @type {AutomationRun} */
const AutomationRun = {};

module.exports = {
  // Constants
  APPLICATION_STATUSES,
  RUN_TYPES,

  // Type stubs (for JSDoc / IDE tooling)
  JobPosting,
  RawJobEvent,
  JobAnalysis,
  ResumeVersion,
  CoverLetter,
  Application,
  AutomationRun,
};
