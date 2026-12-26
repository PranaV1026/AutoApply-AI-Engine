'use strict';

const config = require('./config');
const { saveJson } = require('./utils/file');
const { NaukriScraper } = require('./scraper');

async function main() {
  const scraper = new NaukriScraper(config);

  try {
    console.log('[naukri] Initializing browser...');
    await scraper.init();

    console.log('[naukri] Scraping jobs...');
    const jobs = await scraper.scrapeJobs();

    await saveJson(config.outputPath, jobs);
    console.log(`[naukri] Done. Saved ${jobs.length} jobs to ${config.outputPath}`);
  } catch (error) {
    console.error(`[naukri] Scrape failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await scraper.close();
  }
}

main();
