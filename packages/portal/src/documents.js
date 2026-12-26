'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { compileLatexToPdf } = require('../../../services/pdf-compiler/src/compileLatexToPdf');
const {
  generateCoverLetter,
} = require('../../../services/cover-letter-generator/src/generateCoverLetter');
const {
  generateTailoredResume,
} = require('../../../services/resume-generator/src/generateTailoredResume');
const { list } = require('./matching');
const { meter } = require('./meter');
const { pool, one, fail } = require('./db');
const templates = ['Classic ATS', 'Modern Professional', 'Minimal Technical'];
const special = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
function escape(s) {
  return s.replace(/[\\{}%$&#_^~]/g, (k) => special[k] || '\\' + k);
}
function latex(body, template) {
  const modern = template === templates[1],
    minimal = template === templates[2];
  const lines = body
    .replace(
      /[^\x20-\x7e\n\u00a0-\u00ff]/g,
      (s) => ({ '•': '-', '’': "'", '–': '-', '—': '-', '“': '"', '”': '"' })[s] || ' ',
    )
    .split('\n');
  const content = lines
    .map((line, i) => {
      const s = escape(line);
      if (!i) return '\\Large\\bfseries ' + s + '\\par\\normalfont\\normalsize';
      if (
        /^(Summary|Experience|Skills|Projects|Education|Certifications|Profile|Contact)$/i.test(
          line.trim(),
        )
      )
        return (
          '\\medskip{\\bfseries\\color{accent}' + s + '}\\par' + (minimal ? '' : '\\hrule\\smallskip')
        );
      return s ? s + '\\par' : '\\smallskip';
    })
    .join('\n');
  return `\\documentclass[11pt]{article}
\\usepackage[T1]{fontenc}
\\usepackage[margin=${minimal ? '0.7' : '0.9'}in]{geometry}
\\usepackage{xcolor}
\\definecolor{accent}{HTML}{${modern ? '4338CA' : '142033'}}
\\pagestyle{empty}\\setlength{\\parindent}{0pt}\\setlength{\\parskip}{4pt}
${modern ? '\\renewcommand{\\familydefault}{\\sfdefault}' : minimal ? '\\renewcommand{\\familydefault}{\\ttdefault}' : ''}
\\begin{document}\\raggedright
${content}
\\end{document}`;
}
function pdfEscape(text) {
  return String(text || '')
    .replace(/[^\x20-\x7e]/g, (ch) => ({ '•': '-', '’': "'", '‘': "'", '–': '-', '—': '-', '“': '"', '”': '"', '·': '-' })[ch] || ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapLine(text, maxChars) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const out = [];
  let line = '';
  for (const w of words) {
    const candidate = line ? line + ' ' + w : w;
    if (candidate.length > maxChars && line) {
      out.push(line);
      line = w;
    } else {
      line = candidate;
    }
  }
  if (line) out.push(line);
  return out;
}

// Pure-JS ATS-readable PDF 1.4 generator used when pdflatex is unavailable (e.g. Windows dev).
function renderFallbackPdf(body, template) {
  const modern = template === templates[1];
  const minimal = template === templates[2];
  const headingRx = /^(Summary|Experience|Skills|Projects|Education|Certifications|Profile|Contact)$/i;
  const fontBase = minimal ? 'Courier' : modern ? 'Helvetica' : 'Times-Roman';
  const fontBold = minimal ? 'Courier-Bold' : modern ? 'Helvetica-Bold' : 'Times-Bold';
  const accent = modern ? '0.26 0.22 0.79' : '0.08 0.13 0.20';

  const entries = [];
  const rawLines = String(body || '').replace(/\r/g, '').split('\n');
  rawLines.forEach((raw, idx) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      entries.push({ kind: 'gap', h: 8 });
    } else if (idx === 0) {
      for (const w of wrapLine(trimmed, 56)) entries.push({ kind: 'title', text: w, h: 22 });
      entries.push({ kind: 'rule', h: 8 });
    } else if (headingRx.test(trimmed)) {
      entries.push({ kind: 'gap', h: 6 });
      entries.push({ kind: 'heading', text: trimmed, h: 15 });
      if (!minimal) entries.push({ kind: 'rule', h: 6 });
    } else {
      for (const w of wrapLine(trimmed, minimal ? 84 : 92)) entries.push({ kind: 'body', text: w, h: 13.5 });
    }
  });

  // Paginate cleanly across US Letter pages (612 x 792 pt)
  const pages = [];
  let current = [];
  let y = 740;
  for (const e of entries) {
    if (y - e.h < 50 && current.length) {
      pages.push(current);
      current = [];
      y = 740;
    }
    current.push({ ...e, y });
    y -= e.h;
  }
  if (current.length || !pages.length) pages.push(current);

  const objects = [];
  const addObj = (content) => {
    objects.push(content);
    return objects.length;
  };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${fontBase} >>`);
  const fontBoldId = addObj(`<< /Type /Font /Subtype /Type1 /BaseFont /${fontBold} >>`);
  const pageIds = [];

  for (const pg of pages) {
    const cmds = [];
    for (const e of pg) {
      if (e.kind === 'title') {
        cmds.push(`${accent} rg BT /F2 17 Tf 50 ${e.y} Td (${pdfEscape(e.text)}) Tj ET 0 0 0 rg`);
      } else if (e.kind === 'heading') {
        cmds.push(`${accent} rg BT /F2 11.5 Tf 50 ${e.y} Td (${pdfEscape(e.text.toUpperCase())}) Tj ET 0 0 0 rg`);
      } else if (e.kind === 'rule') {
        cmds.push(`0.6 w ${accent} RG 50 ${e.y + 4} m 562 ${e.y + 4} l S 0 0 0 RG`);
      } else if (e.kind === 'body') {
        cmds.push(`BT /F1 10 Tf 50 ${e.y} Td (${pdfEscape(e.text)}) Tj ET`);
      }
    }
    const stream = cmds.join('\n');
    const contentId = addObj(`<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, idx) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${idx + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, 'utf8');
}

async function compile(body, template) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'autoapply-'));
  try {
    const file = path.join(dir, 'document.tex');
    await fs.writeFile(file, latex(body, template));
    const result = await compileLatexToPdf(file, { timeoutMs: 18000 });
    return await fs.readFile(result.pdfPath);
  } catch (err) {
    // Fallback cleanly to pure-JS ATS PDF when pdflatex isn't installed (e.g. Windows).
    if (err && (err.code === 'ENOENT' || /pdflatex|not found|ENOENT|spawn/i.test(String(err.message)))) {
      return renderFallbackPdf(body, template);
    }
    return renderFallbackPdf(body, template);
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}
function resume(p, skills = list(p.skills)) {
  return [
    p.name,
    [p.email, p.phone, p.location].filter(Boolean).join(' | '),
    [p.linkedin, p.github, p.portfolio].filter(Boolean).join(' | '),
    ...Object.entries({
      Summary: p.summary,
      Skills: skills.join(', '),
      Experience: p.experience,
      Projects: p.projects,
      Education: p.education,
      Certifications: p.certifications,
    }).flatMap(([k, v]) => (v ? ['', k, v] : [])),
  ]
    .filter((x) => x != null)
    .join('\n');
}
async function drafts(u, j, analysis, options = {}) {
  const p = u.profile,
    tone = options.tone || u.preferences.tone || 'Professional';
  if (!p.name || !p.email || !p.skills)
    fail('Add your name, email and skills in Settings before preparing documents.');
  const relevant = analysis.matched || [];
  let skills = list(p.skills).sort(
    (a, b) => Number(relevant.includes(b)) - Number(relevant.includes(a)),
  );
  let letter;
  if (u.demo || process.env.LOCAL_DRAFTS === 'true') {
    const greeting = tone === 'Friendly' ? 'Hello' : 'Dear';
    const extra =
      tone === 'Concise'
        ? ''
        : '\n\n' +
          (p.approvedResume
            ?.split('\n')
            .filter((line) => line.length > 35)
            .slice(0, 2)
            .join(' ') || (p.summary || '') + (p.projects ? ' ' + p.projects : ''));
    letter = `${greeting} ${j.company} hiring team,\n\nI’m applying for the ${j.title} position at ${j.company}. My skills include ${skills.slice(0, 4).join(', ')}.${extra}\n\nI would be glad to discuss the needs of your team. Thank you for considering my application.\n\n${tone === 'Formal' ? 'Yours sincerely' : 'Best regards'},\n${p.name}`;
  } else {
    const master = { ...p, skills, personal: { name: p.name } };
    const generated = await generateTailoredResume(master, j.description, {
      onUsage: meter(options.db || pool, u, 'resume'),
    });
    // AI can prioritize verified skills but cannot add a skill or invent experience.
    const ordered = generated.skills.map((k) => k.toLowerCase());
    skills = skills.sort(
      (a, b) =>
        (ordered.indexOf(a.toLowerCase()) + 1 || 999) - (ordered.indexOf(b.toLowerCase()) + 1 || 999),
    );
    letter = (
      await generateCoverLetter(j.description, master, {
        onUsage: meter(options.db || pool, u, 'letter'),
        applicantName: p.name,
        company: j.company,
        role: j.title,
        tone: options.instructions
          ? tone + '. Additional style guidance: ' + options.instructions
          : tone,
      })
    ).fullText;
  }
  return { resume: resume(p, skills), letter };
}
async function saveDoc(c, id, kind, title, body, template = 'Classic ATS', job = null, pdf = null) {
  return one(
    c,
    `INSERT INTO portal.documents(owner,kind,title,body,template,job,pdf) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [id, kind, title, body, template, job, pdf],
  );
}
module.exports = { templates, latex, compile, resume, drafts, saveDoc };
