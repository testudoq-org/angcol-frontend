/* global document, window, localStorage */
/**
 * UI Settings runtime toggles: hamburger overlay, persistent settings, focus management.
 * Extracted from main.js (Phase 7).
 *
 * Supports toggling body classes:
 *   layout-fullwidth | layout-narrow
 *   theme-dark | theme-light
 *   font-eb | font-inter
 * Persists preferences to localStorage: uiLayout, uiTheme, uiFont, uiDateFormat
 * Exposes window.UISettings { get, set, reset }
 * Dispatches `dateFormatChanged` on document when the date format changes,
 * so main.js / renderers can re-render dates without a page reload.
 * Minimal, defensive, accessible, respects prefers-reduced-motion / high-contrast
 */

import { applyHeaderVariationVisibility } from './renderers/header.js';

export function initUISettings() {
  if (typeof document === 'undefined') return;
  const LS_PREFIX = 'uiPref:';
  const KEYS = { layout: 'uiLayout', theme: 'uiTheme', font: 'uiFont', view: 'uiView', dateFormat: 'uiDateFormat', showVariation: 'uiShowVariation', showSupportLinks: 'uiShowSupportLinks' };

  function normalizeDateFormat(value) {
    return value === 'episcopalian' ? 'episcopalian' : 'anglican';
  }

  function normalizeShowVariation(value) {
    return value === 'off' ? 'off' : 'on';
  }

  function normalizeShowSupportLinks(value) {
    return value === 'off' ? 'off' : 'on';
  }

  function setupStickyHeaderOffset() {
    try {
      const header = document.querySelector('header.header-liturgical');
      if (!header) return;
      const update = () => {
        try {
          const marginBottom = parseFloat(getComputedStyle(header).marginBottom) || 0;
          const offset = Math.round(header.offsetHeight + marginBottom);
          document.documentElement.style.setProperty('--header-sticky-offset', `${offset}px`);
        } catch (e) { /* ignore */ }
      };
      update();
      if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(update).observe(header);
      } else if (typeof window !== 'undefined' && window.addEventListener) {
        window.addEventListener('resize', update);
      }
      try {
        if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
          document.fonts.ready.then(update).catch(() => {});
        }
      } catch (e) { /* ignore */ }
    } catch (e) { /* ignore */ }
  }

  function setupControlsToggle() {
    try {
      const toggle = document.getElementById('controls-toggle');
      if (!toggle) return;
      // Mobile starts collapsed so the sticky header + controls bar leave
      // room to read the lectionary; on desktop the toggle is display:none
      // and the full controls always show. HTML default is expanded, so
      // no-JS keeps the controls visible everywhere.
      try {
        if (typeof window !== 'undefined' && window.matchMedia
          && window.matchMedia('(max-width: 768px)').matches) {
          toggle.setAttribute('aria-expanded', 'false');
        }
      } catch (e) { /* ignore */ }
      toggle.addEventListener('click', () => {
        const expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', String(!expanded));
      });
    } catch (e) { /* ignore */ }
  }

  function dispatchDateFormatChanged(dateFormat) {
    try {
      if (typeof document !== 'undefined' && document.dispatchEvent && typeof CustomEvent !== 'undefined') {
        document.dispatchEvent(new CustomEvent('dateFormatChanged', {
          bubbles: true,
          detail: { dateFormat, mode: dateFormat },
        }));
      }
    } catch (e) { /* ignore */ }
  }

  function q(sel, root = document) { return root.querySelector(sel); }
  function qa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

  function savePref(key, value) {
    try { localStorage.setItem(LS_PREFIX + key, String(value)); } catch (e) { /* ignore */ }
  }
  function loadPref(key) {
    try { return localStorage.getItem(LS_PREFIX + key); } catch (e) { return null; }
  }
  function clearPrefs() {
    try {
      Object.values(KEYS).forEach(k => localStorage.removeItem(LS_PREFIX + k));
    } catch (e) {}
  }

  function applySettings(settings = {}) {
    const body = document.body;
    // Layout
    body.classList.remove('layout-fullwidth','layout-narrow');
    if (settings.layout === 'full') body.classList.add('layout-fullwidth');
    if (settings.layout === 'narrow') body.classList.add('layout-narrow');
    // Theme
    body.classList.remove('theme-dark','theme-light');
    if (settings.theme === 'dark') body.classList.add('theme-dark'); else body.classList.add('theme-light');
    // Font
    body.classList.remove('font-eb','font-inter');
    if (settings.font === 'eb') body.classList.add('font-eb');
    else body.classList.add('font-inter');
    // View mode
    const contentArea = q('#content-area');
    if (contentArea) {
      contentArea.setAttribute('data-view-mode', settings.view || 'book');
    }
    // Set data attributes for test compatibility
    body.setAttribute('data-layout', settings.layout || 'full');
    body.setAttribute('data-theme', settings.theme || 'light');
    body.setAttribute('data-font', settings.font || 'inter');
    body.setAttribute('data-view-mode', settings.view || 'book');
    // Date format (display only; internal dates stay ISO YYYY-MM-DD)
    body.setAttribute('data-date-format', normalizeDateFormat(settings.dateFormat));
    try { body.removeAttribute('data-dateformat'); } catch (e) { /* ignore */ }
    // Show/hide header variation element
    const showVariation = normalizeShowVariation(settings.showVariation);
    body.setAttribute('data-show-variation', showVariation);
    const mainEl = document.getElementById('main');
    if (mainEl) mainEl.setAttribute('data-show-variation', showVariation);
    applyHeaderVariationVisibility(showVariation !== 'off');
    // Show/hide support links in the footer
    const showSupportLinks = normalizeShowSupportLinks(settings.showSupportLinks);
    body.setAttribute('data-show-support-links', showSupportLinks);
    if (mainEl) mainEl.setAttribute('data-show-support-links', showSupportLinks);
    applySupportLinksVisibility(showSupportLinks !== 'off');
    // Update preview indicator font class if present
    const previewText = q('#ui-preview-indicator');
    if (previewText) {
      previewText.classList.toggle('font-eb', settings.font === 'eb');
      previewText.classList.toggle('font-inter', settings.font === 'inter');
    }
  }

  // Show/hide the .support-links footer element and sync the
  // #ui-show-support-links toggle button (aria-pressed / active class).
  // Idempotent: only mutates the DOM when the desired state differs.
  function applySupportLinksVisibility(show) {
    const el = document.querySelector('.support-links');
    if (!el) return;
    const currentlyHidden = el.hasAttribute('hidden');
    if (show === !currentlyHidden) return;
    if (show) el.removeAttribute('hidden');
    else el.setAttribute('hidden', '');
    const btn = document.getElementById('ui-show-support-links');
    if (btn) {
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.classList.toggle('active', show);
    }
  }

  function getCurrentSettings() {
    return {
      layout: loadPref(KEYS.layout) || null,
      theme: loadPref(KEYS.theme) || null,
      font: loadPref(KEYS.font) || null,
      view: loadPref(KEYS.view) || 'book',
      dateFormat: normalizeDateFormat(loadPref(KEYS.dateFormat)),
      showVariation: loadPref(KEYS.showVariation) === 'off' ? 'off' : 'on',
      showSupportLinks: loadPref(KEYS.showSupportLinks) === 'off' ? 'off' : 'on'
    };
  }

  // Keep toggle-button active classes and aria-pressed in sync with settings.
  function syncToggleButtons(settings = {}) {
    try {
      qa('.ui-toggle-btn').forEach(btn => {
        const setting = btn.getAttribute('data-setting');
        if (!setting) return;
        const value = btn.getAttribute('data-value');
        const current = setting === 'dateFormat'
          ? normalizeDateFormat(settings.dateFormat)
          : settings[setting];
        const isActive = current != null && value === current;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
      qa('.view-mode-toggle').forEach(btn => {
        const value = btn.getAttribute('data-view-mode');
        const isActive = value != null && value === (settings.view || 'book');
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });
    } catch (e) { /* ignore */ }
  }

  function persistAndApply(key, value) {
    const mapping = { layout: KEYS.layout, theme: KEYS.theme, font: KEYS.font, view: KEYS.view, dateFormat: KEYS.dateFormat, showVariation: KEYS.showVariation, showSupportLinks: KEYS.showSupportLinks };
    const normalizedValue = key === 'dateFormat'
      ? normalizeDateFormat(value)
      : key === 'showVariation'
        ? normalizeShowVariation(value)
        : key === 'showSupportLinks'
          ? normalizeShowSupportLinks(value)
          : value;
    if (mapping[key]) savePref(mapping[key], normalizedValue);
    const s = getCurrentSettings();
    s[key] = normalizedValue;
    applySettings(s);
    syncToggleButtons(s);
    if (key === 'dateFormat') dispatchDateFormatChanged(normalizedValue);
  }

  function setupTierDisclosure(panel) {
    if (!panel) return;
    const sections = qa('.ui-panel-section', panel);
    if (!sections.length) return;

    const hasTieredSections = sections.some(section => section.hasAttribute('data-ui-tier'));
    if (!hasTieredSections) return;

    const existing = q('.ui-panel-tier-controls', panel);
    if (existing) return;

    const controls = document.createElement('div');
    controls.className = 'ui-panel-tier-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Settings detail level');

    const quickBtn = document.createElement('button');
    quickBtn.type = 'button';
    quickBtn.className = 'btn ui-panel-tier-toggle active';
    quickBtn.id = 'ui-tier-quick';
    quickBtn.textContent = 'Quick';
    quickBtn.setAttribute('aria-pressed', 'true');

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn ui-panel-tier-toggle';
    moreBtn.id = 'ui-tier-more';
    moreBtn.textContent = 'More';
    moreBtn.setAttribute('aria-pressed', 'false');

    controls.appendChild(quickBtn);
    controls.appendChild(moreBtn);

    const header = q('.ui-panel-header', panel);
    if (header && header.parentNode) {
      try { header.parentNode.insertBefore(controls, header.nextSibling); } catch (e) { panel.insertBefore(controls, panel.firstChild); }
    } else {
      panel.insertBefore(controls, panel.firstChild);
    }

    function setMode(mode) {
      const quickMode = mode === 'quick';
      quickBtn.classList.toggle('active', quickMode);
      moreBtn.classList.toggle('active', !quickMode);
      quickBtn.setAttribute('aria-pressed', quickMode ? 'true' : 'false');
      moreBtn.setAttribute('aria-pressed', quickMode ? 'false' : 'true');

      sections.forEach(section => {
        const tier = section.getAttribute('data-ui-tier') || 'more';
        const hide = quickMode && tier === 'more';
        section.classList.toggle('is-collapsed', hide);
        section.setAttribute('aria-hidden', hide ? 'true' : 'false');
      });

      try { savePref('uiTierMode', quickMode ? 'quick' : 'more'); } catch (e) { /* ignore */ }
    }

    quickBtn.addEventListener('click', () => setMode('quick'));
    moreBtn.addEventListener('click', () => setMode('more'));

    const savedMode = loadPref('uiTierMode');
    setMode(savedMode === 'more' ? 'more' : 'quick');
  }

  // UI: open/close panel, focus trap
  function setupPanel() {
    const toggle = q('#ui-toggle');
    const panel = q('#ui-panel');
    const closeBtn = q('#ui-close');
    const resetBtn = q('#ui-reset');
    const toggleBtns = qa('.ui-toggle-btn');

    if (!toggle || !panel) return;

    setupTierDisclosure(panel);

    try {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
    } catch (e) {}

    let previouslyFocused = null;
    let previousBodyOverflow = null;
    let previousHtmlOverflow = null;
    let previousScrollX = null;
    let previousScrollY = null;
    const focusable = () => qa('a[href], area[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', panel);

    function setBackgroundInert(inert, excludeEls = []) {
      try {
        const isExcluded = (node) => {
          return excludeEls.some(exclude => exclude && (exclude === node || exclude.contains(node) || node.contains(exclude)));
        };
        const nodes = Array.from(document.body.children || []);
        nodes.forEach((n) => {
          if (isExcluded(n)) return;
          try {
            if (inert) {
              n.setAttribute('aria-hidden', 'true');
              try { n.inert = true; } catch (e) { n.setAttribute('inert', ''); }
              n.setAttribute('data-inerted-by', 'ui-panel');
            } else {
              if (n.getAttribute && n.getAttribute('data-inerted-by') === 'ui-panel') {
                try { n.removeAttribute('aria-hidden'); } catch (e) {}
                try { n.inert = false; } catch (e) { try { n.removeAttribute('inert'); } catch (e2) {} }
                try { n.removeAttribute('data-inerted-by'); } catch (e) {}
              }
            }
          } catch (e) { /* ignore per-node failures */ }
        });
      } catch (e) { /* overall failure should not break the page */ }
    }

    function openPanel() {
      previouslyFocused = document.activeElement;
      try { previousScrollX = window.scrollX; previousScrollY = window.scrollY; } catch (e) { /* ignore */ }
      try { previousBodyOverflow = document.body.style.overflow; } catch (e) {}
      try { previousHtmlOverflow = document.documentElement.style.overflow; } catch (e) {}
      try { document.body.style.overflow = 'hidden'; } catch (e) {}
      try { document.documentElement.style.overflow = 'hidden'; } catch (e) {}
      try { panel.setAttribute('aria-hidden', 'false'); } catch (e) {}
      try { toggle.setAttribute('aria-expanded', 'true'); } catch (e) {}
      // Release the containing-block trap on main.container (see styles.css
      // body.ui-panel-open rule) before the fixed overlay becomes visible.
      // The class is the primary mechanism: it works in browsers without
      // :has() support (e.g. older Edge), unlike the CSS-only release.
      try { document.body.classList.add('ui-panel-open'); } catch (e) {}
      panel.style.display = 'flex';
      setBackgroundInert(true, [panel, toggle]);
      const f = focusable()[0];
      if (f) {
        // preventScroll: focusing inside the fixed overlay must not scroll
        // the underlying document (which stranded controls under the header)
        try { f.focus({ preventScroll: true }); } catch (e) {
          try { f.focus(); } catch (e2) { /* ignore */ }
        }
      } else {
        try { panel.focus({ preventScroll: true }); } catch (e) {
          try { panel.focus(); } catch (e2) { /* ignore */ }
        }
      }
      document.addEventListener('keydown', trapHandler);
    }
    function closePanel() {
      try { panel.setAttribute('aria-hidden', 'true'); } catch (e) {}
      try { toggle.setAttribute('aria-expanded', 'false'); } catch (e) {}
      panel.style.display = 'none';
      try { document.body.classList.remove('ui-panel-open'); } catch (e) {}
      setBackgroundInert(false, [panel, toggle]);
      try { document.body.style.overflow = previousBodyOverflow; } catch (e) {}
      try { document.documentElement.style.overflow = previousHtmlOverflow; } catch (e) {}
      // Remove residual scroll-lock inline styles left by third-party widgets
      // that activate while the panel is visible (Google Translate sets
      // body position:relative/min-height:100%/top:0px and html height:100%).
      // Only the exact lock values are removed; anything else is untouched.
      try {
        const bs = document.body.style;
        if (bs.position === 'relative') bs.removeProperty('position');
        if (bs.minHeight === '100%') bs.removeProperty('min-height');
        if (bs.top === '0px') bs.removeProperty('top');
        const hs = document.documentElement.style;
        if (hs.height === '100%') hs.removeProperty('height');
      } catch (e) { /* ignore */ }
      document.removeEventListener('keydown', trapHandler);
      try {
        if (previouslyFocused && previouslyFocused.focus) {
          try { previouslyFocused.focus({ preventScroll: true }); }
          catch (e) { previouslyFocused.focus(); }
        }
      } catch (e) { /* ignore */ }
      // Restore the pre-open scroll position deterministically: unlocking
      // overflow and restoring ancestor transforms can otherwise leave the
      // document scrolled (scroll anchoring), stranding content such as
      // section.controls underneath the sticky header.
      try {
        if (previousScrollY !== null && previousScrollX !== null) {
          window.scrollTo({ left: previousScrollX, top: previousScrollY, behavior: 'instant' });
        }
      } catch (e) { /* ignore */ }
    }
    function trapHandler(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePanel();
        return;
      }
      if (e.key !== 'Tab') return;

      const nodes = focusable();
      if (!nodes.length) {
        e.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    toggle.addEventListener('click', function() {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      if (expanded) closePanel(); else openPanel();
    });

    if (closeBtn) closeBtn.addEventListener('click', closePanel);
    panel.addEventListener('click', (e) => { if (e.target === panel) closePanel(); });

    toggleBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const setting = btn.getAttribute('data-setting');
        const value = btn.getAttribute('data-value');
        if (!setting || !value) return;
        try {
          // camelCase settings (e.g. dateFormat) map to kebab-case data attributes
          const attrName = setting.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
          document.body.setAttribute(`data-${attrName}`, value);
          const mainEl = document.getElementById('main');
          if (mainEl) mainEl.setAttribute(`data-${attrName}`, value);
        } catch (e) { /* ignore */ }
        // showVariation and showSupportLinks are single on/off toggles: invert
        // on each click rather than applying the button's fixed data-value
        // (which would always be 'on').
        const finalValue = (setting === 'showVariation' || setting === 'showSupportLinks')
          ? (getCurrentSettings()[setting] === 'on' ? 'off' : 'on')
          : value;
        persistAndApply(setting, finalValue);
      });
    });

    const viewModeBtns = qa('.view-mode-toggle');
    viewModeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const value = btn.getAttribute('data-view-mode');
        if (!value) return;
        persistAndApply('view', value);
      });
    });

    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        const previousDateFormat = normalizeDateFormat(getCurrentSettings().dateFormat);
        clearPrefs();
        applySettings({});
        syncToggleButtons(getCurrentSettings());
        if (previousDateFormat !== 'anglican') dispatchDateFormatChanged('anglican');
      });
    }

    syncToggleButtons(getCurrentSettings());
  }

  // Public API
  const API = {
    get: () => getCurrentSettings(),
    set: (key, value) => {
      if (!['layout','theme','font','view','dateFormat','showVariation','showSupportLinks'].includes(key)) throw new Error('invalid key');
      persistAndApply(key, value);
    },
    reset: () => {
      const previousDateFormat = normalizeDateFormat(getCurrentSettings().dateFormat);
      clearPrefs();
      applySettings({});
      syncToggleButtons(getCurrentSettings());
      if (previousDateFormat !== 'anglican') dispatchDateFormatChanged('anglican');
    }
  };

  // Apply saved settings immediately
  const s = getCurrentSettings();
  applySettings(s);

  // Keep .support-links visibility in sync with the saved setting across
  // async re-renders by support-links.js (it removes/re-adds .support-links).
  // Observe childList only (not attributes) to avoid loops with applySettings.
  try {
    const supportLinksObserver = new MutationObserver(() => {
      const el = document.querySelector('.support-links');
      if (!el) return;
      const show = normalizeShowSupportLinks(getCurrentSettings().showSupportLinks) !== 'off';
      applySupportLinksVisibility(show);
    });
    supportLinksObserver.observe(document.body, { childList: true, subtree: true });
  } catch (e) { /* ignore */ }

  // Setup panel interactions
  try { setupPanel(); } catch (e) { console.warn('UISettings: failed to setup panel', e); }

  // Keep --header-sticky-offset in sync with the sticky header's rendered
  // height so .controls (sticky on small viewports) sticks below the header
  // instead of underneath it. Header height is content-driven (theme,
  // breakpoint, title wrapping), so measure it rather than hardcoding.
  try { setupStickyHeaderOffset(); } catch (e) { /* ignore */ }

  // Mobile-only collapsible controls: collapse by default on small
  // viewports so the sticky stack leaves room to read (see Task 11).
  try { setupControlsToggle(); } catch (e) { /* ignore */ }

  // Expose API
  try { window.UISettings = API; } catch (e) { /* ignore non-writable window in some tests */ }
}
