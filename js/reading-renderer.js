import { fetchJsonWithMeta } from './logger.js';

// Detect base path (trailing slash preserved). Use window.__BASE_PATH__ if present.
const detectBasePath = () => {
  if (typeof window !== 'undefined' && window.__BASE_PATH__) return window.__BASE_PATH__;
  const p = (typeof window !== 'undefined') ? window.location.pathname : '/';
  const m = p.match(/^\/([^\/]+)\//);
  return m ? `/${m[1]}/` : '/';
};
const BASE_PATH = detectBasePath();
// API_BASE ends with 'api/' so use `${API_BASE}lectionary/...` etc.
const API_BASE = `${BASE_PATH}api/`;

let bibleApi;
let getRefs;
let logger;
let state;
let setBusy;
let updateLiveRegion;

function clearActiveReadingSelection() {
  try {
    document.querySelectorAll('.reading-text.is-active-reference').forEach(node => {
      node.classList.remove('is-active-reference');
      node.removeAttribute('aria-current');
    });
  } catch (e) { /* best effort */ }
}

function markActiveReadingSelection(node) {
  if (!node) return;
  clearActiveReadingSelection();
  try {
    node.classList.add('is-active-reference');
    node.setAttribute('aria-current', 'true');
  } catch (e) { /* best effort */ }
}

export function initialize({ bibleApi: api, getRefs: refsGetter, logger: log, state: st, setBusy: busyFn, updateLiveRegion: liveFn }) {
  bibleApi = api;
  getRefs = refsGetter;
  logger = log;
  state = st;
  setBusy = busyFn;
  updateLiveRegion = liveFn;
}

export function clearVerseRoot() {
  const refs = getRefs();
  if (refs.verseRoot) {
    refs.verseRoot.innerHTML = '';
  }
}

export function parseBibleReference(text) {
  // Updated regex to capture complete verse ranges including parentheses, commas, and additional ranges
  // The key fix: use .* to capture everything after the colon, then clean it up
  const refRegex = /^(\d?\s*[A-Za-z]+(?:\s+[A-Za-z]+)*)\s+(\d+)(?::(.+))?/;
  const match = refRegex.exec(String(text || '').trim());
  if (!match) return null;
  const [, book, chapter, verses] = match;
  // Normalize verses: preserve structure but clean up extra spaces, keep only valid characters
  let normalizedVerses = null;
  if (verses) {
    normalizedVerses = verses
      .replace(/\s+/g, ' ')  // normalize whitespace
      .trim()
      .replace(/[^0-9,\-():\s]/g, '') // remove any invalid characters except digits, commas, dashes, parens, colons, spaces
      .trim();
    if (!normalizedVerses) normalizedVerses = null;
  }
  return { book, chapter, verses: normalizedVerses || null, raw: String(text).trim() };
}

export async function _handleQueryAndRender(query, append = false) {
  try {
    updateLiveRegion(`Loading ${query}...`);
    setBusy(true);
    const apiUrl = `${API_BASE}bible?q=${encodeURIComponent(query)}&version=${encodeURIComponent(state.selectedVersion)}`;
    console.log('[DEBUG] Outgoing API request:', apiUrl);
    const result = await bibleApi.search(query, state.selectedVersion);
    if (!result || !result.content || result.content.length === 0) {
      throw new Error('No verse content found.');
    }
    const unwantedRe = /get weekly bible|explore more|store/i;
    const paragraphs = Array.isArray(result.content) ? result.content : [];
    const cleaned = paragraphs.map(p => (p || '').trim()).filter(p => p.length > 0).filter(p => !unwantedRe.test(p));
    const paragraphsHtml = cleaned.map(t => '<p>' + t + '</p>').join('');
    const sourceUrl = 'https://www.biblegateway.com/passage/?search=' + encodeURIComponent(query) + '&version=' + encodeURIComponent(state.selectedVersion);
    const verseHtml = '<div class="verse-result"><h4 class="verse-title">' + result.verse + '</h4><div class="verse-paragraphs">' + paragraphsHtml + '</div>' + (sourceUrl ? ('<div class="verse-source" style="margin-top:.75rem;font-size:.85em;color:var(--muted);"><a href="' + sourceUrl + '" target="_blank" rel="noopener noreferrer">Source: Bible Gateway</a></div>') : '') + '</div>';
    renderVerseCard(result.verse, verseHtml, { version: state.selectedVersion, append });
    updateLiveRegion(`Loaded ${result.verse}`);
    return null;
  } catch (err) {
    console.error('[Lectionary] Error fetching verse/query:', err);
    try {
      const notificationMod = await import(new URL('./errorNotification.js', import.meta.url).href);
      const notification = notificationMod.renderErrorNotification(
        `Unable to load ${query} (${state.selectedVersion})`,
        null,
        () => { const refs = getRefs(); if (refs.verseRoot) refs.verseRoot.innerHTML = ''; }
      );
      const refs = getRefs();
      if (refs.verseRoot) {
        refs.verseRoot.appendChild(notification);
        try { notification.focus(); } catch (_) {}
      }
      updateLiveRegion(`Error loading ${query}`);
    } catch (impErr) {
      // fallback to existing renderVerseError behaviour
      renderVerseError(query, err && err.message ? err.message : String(err), { version: state.selectedVersion, append });
    }
    return err;
  } finally {
    // caller will decide to call setBusy(false) after batch
  }
}

export async function _processReadingSegment(seg, index) {
  const parsed = parseBibleReference(seg);
  if (!parsed) {
    console.log('[DEBUG] Failed to parse segment:', seg);
    renderVerseError(seg, 'Unable to parse reference', { version: state.selectedVersion, append: index > 0 });
    return;
  }
  try {
    await _handleQueryAndRender(parsed.raw, index > 0);
  } catch (err) {
    // _handleQueryAndRender already handles reporting; log minimally.
    console.error('[DEBUG] _processReadingSegment error for', seg, err);
  }
}

export async function readingClickHandler(event, options = {}) {
  const span = event.target.closest('.reading-text');
  if (!span) return;
  markActiveReadingSelection(span);

  const refText = span.textContent;
  if (!refText) return;

  const OR_SPLIT_RE = /\s+or\s+/i;
  const segments = OR_SPLIT_RE.test(refText) ? refText.split(OR_SPLIT_RE).map(s => s.trim()).filter(Boolean) : [refText.trim()];

  const psalmSemicolonPattern = /^Ps(?:alm)?\s*\d+(?:\s*;\s*\d+)+$/i;
  if (psalmSemicolonPattern.test(refText.trim())) {
    const query = refText.trim();
    console.log('[DEBUG] Psalm semicolon pattern detected, sending full string:', query);
    await _handleQueryAndRender(query, false);
    setBusy(false);
    console.log('[DEBUG] Psalm semicolon reference processed');
    // Scroll to verse card container after bible loading
    const el = document.querySelector('#verse-card-container');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }

  console.log('[DEBUG] Processing segments:', segments.length, segments);
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    console.log('[DEBUG] Processing segment:', seg);
    await _processReadingSegment(seg, i);
  }
  setBusy(false);
  console.log('[DEBUG] All segments processed');
  // Scroll to verse card container after bible loading
  const el = document.querySelector('#verse-card-container');
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

export function renderVerseCard(refRaw, html, { version, append } = {}) {
  const refs = getRefs();
  if (!refs.verseRoot) return;
  if (!append) {
    refs.verseRoot.innerHTML = '';
  }
  try {
    refs.verseRoot.setAttribute('data-viewing-ref', String(refRaw || '').trim());
    refs.verseRoot.setAttribute('data-viewing-version', String(version || '').trim());
  } catch (e) { /* best effort */ }

  const card = document.createElement('article');
  card.className = 'verse-card';
  card.setAttribute('role', 'region');
  card.setAttribute('aria-label', `Bible verse: ${refRaw}`);
  card.innerHTML = `<h3>${refRaw} (${version})</h3><p class="verse-context" aria-live="polite">Viewing: ${refRaw} (${version})</p><div class="verse-body">${html}</div><button class="btn" data-action="close-verse">Remove</button>`;
  refs.verseRoot.appendChild(card);

  // Enhancement: Detect long verse paragraphs and add .long-verse
  const paragraphs = card.querySelectorAll('.verse-paragraph');
  for (const p of paragraphs) {
    if (p.offsetHeight > 600) {
      card.classList.add('long-verse');
      break;
    }
  }

  card.querySelector('[data-action="close-verse"]').addEventListener('click', () => card.remove());
  card.focus();
  updateLiveRegion(`Loaded ${refRaw}`);
}

export async function renderVerseError(refRaw, message, { version, append }) {
  try {
    logger.error('renderVerseError', { ref: refRaw, message, version, ENV_PATH: BASE_PATH });
  } catch (logErr) {
    console.error('[Logger] failed to log renderVerseError', logErr);
  }

  console.log('[DEBUG] renderVerseError called for:', refRaw, 'message:', message);
  const refs = getRefs();
  if (!refs.verseRoot) return;
  if (!append) {
    refs.verseRoot.innerHTML = '';
  }

  function _createFallbackCard(ref, msg, ver) {
    try {
      const card = document.createElement('article');
      card.className = 'verse-card';
      card.setAttribute('role', 'region');
      card.setAttribute('aria-label', `Bible verse error: ${ref}`);
      const h3 = document.createElement('h3');
      h3.textContent = `Divine notice: Scripture unavailable`;
      card.appendChild(h3);
      const div = document.createElement('div');
      div.className = 'verse-body error';
      const visible = document.createElement('div');
      visible.textContent = `Unable to load ${ref} (${ver}) — please try again later.`;
      const details = document.createElement('div');
      details.className = 'sr-only';
      details.textContent = String(msg);
      div.appendChild(visible);
      div.appendChild(details);
      const btn = document.createElement('button');
      btn.className = 'btn';
      btn.setAttribute('data-action', 'close-verse');
      btn.textContent = 'Close';
      btn.addEventListener('click', () => card.remove());
      card.appendChild(div);
      card.appendChild(btn);
      return card;
    } catch (e) {
      return null;
    }
  }

  // Prefer dynamic module notification; fall back to constructed card.
  const handled = await _tryRenderVerseNotification(refRaw, version, message);
  if (handled) return;

  const card = _createFallbackCard(refRaw, message, version);
  if (card && refs.verseRoot) {
    refs.verseRoot.appendChild(card);
    try { card.focus(); } catch (_) {}
  } else {
    try {
      if (refs.verseRoot) {
        refs.verseRoot.innerHTML = `<article class="verse-card" role="region" aria-label="Bible verse error: ${refRaw}"><h3>Divine notice: Scripture unavailable</h3><div class="verse-body error"><div>Unable to load ${refRaw} (${version}) — please try again later.</div><div class="sr-only">${String(message)}</div></div><button class="btn" data-action="close-verse">Close</button></article>`;
      }
    } catch (error__) {
      try { console.error('renderVerseError fallback failed to render content', error__); } catch (error___) {}
    }
  }
  updateLiveRegion(`Error loading ${refRaw}`);
}

// Try to show verse error via dynamic module; returns true if handled.
async function _tryRenderVerseNotification(refRaw, version, message) {
  try {
    const mod = await import(new URL('./errorNotification.js', import.meta.url).href).catch(() => null);
    if (mod && typeof mod.renderErrorNotification === 'function') {
      const extra = (mod && typeof mod.randomDivineMessage === 'function') ? ' ' + String(mod.randomDivineMessage()) : '';
      const notification = mod.renderErrorNotification(
        `Unable to load ${refRaw} (${version})`,
        `Sorry, we couldn't find this verse in the BibleGateway response. Please check the reference or try again later.${extra}`,
        () => { const refs = getRefs(); if (refs.verseRoot) refs.verseRoot.innerHTML = ''; }
      );
      const refs = getRefs();
      if (refs.verseRoot) {
        refs.verseRoot.appendChild(notification);
        try { notification.focus(); } catch (_) {}
      } else if (typeof document !== 'undefined') {
        try { document.body.appendChild(notification); setTimeout(() => { try { notification.remove(); } catch (_) {} }, 5000); } catch (e) {}
      }
      updateLiveRegion(`Error loading ${refRaw}`);
      return true;
    }
  } catch (err) {
    try { console.error('[renderVerseError] dynamic import failed for errorNotification', err); } catch (error__) {}
  }
  return false;
}

export async function loadBibleVersions() {
  const refs = getRefs();
  if (!refs || !refs.versionSelect) return;
  try {
    const versionsUrl = `${BASE_PATH}data/bible-versions.json`;
    const { ok, status, json: list } = await fetchJsonWithMeta(versionsUrl, {}, versionsUrl);
    if (!ok || !Array.isArray(list)) {
      logger.warn('Failed to load bible versions or unexpected format', { ok, status });
      return;
    }
    refs.versionSelect.innerHTML = '';
    list.forEach(it => {
      const o = document.createElement('option');
      const v = it['data-id'] || it.id || it.value || '';
      o.value = v;
      o.textContent = it['aria-label'] || v;
      o.setAttribute('aria-label', it['aria-label'] || v);
      refs.versionSelect.appendChild(o);
    });
    const initial = localStorage.getItem('selectedBibleVersion') || 'NRSVA';
    refs.versionSelect.value = initial;
    state.selectedVersion = initial;
    updateLiveRegion(initial);
    refs.versionSelect.addEventListener('change', (e) => {
      const v = e.target.value;
      state.selectedVersion = v;
      localStorage.setItem('selectedBibleVersion', v);
      const selectedOption = e.target.selectedOptions[0];
      const versionName = selectedOption ? selectedOption.textContent : v;
      updateLiveRegion(versionName);
      if (refs.versionLabel) refs.versionLabel.textContent = versionName;
    });
  } catch (e) {
    logger.error('Failed to load bible versions', e && e.message ? e.message : e);
  }
}