/* global document, window, process, CustomEvent */
// Navigation handlers extracted from main.js — date navigation, swipe, keyboard, date picker
import { appState, MIN_DATE, MAX_DATE, NAV_DEBOUNCE_MS, safeSetAria } from './stateManager.js';
import { formatDate, formatDateForDisplayMode, getDateFormatMode } from './date-utils.js';
import { on, getById } from './dom-adapter.js';
import { SwipeNavigation } from '../swipe-navigation.js';

// Injected dependencies — set via initNavigation()
let _setDate = null;
let _getDateSpan = null;
let _renderError = null;
let _loadingManager = null;

/**
 * Mark all navigation buttons as navigating (busy) or idle.
 * Exported so the IIFE and other modules can also call it.
 */
export function setNavNavigating(flag) {
  try {
    const ids = ['load-day', 'load-today', 'open-help-inline', 'prev-day', 'next-day'];
    ids.forEach(id => {
      try {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.setAttribute('data-navigating', flag ? 'true' : 'false');
        if (flag) {
          btn.classList.add('btn-disabled');
          try { if (!((typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') || (typeof window !== 'undefined' && !!window.__E2E_TEST__))) btn.disabled = true; } catch (_) { /* no-op */ }
          safeSetAria(btn, 'true');
        } else {
          btn.classList.remove('btn-disabled');
          try { if (!((typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') || (typeof window !== 'undefined' && !!window.__E2E_TEST__))) btn.disabled = false; } catch (_) { /* no-op */ }
          safeSetAria(btn, 'false');
        }
      } catch (e) { /* no-op */ }
    });
  } catch (e) { /* no-op */ }
}

/**
 * Navigate to the previous day (debounced, loading-manager aware).
 */
export function handlePrevDay() {
  const now = Date.now();
  if (now - appState.lastNavClickTime < NAV_DEBOUNCE_MS) return;
  appState.lastNavClickTime = now;

  if (appState.currentDate.getTime() > MIN_DATE.getTime()) {
    const newDate = new Date(appState.currentDate.getTime());
    newDate.setDate(newDate.getDate() - 1);

    try { setNavNavigating(true); } catch (e) { /* no-op */ }

    const lm = _loadingManager;
    const task = (typeof lm !== 'undefined' && lm && typeof lm.track === 'function')
      ? lm.track(() => _setDate(newDate, true), { navigation: true, reason: 'prev-day' })
      : (function () {
          try { if (lm && lm.startNavigation) lm.startNavigation('prev-day'); } catch (e) { /* no-op */ }
          return Promise.resolve().then(() => _setDate(newDate, true)).finally(() => {
            try { if (lm && lm.endNavigation) lm.endNavigation('prev-day'); } catch (e) { /* no-op */ }
          });
        })();

    Promise.resolve(task).finally(() => {
      try { setNavNavigating(false); } catch (e) { /* no-op */ }
    });
  }
}

/**
 * Navigate to the next day (debounced, loading-manager aware).
 */
export function handleNextDay() {
  const now = Date.now();
  if (now - appState.lastNavClickTime < NAV_DEBOUNCE_MS) return;
  appState.lastNavClickTime = now;

  if (appState.currentDate.getTime() < MAX_DATE.getTime()) {
    const newDate = new Date(appState.currentDate.getTime());
    newDate.setDate(newDate.getDate() + 1);

    try { setNavNavigating(true); } catch (e) { /* no-op */ }

    const lm = _loadingManager;
    const task = (typeof lm !== 'undefined' && lm && typeof lm.track === 'function')
      ? lm.track(() => _setDate(newDate, true), { navigation: true, reason: 'next-day' })
      : (function () {
          try { if (lm && lm.startNavigation) lm.startNavigation('next-day'); } catch (e) { /* no-op */ }
          return Promise.resolve().then(() => _setDate(newDate, true)).finally(() => {
            try { if (lm && lm.endNavigation) lm.endNavigation('next-day'); } catch (e) { /* no-op */ }
          });
        })();

    Promise.resolve(task).finally(() => {
      try { setNavNavigating(false); } catch (e) { /* no-op */ }
    });
  }
}

/**
 * Swipe handler for previous day.
 */
export function handlePrevDaySwipe() {
  const nowTs = Date.now();
  if (nowTs - appState.lastNavClickTime < NAV_DEBOUNCE_MS) return;
  appState.lastNavClickTime = nowTs;
  if (appState.swipeInProgress) return;
  try {
    if (_loadingManager && typeof _loadingManager.isLoading === 'function' && _loadingManager.isLoading()) return;
  } catch (e) { /* no-op */ }
  if (appState.currentDate.getTime() > MIN_DATE.getTime()) {
    const newDate = new Date(appState.currentDate.getTime());
    newDate.setDate(newDate.getDate() - 1);
    try { setNavNavigating(true); } catch (e) { /* no-op */ }
    appState.swipeInProgress = true;
    const dateSpan = _getDateSpan ? _getDateSpan() : null;
    if (dateSpan) {
      try { dateSpan.textContent = formatDateForDisplayMode(newDate, getDateFormatMode()); } catch (e) { /* no-op */ }
    }
    const lm = _loadingManager;
    const task = (typeof lm !== 'undefined' && lm && typeof lm.track === 'function')
      ? lm.track(() => _setDate(newDate, true), { navigation: true, reason: 'swipe-prev' })
      : (function () {
          try { if (lm && lm.startNavigation) lm.startNavigation('swipe-prev'); } catch (e) { /* no-op */ }
          return Promise.resolve().then(() => _setDate(newDate, true)).finally(() => {
            try { if (lm && lm.endNavigation) lm.endNavigation('swipe-prev'); } catch (e) { /* no-op */ }
          });
        })();
    Promise.resolve(task).finally(() => {
      appState.swipeInProgress = false;
      try { setNavNavigating(false); } catch (e) { /* no-op */ }
      try {
        const ev = new CustomEvent('swipe-complete', { detail: { date: formatDate(appState.currentDate), direction: 'prev' } });
        document.dispatchEvent(ev);
      } catch (e) { /* no-op */ }
    });
  }
}

/**
 * Swipe handler for next day.
 */
export function handleNextDaySwipe() {
  const nowTs = Date.now();
  if (nowTs - appState.lastNavClickTime < NAV_DEBOUNCE_MS) return;
  appState.lastNavClickTime = nowTs;
  if (appState.swipeInProgress) return;
  try {
    if (_loadingManager && typeof _loadingManager.isLoading === 'function' && _loadingManager.isLoading()) return;
  } catch (e) { /* no-op */ }
  if (appState.currentDate.getTime() < MAX_DATE.getTime()) {
    const newDate = new Date(appState.currentDate.getTime());
    newDate.setDate(newDate.getDate() + 1);
    try { setNavNavigating(true); } catch (e) { /* no-op */ }
    appState.swipeInProgress = true;
    const dateSpan = _getDateSpan ? _getDateSpan() : null;
    if (dateSpan) {
      try { dateSpan.textContent = formatDateForDisplayMode(newDate, getDateFormatMode()); } catch (e) { /* no-op */ }
    }
    const lm = _loadingManager;
    const task = (typeof lm !== 'undefined' && lm && typeof lm.track === 'function')
      ? lm.track(() => _setDate(newDate, true), { navigation: true, reason: 'swipe-next' })
      : (function () {
          try { if (lm && lm.startNavigation) lm.startNavigation('swipe-next'); } catch (e) { /* no-op */ }
          return Promise.resolve().then(() => _setDate(newDate, true)).finally(() => {
            try { if (lm && lm.endNavigation) lm.endNavigation('swipe-next'); } catch (e) { /* no-op */ }
          });
        })();
    Promise.resolve(task).finally(() => {
      appState.swipeInProgress = false;
      try { setNavNavigating(false); } catch (e) { /* no-op */ }
      try {
        const ev = new CustomEvent('swipe-complete', { detail: { date: formatDate(appState.currentDate), direction: 'next' } });
        document.dispatchEvent(ev);
      } catch (e) { /* no-op */ }
    });
  }
}

/**
 * Keyboard handler — trigger handler on Enter or Space.
 */
export function handleKeyDown(event, handler) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    handler();
  }
}

/**
 * Register all navigation event listeners and wire up dependencies.
 * Call once from main.js after DOM is ready.
 *
 * @param {Object} deps
 * @param {Function} deps.setDate - The setDate(date, shouldLoad) function
 * @param {Function} deps.getDateSpan - Returns the current dateSpan DOM element
 * @param {Function} [deps.renderError] - Error renderer
 * @param {Object}   [deps.loadingManager] - Loading state manager instance
 */
export function initNavigation(deps) {
  _setDate = deps.setDate;
  _getDateSpan = deps.getDateSpan;
  _renderError = deps.renderError || null;
  _loadingManager = deps.loadingManager || null;

  const prevBtn = getById('prev-day');
  const nextBtn = getById('next-day');

  if (prevBtn) {
    on(prevBtn, 'click', handlePrevDay);
    on(prevBtn, 'keydown', (e) => handleKeyDown(e, handlePrevDay));
  }

  if (nextBtn) {
    on(nextBtn, 'click', handleNextDay);
    on(nextBtn, 'keydown', (e) => handleKeyDown(e, handleNextDay));
  }

  // Swipe gesture support
  const contentArea = document.getElementById('content-area');
  if (contentArea) {
    new SwipeNavigation(contentArea, handlePrevDaySwipe, handleNextDaySwipe);
  }

  // Date picker change event listener
  const datePicker = getById('date-picker');
  if (datePicker) {
    on(datePicker, 'change', function () {
      const selectedDate = new Date(this.value + 'T00:00:00');
      if (!isNaN(selectedDate.getTime())) {
        _setDate(selectedDate, true);
      } else if (_renderError) {
        _renderError('Invalid date selected');
      }
    });
    datePicker.setAttribute('aria-label', 'Select date');
    try { datePicker.removeAttribute('role'); } catch (e) { /* no-op */ }
    try { datePicker.removeAttribute('aria-autocomplete'); } catch (e) { /* no-op */ }
    try { datePicker.removeAttribute('aria-haspopup'); } catch (e) { /* no-op */ }
    datePicker.setAttribute('aria-live', 'polite');
    try { datePicker.removeAttribute('tabindex'); } catch (e) { /* no-op */ }
  }

  // Listen for date picker changes from the main application
  document.addEventListener('datePickerChanged', function (e) {
    if (e.detail && e.detail.date) {
      const selectedDate = new Date(e.detail.date + 'T00:00:00');
      if (!isNaN(selectedDate.getTime())) {
        _setDate(selectedDate, true);
      }
    }
  });

  return { handlePrevDay, handleNextDay, handlePrevDaySwipe, handleNextDaySwipe, handleKeyDown, setNavNavigating };
}
