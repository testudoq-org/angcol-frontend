/**
 * API / data-fetching utilities extracted from main.js.
 *
 * Exports: detectBasePath, BASE_PATH, API_BASE, retryWithBackoff,
 *          computeJsonMeta, validateLectionaryShape,
 *          BibleGatewayAPI, LectionaryApi
 */

/* global DOMParser, fetch, setTimeout, window, console */

import logger, { fetchJsonWithMeta } from '../logger.js';
import { normaliseQuery } from '../normaliseQuery.js';

// ---------------------------------------------------------------------------
// Path detection
// ---------------------------------------------------------------------------

/** Detect base path (trailing slash preserved). Use window.__BASE_PATH__ if present. */
export const detectBasePath = () => {
  if (typeof window !== 'undefined' && window.__BASE_PATH__) return window.__BASE_PATH__;
  const p = (typeof window !== 'undefined') ? window.location.pathname : '/';
  const m = p.match(/^\/([^/]+)\//);
  return m ? `/${m[1]}/` : '/';
};

export const BASE_PATH = detectBasePath();
// API_BASE ends with 'api/' so use `${API_BASE}lectionary/...` etc.
export const API_BASE = `${BASE_PATH}api/`;

// ---------------------------------------------------------------------------
// Retry utility
// ---------------------------------------------------------------------------

/**
 * Retry an async function with exponential back-off.
 * Handles HTTP 429 responses and network errors.
 */
export function retryWithBackoff(fn, { logger: log, url } = {}, { retries = 3, baseDelay = 150 } = {}) {
  return (async () => {
    let attempt = 0;
    let delay = baseDelay;
    let lastErr;
    while (attempt <= retries) {
      try {
        const result = await fn();
        const status = result && typeof result === 'object' && typeof result.status === 'number' ? result.status : null;
        if (status === 429 && attempt < retries) {
          if (log && typeof log.info === 'function') {
            try { log.info('retryWithBackoff: received 429, retrying', { attempt, url, delay }); } catch (_e) { /* ignore */ }
          }
          await new Promise(resolve => setTimeout(resolve, delay));
          attempt++;
          delay *= 2;
          continue;
        }
        return result;
      } catch (err) {
        lastErr = err;
        if (attempt >= retries) {
          throw err;
        }
        if (log && typeof log.info === 'function') {
          try { log.info('retryWithBackoff: network error, retrying', { attempt, url, error: err && err.message ? err.message : err }); } catch (_e) { /* ignore */ }
        }
        await new Promise(resolve => setTimeout(resolve, delay));
        attempt++;
        delay *= 2;
      }
    }
    throw lastErr;
  })();
}

// ---------------------------------------------------------------------------
// JSON helpers
// ---------------------------------------------------------------------------

/** Compute simple JSON metadata for logging (size or keys). */
export function computeJsonMeta(json) {
  if (Array.isArray(json)) return `array(len=${json.length})`;
  if (json && typeof json === 'object') return `object(keys=${Object.keys(json).length})`;
  return String(typeof json);
}

/**
 * Lightweight client-side validator to ensure the lectionary 'day' object
 * contains the minimal expected shape as defined by data/sample-lectionary.json.
 */
export function validateLectionaryShape(dayData) {
  if (!dayData || typeof dayData !== 'object') return false;
  const hasDate = typeof dayData.date === 'string' && dayData.date.length > 0;
  const hasDayOfWeek = typeof dayData.day_of_week === 'string' && dayData.day_of_week.length > 0;
  const hasReadings = dayData.readings && typeof dayData.readings === 'object';
  return hasDate && hasDayOfWeek && hasReadings;
}

// ---------------------------------------------------------------------------
// BibleGateway API client
// ---------------------------------------------------------------------------

export class BibleGatewayAPI {
  constructor() {
    this.parse = (content) => {
      if (typeof DOMParser !== 'undefined') {
        return new DOMParser().parseFromString(content, 'text/html');
      }
      throw new Error('DOMParser is not available in this environment.');
    };
  }

  static async _fetchAndValidate(url) {
    let response;
    try {
      response = await retryWithBackoff(() => fetch(url, { credentials: "omit" }), { logger, url });
    } catch (_err) {
      throw new Error('Network error while fetching BibleGateway passage.');
    }
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: `BibleGateway request failed: ${response.status} ${response.statusText}` }));
      throw new Error(errorData.error || `HTTP ${response.status}`);
    }
    const apiResult = await response.json();
    if (apiResult && apiResult.error) throw new Error(apiResult.error);
    if (!apiResult || typeof apiResult !== 'object') {
      try { logger.error('BibleGatewayAPI.search: invalid JSON', { url, bodyType: typeof apiResult }); } catch (_e) { /* ignore */ }
      throw new Error('Invalid API response from BibleGateway proxy.');
    }
    const result = apiResult.data || apiResult;
    const hasContent = result && (Array.isArray(result.content) && result.content.length > 0);
    const hasVerse = result && typeof result.verse === 'string' && result.verse.trim().length > 0;
    if (!result || (!hasContent && !hasVerse)) {
      try { logger.error('BibleGatewayAPI.search: malformed result', { url, apiResultMeta: computeJsonMeta(apiResult) }); } catch (_e) { /* ignore */ }
      throw new Error('No verse content found.');
    }
    return result;
  }

  async _fetchPart(refInput, version) {
    const ref = refInput
      .replace(/\bSong of Solomon\b/gi, "Song of Songs")
      .replace(/\bRevelations\b/gi, "Revelation")
      .replace(/\bPsalms\b/gi, "Psalm")
      .replace(/\bCanticles\b/gi, "Song of Songs");
    const key = `${ref}::${version}`;
    if (BibleGatewayAPI.cache && BibleGatewayAPI.cache.has(key)) return BibleGatewayAPI.cache.get(key);
    const encodedSearch = encodeURIComponent(ref);
    const encodedVersion = encodeURIComponent(version);
    const url = `${API_BASE}bible?q=${encodedSearch}&version=${encodedVersion}`;
    const result = await BibleGatewayAPI._fetchAndValidate(url);
    if (!BibleGatewayAPI.cache) BibleGatewayAPI.cache = new Map();
    BibleGatewayAPI.cache.set(key, result);
    return result;
  }

  async search(query = "John 3:16", version = "ESV") {
    console.log('[DEBUG] Frontend BibleGatewayAPI.search called with query:', query, 'version:', version);
    const parts = normaliseQuery(query || '');
    const allPsalms = parts.length > 0 && parts.every(r => /^Ps\b|^Psalm\b/i.test(r) || /^\d+$/.test(r));

    if (parts.length > 1 && allPsalms) {
      const encodedSearch = encodeURIComponent(query);
      const encodedVersion = encodeURIComponent(version);
      const url = `${API_BASE}bible?q=${encodedSearch}&version=${encodedVersion}`;
      return await BibleGatewayAPI._fetchAndValidate(url);
    }

    const results = [];
    for (const rawRef of parts) {
      results.push(await this._fetchPart(rawRef, version));
    }
    return results.length === 1 ? results[0] : results;
  }
}
BibleGatewayAPI.cache = new Map();
BibleGatewayAPI.clearCache = function () { BibleGatewayAPI.cache.clear(); };

// ---------------------------------------------------------------------------
// Lectionary API client
// ---------------------------------------------------------------------------

export const LectionaryApi = {
  /**
   * Get a single date.
   * Accepts an optional `year` (A|B|C) which will be sent as a query string to the backend.
   */
  async getDate(date, year = null) {
    let url = `${API_BASE}lectionary/date/${encodeURIComponent(date)}`;
    if (year) {
      const sep = url.includes('?') ? '&' : '?';
      url = `${url}${sep}year=${encodeURIComponent(String(year))}`;
    }
    const { ok, status, json } = await retryWithBackoff(() => fetchJsonWithMeta(url, {}, url), { logger, url });
    if (!ok) {
      const errMsg = (json && json.error) ? json.error : `HTTP ${status}`;
      throw new Error(errMsg);
    }
    return json;
  },
  async getMonth(ym) {
    const url = `${API_BASE}lectionary/month/${encodeURIComponent(ym)}`;
    const { ok, status, json } = await retryWithBackoff(() => fetchJsonWithMeta(url, {}, url), { logger, url });
    if (!ok) {
      const errMsg = (json && json.error) ? json.error : `HTTP ${status}`;
      throw new Error(errMsg);
    }
    return json;
  },
  /**
   * Fetch available lectionary years/cycles from backend.
   */
  async getYears() {
    const url = `${API_BASE}lectionary/years`;
    const { ok, status, json } = await retryWithBackoff(() => fetchJsonWithMeta(url, {}, url), { logger, url });
    if (!ok) {
      const errMsg = (json && json.error) ? json.error : `HTTP ${status}`;
      throw new Error(errMsg);
    }
    return json;
  }
};
