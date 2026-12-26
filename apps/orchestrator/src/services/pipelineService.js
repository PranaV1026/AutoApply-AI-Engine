'use strict';

const path = require('path');
const fs = require('fs/promises');
const os = require('os');

const { LinkedInScraper } = require('../../../../services/scraper/linkedin/src/scraper');
const { NaukriScraper } = require('../../../../services/scraper/naukri/src/scraper');
const { normalizeJob } = require('../../../../services/normalizer/src/normalizeJob');
const { generateDedupKey, deduplicateJobs } = require('../../../../services/normalizer/src/dedup');
const { analyzeJobDescription } = require('../../../../services/jd-analyzer/src/analyzeJobDescription');
const { generateTailoredResume } = require('../../../../services/resume-generator/src/generateTailoredResume');
const { renderLatex } = require('../../../../services/resume-generator/src/renderLatex');
const { compileLatexToPdf } = require('../../../../services/pdf-compiler/src/compileLatexToPdf');
const { generateCoverLetter } = require('../../../../services/cover-letter-generator/src/generateCoverLetter');
const { applyToJob } = require('../../../../services/auto-apply/src/applyToJob');
const { env } = require('../config/env');

const ARTIFACTS_DIR = process.env.ARTIFACTS_PATH
  ? path.resolve(process.env.ARTIFACTS_PATH)
  : path.resolve(process.cwd(), 'artifacts');

/**
 * Scrape raw jobs from the requested source.
 *
 * @param {'linkedin'|'naukri'} source
 * @param {string|undefined} searchUrl
 * @param {number} maxJobs
 * @returns {Promise<object[]>}
 */
async function scrapeJobs(source, searchUrl, maxJobs) {
  const headless = env.headless !== false;
  const delayMinMs = env.delayMinMs || 600;
  const delayMaxMs = env.delayMaxMs || 1800;

  if (source === 'linkedin') {
    const config = {
      searchUrl: searchUrl || process.env.LINKEDIN_SEARCH_URL || '',
      headless,
      maxJobs,
      timeoutMs: 30000,
      maxRetries: 3,
      retryDelayMs: 1500
    };
    const scraper = new LinkedInScraper(config);
    await scraper.init();
    try {
      return await scraper.scrapeJobs();
    } finally {
      await scraper.close().catch(() => {});
    }
  }

  if (source === 'naukri') {
    const config = {
      searchUrl: searchUrl || process.env.NAUKRI_SEARCH_URL || 'https://www.naukri.com/jobs',
      headless,
      maxJobs,
      timeoutMs: 30000,
      maxRetries: 3,
      retryDelayMs: 2000,
      delayMinMs,
      delayMaxMs
    };
    const scraper = new NaukriScraper(config);
    await scraper.init();
    try {
      return await scraper.scrapeJobs();
    } finally {
      await scraper.close().catch(() => {});
    }
  }

  throw new Error(`Unknown source: ${source}`);
}

/**
 * Normalize and deduplicate raw scraped jobs.
 * Jobs that fail normalization are logged and skipped.
 *
 * @param {object[]} rawJobs
 * @param {string} source
 * @returns {object[]}
 */
function normalizeAndDedup(rawJobs, source) {
  const normalized = [];
  for (const raw of rawJobs) {
    try {
      const job = normalizeJob({ ...raw, url: raw.url || raw.applyLink, source: raw.source || source });
      const dedupKey = generateDedupKey(job);
      normalized.push({ ...job, dedupKey });
    } catch (err) {
      console.warn('[pipeline] normalizeJob skipped:', err.message);
    }
  }
  return deduplicateJobs(normalized);
}

/**
 * Run the full end-to-end pipeline.
 *
 * @param {{
 *   source: 'linkedin' | 'naukri',
 *   searchUrl?: string,
 *   masterResumeJson: object,
 *   fitScoreThreshold?: number,
 *   autoApply?: boolean,
 *   applicantName?: string,
 *   applicantEmail?: string,
 *   maxJobs?: number
 * }} input
 * @returns {Promise<{
 *   totalScraped: number,
 *   analyzed: number,
 *   docsGenerated: number,
 *   applied: number,
 *   errors: string[],
 *   jobs: object[]
 * }>}
 */
async function runPipeline(input) {
  const {
    source,
    searchUrl,
    masterResumeJson,
    fitScoreThreshold = 60,
    autoApply = false,
    applicantName = env.applicantName || '',
    applicantEmail = env.applicantEmail || '',
    maxJobs = 10
  } = input;

  const errors = [];
  const results = [];

  // Ensure artifacts directory exists
  await fs.mkdir(ARTIFACTS_DIR, { recursive: true });

  // ---- Step 1: Scrape jobs ----
  let rawJobs = [];
  try {
    rawJobs = await scrapeJobs(source, searchUrl, maxJobs);
  } catch (err) {
    errors.push(`Scraping failed: ${err.message}`);
    return { totalScraped: 0, analyzed: 0, docsGenerated: 0, applied: 0, errors, jobs: [] };
  }

  // ---- Step 2: Normalize + dedup ----
  const jobs = normalizeAndDedup(rawJobs, source);
  const totalScraped = jobs.length;

  let analyzed = 0;
  let docsGenerated = 0;
  let applied = 0;

  // ---- Step 3-9: Per-job processing ----
  for (const job of jobs) {
    const jobResult = {
      jobId: job.sourceJobId || null,
      title: job.title,
      company: job.company,
      source: job.source,
      url: job.url,
      fitScore: null,
      resumePath: null,
      pdfPath: null,
      coverLetter: null,
      applied: false,
      error: null
    };

    try {
      // ---- Step 3: Analyze JD ----
      if (!job.description) {
        jobResult.error = 'No description available for analysis';
        results.push(jobResult);
        continue;
      }

      let analysis;
      try {
        analysis = await analyzeJobDescription(job.description, {
          apiKey: env.openAiApiKey,
          model: env.openAiModel
        });
        analyzed += 1;
      } catch (err) {
        errors.push(`JD analysis failed for "${job.title}": ${err.message}`);
        jobResult.error = `Analysis failed: ${err.message}`;
        results.push(jobResult);
        continue;
      }

      // ---- Step 4: Filter by fit score ----
      // Since analyzeJobDescription doesn't return fitScore, we derive a simple
      // heuristic: count keyword overlaps with the master resume JSON text.
      const resumeText = JSON.stringify(masterResumeJson).toLowerCase();
      const matchedKeywords = (analysis.keywords || []).filter(
        (kw) => resumeText.includes(kw.toLowerCase())
      );
      const fitScore = analysis.keywords && analysis.keywords.length > 0
        ? Math.round((matchedKeywords.length / analysis.keywords.length) * 100)
        : 0;

      jobResult.fitScore = fitScore;

      if (fitScore < fitScoreThreshold) {
        results.push(jobResult);
        continue;
      }

      // ---- Step 5: Generate tailored resume ----
      let tailoredContent;
      try {
        tailoredContent = await generateTailoredResume(masterResumeJson, job.description, {
          apiKey: env.openAiApiKey,
          model: env.openAiModel
        });
      } catch (err) {
        errors.push(`Resume generation failed for "${job.title}": ${err.message}`);
        jobResult.error = `Resume generation failed: ${err.message}`;
        results.push(jobResult);
        continue;
      }

      // ---- Step 6: Render LaTeX ----
      const jobSlug = `${job.company}-${job.title}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 60);
      const texPath = path.join(ARTIFACTS_DIR, `${jobSlug}.tex`);
      const pdfOutputDir = ARTIFACTS_DIR;

      try {
        const renderResult = renderLatex(masterResumeJson, tailoredContent, texPath);
        jobResult.resumePath = renderResult.texPath;
      } catch (err) {
        errors.push(`LaTeX render failed for "${job.title}": ${err.message}`);
        jobResult.error = `LaTeX render failed: ${err.message}`;
        results.push(jobResult);
        continue;
      }

      // ---- Step 7: Generate cover letter ----
      let coverLetter;
      try {
        coverLetter = await generateCoverLetter(job.description, masterResumeJson, {
          applicantName: applicantName || undefined,
          company: job.company,
          role: job.title,
          apiKey: env.openAiApiKey,
          model: env.openAiModel
        });
        jobResult.coverLetter = coverLetter;
      } catch (err) {
        errors.push(`Cover letter failed for "${job.title}": ${err.message}`);
        // Not fatal — continue to PDF compilation
      }

      // ---- Step 8: Compile PDF ----
      let pdfPath;
      try {
        const compileResult = await compileLatexToPdf(texPath, {
          outputDir: pdfOutputDir,
          timeoutMs: 60000,
          runs: 1
        });
        pdfPath = compileResult.pdfPath;
        jobResult.pdfPath = pdfPath;
        docsGenerated += 1;
      } catch (err) {
        errors.push(`PDF compilation failed for "${job.title}": ${err.message}`);
        jobResult.error = `PDF compilation failed: ${err.message}`;
        results.push(jobResult);
        continue;
      }

      // ---- Step 9: Auto-apply ----
      if (autoApply && applicantName && applicantEmail && pdfPath && job.url) {
        try {
          const applyResult = await applyToJob({
            jobUrl: job.url,
            applicantName,
            applicantEmail,
            resumePdfPath: pdfPath,
            headless: env.headless,
            delayMinMs: env.delayMinMs,
            delayMaxMs: env.delayMaxMs
          });
          if (applyResult.success) {
            applied += 1;
            jobResult.applied = true;
          } else {
            errors.push(`Auto-apply failed for "${job.title}": ${applyResult.error || 'Unknown error'}`);
          }
        } catch (err) {
          errors.push(`Auto-apply error for "${job.title}": ${err.message}`);
        }
      }
    } catch (err) {
      errors.push(`Unexpected error for "${job.title}": ${err.message}`);
      jobResult.error = err.message;
    }

    results.push(jobResult);
  }

  return {
    totalScraped,
    analyzed,
    docsGenerated,
    applied,
    errors,
    jobs: results
  };
}

module.exports = {
  runPipeline
};
