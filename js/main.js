/**
 * Date navigation logic for Anglican Lectionary Viewer
 * Ensures correct local date initialization and navigation.
 */


import i18next from './lib/i18n.js';
import logger, { fetchJsonWithMeta } from './logger.js';
import { normaliseQuery } from './normaliseQuery.js';
import { init as initSideIndicator } from './sideIndicator.js';
import { SwipeNavigation } from './swipe-navigation.js';
import * as ReadingRenderer from './reading-renderer.js';
import { formatReadingType, ensureYearDisplay, initUIRenderer, initColourObserver, initRevealObserver } from './lib/uiRenderer.js';
import { initUISettings } from './lib/uiSettings.js';
import { initBusyState } from './lib/busyState.js';
import { formatDate, formatDateForDisplayMode, getDateFormatMode, computeInitialCurrentDate } from './lib/date-utils.js';
import { initRefs, on, query, getById } from './lib/dom-adapter.js';
import { appState, MIN_DATE, MAX_DATE, NAV_DEBOUNCE_MS, setVisualState, safeSetAria, updateButtonStates, updateIndicatorFromCache } from './lib/stateManager.js';
import { initNavigation, setNavNavigating, handlePrevDay, handleNextDay, handleKeyDown } from './lib/navigationHandler.js';
import { retryWithBackoff, BASE_PATH, API_BASE, computeJsonMeta, validateLectionaryShape, BibleGatewayAPI, LectionaryApi } from './lib/apiHandler.js';

import loadingManager, { setBusy as setBusyManager } from './lib/loadingStateManager.js';

// Provide a safe global setBusy backed by LoadingStateManager
try {
 if (typeof window !== 'undefined' && typeof window.setBusy !== 'function') {
   window.setBusy = setBusyManager;
 }
} catch (e) {
 // Best-effort only; failures here should not block initialization
}

// Local alias for module usage (will be replaced by a wrapper further down)
let setBusy = setBusyManager;

// Load language resources dynamically (browser-only; avoid Node/Vitest URL parsing errors)
if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof fetch === 'function') {
  const isTestRuntime = typeof process !== 'undefined' && process?.env?.NODE_ENV === 'test';
  if (!isTestRuntime) {
    fetch(new URL('../locales/en.json', import.meta.url).href)
      .then(res => res.json())
      .then(data => {
        i18next.addResourceBundle('en', 'translation', data, true, true);
      })
      .catch(() => {});
    fetch(new URL('../locales/mi.json', import.meta.url).href)
      .then(res => res.json())
      .then(data => {
        i18next.addResourceBundle('mi', 'translation', data, true, true);
      })
      .catch(() => {});
  }

  // Example: expose a global function to switch language
  window.setLocale = (lng) => {
    i18next.changeLanguage(lng);
    // Optionally trigger a UI re-render if needed
  };
}

let refs;

if (typeof document === 'undefined') {
  // Node / test environment: avoid running browser-only initialization.
  // Provide minimal no-op globals that test code may expect to exist.
  try {
    if (typeof globalThis !== 'undefined') {
      globalThis.renderDay = globalThis.renderDay || (() => {});
      globalThis.renderError = globalThis.renderError || (() => {});
      globalThis.__lectionaryDisplayHelpers = globalThis.__lectionaryDisplayHelpers || { renderDay: globalThis.renderDay, renderError: globalThis.renderError };
    }
  } catch (error_) {
    // Log minimal diagnostic instead of silently swallowing
    try { console.debug('[main] init shim error', error_); } catch (error__) { /* best-effort */ }
  }
} else {
  // Provide a provisional, synchronous no-op exposure of render helpers for browser-like
  // environments where tests import this module and expect a render helper immediately.
  // The real implementations defined later in this file will overwrite these stubs.
  try {
    if (typeof window !== 'undefined') {
      window.__lectionaryDisplayHelpers = window.__lectionaryDisplayHelpers || {};
      if (typeof window.__lectionaryDisplayHelpers.renderDay !== 'function') {
        window.__lectionaryDisplayHelpers.renderDay = function () { /* provisional no-op */ };
      }
      if (typeof window.__lectionaryDisplayHelpers.renderError !== 'function') {
        window.__lectionaryDisplayHelpers.renderError = function (msg) { /* provisional */ };
      }
      if (typeof window.renderDay !== 'function') {
        try { window.renderDay = window.__lectionaryDisplayHelpers.renderDay; } catch (e) {}
      }
      if (typeof window.renderError !== 'function') {
        try { window.renderError = window.__lectionaryDisplayHelpers.renderError; } catch (e) {}
      }
    }
  } catch (e) {
    // best-effort only; failures here should not block module initialization
  }


// Diagnostic/compatibility shim: minimal renderError available to legacy code paths.
// Minimal module-scope renderError fallback. The rich implementation lives in
// lib/uiRenderer.js and is exposed to globalThis by the main IIFE further down.
function renderError(message) {
  try { console.error('[UI renderError]', message); } catch (_) {}
  const text = message instanceof Error ? message.message : String(message);
  const container = getById('content-area');
  if (container) {
    try {
      container.innerHTML = '';
      const errDiv = document.createElement('div');
      errDiv.className = 'error';
      errDiv.setAttribute('role', 'alert');
      errDiv.textContent = 'Error: ' + text;
      container.appendChild(errDiv);
      container.setAttribute('aria-live', 'polite');
    } catch (_) {}
  }
}
// retryWithBackoff, detectBasePath, BASE_PATH, API_BASE moved to lib/apiHandler.js

  // Encapsulate date-range and initial UI setup into focused helpers to reduce IIFE complexity.
  // Always use local time, set hours to 0 to avoid timezone drift
  const now = new Date();

  // State variables (currentDate, MIN_DATE, MAX_DATE, NAV_DEBOUNCE_MS) managed by stateManager.js

  function onDomReadySetFooterAndLog() {
    const yearSpan = getById('year');
    if (yearSpan) {
      yearSpan.textContent = new Date().getFullYear();
    }
  }

  if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function') globalThis.addEventListener('DOMContentLoaded', onDomReadySetFooterAndLog);

  // updateIndicatorFromCache moved to stateManager.js

  // DOM elements
  const prevBtn = getById('prev-day');
  const nextBtn = getById('next-day');
  let dateSpan = getById('current-date');
  
  // If missing, inject the date span after the navigation buttons
  if (dateSpan == null) {
    dateSpan = document.createElement('span');
    dateSpan.id = 'current-date';
    dateSpan.classList.add('date-value');
    dateSpan.style.marginLeft = '1em';
    if (nextBtn && nextBtn.parentNode) {
      nextBtn.parentNode.insertBefore(dateSpan, nextBtn.nextSibling);
    } else {
      // Fallback for test environments or missing parent
      document.body.appendChild(dateSpan);
    }
  }
  
  // Ensure the initial UI reflects the date-picker value synchronously so
  // unit tests that import the module and dispatch DOMContentLoaded observe
  // the expected date without relying on other async loading paths.
  try {
    const initialPicker = getById('date-picker');
    if (initialPicker && initialPicker.value) {
      const parsedInitial = new Date(initialPicker.value + 'T00:00:00');
      dateSpan.textContent = isNaN(parsedInitial.getTime())
        ? initialPicker.value
        : formatDateForDisplayMode(parsedInitial, getDateFormatMode());
      dateSpan.setAttribute('aria-live', 'polite');
      dateSpan.setAttribute('role', 'status');
    }
  } catch (error_) {
    try { console.debug('[main] initialPicker sync failed', error_); } catch (error__) {}
  }

  // Unified date handler that syncs all date representations and loads content
  // Enhanced setDate: emits custom events, enforces min/max, manages ARIA, and caches
  function setDate(newDate, shouldLoadContent = true) {
    const formattedNew = formatDate(newDate);
    const formattedCurrent = appState.currentDate ? formatDate(appState.currentDate) : null;
    const picker = document.getElementById('date-picker');
    // Display string (mode-aware) is compared against the span; the picker
    // value stays ISO. Keeping these separate preserves the idempotency guard.
    const displayNew = formatDateForDisplayMode(newDate, getDateFormatMode());
    const uiMatches = (dateSpan && dateSpan.textContent === displayNew) && (!picker || picker.value === formattedNew);
    if (formattedCurrent === formattedNew && uiMatches) {
      return;
    }

    // Enforce min/max date boundaries
    if (newDate.getTime() < MIN_DATE.getTime()) newDate = new Date(MIN_DATE.getTime());
    if (newDate.getTime() > MAX_DATE.getTime()) newDate = new Date(MAX_DATE.getTime());

    appState.currentDate = new Date(newDate.getTime());

    // Update indicator immediately from cache
    updateIndicatorFromCache(appState.currentDate);

    // Persist current date to localStorage
    try {
      localStorage.setItem('selectedLectionaryDate', formatDate(appState.currentDate));
    } catch (error_) {
      console.warn('[DEBUG] setDate: error writing selectedLectionaryDate to localStorage:', error_);
    }

    // Update navigation display (display format only; picker/API/cache stay ISO)
    if (dateSpan) {
      dateSpan.textContent = formatDateForDisplayMode(appState.currentDate, getDateFormatMode());
      dateSpan.setAttribute('aria-live', 'polite');
      dateSpan.setAttribute('role', 'status');
    }

    // Update date picker to stay in sync and enforce min/max
    let datePicker = getById('date-picker');
    if (datePicker) {
      datePicker.value = formatDate(appState.currentDate);
      datePicker.setAttribute('min', formatDate(MIN_DATE));
      datePicker.setAttribute('max', formatDate(MAX_DATE));
      // Do NOT expose ARIA numeric/value attributes on a native date control.
      // Native <input type="date"> has platform semantics; adding aria-valuemin/aria-valuemax/aria-valuenow
      // confuses assistive tech. If a custom composite date control is implemented later,
      // expose proper ARIA on that control instead.
    }

    // Update button states
    updateButtonStates();

    // Emit custom event for date change
    if (typeof document !== 'undefined' && document.dispatchEvent) {
      try {
        // Ensure a canonical busy state is applied synchronously when callers request loads.
        // Use the centralized loading manager if available to avoid duplicate counters.
        if (shouldLoadContent) {
          try {
            if (typeof loadingManager !== 'undefined' && loadingManager.isLoading && !loadingManager.isLoading()) {
              // Not currently loading — apply local busy which also updates manager via setBusy
              if (typeof setBusy === 'function') setBusy(true);
            } else if (typeof loadingManager === 'undefined') {
              // Fallback: no manager available
              if (typeof setBusy === 'function') setBusy(true);
            }
          } catch (e) {
            try { if (typeof setBusy === 'function') setBusy(true); } catch (err) {}
          }
        }

        const event = new CustomEvent('lectionaryDateChanged', {
          detail: { date: formatDate(appState.currentDate) }
        });
        document.dispatchEvent(event);
        // Emit loading state event
        const loadingEvent = new CustomEvent('lectionaryLoading', {
          detail: { date: formatDate(appState.currentDate) }
        });
        document.dispatchEvent(loadingEvent);
        // Emit navigationDateChanged for UI IIFE to trigger loadDate
        try {
          document.dispatchEvent(
            new CustomEvent('navigationDateChanged', {
              detail: { date: formatDate(appState.currentDate), shouldLoad: true }
            })
          );
        } catch (error_) { try { console.debug('[main] dispatch navigationDateChanged failed', error_); } catch (error__) {} }
      } catch (error_) { try { console.debug('[main] setDate dispatch event failed', error_); } catch (error__) {} }
    }

    // Automatically load content for the new date
    if (shouldLoadContent) {
      // Return the promise so callers (navigation handlers) can await completion.
      return loadDateContent();
    }
    // Return a resolved promise for consistent return type when not loading.
    return Promise.resolve();
  }

  // safeSetAria + updateButtonStates → moved to stateManager.js

  // --- renderDay and helpers (ES6+ module safe, minimal risk) ---



  // Duplicate renderDay removed — use the safe, container-scoped renderDay defined later in the file.
  // The scoped implementation (prefers #readings-container) is declared further down to avoid overwriting global layout.

  // --- Defensive check in loadDateContent before calling renderDay ---
  // Load content for current date, with localStorage caching and loading/error states
  // --- PATCH B: Robust polling for window.renderDay before fallbackRender ---
  function pollForRenderDay(maxAttempts = 5, interval = 40) {
    return new Promise(resolve => {
      let attempts = 0;
      function check() {
        const fn = (typeof globalThis !== 'undefined' && typeof globalThis.renderDay === 'function' ? globalThis.renderDay : null)
          || (typeof document !== 'undefined' && typeof renderDay === 'function' ? renderDay : null);
        if (fn) return resolve(fn);
        if (++attempts >= maxAttempts) return resolve(null);
        // prevent timer firing after context close
        setTimeout(() => {
          if (typeof document === 'undefined' || !document.body) return;
          try {
            // If both globalThis and document are unavailable (test teardown), give up early.
            if (typeof document === 'undefined' && typeof globalThis === 'undefined') return resolve(null);
            check();
          } catch (e) { console.debug && console.debug('[pollForRenderDay] guard', e); }
        }, interval);
      }
      check();
    });
  }

  async function loadDateContent() {
    // Abort any ongoing fetch for previous date changes
    if (appState.currentAbortController) {
      appState.currentAbortController.abort();
    }
    appState.currentAbortController = new AbortController();
    const signal = appState.currentAbortController.signal;

    const date = formatDate(appState.currentDate);
    const cacheKey = `lectionary:${date}`;
    const datePicker = getById('date-picker');
    if (datePicker) datePicker.value = date;

    // Centralize busy/ARIA handling
    const applyLoadingUi = () => {
      try {
        // If the centralized manager already marked loading (e.g. via navigation.start), avoid double increment
        if (typeof loadingManager !== 'undefined' && typeof loadingManager.isLoading === 'function' && loadingManager.isLoading()) {
          // already loading; ensure visual state present but avoid extra counter increment
          try { setVisualState('ui-busy'); } catch (e) {}
        } else if (typeof setBusy === 'function') {
          setBusy(true);
        } else {
          try { setVisualState('ui-busy'); } catch (e) {}
        }
      } catch (e) {
        // Best-effort fallback to previous behaviour
        try { if (typeof setBusy === 'function') setBusy(true); else setVisualState('ui-busy'); } catch (err) {}
      }
      if (dateSpan) {
        try {
          dateSpan.setAttribute('aria-busy', 'true');
          dateSpan.setAttribute('aria-live', 'polite');
          dateSpan.setAttribute('role', 'status');
        } catch (e) { /* guard */ }
      }
      // Test hook: mark content as not loaded while fetching/rendering
      try { const ca = document.getElementById('content-area'); if (ca) ca.setAttribute('data-content-loaded','false'); } catch (e) {}
    };

    const clearLoadingUi = () => {
      try {
        if (typeof setBusy === 'function') setBusy(false);
        else if (typeof globalThis !== 'undefined' && typeof globalThis.setBusy === 'function') globalThis.setBusy(false);
        else setVisualState('ui-ready');
      } catch (e) { try { setVisualState('ui-ready'); } catch (err) {} }
      try { if (dateSpan) dateSpan.setAttribute('aria-busy', 'false'); } catch (e) {}
      // Removed immediate updateButtonStates call - let setBusy handle button state updates after busy delay
    };

    applyLoadingUi();

    // Helper: perform network fetch and return normalized data or throw
    async function _fetchLectionary(dateStr, signal) {
      const resp = await retryWithBackoff(() => fetch(`${API_BASE}lectionary/date/${dateStr}`, { signal }), { logger, url: `${API_BASE}lectionary/date/${dateStr}`, signal }).catch(r => r);
      if (resp && typeof resp.ok === 'boolean' && !resp.ok) {
        const body = await (resp.json ? resp.json().catch(() => null) : Promise.resolve(null));
        throw new Error(body && body.error ? body.error : `HTTP ${resp.status}`);
      }
      const data = await (resp && resp.json ? resp.json().catch(() => resp) : resp);
      if (!data || !data.success || !data.data) throw new Error(data && data.error ? data.error : 'No data');
      return data;
    }

    function _fallbackRender(dataObj, selDate) {
      try {
        const content = getById('content-area') || document.body;
        const container = document.createElement('div');
        container.className = 'render-fallback';
        container.innerHTML = `<div><strong>Loaded date:</strong> ${selDate}</div><pre style="white-space:pre-wrap;">${JSON.stringify(dataObj && (dataObj.readings || dataObj), null, 2)}</pre>`;
        content.appendChild(container);
        setTimeout(() => { try { container.remove(); } catch (_) {} }, 2500);
      } catch (e) { /* ignore */ }
    }

    function _updateRecentCache(dateStr) {
      try {
        let recent = JSON.parse(localStorage.getItem('lectionary:recent') || '[]');
        recent = recent.filter(d => d !== dateStr);
        recent.unshift(dateStr);
        if (recent.length > 10) recent = recent.slice(0, 10);
        localStorage.setItem('lectionary:recent', JSON.stringify(recent));
      } catch (e) { try { console.debug('[main] update recent cache failed', e); } catch (_) {} }
    }

    function _showCachedReadingNotice(dateStr) {
      const content = getById('content-area');
      if (!content) return;

      let updatedAt;
      try {
        const timestamp = Number(localStorage.getItem(`lectionary:cached-at:${dateStr}`));
        if (Number.isFinite(timestamp) && timestamp > 0) {
          updatedAt = new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short'
          }).format(new Date(timestamp));
        }
      } catch (error) {
        console.warn('[main] Could not read cached reading timestamp:', error);
      }

      const notice = document.createElement('p');
      notice.className = 'cached-reading-notice';
      notice.setAttribute('role', 'status');
      notice.setAttribute('aria-live', 'polite');

      const english = document.createElement('span');
      english.lang = 'en';
      english.textContent = updatedAt
        ? `This saved reading may be out of date. Last refreshed: ${updatedAt}.`
        : 'This saved reading may be out of date. Its last refresh time is unknown.';

      const maori = document.createElement('span');
      maori.lang = 'mi';
      maori.textContent = updatedAt
        ? `He pānuitanga kua tiakina tēnei; tērā pea kua tawhito. Wā whakahou whakamutunga: ${updatedAt}.`
        : 'He pānuitanga kua tiakina tēnei; tērā pea kua tawhito. Kāore e mōhiotia te wā whakahou whakamutunga.';

      notice.append(english, maori);
      content.querySelector('.cached-reading-notice')?.remove();
      content.prepend(notice);
    }

    function _clearCachedReadingNotice() {
      getById('content-area')?.querySelector('.cached-reading-notice')?.remove();
    }

    // Attempt to use cache first; returns true if rendering occurred.
    async function _applyCachedRenderIfAvailable(dateStr, cacheKeyStr) {
      try {
        const cachedStr = localStorage.getItem(cacheKeyStr);
        if (!cachedStr) return false;
        const cached = JSON.parse(cachedStr);
        if (!cached || cached.date !== dateStr) return false;
        const renderFn = await pollForRenderDay();
        const finalRender = renderFn || _fallbackRender;
        finalRender(cached, dateStr);
        _showCachedReadingNotice(dateStr);
        clearLoadingUi();
        _updateRecentCache(dateStr);
        return true;
      } catch (e) { try { console.debug('[main] cache read/parse failed', e); } catch (_) {} }
      return false;
    }

    try {
      const found = await _applyCachedRenderIfAvailable(date, cacheKey);
      if (found) {
        appState.currentAbortController = null;
        return;
      }

      // Fetch data and render using a focused helper to reduce nesting complexity
      const payload = await _fetchLectionary(date, signal);
      // Cache result
      try {
        localStorage.setItem(cacheKey, JSON.stringify(payload.data));
        localStorage.setItem(`lectionary:cached-at:${date}`, String(Date.now()));
        _updateRecentCache(date);
      } catch (e) { try { console.debug('[main] caching response failed', e); } catch (_) {} }

      const renderFn = await pollForRenderDay();
      const finalRender = renderFn || _fallbackRender;
      finalRender(payload.data, date);
      _clearCachedReadingNotice();
      clearLoadingUi();
      // CRITICAL: Explicit cleanup as backup to ensure waitForAppStable passes
      try {
        document.querySelectorAll('.loading, .spinner, .error-notification').forEach(el => {
          try { el.remove(); } catch (e) {}
        });
      } catch (e) {}
      appState.currentAbortController = null;

      // Populate church name in header
      try {
        const churchEn = document.querySelector('.church-name-en');
        const churchMi = document.querySelector('.church-name-mi');
        if (churchEn && payload.data && payload.data.source && payload.data.source.lectionary && payload.data.source.lectionary.church) {
          const church = payload.data.source.lectionary.church;
          churchEn.textContent = church.name_en || church.name || '';
          churchMi.textContent = church.whare_karakia_name || church.name_mi || church.te_reo_name || '';
        }
      } catch (e) { }

      // Update year letter in UI if present (robust fallback)
      try {
        const yearInfo = payload?.yearInfo || payload?.meta?.yearInfo || {};
        const resolvedLetter = yearInfo?.letter || payload?.data?.liturgical_year || payload?.data?.year || payload?.data?.lectionary_year || payload?.data?.yearInfo?.letter || null;
        const displayEl = document.getElementById('lectionary-display');
        if (displayEl) {
          const text = resolvedLetter ? `Year ${resolvedLetter}` : 'Year —';
          try { ensureYearDisplay(text); } catch (e) { displayEl.textContent = text; try { displayEl.style.display = ''; displayEl.removeAttribute('hidden'); } catch (ee) {} }
        }
      } catch (e) { /* non-fatal */ }
    } catch (err) {
      try { console.error('[DIAG loadDateContent] fetch error:', err); } catch (_) {}
      if (err.name === 'AbortError') {
        try { console.log('[DIAG] fetch aborted'); } catch (_) {}
      } else {
        renderError('Failed to load lectionary data');
      }
      // Ensure buttons are re-enabled after API failure to prevent UI lock
      setBusy(false);
      setVisualState('ui-ready');
      try { if (dateSpan) dateSpan.setAttribute('aria-busy', 'false'); } catch (_) {}
      appState.currentAbortController = null;
      if (typeof document !== 'undefined' && document.dispatchEvent) {
        try {
          const errorEvent = new CustomEvent('lectionaryError', {
            detail: { date, error: err && err.message ? err.message : String(err) }
          });
          document.dispatchEvent(errorEvent);
        } catch (error_) { try { console.debug('[main] dispatch lectionaryError failed', error_); } catch (error__) {} }
      }
    }
  }

  // --- Minimal test: only runs if window.__DEV_RENDER_TEST is true ---
  if (typeof window !== 'undefined' && Boolean(window.__DEV_RENDER_TEST)) {
    // Mock lectionary data (structure per sample-lectionary.json)
    const mockData = {
      date: '2025-11-09',
      readings: {
        first: { reference: 'Isaiah 1:1-10', text: 'First reading text.' },
        psalm: { reference: 'Psalm 23', text: 'Psalm text.' },
        second: { reference: 'Romans 8:1-11', text: 'Second reading text.' },
        gospel: { reference: 'John 3:16-21', text: 'Gospel text.' }
      },
      liturgical_year: 'B',
      season: 'Pentecost'
    };
    try {
      renderDay(mockData);
    } catch (error_) {
      try { console.error('[RENDER-DAY TEST] Failed:', error_); } catch (error__) { console.debug('[main] console.error failed', error__); }
    }
  }

  // Initialize display (legacy function for compatibility)
  function updateDisplay() {
    const shouldLoad = true; // explicit named flag for readability
    setDate(appState.currentDate, shouldLoad); // Ensure initial display enables Next Day and loads content
  }

  // Navigation handlers → moved to navigationHandler.js
  // initNavigation() registers button clicks, keyboard, swipe, and date picker listeners.
  initNavigation({
    setDate,
    getDateSpan: () => dateSpan,
    renderError,
    loadingManager: (typeof loadingManager !== 'undefined') ? loadingManager : null,
  });

  function handleLoadToday() {
    loadToday();
  }

  // Initial render (skip automatic init during unit tests)
  // Moved after IIFE to ensure renderDay is available
 // Listen for lectionaryDateChanged to trigger loading and update state
// NOTE: This listener previously referenced `refs`, `setBusy`, and `loadDate` which are
// initialized in a separate module scope. To avoid cross-IIFE scope issues we now perform
// safe DOM lookups and dispatch the canonical datePickerChanged event so the main UI
// loader (in the other module scope) handles loading and busy state.
document.addEventListener('lectionaryDateChanged', (e) => {
  if (e.detail?.date) {
    try {
      const dp = (typeof document !== 'undefined') ? document.getElementById('date-picker') : null;
      if (dp?.value !== e.detail.date) dp.value = e.detail.date;
      // Ask the main UI to handle loading by dispatching the established event.
      document.dispatchEvent(new CustomEvent('datePickerChanged', { detail: { date: e.detail.date } }));
    } catch (err) {
      try { console.error('[TRACE] lectionaryDateChanged handler error', err); } catch (ee) {}
    }
  }
});

// Re-render visible dates when the date-format preference changes.
// Updates #current-date immediately and reloads content (cache-first) so the
// lectionary header date also switches format without a page reload.
document.addEventListener('dateFormatChanged', () => {
  try {
    if (appState.currentDate) {
      if (dateSpan) {
        dateSpan.textContent = formatDateForDisplayMode(appState.currentDate, getDateFormatMode());
      }
      loadDateContent();
    }
  } catch (err) {
    try { console.debug('[main] dateFormatChanged handler failed', err); } catch (ee) {}
  }
});


// Ensure #lectionary-display is always populated and visible in all load paths.
// This helper is intentionally defensive and idempotent so it can be called from multiple places.
// ensureYearDisplay moved to lib/uiRenderer.js

(function() {
    'use strict';
 
    // detectBasePath, BASE_PATH, API_BASE, BibleGatewayAPI moved to lib/apiHandler.js

    const bibleApi = new BibleGatewayAPI();

    // --- Start of script.js and lectionary_event_handler.js combined logic ---
    const state = {
        currentView: 'day',
        selectedDate: null,
        selectedVersion: 'NRSVA',
        cache: new Map()
    };

    // Initialize refs at IIFE level for use across functions
    const refs = initRefs();

    // Busy state management → lib/busyState.js
    const { setBusy } = initBusyState({
      setVisualState,
      loadingManager,
      setNavNavigating,
      updateButtonStates
    });
       
    // renderLoading, renderError, renderDay, updateLiveRegion, formatReadingType moved to lib/uiRenderer.js
    const { renderDay, renderLoading, renderError, updateLiveRegion } = initUIRenderer({ getRefs: () => refs, setBusy });

    // LectionaryApi moved to lib/apiHandler.js

    // renderLoading/renderError/renderDay/_ensureReadingsContainer/formatReadingType
    // moved to lib/uiRenderer.js - now returned by initUIRenderer() above.

    // Try to show verse error via dynamic module; returns true if handled.
    async function _tryRenderVerseNotification(refRaw, version, message) {
      try {
        const mod = await import(new URL('./errorNotification.js', import.meta.url).href).catch(() => null);
        if (mod && typeof mod.renderErrorNotification === 'function') {
          const extra = (mod && typeof mod.randomDivineMessage === 'function') ? ' ' + String(mod.randomDivineMessage()) : '';
          const notification = mod.renderErrorNotification(
            `Unable to load ${refRaw} (${version})`,
            `Sorry, we couldn't find this verse in the BibleGateway response. Please check the reference or try again later.${extra}`,
            () => { if (refs.verseRoot) refs.verseRoot.innerHTML = ''; }
          );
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


    const loadDate = async () => {
        // Robust date validation for initial load and test environments
        let date = null;
        if (refs && refs.datePicker && refs.datePicker.value) {
            date = refs.datePicker.value;
        }
        // Fallback 1: Use appState.currentDate if picker not ready
        if (!date && typeof appState.currentDate !== 'undefined' && appState.currentDate) {
            date = formatDate(appState.currentDate);
        }
        // Fallback 2: Try DOM query if refs not initialized
        if (!date) {
            const pickerEl = document.getElementById('date-picker');
            if (pickerEl && pickerEl.value) {
                date = pickerEl.value;
            }
        }
        if (!date) {
            renderError('Please select a date');
            return;
        }
        renderLoading('Loading lectionary data...');
        try {
            // Determine selected year (state or UI)
            const year = state.selectedYear || (refs.yearSelect && refs.yearSelect.value) || null;
            const resp = await LectionaryApi.getDate(date, year);
    
            // Structured logging for loaded lectionary payload (size/keys)
            try {
                const payload = resp && resp.data !== undefined ? resp.data : resp;
                logger.info('LectionaryApi.getDate result', {
                    date,
                    year,
                    meta: computeJsonMeta(payload),
                    keys: payload && typeof payload === 'object' ? Object.keys(payload).slice(0, 20) : undefined,
                    ENV_PATH: BASE_PATH
                });
            } catch (logErr) {
                console.error('[Logger] failed to log LectionaryApi.getDate result', logErr);
            }
    
            if (!resp || !resp.success) {
                renderError(resp?.error || 'Unknown error');
                return;
            }
    
            // Validate server response against minimal expected client-side schema
            const dayData = resp.data;
            if (!validateLectionaryShape(dayData)) {
                logger && logger.warn && logger.warn({ event: 'client-validation-failed', date, year, keys: dayData ? Object.keys(dayData).slice(0,20) : undefined });
                renderError('Received unexpected lectionary data shape from server');
                return;
            }
    
            // Extract yearInfo from API response (server returns yearInfo in resp.yearInfo or resp.meta.yearInfo)
            const yearInfo = resp.yearInfo || (resp.meta && resp.meta.yearInfo) || { letter: null };
            try {
              const displayEl = document.getElementById('lectionary-display');
              const resolvedLetter = yearInfo && yearInfo.letter ? yearInfo.letter : (resp && resp.data && (resp.data.liturgical_year || resp.data.year || resp.data.lectionary_year)) || null;
              if (displayEl) {
                let text = resolvedLetter ? `Year ${resolvedLetter}` : 'Year —';
                try { ensureYearDisplay(text); } catch (e) {
                  displayEl.textContent = text;
                  try { displayEl.style.display = ''; displayEl.removeAttribute('hidden'); } catch (ee) {}
                }
              }
            } catch (e) {
              // non-fatal if DOM not available
            }
    
            renderDay(dayData, date);
            // After successful lectionary render, set visible bible version from localStorage (safe fallback)
            try { const el = document.getElementById('bible-version-current'); if (el) el.textContent = localStorage.getItem('selectedBibleVersion') || 'Default Bible'; } catch (e) {}
        } catch (error_) {
            try { console.error(error_); } catch (error__) { try { console.debug('[main] console.error failed', error__); } catch (error___) {} }
            try { console.debug && console.debug('[TRACE] loadDate caught error:', error_ && error_.message ? error_.message : error_); } catch (error__) {}
            logger.error('loadDate error', { error: error_ && error_.message ? error_.message : error_, ENV_PATH: BASE_PATH });
            try { console.log('[DIAG loadDate] renderError defined?', typeof renderError, 'errorObj:', error_ && error_.message ? error_.message : error_); } catch (error__) {}
            renderError('Failed to load lectionary data (network)');
        }
    };

    const loadToday = () => {
        const today = new Date();
        const localToday = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 0, 0, 0, 0);
        const dateStr = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;
        document.dispatchEvent(new CustomEvent('datePickerChanged', { detail: { date: dateStr } }));
    };


    


    const init = async () => {
        ReadingRenderer.initialize({ bibleApi, getRefs: () => refs, logger, state, setBusy, updateLiveRegion });

        // Log initial UI mount with a lightweight snapshot of refs
        try {
            logger.info('UI init', {
                refs: {
                    datePicker: !!refs.datePicker,
                    contentArea: !!refs.contentArea,
                    verseRoot: !!refs.verseRoot,
                    versionSelect: !!refs.versionSelect
                },
                ENV_PATH: BASE_PATH
            });
        } catch (logErr) {
            console.error('[Logger] failed to log UI init', logErr);
        }

        const loadDayBtn = getById('load-day');
        if (loadDayBtn) on(loadDayBtn, 'click', loadDate);
        const loadTodayBtn = getById('load-today');
        if (loadTodayBtn) {
            on(loadTodayBtn, 'click', loadToday);
            on(loadTodayBtn, 'keydown', (e) => handleKeyDown(e, handleLoadToday));
        }

        // Listen for navigation date changes from our unified handler
        document.addEventListener('navigationDateChanged', (e) => {
            if (e.detail && e.detail.shouldLoad) {
                // Debounce quick successive navigationDateChanged events
                const now = Date.now();
                if (now - appState.lastNavClickTime < NAV_DEBOUNCE_MS) return;
                appState.lastNavClickTime = now;

                // Immediately ensure busy/disabled state so the UI is consistent for tests.
                try { setNavNavigating(true); } catch (err) {}

                // Use loadingManager.track to ensure balanced start/end navigation events
                const task = (typeof loadingManager !== 'undefined' && typeof loadingManager.track === 'function')
                  ? loadingManager.track(() => {
                      if (refs.datePicker && refs.datePicker.value !== e.detail.date) {
                        refs.datePicker.value = e.detail.date;
                      }
                      return loadDate();
                    }, { navigation: true, reason: 'navigationDateChanged' })
                  : (function() {
                      try { if (typeof loadingManager !== 'undefined' && loadingManager.startNavigation) loadingManager.startNavigation('navigationDateChanged'); } catch (e) {}
                      if (refs.datePicker && refs.datePicker.value !== e.detail.date) refs.datePicker.value = e.detail.date;
                      return Promise.resolve().then(() => loadDate()).finally(() => {
                        try { if (typeof loadingManager !== 'undefined' && loadingManager.endNavigation) loadingManager.endNavigation('navigationDateChanged'); } catch (e) {}
                      });
                    })();

                Promise.resolve(task).finally(() => {
                  try { setNavNavigating(false); } catch (e) {}
                });
            }
        });

        // Override the default date picker change to prevent conflicts
        if (refs.datePicker) {
            on(refs.datePicker, 'change', (e) => {
                // Don't auto-load here since our unified handler will take care of it
                // Just ensure the date picker change is handled by navigation logic
                const event = new CustomEvent('datePickerChanged', {
                    detail: { date: e.target.value }
                });
                document.dispatchEvent(event);
            });
        }

        document.addEventListener('click', (e) => ReadingRenderer.readingClickHandler(e));


        await ReadingRenderer.loadBibleVersions();
        // lectionary year selection removed — yearInfo will be shown from API response
        if (refs.datePicker && !refs.datePicker.value) {
            const today = new Date();
            const todayStr = today.getFullYear() + '-' +
                String(today.getMonth() + 1).padStart(2, '0') + '-' +
                String(today.getDate()).padStart(2, '0');
            refs.datePicker.value = todayStr;
        }
        // Removed legacy injection of lectionary year selector/display hook.
        // Year information will be shown directly from API response when loadDate runs.
        // Auto-load if date picker has value (from URL param or default)
        if (refs.datePicker) {
          refs.datePicker.value = formatDate(appState.currentDate);
          if (refs.datePicker.value) {
            // prevent timer firing after context close
            setTimeout(() => {
              if (typeof document === 'undefined' || !document.body) return;
              try { loadDate(); } catch (e) {
                console.error('[init] Auto-load failed:', e);
              }
            }, 100);
          }
        }

        // Signal app ready for E2E tests to dispatch events deterministically
        window.__APP_READY__ = true;
        document.dispatchEvent(new CustomEvent('appReady', { detail: { ready: true } }));
        try { if (typeof document !== 'undefined' && document.body) document.body.setAttribute('data-app-ready','true'); } catch (e) {}
      };
    document.addEventListener('DOMContentLoaded', () => {
      init();
      // Language switcher removed — translation is handled via the UI overlay (Google Translate).
    });
    
    // --- Side indicator colour integration ---
    // Automatically scan and update side-indicator-color for all relevant containers
    const sideIndicatorController = initSideIndicator({
      rootSelector: '.day-card, .card, .verse-card, .reading-group'
    });
    
    // Ensure indicator colour updates when Bible version changes
    const bibleSelect = getById('bible-version-select');
    if (bibleSelect && sideIndicatorController && typeof sideIndicatorController.refresh === 'function') {
      bibleSelect.addEventListener('change', () => sideIndicatorController.refresh());
      bibleSelect.addEventListener('input', () => sideIndicatorController.refresh());
    }
  
    // Expose the inner renderDay/renderError implementations (from this IIFE) to window
    // so tests and E2E harnesses can rely on the rich renderer defined here rather than
    // earlier minimalist hoisted helpers. This is intentionally idempotent and safe.
    try {
      if (typeof globalThis !== 'undefined') {
        try {
          globalThis.renderDay = renderDay;
        } catch (e) { /* ignore if renderDay not available */ }
        try {
          globalThis.renderError = renderError;
        } catch (e) { /* ignore if renderError not available */ }
        globalThis.__lectionaryDisplayHelpers = globalThis.__lectionaryDisplayHelpers || {};
        try { globalThis.__lectionaryDisplayHelpers.renderDay = renderDay; } catch (e) {}
        try { globalThis.__lectionaryDisplayHelpers.renderError = renderError; } catch (e) {}
      }
    } catch (e) {
      // Non-fatal if we cannot attach to globalThis in some constrained test envs
    }
  })();

  // Initial render (skip automatic init during unit tests)
  if (!(typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')) {
    updateDisplay();
  }

// Colour system + reveal observer moved to lib/uiRenderer.js
document.addEventListener('DOMContentLoaded', () => {
  initColourObserver();
  initRevealObserver();
});
// UI Settings moved to lib/uiSettings.js
document.addEventListener('DOMContentLoaded', () => initUISettings());
}