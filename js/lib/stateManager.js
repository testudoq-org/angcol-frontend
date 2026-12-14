/* global document, console, localStorage */
// Centralized date/navigation state for the lectionary app
import { formatDate, computeInitialCurrentDate } from './date-utils.js';
import { getById, query } from './dom-adapter.js';

// --- Date range constants ---
const now = new Date();
now.setHours(0, 0, 0, 0);
export const MAX_DATE = new Date(now.getFullYear() + 5, 11, 31, 0, 0, 0, 0);
export const MIN_DATE = new Date(now.getFullYear() - 5, 0, 1, 0, 0, 0, 0);
export const NAV_DEBOUNCE_MS = 300;

// --- Mutable application state ---
export const appState = {
  currentDate: computeInitialCurrentDate(now),
  lastNavClickTime: 0,
  currentAbortController: null,
  swipeInProgress: false,
};

// Visual state helper for CSS hooks (ui-busy, ui-ready, ui-disabled).
// Adds/removes classes on the root element to allow CSS-only visual cues.
export function setVisualState(state) {
  try {
    const root = (typeof document !== 'undefined' && document.documentElement) ? document.documentElement : null;
    const states = ['ui-busy', 'ui-ready', 'ui-disabled'];
    if (root == null) return;
    states.forEach(s => root.classList.remove(s));
    if (state && states.indexOf(state) !== -1) {
      root.classList.add(state);
    }
  } catch (e) {
    // No-op if DOM not available
  }
}
if (typeof globalThis !== 'undefined') globalThis.__uiSetVisualState = setVisualState;

// ARIA helper for safe attribute toggling on navigation buttons
export function safeSetAria(btn, value) {
  if (btn == null || !btn.getAttribute) return;
  try {
    const existing = btn.getAttribute('aria-disabled');
    const visuallyDisabled = btn.classList && btn.classList.contains && btn.classList.contains('btn-disabled');
    if (existing === 'true' || visuallyDisabled) {
      if (value === 'true') {
        btn.setAttribute('aria-disabled', 'true');
      } else if (value === 'false') {
        btn.setAttribute('aria-disabled', 'false');
      }
    } else {
      btn.setAttribute('aria-disabled', value);
    }
  } catch (e) { /* intentional no-op */ }
}

// Update navigation button disabled states based on current date and busy state
export function updateButtonStates() {
  const prevBtnEl = getById('prev-day');
  const nextBtnEl = getById('next-day');
  const currentDate = appState.currentDate instanceof Date ? appState.currentDate : new Date();

  if (prevBtnEl) {
    const navigating = prevBtnEl.getAttribute('data-navigating') === 'true';
    const prevDisabled = navigating || currentDate.getTime() <= MIN_DATE.getTime();
    prevBtnEl.disabled = prevDisabled;
    safeSetAria(prevBtnEl, prevDisabled ? 'true' : 'false');
    prevBtnEl.setAttribute('tabindex', prevDisabled ? '-1' : '0');
  }

  if (nextBtnEl) {
    const navigating = nextBtnEl.getAttribute('data-navigating') === 'true';
    const nextDisabled = navigating || currentDate.getTime() >= MAX_DATE.getTime();
    nextBtnEl.disabled = nextDisabled;
    safeSetAria(nextBtnEl, nextDisabled ? 'true' : 'false');
    nextBtnEl.setAttribute('tabindex', nextDisabled ? '-1' : '0');
  }

  try {
    const allDisabled = (prevBtnEl ? prevBtnEl.disabled : true) && (nextBtnEl ? nextBtnEl.disabled : true);
    setVisualState(allDisabled ? 'ui-disabled' : 'ui-ready');
  } catch (error_) {
    try { console.debug('[main] updateButtonStates DOM ops failed', error_); } catch (error__) { /* no-op */ }
  }
}

// Update indicators from cached data for immediate feedback
export function updateIndicatorFromCache(date) {
  const cacheKey = `lectionary:${formatDate(date)}`;
  try {
    const cachedStr = localStorage.getItem(cacheKey);
    if (cachedStr) {
      const cached = JSON.parse(cachedStr);
      if (cached && cached.liturgical_colour) {
        const raw = String(cached.liturgical_colour).trim();
        if (raw.length) {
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
        }
      }
    }
  } catch (error_) { try { console.debug('[main] updateIndicatorFromCache JSON parse/localStorage error', error_); } catch (error__) { /* no-op */ } }
}
