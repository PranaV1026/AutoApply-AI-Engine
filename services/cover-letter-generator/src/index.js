'use strict';

const fs = require('fs/promises');
const path = require('path');
const { generateCoverLetter } = require('./generateCoverLetter');

module.exports = {
  generateCoverLetter
};

// ---- CLI helpers ----

async function readJsonFile(filePath) {
  const fullPath = path.resolve(filePath);
  const contents = await fs.readFile(fullPath, 'utf8');
  return JSON.parse(contents);
}

async function readTextFile(filePath) {
  const fullPath = path.resolve(filePath);
  return fs.readFile(fullPath, 'utf8');
}

// ---- CLI entry point ----

if (require.main === module) {
  const [masterResumePath, jobDescriptionPath] = process.argv.slice(2);

  if (!masterResumePath || !jobDescriptionPath) {
    console.error('Usage: node src/index.js <masterResume.json> <jobDescription.txt>');
    process.exit(1);
  }

  Promise.all([readJsonFile(masterResumePath), readTextFile(jobDescriptionPath)])
    .then(([masterResumeJson, jobDescription]) =>
      generateCoverLetter(jobDescription, masterResumeJson)
    )
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}
