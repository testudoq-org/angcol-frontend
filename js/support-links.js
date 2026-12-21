/**
 * Voluntary support links for the Anglican Lectionary footer.
 *
 * Generates the .support-links container in JS only when at least one
 * configured URL is valid (no empty containers). Each link is an icon-only
 * anchor on desktop; on touch devices (hover: none) the first tap opens a
 * text-labelled panel instead of navigating.
 *
 * All visible text comes from i18next.t() keys shared between the desktop
 * tooltip and the touch panel (single source of truth).
 *
 * Configuration is resolved from SUPPORT_CONFIG (shipped empty), optionally
 * overridden by window.__SUPPORT_CONFIG__ when set before this module loads
 * (used by E2E tests; never set in production).
 */

import i18next from './lib/i18n.js';
import { SUPPORT_CONFIG, isValidSupportUrl } from './support-config.js';

const TOOLTIP_PREFIX = 'support-tooltip-';
const PANEL_ID = 'support-touch-panel';

const PLATFORMS = [
  {
    key: 'githubSponsors',
    // Official GitHub Sponsors brand mark (heart)
    icon: '<img src="/assets/support/github-sponsors.svg" alt="" aria-hidden="true" focusable="false" class="support-icon">',
  },
  {
    key: 'buyMeACoffee',
    // Official Buy Me a Coffee brand badge
    icon: '<img src="/assets/support/buymeacoffee.svg" alt="" aria-hidden="true" focusable="false" class="support-icon">',
  },
  {
    key: 'koFi',
    // Official Ko-fi brand logomark (coffee cup, no text)
    icon: '<img src="/assets/support/ko-fi-icon.png" alt="" aria-hidden="true" focusable="false" class="support-icon">',
  },
];

// Resolve configuration: module defaults (shipped empty), optionally
// overridden by window.__SUPPORT_CONFIG__ when set before this module loads
// (used by E2E tests; never set in production). Object.assign mutates the
// live SUPPORT_CONFIG object so test-time mutations remain visible.
if (
  typeof window !== 'undefined' &&
  window.__SUPPORT_CONFIG__ &&
  typeof window.__SUPPORT_CONFIG__ === 'object'
) {
  Object.assign(SUPPORT_CONFIG, window.__SUPPORT_CONFIG__);
}

function platformLabel(key) {
  return i18next.t(`support.${key}`);
}

function accessibleName(key) {
  return `Support on ${platformLabel(key)} (opens in a new tab)`;
}

function tooltipId(key) {
  return `${TOOLTIP_PREFIX}${key}`;
}

/**
 * Build and inject the .support-links container into .site-footer.
 * Returns the container element, or null when nothing is rendered.
 */
export function renderSupportLinks() {
  if (typeof document === 'undefined') return null;
  const footer = document.querySelector('.site-footer');
  if (!footer) return null;

  const valid = PLATFORMS.filter((p) => isValidSupportUrl(SUPPORT_CONFIG[p.key]));
  if (valid.length === 0) return null;

  const existing = footer.querySelector('.support-links');
  if (existing) existing.remove();

  const container = document.createElement('div');
  container.className = 'support-links';
  container.setAttribute('aria-label', i18next.t('support.groupLabel'));

  valid.forEach((p) => {
    const url = SUPPORT_CONFIG[p.key];
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', accessibleName(p.key));
    link.setAttribute('aria-describedby', tooltipId(p.key));
    link.className = 'support-link';
    link.setAttribute('tabindex', '0');
    link.innerHTML =
      p.icon +
      `<span id="${tooltipId(p.key)}" class="support-tooltip" aria-hidden="true">${i18next.t(
        'support.tooltip',
      )}</span>`;
    container.appendChild(link);
  });

  footer.appendChild(container);

  setupTooltip();
  setupTouchPanel(container);

  return container;
}

/**
 * Desktop tooltip: shown on hover/focus of each link (JS toggles the
 * `visible` class defined in CSS), hidden on Escape (JS). The tooltip lives
 * inside the link so hovering it keeps it visible (mouseover stays on the
 * link). A short hide delay lets the mouse move from the icon to the tooltip
 * without the tooltip flickering off.
 */
function setupTooltip() {
  const hideAll = () => {
    document.querySelectorAll('.support-tooltip').forEach((t) => {
      t.classList.remove('visible');
    });
  };
  let hideTimer = null;

  const show = (tooltip) => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    document.querySelectorAll('.support-tooltip').forEach((t) => {
      t.classList.remove('visible');
    });
    tooltip.classList.add('visible');
  };
  const scheduleHide = (tooltip) => {
    hideTimer = setTimeout(() => {
      hideTimer = null;
      tooltip.classList.remove('visible');
    }, 150);
  };

  document.addEventListener(
    'mouseover',
    (e) => {
      const link = e.target.closest('.support-link');
      if (!link) return;
      const tooltip = link.querySelector('.support-tooltip');
      if (tooltip) show(tooltip);
    },
    true,
  );

  document.addEventListener(
    'mouseout',
    (e) => {
      const link = e.target.closest('.support-link');
      if (!link) return;
      const tooltip = link.querySelector('.support-tooltip');
      if (!tooltip) return;
      scheduleHide(tooltip);
    },
    true,
  );

  document.addEventListener(
    'focusin',
    (e) => {
      const link = e.target.closest('.support-link');
      if (!link) return;
      const tooltip = link.querySelector('.support-tooltip');
      if (tooltip) show(tooltip);
    },
    true,
  );

  document.addEventListener(
    'focusout',
    (e) => {
      const link = e.target.closest('.support-link');
      if (!link) return;
      const tooltip = link.querySelector('.support-tooltip');
      if (!tooltip) return;
      scheduleHide(tooltip);
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape') hideAll();
    },
    { capture: true },
  );
}

/**
 * Build the touch panel (dialog) markup. Populated with translated text.
 */
function buildTouchPanel() {
  const panel = document.createElement('div');
  panel.id = PANEL_ID;
  panel.className = 'support-touch-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-hidden', 'true');
  panel.setAttribute('aria-labelledby', 'support-touch-title');

  const backdrop = document.createElement('div');
  backdrop.className = 'support-touch-backdrop';
  panel.appendChild(backdrop);

  const inner = document.createElement('div');
  inner.className = 'support-touch-panel-inner';

  const closeBtn = document.createElement('button');
  closeBtn.id = 'support-touch-close';
  closeBtn.className = 'support-touch-close';
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', i18next.t('support.close'));
  closeBtn.textContent = '✕';
  inner.appendChild(closeBtn);

  const title = document.createElement('h3');
  title.id = 'support-touch-title';
  title.textContent = i18next.t('support.groupLabel');
  inner.appendChild(title);

  const message = document.createElement('p');
  message.className = 'support-touch-message';
  message.textContent = i18next.t('support.message');
  inner.appendChild(message);

  const list = document.createElement('ul');
  list.className = 'support-touch-links';
  PLATFORMS.forEach((p) => {
    if (!isValidSupportUrl(SUPPORT_CONFIG[p.key])) return;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = SUPPORT_CONFIG[p.key];
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className = 'support-touch-link';
    link.textContent = platformLabel(p.key);
    item.appendChild(link);
    list.appendChild(item);
  });
  inner.appendChild(list);

  panel.appendChild(inner);
  return panel;
}

/**
 * Touch panel: on hover: none devices, first tap on a support icon opens the
 * panel (no navigation). Once open, a single tap on a platform link navigates.
 * Close via close button, Escape, or outside tap; focus returns to the trigger.
 */
function setupTouchPanel(container) {
  if (typeof document === 'undefined') return;
  if (typeof window.matchMedia !== 'function') return;
  if (!window.matchMedia('(hover: none)').matches) return;

  const existing = document.getElementById(PANEL_ID);
  if (existing) existing.remove();
  const panel = buildTouchPanel();
  document.body.appendChild(panel);

  const closeBtn = panel.querySelector('#support-touch-close');
  const backdrop = panel.querySelector('.support-touch-backdrop');

  let lastTrigger = null;

  const openPanel = (trigger) => {
    lastTrigger = trigger;
    panel.setAttribute('aria-hidden', 'false');
    try {
      closeBtn.focus({ preventScroll: true });
    } catch {
      closeBtn.focus();
    }
  };

  const closePanel = () => {
    panel.setAttribute('aria-hidden', 'true');
    if (lastTrigger) {
      try {
        lastTrigger.focus({ preventScroll: true });
      } catch {
        lastTrigger.focus();
      }
      lastTrigger = null;
    }
  };

  const handleLinkClick = (e) => {
    if (panel.getAttribute('aria-hidden') === 'false') {
      // Panel open: close it (toggle). Navigation happens via panel links.
      e.preventDefault();
      closePanel();
      return;
    }
    // First tap: open panel, do not navigate.
    e.preventDefault();
    openPanel(e.currentTarget);
  };

  container.querySelectorAll('.support-link').forEach((link) => {
    link.addEventListener('click', handleLinkClick);
  });

  closeBtn.addEventListener('click', closePanel);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closePanel();
  });

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && panel.getAttribute('aria-hidden') === 'false') {
        closePanel();
      }
    },
    { capture: true },
  );
}

function fetchLocale(lang) {
  return fetch(new URL(`../locales/${lang}.json`, import.meta.url).href)
    .then((r) => r.json())
    .then((data) => i18next.addResourceBundle(lang, 'translation', data, true, true))
    .catch(() => {});
}

export function initSupportLinks() {
  if (typeof document === 'undefined') return;
  // Load locale bundles so translated text is available at render time.
  if (typeof fetch === 'function') {
    Promise.all([fetchLocale('en'), fetchLocale('mi')]).then(() => {
      renderSupportLinks();
    });
  } else {
    renderSupportLinks();
  }
}

initSupportLinks();
