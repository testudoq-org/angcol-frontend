/**
 * Frontend logger and fetch wrapper that mirrors backend logger API (info, warn, error, debug)
 * - Info/warn only emit when debug mode is enabled.
 * - Errors always logged.
 * - fetchJsonWithMeta fetches and returns { ok, status, json }
 *
 * Debug mode detection:
 *  - window.__DEBUG__ === true or 'true'
 *  - URL contains debug=true (helpful in browser tests)
 *  - process.env.NODE_ENV === 'development' (when available)
 */

const _DEBUG = (typeof window !== 'undefined' && (window.__DEBUG__ === true || window.__DEBUG__ === 'true' || (typeof window.location !== 'undefined' && window.location.search && window.location.search.includes('debug=true'))))
  || (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'development');

function formatJsonMeta(json) {
  if (Array.isArray(json)) return `array(len=${json.length})`;
  if (json && typeof json === 'object') return `object(keys=${Object.keys(json).length})`;
  return String(typeof json);
}

export function info(...args) {
  if (_DEBUG) {
    if (console.info) console.info('[INFO]', ...args);
    else console.log('[INFO]', ...args);
  }
}
export function warn(...args) {
  if (_DEBUG) {
    if (console.warn) console.warn('[WARN]', ...args);
    else console.log('[WARN]', ...args);
  }
}
export function error(...args) {
  if (console.error) console.error('[ERROR]', ...args);
  else console.log('[ERROR]', ...args);
}
export function debug(...args) {
  if (_DEBUG) {
    if (console.debug) console.debug('[DEBUG]', ...args);
    else console.log('[DEBUG]', ...args);
  }
}

/**
 * Fetch wrapper that always tries to parse JSON (when present) and returns metadata.
 * Returns: { ok: boolean, status: number, json: any }
 * Logs URL, status and JSON meta via info (which is conditional on debug mode).
 */
export async function fetchJsonWithMeta(url, opts = {}, label) {
  const tag = label || url;
  try {
    info('Fetching:', tag);
    const res = await fetch(url, opts);
    info('Fetch result:', tag, 'status=', res.status);
    let parsed = null;
    try {
      // attempt to parse JSON body; some endpoints may not return JSON
      parsed = await res.clone().json().catch(() => null);
      if (parsed !== null) {
        info('JSON meta for', tag, '-', formatJsonMeta(parsed));
      }
    } catch (e) {
      // ignore parse errors
      parsed = null;
    }
    return { ok: res.ok, status: res.status, json: parsed };
  } catch (err) {
    error('Fetch error for', tag, err && err.message ? err.message : err);
    throw err;
  }
}

const logger = { info, warn, error, debug };
export default logger;