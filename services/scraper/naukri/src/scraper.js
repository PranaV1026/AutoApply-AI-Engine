'use strict';

const { chromium } = require('playwright');
const { withRetry } = require('./utils/retry');

/**
 * Returns a random integer between min (inclusive) and max (inclusive).
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Pauses for a random duration between 500ms and 2000ms.
 * @returns {Promise<void>}
 */
function randomDelay() {
  return new Promise((resolve) => setTimeout(resolve, randomInt(500, 2000)));
}

/**
 * Attempt to parse a relative date string ("3 days ago", "1 week ago",
 * "2 months ago") into an absolute ISO 8601 timestamp.
 * Returns null when the string cannot be parsed.
 * @param {string} raw
 * @returns {string | null}
 */
function parseRelativeDate(raw) {
  if (!raw || typeof raw !== 'string') return null;

  const text = raw.toLowerCase().trim();

  // "just now" / "today"
  if (text === 'just now' || text === 'today') {
    return new Date().toISOString();
  }

  const match = text.match(/(\d+)\s+(second|minute|hour|day|week|month|year)s?\s+ago/);
  if (!match) return null;

  const amount = parseInt(match[1], 10);
  const unit = match[2];
  const now = new Date();

  switch (unit) {
    case 'second':
      now.setSeconds(now.getSeconds() - amount);
      break;
    case 'minute':
      now.setMinutes(now.getMinutes() - amount);
      break;
    case 'hour':
      now.setHours(now.getHours() - amount);
      break;
    case 'day':
      now.setDate(now.getDate() - amount);
      break;
    case 'week':
      now.setDate(now.getDate() - amount * 7);
      break;
    case 'month':
      now.setMonth(now.getMonth() - amount);
      break;
    case 'year':
      now.setFullYear(now.getFullYear() - amount);
      break;
    default:
      return null;
  }

  return now.toISOString();
}

/**
 * Naukri job scraper using Playwright.
 * Selectors target the Naukri.com layout as of 2024/2025 and may need
 * updating if the site structure changes.
 */
class NaukriScraper {
  /**
   * @param {{
   *   searchUrl: string,
   *   headless: boolean,
   *   maxJobs: number,
   *   timeoutMs: number,
   *   maxRetries: number,
   *   retryDelayMs: number
   * }} config
   */
  constructor(config) {
    this.config = config;
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async init() {
    this.browser = await chromium.launch({ headless: this.config.headless });
    this.context = await this.browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
    });
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(this.config.timeoutMs);
  }

  async close() {
    if (this.page) {
      await this.page.close().catch(() => {});
    }
    if (this.context) {
      await this.context.close().catch(() => {});
    }
    if (this.browser) {
      await this.browser.close().catch(() => {});
    }
  }

  /**
   * Main entry: navigate, paginate and collect up to maxJobs job objects.
   * @returns {Promise<object[]>}
   */
  async scrapeJobs() {
    return withRetry(
      async () => {
        console.log(`[naukri] Navigating to ${this.config.searchUrl}`);
        await this.page.goto(this.config.searchUrl, { waitUntil: 'domcontentloaded' });

        // Wait for at least one job card to appear.
        await this.page
          .waitForSelector('[data-job-id], .jobTupleHeader, .list .job-tuple', { timeout: this.config.timeoutMs })
          .catch(() => {
            console.warn('[naukri] Timed out waiting for job cards — proceeding anyway');
          });

        return this._collectJobs();
      },
      {
        retries: this.config.maxRetries,
        delayMs: this.config.retryDelayMs,
        context: 'Naukri scrapeJobs'
      }
    );
  }

  /**
   * Collect job cards, paginating with "Load more" until maxJobs is reached.
   * @returns {Promise<object[]>}
   */
  async _collectJobs() {
    const jobs = [];

    while (jobs.length < this.config.maxJobs) {
      const cards = await this._getJobCards();
      const remaining = this.config.maxJobs - jobs.length;
      const batch = cards.slice(0, remaining);

      for (const card of batch) {
        if (jobs.length >= this.config.maxJobs) break;

        try {
          const job = await this._extractJobFromCard(card);
          if (job) {
            jobs.push(job);
          }
        } catch (err) {
          console.warn(`[naukri] Skipping card due to error: ${err.message}`);
        }

        await randomDelay();
      }

      // Attempt to load more results.
      const loadedMore = await this._clickLoadMore();
      if (!loadedMore) break;

      await randomDelay();
    }

    return jobs;
  }

  /**
   * Return all currently visible job card elements.
   * @returns {Promise<import('playwright').ElementHandle[]>}
   */
  async _getJobCards() {
    // Try the preferred selector first, then fall back.
    const selectors = [
      '[data-job-id]',
      '.jobTupleHeader',
      '.list .job-tuple',
      '.srp-jobtuple-wrapper'
    ];

    for (const selector of selectors) {
      const count = await this.page.locator(selector).count();
      if (count > 0) {
        return this.page.locator(selector).all();
      }
    }

    return [];
  }

  /**
   * Extract a canonical raw job object from a single card element.
   * Clicks through to the detail page to fetch description and apply link.
   * @param {import('playwright').Locator} card
   * @returns {Promise<object | null>}
   */
  async _extractJobFromCard(card) {
    // ---- Basic card-level fields ----
    const sourceJobId = await this._safeAttr(card, '[data-job-id]', 'data-job-id')
      || await this._safeAttr(card, null, 'data-job-id');

    const title = await this._safeText(card, [
      'a.title',
      '.title',
      '.jobTuple-title',
      'h3.title',
      'a[title]'
    ]);

    const company = await this._safeText(card, [
      '.companyInfo .subTitle',
      '.companyInfo a',
      '.company-name',
      'a.subTitle'
    ]);

    const location = await this._safeText(card, [
      '.locWdth',
      '.location',
      '.loc',
      'li.location'
    ]);

    const experience = await this._safeText(card, [
      '.expwdth',
      '.experience',
      'li.experience',
      '.exp'
    ]);

    const postedRaw = await this._safeText(card, [
      '.fleft.grey-text',
      '.job-post-day',
      '.postDate',
      'span.grey-text'
    ]);

    // ---- Attempt to open the detail page ----
    let description = null;
    let applyLink = null;
    let detailUrl = null;

    try {
      // Find the primary anchor on the card.
      const anchor = card.locator('a.title, a[href*="/job-listings"], a[href*="naukri.com"]').first();
      detailUrl = await anchor.getAttribute('href').catch(() => null);

      if (detailUrl) {
        // Normalise relative URLs.
        if (detailUrl.startsWith('/')) {
          detailUrl = `https://www.naukri.com${detailUrl}`;
        }

        const detailPage = await this.context.newPage();
        detailPage.setDefaultTimeout(this.config.timeoutMs);

        try {
          await detailPage.goto(detailUrl, { waitUntil: 'domcontentloaded' });

          // Wait for the description to load.
          await detailPage
            .waitForSelector('.dang-inner-html, [data-testid="job-description"], .jd-desc, .job-desc', {
              timeout: 10_000
            })
            .catch(() => {});

          description = await this._safePageText(detailPage, [
            '.dang-inner-html',
            '[data-testid="job-description"]',
            '.jd-desc',
            '.job-desc',
            '#job-desc'
          ]);

          applyLink = await this._safePageHref(detailPage, [
            '.apply-button',
            '[data-ga-track="apply"]',
            'a[href*="apply"]',
            'button[id*="apply"]'
          ]);

          // If no explicit apply link, use the detail URL itself.
          if (!applyLink) {
            applyLink = detailUrl;
          }
        } finally {
          await detailPage.close().catch(() => {});
        }
      }
    } catch (err) {
      console.warn(`[naukri] Could not fetch detail page for "${title}": ${err.message}`);
    }

    const url = applyLink || detailUrl || this.config.searchUrl;

    // Skip cards that have no usable data at all.
    if (!title && !company) {
      return null;
    }

    return {
      source: 'naukri',
      sourceJobId: sourceJobId || null,
      url,
      title: title || '',
      company: company || '',
      location: location || null,
      description: description || null,
      postedAt: parseRelativeDate(postedRaw),
      experience: experience || null,
      rawData: {
        postedRaw: postedRaw || null,
        detailUrl: detailUrl || null
      }
    };
  }

  /**
   * Click the "Load more" / "More jobs" button if present.
   * Returns true if clicked, false if the button was not found.
   * @returns {Promise<boolean>}
   */
  async _clickLoadMore() {
    const selectors = ['.moreJobs', '.loadmore', 'button.load-more', 'a.load-more'];

    for (const selector of selectors) {
      try {
        const btn = this.page.locator(selector).first();
        const visible = await btn.isVisible().catch(() => false);

        if (visible) {
          await btn.scrollIntoViewIfNeeded();
          await btn.click({ timeout: 5_000 });
          console.log(`[naukri] Clicked load-more button (${selector})`);
          // Wait for new cards to render.
          await this.page.waitForTimeout(1_500);
          return true;
        }
      } catch {
        // Button not interactable — try next selector.
      }
    }

    return false;
  }

  // ---- Private helpers ----

  /**
   * Return trimmed text from the first matching selector on `locator`.
   * Returns empty string when nothing matches.
   * @param {import('playwright').Locator} locator
   * @param {string[]} selectors
   * @returns {Promise<string>}
   */
  async _safeText(locator, selectors) {
    for (const selector of selectors) {
      try {
        const el = locator.locator(selector).first();
        const count = await el.count();
        if (count > 0) {
          const text = await el.textContent();
          if (text && text.trim()) return text.trim();
        }
      } catch {
        // Try next selector.
      }
    }
    return '';
  }

  /**
   * Return trimmed text from the first matching selector on a full page.
   * @param {import('playwright').Page} page
   * @param {string[]} selectors
   * @returns {Promise<string>}
   */
  async _safePageText(page, selectors) {
    for (const selector of selectors) {
      try {
        const el = page.locator(selector).first();
        const count = await el.count();
        if (count > 0) {
          const text = await el.textContent();
          if (text && text.trim()) return text.trim();
        }
      } catch {
        // Try next.
      }
    }
    return '';
  }

  /**
   * Return href from the first matching anchor on a full page.
   * @param {import('playwright').Page} page
   * @param {string[]} selectors
   * @returns {Promise<string>}
   */
  async _safePageHref(page, selectors) {
    for (const selector of selectors) {
      try {
        const el = page.locator(selector).first();
        const count = await el.count();
        if (count > 0) {
          const href = await el.getAttribute('href');
          if (href && href.trim()) return href.trim();
        }
      } catch {
        // Try next.
      }
    }
    return '';
  }

  /**
   * Return an attribute value from the first matching element on `locator`.
   * Pass null as `selector` to read the attribute from the locator element itself.
   * @param {import('playwright').Locator} locator
   * @param {string | null} selector
   * @param {string} attribute
   * @returns {Promise<string>}
   */
  async _safeAttr(locator, selector, attribute) {
    try {
      const target = selector ? locator.locator(selector).first() : locator.first();
      const value = await target.getAttribute(attribute);
      return value ? value.trim() : '';
    } catch {
      return '';
    }
  }
}

module.exports = {
  NaukriScraper
};
