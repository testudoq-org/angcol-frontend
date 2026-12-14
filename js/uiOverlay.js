// uiOverlay.js
// UI logic for Language Selection, Book/Reader View Toggle, and Google Website Translator Widget

import {
  PREFERENCE_KEYS,
  getPreference,
  setPreference,
  isTranslatorOptedOut,
  optOutTranslator,
  optInTranslator
} from './uiPreferences.js';

// Language Selection
const languageSelect = document.getElementById('ui-language-select');
if (languageSelect) {
  languageSelect.value = getPreference(PREFERENCE_KEYS.LANGUAGE, 'en');
  languageSelect.addEventListener('change', (e) => {
    setPreference(PREFERENCE_KEYS.LANGUAGE, e.target.value);
    document.documentElement.lang = e.target.value;
  });
}

// Book/Reader View Toggle
const viewBookBtn = document.getElementById('ui-view-book');
const viewReaderBtn = document.getElementById('ui-view-reader');
const mainContainer = document.getElementById('main');

// Collect UI elements that should be hidden from assistive tech in Reader mode
function collectUiToggleElements() {
  const els = [];
  // Only include elements that should be hidden from assistive tech in Reader mode.
  // Exclude #ui-panel and #ui-toggle so users can always access the panel/toggle to switch back.
  const controls = document.querySelectorAll('.controls');
  controls.forEach((c) => els.push(c));
  const footer = document.querySelector('.site-footer');
  if (footer) els.push(footer);
  return els;
}
const uiToggleElements = collectUiToggleElements();

/**
 * setViewMode(mode[, opts])
 * - mode: 'book' | 'reader'
 * - opts.silent: boolean - when true, suppresses viewmode:changed event
 *
 * Persists user preference (via setPreference and localStorage fallback),
 * sets document.body[data-view-mode] (primary canonical mode attribute),
 * toggles aria-hidden on configured UI elements for accessibility,
 * updates visual button states and applies a short transition class.
 */
export function setViewMode(mode, opts = {}) {
  try {
    console.debug && console.debug('uiOverlay: setViewMode', mode, opts);
    // Persist preference via existing preference system
    setPreference(PREFERENCE_KEYS.VIEW, mode);

    // Canonical view-mode attribute required by integration notes
    document.body.setAttribute('data-view-mode', mode);
    if (mainContainer) {
      mainContainer.setAttribute('data-view-mode', mode);
    }

    // Fallback persistence for environments where setPreference may not use localStorage
    try {
      localStorage.setItem('viewMode', mode);
    } catch (e) {
      // ignore localStorage write failures (private mode, etc.)
    }

    // Accessibility: hide or expose UI chrome to assistive tech
    const readerActive = mode === 'reader';
    uiToggleElements.forEach((el) => {
      if (!el) return;
      if (readerActive) {
        el.setAttribute('aria-hidden', 'true');
        el.classList.add('hidden-in-reader');
      } else {
        el.setAttribute('aria-hidden', 'false');
        el.classList.remove('hidden-in-reader');
      }
    });

    // Visual feedback: active button states
    if (viewBookBtn) viewBookBtn.classList.toggle('active', mode === 'book');
    if (viewReaderBtn) viewReaderBtn.classList.toggle('active', mode === 'reader');

    // Smooth transitions: subtle class for CSS-driven transitions
    document.body.classList.add('view-transitioning');
    window.clearTimeout(setViewMode._transitionTimer);
    setViewMode._transitionTimer = window.setTimeout(() => {
      document.body.classList.remove('view-transitioning');
    }, 350);

    // Focus management: ensure main gets focus in reader mode for keyboard users
    if (readerActive) {
      const focusTarget = mainContainer || document.querySelector('main') || document.body;
      if (focusTarget && typeof focusTarget.focus === 'function') {
        // Make non-focusable elements focusable temporarily (helps automated browsers/E2E)
        const hadTabindex = focusTarget.hasAttribute && focusTarget.hasAttribute('tabindex');
        const prevTabindex = hadTabindex ? focusTarget.getAttribute('tabindex') : null;
        if (!hadTabindex) focusTarget.setAttribute('tabindex', '-1');
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (e) {
          // Some environments may not support focus options; fallback to plain focus
          try { focusTarget.focus(); } catch (e2) { /* ignore */ }
        }
        if (!hadTabindex) {
          // remove temporary tabindex to avoid changing DOM more than necessary
          focusTarget.removeAttribute('tabindex');
          if (prevTabindex !== null) focusTarget.setAttribute('tabindex', prevTabindex);
        }
      }
    }

    // Notify other parts of the app (optional)
    if (!opts.silent && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('viewmode:changed', { detail: { mode } }));
    }
  } catch (err) {
    // Robust error handling: log and attempt to recover to 'book' mode
    console.error('uiOverlay: Failed to switch view mode', err);
    try {
      document.body.setAttribute('data-view-mode', 'book');
      setPreference(PREFERENCE_KEYS.VIEW, 'book');
    } catch (e) {
      // swallow secondary errors to avoid throwing during error handling
      console.error('uiOverlay: Failed to restore safe view mode', e);
    }
  }
}

 // Read saved preference with localStorage as fallback (apply even if buttons are absent)
 const savedView = (() => {
   try {
     return getPreference(PREFERENCE_KEYS.VIEW, localStorage.getItem('viewMode') || 'book');
   } catch (e) {
     return getPreference(PREFERENCE_KEYS.VIEW, 'book');
   }
 })();
 
 // Apply initial mode without firing change events
 setViewMode(savedView, { silent: true });
 
 // Helper to bind click + keyboard activation to a button
 const bindBtn = (btn, mode) => {
   if (!btn) return;
   const handler = (e) => {
     if (e && typeof e.preventDefault === 'function') e.preventDefault();
     setViewMode(mode);
   };
   btn.addEventListener('click', handler);
   btn.addEventListener('keydown', (e) => {
     if (e.key === 'Enter' || e.key === ' ') {
       e.preventDefault();
       handler(e);
     }
   });
 };
 
 // Bind buttons if present
 bindBtn(viewBookBtn, 'book');
 bindBtn(viewReaderBtn, 'reader');

// Google Website Translator Widget Integration
function loadGoogleTranslateWidget() {
  if (isTranslatorOptedOut()) return;
  if (document.getElementById('google-translate-script')) return;
  const script = document.createElement('script');
  script.id = 'google-translate-script';
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
  document.body.appendChild(script);
  window.googleTranslateElementInit = function () {
    new window.google.translate.TranslateElement(
      { pageLanguage: 'en', includedLanguages: 'en,haw,mi,sm,to,ty', layout: window.google.translate.TranslateElement.InlineLayout.SIMPLE },
      'google-translate-widget'
    );
  };
}
const translatorWidget = document.getElementById('google-translate-widget');
const privacyNotice = document.getElementById('translator-privacy-notice');
const languageSection = document.querySelector('section[aria-labelledby="language-label"]');
const optOutBtn = document.getElementById('translator-opt-out');

// Global click delegation to handle translator opt-in / opt-out buttons whether they are
// present at load time or injected later into the privacy notice. This keeps tests and
// e2e locators working while avoiding duplicate event listener registration on dynamic nodes.
document.body.addEventListener('click', (e) => {
  try {
    const out = e.target && e.target.closest && e.target.closest('#translator-opt-out');
    if (out) {
      optOutTranslator();
      try { localStorage.setItem('translatorOptOut', 'true'); } catch (err) { /* ignore */ }
      updateTranslatorUI();
      return;
    }
    const inn = e.target && e.target.closest && e.target.closest('#translator-opt-in');
    if (inn) {
      optInTranslator();
      try { localStorage.setItem('translatorOptOut', 'false'); } catch (err) { /* ignore */ }
      updateTranslatorUI();
      return;
    }
  } catch (err) {
    // Defensive: do not allow delegation errors to bubble during tests
    console.error && console.error('uiOverlay: translator delegation error', err);
  }
});
// Helper to update UI based on opt-in/out state
function updateTranslatorUI() {
  const optedOut = isTranslatorOptedOut();
  if (languageSection) {
    languageSection.style.display = optedOut ? 'none' : '';
  }
  if (translatorWidget) {
    translatorWidget.style.display = optedOut ? 'none' : '';
    if (!optedOut) {
      translatorWidget.innerHTML = '';
      loadGoogleTranslateWidget();
    }
  }
  if (privacyNotice) {
    if (optedOut) {
      privacyNotice.innerHTML =
        '<p>This feature uses Google Website Translator. Your browser may send data to Google. <button id="translator-opt-in" class="btn" aria-label="Opt in to translation">Opt In</button></p>';
      privacyNotice.style.display = '';
      // Add Opt In button handler
      const optInBtn = document.getElementById('translator-opt-in');
      if (optInBtn) {
        optInBtn.addEventListener('click', () => {
          optInTranslator();
          try { localStorage.setItem('translatorOptOut', 'false'); } catch (e) { /* ignore */ }
          updateTranslatorUI();
        });
      }
    } else {
      privacyNotice.innerHTML =
        '<p>This feature uses Google Website Translator. Your browser may send data to Google. <button id="translator-opt-out" class="btn" aria-label="Opt out of translation">Opt Out</button></p>';
      privacyNotice.style.display = '';
      // Add Opt Out button handler
      const optOutBtnNew = document.getElementById('translator-opt-out');
      if (optOutBtnNew) {
        optOutBtnNew.addEventListener('click', () => {
          optOutTranslator();
          try { localStorage.setItem('translatorOptOut', 'true'); } catch (e) { /* ignore */ }
          updateTranslatorUI();
        });
      }
    }
  }
}

// Initial UI update
updateTranslatorUI();

// Privacy Notice and Opt-Out

// Accessibility: Ensure ARIA attributes and keyboard navigation
function enhanceAccessibility() {
  [languageSelect, viewBookBtn, viewReaderBtn, optOutBtn].forEach((el) => {
    if (el) el.setAttribute('tabindex', '0');
  });
}
enhanceAccessibility();

// Documented for maintainability and extensibility