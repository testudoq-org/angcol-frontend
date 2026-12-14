/* global document, window, localStorage */

/**
 * Bootstraps lightweight page UI behavior kept out of index.html:
 * - Help panel persistence + reopen affordance
 * - Lazy load uiOverlay module
 * - Lazy load readings sparkle enhancement
 * - Optional date-picker diagnostics (opt-in)
 */

function initHelpPanel() {
  const panel = document.getElementById('help-panel');
  const dismissBtn = document.getElementById('help-panel-dismiss');
  const openHelpBtn = document.getElementById('open-help-inline');

  if (!panel) return;

  function hidePanel() {
    panel.hidden = true;
    panel.style.display = 'none';
    panel.setAttribute('aria-expanded', 'false');
  }

  function showPanel() {
    panel.hidden = false;
    panel.style.display = 'flex';
    panel.setAttribute('aria-expanded', 'true');
    try { panel.focus(); } catch (e) { /* best effort */ }
  }

  try {
    if (window.localStorage && localStorage.lectionary_help_seen === '1') {
      hidePanel();
    }
  } catch (e) {
    console.warn('LocalStorage not accessible', e);
  }

  if (dismissBtn) {
    const handleDismiss = (event) => {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      try { if (window.localStorage) localStorage.lectionary_help_seen = '1'; } catch (e) { /* ignore */ }
      hidePanel();
    };
    dismissBtn.addEventListener('click', handleDismiss);
  }

  if (openHelpBtn) {
    openHelpBtn.addEventListener('click', (event) => {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      showPanel();
    });
  }

  window.showHelpPanel = showPanel;
}

function initLazyOverlayLoad() {
  const toggle = document.getElementById('ui-toggle');
  if (!toggle) return;

  toggle.addEventListener('click', () => {
    if (!window.uiOverlayLoaded) {
      import('./uiOverlay.js')
        .then(() => {
          window.uiOverlayLoaded = true;
        })
        .catch(err => console.error('Failed to load uiOverlay.js', err));
    }
  });
}

function initReadingsSparkle() {
  import('./readings-sparkle.mjs')
    .then(mod => {
      if (mod && typeof mod.enhanceLegacyReadingButtons === 'function') {
        try { mod.enhanceLegacyReadingButtons(document); } catch (e) { console.warn('[readings-sparkle] augment failed', e); }
      }
      window.__READINGS_SPARKLE = mod;
    })
    .catch(err => console.error('Failed to load readings-sparkle.mjs', err));
}

function initDatePickerDiagnostics() {
  const debugRequested = (() => {
    try {
      if (window.location && /[?&]diagDatePicker=1\b/.test(window.location.search)) return true;
      return window.localStorage && localStorage.getItem('diagDatePicker') === '1';
    } catch (e) {
      return false;
    }
  })();

  if (!debugRequested) return;

  function logDatePickerStyles(when) {
    try {
      const el = document.getElementById('date-picker');
      if (!el) {
        console.log('[DIAG] #date-picker not found on page (when=' + when + ')');
        return;
      }
      const cs = globalThis.getComputedStyle(el);
      console.log('[DIAG][' + when + '] #date-picker computed styles =>', {
        backgroundImage: cs.backgroundImage,
        backgroundPosition: cs.backgroundPosition,
        backgroundSize: cs.backgroundSize,
        backgroundRepeat: cs.backgroundRepeat,
        color: cs.color,
        backgroundColor: cs.backgroundColor,
        paddingRight: cs.paddingRight,
        width: cs.width,
        height: cs.height,
        border: cs.border,
        appearance: cs.appearance || 'n/a',
        webkitAppearance: cs.getPropertyValue('-webkit-appearance') || 'n/a'
      });
    } catch (e) {
      console.warn('[DIAG] failed to read computed styles for #date-picker (when=' + when + ')', e);
    }
  }

  logDatePickerStyles('early');
  setTimeout(() => logDatePickerStyles('delayed-300ms'), 300);
  setTimeout(() => logDatePickerStyles('delayed-1200ms'), 1200);
}

function init() {
  initHelpPanel();
  initLazyOverlayLoad();
  initReadingsSparkle();
  initDatePickerDiagnostics();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
