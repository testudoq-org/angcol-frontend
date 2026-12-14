/* global document, window, process, console, setTimeout, clearTimeout */

/**
 * Busy-state management extracted from main.js.
 *
 * Controls navigation-button enable/disable with a minimum delay so the UI
 * doesn't flicker during quick loads, and coordinates with the centralised
 * LoadingStateManager.
 *
 * Usage:
 *   const { setBusy, disableNavButtons } = initBusyState({
 *     setVisualState, loadingManager, setNavNavigating, updateButtonStates
 *   });
 */

/**
 * @param {object} deps
 * @param {function} deps.setVisualState
 * @param {object}   deps.loadingManager
 * @param {function} deps.setNavNavigating
 * @param {function} deps.updateButtonStates
 * @returns {{ setBusy: function, disableNavButtons: function }}
 */
export function initBusyState({ setVisualState, loadingManager, setNavNavigating, updateButtonStates }) {
  // Minimum busy delay ensures the UI stays busy for a short, consistent period.
  let _busyMinDelayStart = 0;
  let _busyMinDelayDone = true;
  let _busyMinDelayTimer = null;
  // Keep test delay at 0 for deterministic tests. In runtime, use a shorter default
  // and allow environment override for deployment tuning.
  const BUSY_MIN_DELAY = (() => {
    if (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test') return 0;
    const configured = (typeof process !== 'undefined' && process.env && process.env.UI_BUSY_MIN_DELAY_MS)
      ? Number(process.env.UI_BUSY_MIN_DELAY_MS)
      : NaN;
    if (Number.isFinite(configured) && configured >= 0) return configured;
    return 800;
  })();

  function _applyToButtonElement(btn, shouldDisable, isTest) {
    if (!btn) return;
    try { btn.setAttribute('aria-disabled', shouldDisable ? 'true' : 'false'); } catch (e) { /* best-effort */ }
    try {
      if (!isTest) {
        btn.disabled = !!shouldDisable;
      } else {
        try { btn.removeAttribute('disabled'); } catch (e) { /* best-effort */ }
      }
    } catch (e) { /* best-effort */ }
    try {
      if (shouldDisable) btn.classList.add('btn-disabled');
      else btn.classList.remove('btn-disabled');
    } catch (e) { /* best-effort */ }
  }

  function disableNavButtons(disable) {
    try {
      const ids = ['load-day', 'load-today', 'open-help-inline', 'prev-day', 'next-day'];
      const isTest = (typeof process !== 'undefined' && process.env && process.env.NODE_ENV === 'test')
                   || (typeof window !== 'undefined' && !!window.__E2E_TEST__);

      ids.forEach(id => {
        try {
          const btn = document.getElementById(id);
          if (!btn) {
            console.debug('[TRACE] disableNavButtons: button not found:', id);
            return;
          }
          _applyToButtonElement(btn, disable, isTest);
        } catch (e) {
          // ignore per-button errors
        }
      });
    } catch (e) {
      try { console.warn('[WARN] disableNavButtons exception', e && e.message ? e.message : e); } catch (ee) { /* best-effort */ }
    }
  }

  function _disableNavImmediate() {
    disableNavButtons(true);
  }

  function _clearExistingBusyTimer() {
    if (_busyMinDelayTimer) {
      clearTimeout(_busyMinDelayTimer);
      _busyMinDelayTimer = null;
    }
  }

  function _scheduleEnableAfter(ms) {
    _clearExistingBusyTimer();
    _busyMinDelayTimer = setTimeout(() => {
      if (typeof document === 'undefined' || !document.body) return;
      try {
        _busyMinDelayDone = true;
        _busyMinDelayTimer = null;
        try { if (typeof document !== 'undefined') { _enableNow(); } } catch (e) { /* best-effort */ }
      } catch (e) { console.debug && console.debug('[scheduleEnableAfter] guard', e); }
    }, ms);
  }

  function _enableNow() {
    try { disableNavButtons(false); } catch (e) { /* best-effort */ }
    try {
      if (typeof updateButtonStates === 'function') {
        updateButtonStates();
      }
    } catch (e) { /* best-effort */ }
  }

  function _enterBusy() {
    _clearExistingBusyTimer();
    _busyMinDelayDone = false;
    _busyMinDelayStart = Date.now();
    _disableNavImmediate();
    _scheduleEnableAfter(BUSY_MIN_DELAY);
  }

  function _exitBusy() {
    try {
      document.querySelectorAll('.loading, .spinner, .error-notification').forEach(node => {
        try { node.remove(); } catch (e) { /* best-effort */ }
      });
    } catch (e) { console.warn('[STRATEGY-D] failed to remove loading/spinner/error-notification', e); }
    if (_busyMinDelayDone) {
      _clearExistingBusyTimer();
      _enableNow();
      try { if (typeof setNavNavigating === 'function') setNavNavigating(false); } catch (e) { /* best-effort */ }
    } else {
      const elapsed = Date.now() - _busyMinDelayStart;
      const remaining = Math.max(0, BUSY_MIN_DELAY - elapsed);
      _scheduleEnableAfter(remaining);
    }
  }

  function setBusy(isBusy, reason = null) {
    const el = document.getElementById('content-area');
    if (el) {
      try { el.setAttribute('aria-busy', isBusy ? 'true' : 'false'); } catch (e) { /* best-effort */ }
    }

    try {
      if (typeof setVisualState === 'function') {
        setVisualState(isBusy ? 'ui-busy' : 'ui-ready');
      }
    } catch (e) { /* best-effort */ }

    if (isBusy) {
      _enterBusy();
      try { loadingManager.setBusy(true, reason || 'setBusy'); } catch (e) { /* best-effort */ }
    } else {
      try { loadingManager.setBusy(false, reason || 'setBusy'); } catch (e) { /* best-effort */ }
      _exitBusy();
    }

    try { if (typeof window !== 'undefined') window.setBusy = setBusy; } catch (e) { /* best-effort */ }
  }

  return { setBusy, disableNavButtons };
}
