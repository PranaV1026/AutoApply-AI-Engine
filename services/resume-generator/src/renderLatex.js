'use strict';

const fs = require('fs');
const path = require('path');
const { mkdirSync } = require('fs');

const TEMPLATE_PATH = path.resolve(__dirname, '../templates/classic.tex');

// ---------------------------------------------------------------------------
// LaTeX escaping
// ---------------------------------------------------------------------------

/**
 * Escape all LaTeX special characters in a string.
 * Order matters: backslash must be replaced first.
 *
 * @param {string} str
 * @returns {string}
 */
function escapeLatex(str) {
  if (str == null) return '';
  return String(str)
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

// ---------------------------------------------------------------------------
// Section formatters
// ---------------------------------------------------------------------------

/**
 * Build the LaTeX block for the Experience section.
 *
 * Strategy for tailored bullets:
 *   - The most recent job (index 0) receives as many tailored bullets as
 *     possible.  Remaining jobs fall back to their original bullets.
 *   - If there are multiple jobs, tailored bullets are redistributed
 *     proportionally: each job receives Math.round(total * weight) bullets,
 *     where weight = originalBullets.length / totalOriginal.
 *
 * @param {Array<{company:string, title:string, start:string, end:string, location?:string, bullets:string[]}>} experience
 * @param {string[]} tailoredBullets - flat array of AI-generated bullets
 * @returns {string}
 */
function formatExperienceItems(experience, tailoredBullets) {
  if (!Array.isArray(experience) || experience.length === 0) {
    return '\\textit{No experience listed.}';
  }

  const hasTailored = Array.isArray(tailoredBullets) && tailoredBullets.length > 0;

  // Compute per-job bullet allocation when tailored bullets are available.
  let allocations = [];
  if (hasTailored && experience.length === 1) {
    allocations = [tailoredBullets.length];
  } else if (hasTailored) {
    const totalOriginal = experience.reduce((sum, job) => sum + (job.bullets || []).length, 0);

    if (totalOriginal === 0) {
      // No original bullets anywhere — give all tailored to first job.
      allocations = experience.map((_, i) => (i === 0 ? tailoredBullets.length : 0));
    } else {
      let remaining = tailoredBullets.length;
      allocations = experience.map((job, i) => {
        if (i === experience.length - 1) {
          // Last job gets whatever is left to avoid rounding drift.
          return Math.max(0, remaining);
        }
        const weight = (job.bullets || []).length / totalOriginal;
        const alloc = Math.round(tailoredBullets.length * weight);
        remaining -= alloc;
        return alloc;
      });
    }
  }

  let tailoredOffset = 0;

  const blocks = experience.map((job, i) => {
    const company = escapeLatex(job.company || '');
    const title = escapeLatex(job.title || '');
    const start = escapeLatex(job.start || '');
    const end = escapeLatex(job.end || 'Present');
    const location = escapeLatex(job.location || '');
    const dateRange = `${start} -- ${end}`;

    let bullets;
    if (hasTailored) {
      const count = allocations[i] || 0;
      const slice = tailoredBullets.slice(tailoredOffset, tailoredOffset + count);
      tailoredOffset += count;
      // Fall back to original if no tailored bullets allocated for this job.
      bullets = slice.length > 0 ? slice : (job.bullets || []);
    } else {
      bullets = job.bullets || [];
    }

    const bulletLines = bullets
      .map((b) => `  \\resumeItem{${escapeLatex(b)}}`)
      .join('\n');

    const itemList = bulletLines.trim()
      ? `\\resumeItemList{\n${bulletLines}\n}`
      : '';

    return `\\resumeSubheading{${company}}{${dateRange}}{${title}}{${location}}\n${itemList}`;
  });

  return blocks.join('\n\n');
}

/**
 * Build the LaTeX block for the Projects section.
 *
 * Tailored project bullets are distributed across projects proportionally
 * (same strategy as experience).  If a project has no matching tailored
 * bullets, its original bullets are used.
 *
 * @param {Array<{name:string, description?:string, url?:string, bullets:string[]}>} projects
 * @param {string[]} tailoredBullets
 * @returns {string}
 */
function formatProjectItems(projects, tailoredBullets) {
  if (!Array.isArray(projects) || projects.length === 0) {
    return '\\textit{No projects listed.}';
  }

  const hasTailored = Array.isArray(tailoredBullets) && tailoredBullets.length > 0;

  let allocations = [];
  if (hasTailored && projects.length === 1) {
    allocations = [tailoredBullets.length];
  } else if (hasTailored) {
    const totalOriginal = projects.reduce((sum, p) => sum + (p.bullets || []).length, 0);

    if (totalOriginal === 0) {
      allocations = projects.map((_, i) => (i === 0 ? tailoredBullets.length : 0));
    } else {
      let remaining = tailoredBullets.length;
      allocations = projects.map((p, i) => {
        if (i === projects.length - 1) return Math.max(0, remaining);
        const weight = (p.bullets || []).length / totalOriginal;
        const alloc = Math.round(tailoredBullets.length * weight);
        remaining -= alloc;
        return alloc;
      });
    }
  }

  let tailoredOffset = 0;

  const blocks = projects.map((project, i) => {
    const name = escapeLatex(project.name || '');
    // Strip protocol from URL so the template's href prefix works cleanly.
    const rawUrl = (project.url || '').replace(/^https?:\/\//, '');
    const url = escapeLatex(rawUrl);

    let bullets;
    if (hasTailored) {
      const count = allocations[i] || 0;
      const slice = tailoredBullets.slice(tailoredOffset, tailoredOffset + count);
      tailoredOffset += count;
      bullets = slice.length > 0 ? slice : (project.bullets || []);
    } else {
      bullets = project.bullets || [];
    }

    const bulletLines = bullets
      .map((b) => `  \\resumeItem{${escapeLatex(b)}}`)
      .join('\n');

    const itemList = bulletLines.trim()
      ? `\\resumeItemList{\n${bulletLines}\n}`
      : '';

    return `\\resumeProjectHeading{${name}}{${url}}\n${itemList}`;
  });

  return blocks.join('\n\n');
}

/**
 * Build the LaTeX block for the Education section.
 *
 * @param {Array<{institution:string, degree:string, year:string, gpa?:string|number}>} education
 * @returns {string}
 */
function formatEducationItems(education) {
  if (!Array.isArray(education) || education.length === 0) {
    return '\\textit{No education listed.}';
  }

  return education.map((edu) => {
    const institution = escapeLatex(edu.institution || '');
    const degree = escapeLatex(edu.degree || '');
    const year = escapeLatex(String(edu.year || ''));
    const gpa = edu.gpa ? ` \\textit{GPA: ${escapeLatex(String(edu.gpa))}}` : '';

    // \resumeSubheading{Institution}{Year}{Degree + optional GPA}{}
    return `\\resumeSubheading{${institution}}{${year}}{${degree}${gpa}}{}`;
  }).join('\n\n');
}

// ---------------------------------------------------------------------------
// Main render function
// ---------------------------------------------------------------------------

/**
 * Render a tailored LaTeX resume .tex file from a master resume JSON and
 * AI-generated tailored content.
 *
 * @param {object} masterResumeJson
 * @param {{skills:string[], experience:string[], projects:string[], summary?:string}} tailoredContent
 * @param {string} outputPath - absolute or relative path for the .tex output
 * @returns {{ texPath: string, sections: { name: string, skills: number, experienceCount: number, projectCount: number } }}
 */
function renderLatex(masterResumeJson, tailoredContent, outputPath) {
  if (!masterResumeJson || typeof masterResumeJson !== 'object') {
    throw new Error('masterResumeJson must be a non-null object');
  }
  if (!tailoredContent || typeof tailoredContent !== 'object') {
    throw new Error('tailoredContent must be a non-null object');
  }
  if (!outputPath || typeof outputPath !== 'string') {
    throw new Error('outputPath must be a non-empty string');
  }

  const resolvedOutput = path.resolve(outputPath);

  // Load template.
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(`LaTeX template not found: ${TEMPLATE_PATH}`);
  }
  let template = fs.readFileSync(TEMPLATE_PATH, 'utf8');

  // -------------------------------------------------------------------------
  // Personal information
  // -------------------------------------------------------------------------
  const personal = masterResumeJson.personal || {};
  const name = escapeLatex(personal.name || '');
  const email = escapeLatex(personal.email || '');
  const phone = escapeLatex(personal.phone || '');
  const location = escapeLatex(personal.location || '');

  // Optional fields — strip protocol so the template \href prefix works.
  const linkedin = personal.linkedin
    ? escapeLatex(personal.linkedin.replace(/^https?:\/\//, ''))
    : '';
  const github = personal.github
    ? escapeLatex(personal.github.replace(/^https?:\/\//, ''))
    : '';

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  const summary = escapeLatex(
    (tailoredContent.summary || masterResumeJson.summary || '').trim()
  );

  // -------------------------------------------------------------------------
  // Skills — join with $|$ separator for an inline pipe-delimited list.
  // -------------------------------------------------------------------------
  const skills = Array.isArray(tailoredContent.skills) ? tailoredContent.skills : [];
  const skillsList = skills.map(escapeLatex).join(' $|$ ');

  // -------------------------------------------------------------------------
  // Experience, Projects, Education
  // -------------------------------------------------------------------------
  const experienceLatex = formatExperienceItems(
    masterResumeJson.experience,
    tailoredContent.experience
  );

  const projectsLatex = formatProjectItems(
    masterResumeJson.projects,
    tailoredContent.projects
  );

  const educationLatex = formatEducationItems(masterResumeJson.education);

  // -------------------------------------------------------------------------
  // Template substitution — handle optional LinkedIn / GitHub gracefully.
  // -------------------------------------------------------------------------

  // For the contact line: if linkedin/github are empty, remove the
  // $\,\cdot\,$ separator and the href so the line stays clean.
  // We do this by building the optional contact fragments here and embedding
  // them directly, then replacing the \ifx…\fi guards entirely.
  const linkedinFragment = linkedin
    ? `$\\,\\cdot\\,$\\href{https://${linkedin}}{${linkedin}}`
    : '';
  const githubFragment = github
    ? `$\\,\\cdot\\,$\\href{https://${github}}{${github}}`
    : '';

  template = template
    .replace(/\{\{NAME\}\}/g, name)
    .replace(/\{\{EMAIL\}\}/g, email)
    .replace(/\{\{PHONE\}\}/g, phone)
    .replace(/\{\{LOCATION\}\}/g, location)
    .replace(/\{\{SUMMARY\}\}/g, summary)
    .replace(/\{\{SKILLS_LIST\}\}/g, skillsList)
    .replace(/\{\{EXPERIENCE_ITEMS\}\}/g, experienceLatex)
    .replace(/\{\{PROJECTS_ITEMS\}\}/g, projectsLatex)
    .replace(/\{\{EDUCATION_ITEMS\}\}/g, educationLatex);

  // Replace the optional contact fragments produced by the \ifx guards.
  // The template's contact block uses literal {{LINKEDIN}} and {{GITHUB}}
  // inside \ifx tests; replace them with computed fragments and strip the
  // surrounding \ifx…\fi structure entirely.
  template = template
    // Remove \ifx\linkedinval\empty...\fi block and the duplicate href/macro lines
    .replace(
      /\s*% LinkedIn.*?\\fi\s*/s,
      linkedin ? `\n  ${linkedinFragment}` : '\n'
    )
    .replace(
      /\s*% GitHub.*?\\fi\s*/s,
      github ? `\n  ${githubFragment}` : '\n'
    )
    // Remove the \def\linkedinval and \def\githubval lines (only used in template preview).
    .replace(/^\\def\\(?:linkedinval|githubval)\{.*\}\s*$/gm, '')
    // Clean up any remaining raw {{LINKEDIN}} / {{GITHUB}} placeholders.
    .replace(/\{\{LINKEDIN\}\}/g, linkedin)
    .replace(/\{\{GITHUB\}\}/g, github);

  // -------------------------------------------------------------------------
  // Write output
  // -------------------------------------------------------------------------
  mkdirSync(path.dirname(resolvedOutput), { recursive: true });
  fs.writeFileSync(resolvedOutput, template, 'utf8');

  return {
    texPath: resolvedOutput,
    sections: {
      name: personal.name || '',
      skills: skills.length,
      experienceCount: Array.isArray(masterResumeJson.experience)
        ? masterResumeJson.experience.length
        : 0,
      projectCount: Array.isArray(masterResumeJson.projects)
        ? masterResumeJson.projects.length
        : 0
    }
  };
}

module.exports = {
  renderLatex,
  escapeLatex,
  formatExperienceItems,
  formatProjectItems,
  formatEducationItems
};
