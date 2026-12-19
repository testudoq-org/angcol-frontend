/* global document, window, console, getComputedStyle, setTimeout, IntersectionObserver, MutationObserver, URL */
/**
 * UI Rendering module — extracted from main.js (Phase 6).
 * Contains renderDay, renderLoading, renderError (IIFE-scoped versions),
 * colour system helpers, reveal observer, and related utilities.
 */

import logger from '../logger.js';
import { getById, query } from './dom-adapter.js';
import { BASE_PATH } from './apiHandler.js';
import { createHeader } from './renderers/header.js';
import { resolveSeasonAndColour } from './seasonResolver.js';
import { formatDateLongForDisplayMode, getDateFormatMode } from './date-utils.js';
import { createReadingsSection } from './renderers/readings.js';
import { createCollectSection } from './renderers/collect.js';
import { createAlternativeReadingsSection } from './renderers/alternativeReadings.js';
import { createNotesSection } from './renderers/notes.js';
import { createPublicHolidayIndicator } from './renderers/publicHoliday.js';
import { renderReadingGroup } from './renderers/helpers.js';

// ---------------------------------------------------------------------------
// Pure / standalone helpers (no IIFE dependencies)
// ---------------------------------------------------------------------------

export function formatReadingType(type) {
  const formatMap = {
    'RCL': 'Revised Common Lectionary',
    'DEL': 'Daily Eucharistic Lectionary',
    'Other_Readings_Morning': 'Morning Prayer',
    'Other_Readings_Evening': 'Evening Prayer',
    'FAS': 'FAS',
    'ANZPB/HKMOA': 'ANZPB'
  };
  return formatMap[type] || type.replace(/_/g, ' ');
}

export function ensureReadingsContainer() {
  let container = getById('readings-container');
  if (container) return container;
  const contentArea = getById('content-area') || getById('contentArea') || getById('content') || null;
  if (contentArea && contentArea !== document.body) {
    try {
      const existingLectionary = query('#lectionary-content', contentArea);
      if (!existingLectionary) {
        contentArea.innerHTML = '';
      }
    } catch (_e) { /* best-effort */ }
    container = query('#readings-container', contentArea);
    if (!container) {
      container = document.createElement('div');
      container.id = 'readings-container';
      container.className = 'readings-container';
      try { contentArea.insertBefore(container, contentArea.firstChild); } catch (_e) { try { contentArea.appendChild(container); } catch (_) { /* ignore */ } }
    }
  }
  return container;
}

export function ensureYearDisplay(text) {
  try {
    if (typeof document === 'undefined') return;
    const el = getById('lectionary-display');
    if (!el) return;
    const finalText = (typeof text === 'string' && text.length) ? text : 'Year —';
    el.textContent = finalText;
    try { el.style.display = ''; } catch (_e) { /* ignore */ }
    try { el.removeAttribute('hidden'); } catch (_e) { /* ignore */ }
    try { el.setAttribute('aria-hidden', 'false'); } catch (_e) { /* ignore */ }
    try { el.setAttribute('aria-live', 'polite'); } catch (_e) { /* ignore */ }
    try {
      if (window && typeof window.getComputedStyle === 'function') {
        const cs = window.getComputedStyle(el);
        if (cs && cs.display === 'none') el.style.display = 'block';
      }
    } catch (_e) { /* ignore */ }
  } catch (error_) {
    try { console.warn('[ensureYearDisplay] failed to update #lectionary-display:', error_ && error_.message ? error_.message : error_); } catch (_) { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// Colour system
// ---------------------------------------------------------------------------

export function getIndicatorColour() {
  const priorities = [
    '.colour-indicator.GW',
    '.colour-indicator.G',
    '.colour-indicator.FAS',
    '.colour-indicator'
  ];
  let el = null;
  for (const sel of priorities) {
    el = document.querySelector(sel);
    if (el) break;
  }
  if (el && typeof getComputedStyle === 'function') {
    const colour = getComputedStyle(el).backgroundColor;
    if (colour && colour !== 'rgba(0, 0, 0, 0)' && colour !== 'transparent') {
      return colour;
    }
  }
  return '#00ff00';
}

export function applyColourToDayCards(colour) {
  const cards = document.querySelectorAll('.day-card');
  cards.forEach(card => {
    card.style.setProperty('--side-indicator-color', colour);
    card.classList.add('side-indicator-morph');
    setTimeout(() => card.classList.remove('side-indicator-morph'), 300);
  });
}

export function updateIndicatorColour() {
  const colour = getIndicatorColour();
  applyColourToDayCards(colour);
}

export function initColourObserver() {
  updateIndicatorColour();

  const versionSelect = getById('bible-version-select');
  if (versionSelect) {
    ['change', 'input'].forEach(evt =>
      versionSelect.addEventListener(evt, updateIndicatorColour)
    );
  }

  const observer = new MutationObserver(mutations => {
    let added = false;
    mutations.forEach(mutation => {
      mutation.addedNodes.forEach(node => {
        if (node.nodeType === 1 && node.classList && node.classList.contains('day-card')) {
          added = true;
        }
        if (node.nodeType === 1) {
          const cards = node.querySelectorAll ? node.querySelectorAll('.day-card') : [];
          if (cards.length) added = true;
        }
      });
    });
    if (added) updateIndicatorColour();
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

// ---------------------------------------------------------------------------
// Reveal intersection observer
// ---------------------------------------------------------------------------

export function initRevealObserver() {
  try {
    const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const revealNodes = Array.from(document.querySelectorAll('.reveal'));
    if (!revealNodes.length) return;

    if (prefersReduced) {
      revealNodes.forEach(n => n.classList.add('reveal--visible'));
      return;
    }

    if (!('IntersectionObserver' in window)) {
      revealNodes.forEach(n => n.classList.add('reveal--visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          try { entry.target.classList.add('reveal--visible'); } catch (_e) { /* ignore */ }
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -10% 0px' });

    revealNodes.forEach(node => {
      try {
        observer.observe(node);
      } catch (_e) {
        node.classList.add('reveal--visible');
      }
    });
  } catch (_e) {
    try {
      const nodes = Array.from(document.querySelectorAll('.reveal'));
      nodes.forEach(n => n.classList.add('reveal--visible'));
    } catch (_) { /* ignore */ }
  }
}

// ---------------------------------------------------------------------------
// Spinner SVG markup (shared between renderLoading instances)
// ---------------------------------------------------------------------------

const SPINNER_SVG = `<div class="spinner" aria-hidden="true">
  <svg preserveAspectRatio="xMidYMid meet" width="40" height="40" viewBox="0 0 40 40" y="0px" x="0px" class="container" xmlns="http://www.w3.org/2000/svg" focusable="false" aria-hidden="true">
    <path d="M29.760000000000005 18.72 c0 7.28 -3.9200000000000004 13.600000000000001 -9.840000000000002 16.96 c -2.8800000000000003 1.6800000000000002 -6.24 2.64 -9.840000000000002 2.64 c -3.6 0 -6.88 -0.96 -9.76 -2.64 c0 -7.28 3.9200000000000004 -13.52 9.840000000000002 -16.96 c2.8800000000000003 -1.6800000000000002 6.24 -2.64 9.76 -2.64 S26.880000000000003 17.040000000000003 29.760000000000005 18.72 c5.84 3.3600000000000003 9.76 9.68 9.840000000000002 16.96 c -2.8800000000000003 1.6800000000000002 -6.24 2.64 -9.76 2.64 c -3.6 0 -6.88 -0.96 -9.840000000000002 -2.64 c -5.84 -3.3600000000000003 -9.76 -9.68 -9.76 -16.96 c0 -7.28 3.9200000000000004 -13.600000000000001 9.76 -16.96 C25.84 5.120000000000001 29.760000000000005 11.440000000000001 29.760000000000005 18.72z" pathLength="100" stroke-width="4" fill="none" class="track"></path>
    <path d="M29.760000000000005 18.72 c0 7.28 -3.9200000000000004 13.600000000000001 -9.840000000000002 16.96 c -2.8800000000000003 1.6800000000000002 -6.24 2.64 -9.840000000000002 2.64 c -3.6 0 -6.88 -0.96 -9.76 -2.64 c0 -7.28 3.9200000000000004 -13.52 9.840000000000002 -16.96 c2.8800000000000003 -1.6800000000000002 6.24 -2.64 9.76 -2.64 S26.880000000000003 17.040000000000003 29.760000000000005 18.72 c5.84 3.3600000000000003 9.76 9.68 9.840000000000002 16.96 c -2.8800000000000003 1.6800000000000002 -6.24 2.64 -9.76 2.64 c -3.6 0 -6.88 -0.96 -9.840000000000002 -2.64 c -5.84 -3.3600000000000003 -9.76 -9.68 -9.76 -16.96 c0 -7.28 3.9200000000000004 -13.600000000000001 9.76 -16.96 C25.84 5.120000000000001 29.760000000000005 11.440000000000001 29.760000000000005 18.72z" pathLength="100" stroke-width="4" fill="none" class="car"></path>
  </svg>
</div>`;

// ---------------------------------------------------------------------------
// Factory: initUIRenderer — returns IIFE-dependent rendering functions
// ---------------------------------------------------------------------------

export function initUIRenderer({ getRefs, setBusy }) {

  function updateLiveRegion(msg) {
    const refs = getRefs();
    if (refs && refs.versionLabel) {
      refs.versionLabel.textContent = msg;
      refs.versionLabel.setAttribute('aria-live', 'polite');
    }
  }

  const renderLoading = (msg = 'Loading...') => {
    setBusy(true);
    const refs = getRefs();
    const readingsContainer = (typeof document !== 'undefined') ? document.getElementById('readings-container') : null;
    const contentArea = (refs && refs.contentArea) || ((typeof document !== 'undefined') ? document.getElementById('content-area') : null);
    const spinnerHtml = `<div class="loading">${SPINNER_SVG}<p>${msg}</p></div>`;

    try {
      if (readingsContainer) {
        readingsContainer.innerHTML = spinnerHtml;
      } else if (contentArea) {
        const existingLectionary = contentArea.querySelector && contentArea.querySelector('#lectionary-content');
        if (existingLectionary) {
          try {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = spinnerHtml;
            const spinnerNode = wrapper.firstElementChild || wrapper;
            try { contentArea.insertBefore(spinnerNode, existingLectionary); } catch (_insertErr) { contentArea.appendChild(spinnerNode); }
          } catch (_e) {
            try { const s = document.createElement('div'); s.className = 'loading'; s.textContent = msg; contentArea.appendChild(s); } catch (_) { /* ignore */ }
          }
        } else {
          contentArea.innerHTML = spinnerHtml;
        }
      }
    } catch (e) {
      console.warn('[STRATEGY-C] failed to render loading spinner into target', e);
      try {
        if (refs && refs.contentArea) {
          const s = document.createElement('div');
          s.className = 'loading';
          s.textContent = msg;
          refs.contentArea.appendChild(s);
        }
      } catch (ee) { console.warn('[STRATEGY-C] fallback also failed', ee); }
    }
    updateLiveRegion(msg);
  };

  async function _tryRenderWithNotificationModule(text) {
    try {
      const mod = await import(new URL('../errorNotification.js', import.meta.url).href).catch(() => null);
      if (mod && typeof mod.renderErrorNotification === 'function') {
        const title = 'Divine warning:';
        const visible = (mod && typeof mod.randomDivineMessage === 'function') ? mod.randomDivineMessage() : 'An error occurred';
        const refs = getRefs();
        const container = (refs && refs.contentArea) ? refs.contentArea : document.getElementById('content-area');
        const notification = mod.renderErrorNotification(title, visible, () => {
          try { if (container) container.innerHTML = ''; } catch (_) { /* ignore */ }
        });
        if (container) {
          try { container.innerHTML = ''; container.appendChild(notification); } catch (_e) {
            try { container.innerHTML = `<div class="error"><strong>Error:</strong> ${text}</div>`; } catch (_) { /* ignore */ }
          }
        } else if (typeof document !== 'undefined') {
          try { document.body.appendChild(notification); setTimeout(() => { try { notification.remove(); } catch (_) { /* ignore */ } }, 5000); } catch (_e) { /* ignore */ }
        }
        updateLiveRegion(`Error: ${text}`);
        return true;
      }
    } catch (impErr) {
      try { console.error('[renderError] failed to import errorNotification', impErr); } catch (_e) { /* ignore */ }
    }
    return false;
  }

  const renderError = async (msg) => {
    setBusy(false);
    try {
      logger.error('renderError', { message: msg, ENV_PATH: BASE_PATH });
    } catch (logErr) {
      console.error('[Logger] failed to log renderError', logErr);
    }
    const text = msg instanceof Error ? msg.message : String(msg);

    const handled = await _tryRenderWithNotificationModule(text);
    if (handled) return;

    function createSimpleError(title, visibleText) {
      const notification = document.createElement('div');
      notification.className = 'error-notification';
      const h = document.createElement('h3');
      h.textContent = title;
      notification.appendChild(h);
      if (visibleText) {
        const p = document.createElement('div');
        p.textContent = visibleText;
        notification.appendChild(p);
      }
      return notification;
    }

    const refs = getRefs();
    const contentArea = (refs && refs.contentArea) ? refs.contentArea : getById('content-area');
    if (contentArea) {
      try { contentArea.innerHTML = ''; } catch (_e) { /* ignore */ }
      try {
        const simple = createSimpleError('Unable to load readings', 'Please try again, choose another date, or check your connection.');
        const details = document.createElement('div');
        details.className = 'sr-only';
        details.textContent = text;
        simple.appendChild(details);
        contentArea.appendChild(simple);
      } catch (_e) {
        try { contentArea.innerHTML = `<div class="error"><strong>Error:</strong> ${text}</div>`; } catch (_) { /* ignore */ }
      }
    }
    updateLiveRegion(`Error: ${text}`);
  };

  function _populateBilingualFields(dayData) {
    let lectionaryContent = getById('lectionary-content');
    if (!lectionaryContent) {
      try {
        const contentArea = getById('content-area') || document.body;
        lectionaryContent = document.createElement('section');
        lectionaryContent.id = 'lectionary-content';
        lectionaryContent.style.display = 'none';
        lectionaryContent.setAttribute('aria-labelledby', 'lectionary-title');
        lectionaryContent.setAttribute('data-qa', 'lectionary-content');
        lectionaryContent.innerHTML = `
            <header class="lectionary-card lec-header" data-qa="lec-header">
              <h2 id="lectionary-title" class="lectionary-title" data-qa="title">
                <span class="title-en" lang="en" data-qa="title-en" data-testid="title-en">\u00A0</span>
                <span class="title-mi" lang="mi" data-qa="title-mi" data-testid="title-mi">\u00A0</span>
              </h2>
              <div class="lectionary-meta" data-qa="meta-badges" aria-label="Lectionary metadata"></div>
            </header>
            <section class="lectionary-card collect-section" data-qa="collect-section" aria-labelledby="collect-title">
              <h3 id="collect-title" class="sr-only">Collect</h3>
              <span class="collect-en" lang="en" data-qa="collect-en">\u00A0</span>
              <span class="collect-mi" lang="mi" data-qa="collect-mi">\u00A0</span>
            </section>
            <section class="lectionary-card subtitle-section" data-qa="subtitle-section" aria-labelledby="subtitle-title">
              <h3 id="subtitle-title" class="sr-only">Subtitle</h3>
              <span class="subtitle-en" lang="en" data-qa="subtitle-en">\u00A0</span>
              <span class="subtitle-mi" lang="mi" data-qa="subtitle-mi">\u00A0</span>
            </section>
            <section class="lectionary-card variation-section" data-qa="variation-section" aria-labelledby="variation-title">
              <h3 id="variation-title" class="sr-only">Variation</h3>
              <span class="variation-en" lang="en" data-qa="variation-en">\u00A0</span>
              <span class="variation-mi" lang="mi" data-qa="variation-mi">\u00A0</span>
            </section>
            <section class="lectionary-card ccp-section" data-qa="ccp-section" aria-labelledby="ccp-title">
              <h3 id="ccp-title" class="sr-only">Celebrating Common Prayer</h3>
              <span class="celebrating-common-prayer-en" lang="en" data-qa="ccp-en">\u00A0</span>
              <span class="celebrating-common-prayer-mi" lang="mi" data-qa="ccp-mi">\u00A0</span>
            </section>
          `;
        try { if (contentArea) contentArea.appendChild(lectionaryContent); else document.body.appendChild(lectionaryContent); } catch (_e) { /* ignore */ }
      } catch (_e) { /* best-effort: continue if creation fails */ }
    }
    if (!lectionaryContent) return;

    // Title
    const titleEn = query('.title-en', lectionaryContent);
    const titleMi = query('.title-mi', lectionaryContent);
    if (titleEn) { titleEn.textContent = (dayData.title_en && dayData.title_en !== '\u00A0') ? dayData.title_en : (dayData.title || '\u00A0'); titleEn.style.display = 'block'; }
    if (titleMi) { titleMi.textContent = (dayData.title_maori && dayData.title_maori !== '\u00A0') ? dayData.title_maori : (dayData.title_mi || '\u00A0'); titleMi.style.display = 'block'; }
    // Subtitle
    const subtitleEn = query('.subtitle-en', lectionaryContent);
    const subtitleMi = query('.subtitle-mi', lectionaryContent);
    if (subtitleEn) { subtitleEn.textContent = (dayData.subtitle_en && dayData.subtitle_en !== '\u00A0') ? dayData.subtitle_en : (dayData.subtitle || '\u00A0'); subtitleEn.style.display = 'block'; }
    if (subtitleMi) { subtitleMi.textContent = (dayData.subtitle_maori && dayData.subtitle_maori !== '\u00A0') ? dayData.subtitle_maori : (dayData.subtitle_mi || '\u00A0'); subtitleMi.style.display = 'block'; }
    // Collect
    const collectEn = query('.collect-en', lectionaryContent);
    const collectMi = query('.collect-mi', lectionaryContent);
    const collectSectionStatic = query('.collect-section', lectionaryContent);
    const hasCollectContent = Boolean(
      (dayData && ((dayData.collect_en && String(dayData.collect_en).trim() && dayData.collect_en !== '\u00A0') ||
                   (dayData.collect && String(dayData.collect).trim() && dayData.collect !== '\u00A0') ||
                   (dayData.collects && typeof dayData.collects === 'object' && Object.keys(dayData.collects).length > 0) ||
                   (dayData.collect_maori && String(dayData.collect_maori).trim() && dayData.collect_maori !== '\u00A0') ||
                   (dayData.collect_mi && String(dayData.collect_mi).trim() && dayData.collect_mi !== '\u00A0')))
    );
    if (!hasCollectContent) {
      try {
        if (collectEn) { collectEn.textContent = '\u00A0'; collectEn.style.display = 'block'; }
        if (collectMi) { collectMi.textContent = '\u00A0'; collectMi.style.display = 'block'; }
        if (collectSectionStatic) { collectSectionStatic.setAttribute('aria-hidden', 'true'); collectSectionStatic.style.display = 'none'; }
      } catch (_e) { /* best-effort hide */ }
    } else {
      try {
        if (collectEn) { collectEn.textContent = (dayData.collect_en && dayData.collect_en !== '\u00A0') ? dayData.collect_en : (dayData.collect || '\u00A0'); collectEn.style.display = 'block'; }
        if (collectMi) { collectMi.textContent = (dayData.collect_maori && dayData.collect_maori !== '\u00A0') ? dayData.collect_maori : (dayData.collect_mi || '\u00A0'); collectMi.style.display = 'block'; }
        if (collectSectionStatic) { collectSectionStatic.removeAttribute('aria-hidden'); collectSectionStatic.style.display = ''; }
      } catch (_e) { /* best-effort show */ }
    }
    // Variation
    const variationEn = query('.variation-en', lectionaryContent);
    const variationMi = query('.variation-mi', lectionaryContent);
    if (variationEn) { variationEn.textContent = (dayData.variation_en && dayData.variation_en !== '\u00A0') ? dayData.variation_en : (dayData.variation || '\u00A0'); variationEn.style.display = 'block'; }
    if (variationMi) { variationMi.textContent = (dayData.variation_maori && dayData.variation_maori !== '\u00A0') ? dayData.variation_maori : (dayData.variation_mi || '\u00A0'); variationMi.style.display = 'block'; }
    // Celebrating Common Prayer
    const ccpEn = query('.celebrating-common-prayer-en', lectionaryContent);
    const ccpMi = query('.celebrating-common-prayer-mi', lectionaryContent);
    if (ccpEn) { ccpEn.textContent = (dayData.celebrating_common_prayer_en && dayData.celebrating_common_prayer_en !== '\u00A0') ? dayData.celebrating_common_prayer_en : (dayData.celebrating_common_prayer || '\u00A0'); ccpEn.style.display = 'block'; }
    if (ccpMi) { ccpMi.textContent = (dayData.celebrating_common_prayer_maori && dayData.celebrating_common_prayer_maori !== '\u00A0') ? dayData.celebrating_common_prayer_maori : (dayData.celebrating_common_prayer_mi || '\u00A0'); ccpMi.style.display = 'block'; }
    // Meta badges
    const metaBadges = query('.lectionary-meta', lectionaryContent);
    if (metaBadges) {
      metaBadges.innerHTML = '';
      if (dayData.liturgical_colour) {
        const badge = document.createElement('span');
        badge.className = 'badge liturgical-colour';
        badge.setAttribute('data-qa', 'badge-colour');
        badge.textContent = dayData.liturgical_colour;
        metaBadges.appendChild(badge);
      }
      if (dayData.day_of_week) {
        const badge = document.createElement('span');
        badge.className = 'badge day-of-week';
        badge.setAttribute('data-qa', 'badge-day');
        badge.textContent = dayData.day_of_week;
        metaBadges.appendChild(badge);
      }
    }
    lectionaryContent.style.display = '';
    lectionaryContent.setAttribute('aria-hidden', 'false');
  }

  function renderDay(dayData, selectedDate) {
    // Remove lingering loading/error UI before rendering new content
    try {
      document.querySelectorAll('.loading, .spinner, .error-notification').forEach(el => {
        try { el.remove(); } catch (_e) { /* ignore */ }
      });
    } catch (_e) { /* ignore */ }

    try { document.querySelectorAll('.render-fallback').forEach(n => n.remove()); } catch (_e) { /* ignore */ }
    try { document.querySelector('.loading')?.remove(); } catch (_e) { /* ignore */ }

    const container = ensureReadingsContainer();
    if (!container) {
      logger && logger.error && logger.error('renderDay: no display container available');
      try { renderError('Display container not found'); } catch (_e) { /* ignore */ }
      return;
    }

    try { const ca = document.getElementById('content-area'); if (ca) ca.setAttribute('data-content-loaded', 'false'); } catch (_e) { /* ignore */ }

    container.innerHTML = '';
    const dateStr = selectedDate || (dayData && dayData.date) || '';
    // Parse ISO dates as local midnight so display formatting uses the same
    // local components as the rest of the app (no timezone shifting).
    const d = dateStr
      ? (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(dateStr + 'T00:00:00') : new Date(dateStr))
      : new Date();
    const formattedDate = formatDateLongForDisplayMode(d, getDateFormatMode());

    const raw = dayData && dayData.liturgical_colour ? String(dayData.liturgical_colour).trim() : '';

    // Update preview indicator
    const preview = getById('ui-preview-indicator');
    if (preview) {
      preview.className = 'colour-indicator premium';
      const codeLetters = raw.split('').filter(ch => /[A-Za-z]/.test(ch)).map(ch => ch.toUpperCase());
      codeLetters.forEach(c => preview.classList.add(c));
      preview.textContent = raw.toUpperCase();
    }
    const indicator = query('#readings-container .lectionary-header .colour-indicator');
    if (indicator) {
      indicator.className = 'colour-indicator';
      const codeLetters = raw.split('').filter(ch => /[A-Za-z]/.test(ch)).map(ch => ch.toUpperCase());
      codeLetters.forEach(c => indicator.classList.add(c));
      indicator.textContent = raw.toUpperCase();
    }

    const helpers = { formatReadingType, renderReadingGroup };
    const fragment = document.createDocumentFragment();
    const { season, colour } = resolveSeasonAndColour(dayData);
    fragment.appendChild(createHeader(dayData, formattedDate, raw, season, colour));
    fragment.appendChild(createReadingsSection(dayData, helpers));
    const collect = createCollectSection(dayData);
    if (collect) fragment.appendChild(collect);
    const altReadings = createAlternativeReadingsSection(dayData);
    if (altReadings) fragment.appendChild(altReadings);
    const notes = createNotesSection(dayData);
    if (notes) fragment.appendChild(notes);
    const publicHoliday = createPublicHolidayIndicator(dayData);
    if (publicHoliday) fragment.appendChild(publicHoliday);
    container.appendChild(fragment);

    _populateBilingualFields(dayData);

    container.setAttribute('aria-live', 'polite');
    try { const ca = document.getElementById('content-area'); if (ca) ca.setAttribute('data-content-loaded', 'true'); } catch (_e) { /* ignore */ }
    setBusy(false);
  }

  return { renderDay, renderLoading, renderError, updateLiveRegion };
}
