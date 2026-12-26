'use strict';
// Parse untrusted documents in a short-lived process. Keep only the extracted text.
const { unzipSync } = require('fflate');
const { XMLParser } = require('fast-xml-parser');
const { extract } = require('./skills');

async function read(bytes) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') {
    const { PDFParse } = require('pdf-parse');
    const parser = new PDFParse({ data: new Uint8Array(bytes) });
    try {
      return (await parser.getText({ first: 12 })).text;
    } finally {
      await parser.destroy();
    }
  }
  if (bytes.subarray(0, 2).toString() !== 'PK') throw Error();
  const names = new Set();
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (names.size > 2000) throw Error();
      names.add(f.name);
      return f.name === 'word/document.xml' && f.originalSize < 3000000;
    },
  });
  if (!names.has('[Content_Types].xml')) throw Error();
  const xml = Buffer.from(files['word/document.xml']).toString();
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error();
  const parsed = new XMLParser({
    ignoreAttributes: true,
    processEntities: false,
    parseTagValue: false,
    preserveOrder: true,
  }).parse(xml);
  function text(node) {
    return node
      .map((el) =>
        Object.keys(el)
          .map((k) => (k === '#text' ? el[k] : text(el[k]) + (k === 'w:p' ? '\n' : '')))
          .join(''),
      )
      .join('');
  }
  return text(parsed).replaceAll('&amp;', '&');
}

function normalizeUrl(raw) {
  if (!raw) return undefined;
  const cleaned = String(raw).trim().replace(/[),.;•|]+$/, '');
  if (!cleaned) return undefined;
  return /^https?:\/\//i.test(cleaned) ? cleaned : 'https://' + cleaned;
}

function parseSkillsSection(sectionText) {
  if (!sectionText) return [];
  const joined = sectionText
    .replace(/\r/g, '')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/^\s*[•\-*]\s*/gm, '')
    .replace(/:\s*\n/g, ': ')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join(' ');
  // Remove category headers like "Cloud & Data Engineering:" or "Programming Languages:"
  const chunks = joined
    .split(/(?:[A-Za-z&/ ]{3,40}:|[,;•\t])/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 2 && s.length <= 42 && !/^(page|\d+\s+of\s+\d+)$/i.test(s));
  const seen = new Set();
  const out = [];
  for (const c of chunks) {
    const k = c.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(c);
  }
  return out;
}

function estimateYears(expText) {
  if (!expText) return undefined;
  const currentYear = new Date().getFullYear();
  const ranges = [];
  const rx = /\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(19\d{2}|20\d{2})\s*[–—\-to]+\s*(present|current|now|(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+)?(19\d{2}|20\d{2}))/gi;
  let m;
  while ((m = rx.exec(expText))) {
    const startYear = Number(m[2]);
    const endYear = /present|current|now/i.test(m[3]) ? currentYear : Number(m[4] || startYear);
    if (startYear >= 1980 && startYear <= currentYear + 1 && endYear >= startYear && endYear <= currentYear + 1) {
      ranges.push([startYear, Math.max(startYear, endYear)]);
    }
  }
  if (!ranges.length) return undefined;
  const years = new Set();
  for (const [a, b] of ranges) {
    for (let y = a; y < b; y++) years.add(y);
  }
  const total = Math.max(1, years.size);
  return total <= 50 ? String(total) : undefined;
}

function extractLocation(headerLines) {
  for (const line of headerLines.slice(1, 5)) {
    const parts = line
      .split(/[•|·\t]/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      if (/@|\+?\d[\d\s\-()]{7,}|linkedin\.com|github\.com|https?:\/\//i.test(part)) continue;
      if (/^[A-Za-z][A-Za-z .'-]+,\s*[A-Za-z][A-Za-z .'-]+$/.test(part) && part.length <= 60) {
        return part;
      }
    }
  }
  return undefined;
}

function mapHeading(raw) {
  const h = raw.toLowerCase().trim();
  if (/summary|objective|profile|about/.test(h)) return 'summary';
  if (/skills|competencies|technologies|tech stack/.test(h)) return 'skills';
  if (/experience|employment|work history|career/.test(h)) return 'experience';
  if (/project/.test(h)) return 'projects';
  if (/education|academic/.test(h)) return 'education';
  if (/certif|license|award|achievement|honor|course/.test(h)) return 'certifications';
  return null;
}

function profile(rawText) {
  // Strip pdf-parse page footer markers like "-- 1 of 2 --"
  const t = String(rawText || '')
    .replace(/\r/g, '')
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, '')
    .trim()
    .slice(0, 24000);
  if (t.length < 12) throw Error();

  const lines = t
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sectionBuckets = {};
  let current = null;
  const headingRx =
    /^(?:professional |work |technical |core |key |academic |personal |relevant |selected )?(summary|objective|profile|about me|skills|technical skills|core competencies|technologies|experience|work experience|professional experience|employment history|projects|key projects|academic projects|personal projects|education|academic background|certifications|licenses & certifications|awards|achievements|honors)\s*[:\-]?\s*$/i;

  for (const line of lines) {
    if (line.length <= 45 && headingRx.test(line)) {
      current = mapHeading(line);
      if (current && !sectionBuckets[current]) sectionBuckets[current] = [];
      continue;
    }
    if (current) {
      sectionBuckets[current].push(line);
    }
  }

  const headerEnd = lines.findIndex((l) => l.length <= 45 && headingRx.test(l));
  const headerLines = headerEnd > 0 ? lines.slice(0, headerEnd) : lines.slice(0, 5);
  const headerText = headerLines.join(' ');

  const sectionSkills = parseSkillsSection((sectionBuckets.skills || []).join('\n'));
  const taxonomySkills = extract(t);
  const mergedSkills = [];
  const seenSkills = new Set();
  for (const sk of [...taxonomySkills, ...sectionSkills]) {
    const key = sk.toLowerCase();
    if (seenSkills.has(key) || sk.length < 2) continue;
    seenSkills.add(key);
    mergedSkills.push(sk);
  }

  const expText = (sectionBuckets.experience || []).join('\n').slice(0, 4800);
  const data = {
    name: headerLines[0]?.replace(/[•|].*$/, '').trim().slice(0, 90),
    email: t.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i)?.[0],
    phone: headerText.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,6}/)?.[0]?.trim(),
    location: extractLocation(headerLines),
    linkedin: normalizeUrl(t.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[\w-]+/i)?.[0]),
    github: normalizeUrl(t.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[\w.-]+/i)?.[0]),
    skills: mergedSkills.slice(0, 60).join(', '),
    years: estimateYears(expText),
  };

  for (const key of ['summary', 'experience', 'projects', 'education', 'certifications']) {
    if (sectionBuckets[key]?.length) {
      data[key] = sectionBuckets[key].join('\n').trim().slice(0, 4800);
    }
  }

  // Drop empty/undefined keys cleanly
  for (const k of Object.keys(data)) {
    if (!data[k]) delete data[k];
  }

  return { profile: data, text: t };
}

if (require.main === module) {
  const parts = [];
  process.stdin.on('data', (p) => parts.push(p));
  process.stdin.on('end', async () => {
    try {
      const result = profile(await read(Buffer.concat(parts)));
      process.stdout.write(JSON.stringify(result));
    } catch (e) {
      if (e && (e.code === 'MODULE_NOT_FOUND' || e.name === 'ReferenceError')) {
        process.stderr.write(String(e.code || e.name) + ': ' + String(e.message || '').slice(0, 200));
      }
      process.exitCode = 1;
    }
  });
}

module.exports = { profile, read };
