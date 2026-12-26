'use strict';

const { analyzeJobDescription } = require('../../../../services/jd-analyzer/src/analyzeJobDescription');
const { getPool } = require('../queue');

// ---------------------------------------------------------------------------
// Fit score heuristic
// ---------------------------------------------------------------------------

/**
 * Compute a fit score (0–100) from JD analysis results and optional candidate
 * skill context stored on the run.
 *
 * Scoring rules:
 *   - Base: 50
 *   - +5 per must_have_skill present in analysis.skills (max +30 → 6 skills)
 *   - +3 per matching tool in analysis.tools (max +20 → ~7 tools)
 *
 * "Present" is checked case-insensitively.
 *
 * @param {{ skills: string[], tools: string[] }} analysis
 * @param {{ mustHaveSkills?: string[], candidateTools?: string[] }} heuristic
 * @returns {{ score: number, skillsFound: string[], toolsFound: string[] }}
 */
function computeFitScore(analysis, heuristic) {
  const mustHave = (heuristic.mustHaveSkills || []).map((s) => s.toLowerCase());
  const candidateTools = (heuristic.candidateTools || []).map((t) => t.toLowerCase());

  const analysisSkills = (analysis.skills || []).map((s) => s.toLowerCase());
  const analysisTools = (analysis.tools || []).map((t) => t.toLowerCase());

  // Skills: how many must-have skills appear in the JD's required skills list.
  const skillsFound = mustHave.filter(
    (s) => analysisSkills.some((as) => as.includes(s) || s.includes(as))
  );
  const skillBonus = Math.min(skillsFound.length * 5, 30);

  // Tools: how many candidate tools are mentioned in the JD's tools list.
  const toolsFound = candidateTools.filter(
    (t) => analysisTools.some((at) => at.includes(t) || t.includes(at))
  );
  const toolBonus = Math.min(toolsFound.length * 3, 20);

  const score = Math.min(100, Math.max(0, 50 + skillBonus + toolBonus));

  return { score, skillsFound, toolsFound };
}

// ---------------------------------------------------------------------------
// Processor
// ---------------------------------------------------------------------------

/**
 * Handle an `analyze_jd` run.
 *
 * Expected `run.metadata`:
 *   {
 *     job_id: string|number,
 *     must_have_skills?: string[],  // optional — candidate must-have skills for scoring
 *     candidate_tools?: string[]    // optional — candidate tool stack for scoring
 *   }
 *
 * @param {object} run - automation_runs row
 * @returns {Promise<{ jobId: string|number, fitScore: number, skillsFound: string[] }>}
 */
async function processRun(run) {
  const metadata = run.metadata || {};
  const jobId = metadata.job_id;

  if (!jobId) {
    throw new Error('analyzeProcessor: run.metadata.job_id is required');
  }

  const pool = getPool();

  // Fetch job from DB.
  const jobResult = await pool.query(
    'SELECT id, description FROM jobs WHERE id = $1',
    [jobId]
  );

  if (jobResult.rows.length === 0) {
    throw new Error(`analyzeProcessor: job not found with id=${jobId}`);
  }

  const job = jobResult.rows[0];

  if (!job.description) {
    throw new Error(`analyzeProcessor: job id=${jobId} has no description to analyze`);
  }

  // Run AI analysis.
  const analysis = await analyzeJobDescription(job.description);

  // Compute fit score.
  const heuristic = {
    mustHaveSkills: metadata.must_have_skills || [],
    candidateTools: metadata.candidate_tools || []
  };
  const { score: fitScore, skillsFound, toolsFound } = computeFitScore(analysis, heuristic);

  // Keep analysis history. Consumers select the latest version.
  await pool.query(
    `INSERT INTO job_analysis
       (job_id, skills, tools, experience_level, keywords, fit_score)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      jobId,
      JSON.stringify(analysis.skills),
      JSON.stringify(analysis.tools),
      analysis.experienceLevel,
      JSON.stringify(analysis.keywords),
      fitScore
    ]
  );

  return {
    jobId,
    fitScore,
    skillsFound: [...skillsFound, ...toolsFound]
  };
}

module.exports = { process: processRun };
