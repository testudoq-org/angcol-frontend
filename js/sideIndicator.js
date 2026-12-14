/**
 * sideIndicator.js — ES module for dynamic side indicator color management.
 *
 * Usage:
 *   import { updateSideIndicatorColor, init } from './sideIndicator.js';
 *
 *   // Manual update:
 *   updateSideIndicatorColor(containerElement);
 *
 *   // Automatic updates:
 *   const observer = init();
 *   // observer.disconnect() to stop observing
 *   // observer.refresh() to re-run updates
 *
 * Options for init():
 *   {
 *     rootSelector: string (default: '.card, .day-card, .verse-card, .reading-group'),
 *     mapping: { [code: string]: color },
 *     observeRoot: Element (default: document.body),
 *     setOnRoot: boolean (default: false)
 *   }
 *
 * Minimal HTML/CSS Example:
 *   <style>
 *     .card { border-left: 8px solid var(--side-indicator-color, #00ff00); }
 *     .colour-indicator { display: none; }
 *   </style>
 *   <div class="card"><span class="colour-indicator"> G </span></div>
 *   <script type="module">
 *     import { init } from './sideIndicator.js';
 *     init();
 *   </script>
 *
 * Acceptance Test Example 1:
 *   <div class="card"><span class="colour-indicator"> G </span></div>
 *   // After init(), card.style.getPropertyValue('--side-indicator-color') === "#008000"
 *
 * Acceptance Test Example 2:
 *   <div class="card"></div>
 *   // After init(), card.style.getPropertyValue('--side-indicator-color') === "#00ff00"
 */

const fallbackColor = '#00ff00';

const defaultMapping = {
  GW: '#00ff00',
  G: '#008000',
  Y: '#ffff00',
  O: '#ffa500',
  R: '#dc143c',
  B: '#0000ff',
  W: '#ffffff',
  V: '#800080',
  VW: '#8a2be2',
  GR: '#008000',
  WR: '#ffffff',
  VR: '#800080',
  BW: '#add8e6',
  RW: '#ffcccc',
  YW: '#ffffe0',
  OG: '#ffd700',
  // Add more composite codes as needed
};

/**
 * Finds the first non-empty .colour-indicator descendant of container.
 * Returns { code, el } or null.
 */
function findIndicator(container) {
  if (!container) return null;
  const indicators = container.querySelectorAll('.colour-indicator');
  for (const el of indicators) {
    const code = (el.textContent || '').trim();
    if (code) {
      return { code: code.toUpperCase(), el };
    }
  }
  return null;
}

/**
 * Merges mapping overrides into defaultMapping (case-insensitive keys).
 */
function mergeMapping(mapping) {
  if (!mapping) return defaultMapping;
  const merged = { ...defaultMapping };
  for (const k in mapping) {
    if (Object.hasOwn(mapping, k)) {
      merged[k.toUpperCase()] = mapping[k];
    }
  }
  return merged;
}

/**
 * Sets --side-indicator-color on container based on .colour-indicator code.
 * @param {Element} container
 * @param {Object} mapping? — optional mapping override
 * @returns {string} color set
 */
export function updateSideIndicatorColor(container, mapping) {
  try {
    const el = container instanceof Element ? container : document.documentElement;
    const mergedMapping = mergeMapping(mapping);
    const indicator = findIndicator(el);
    let color = fallbackColor;
    if (indicator && indicator.code) {
      color = mergedMapping[indicator.code] || fallbackColor;
    }
    el.style.setProperty('--side-indicator-color', color);
    return color;
  } catch (e) {
    // Defensive: ignore errors
    return fallbackColor;
  }
}

/**
 * Initializes auto-updating of side indicator colors via MutationObserver.
 * @param {Object} options?
 * @returns {Object} { disconnect, refresh }
 */
export function init(options = {}) {
  const rootSelector = options.rootSelector || '.card, .day-card, .verse-card, .reading-group';
  const mapping = options.mapping;
  const observeRoot = (options && options.observeRoot && (
    (typeof Element !== 'undefined' && options.observeRoot instanceof Element) ||
    (options.observeRoot && typeof options.observeRoot.nodeType === 'number' && options.observeRoot.nodeType === 1)
  )) ? options.observeRoot
    : (typeof document !== 'undefined' && document.body) ? document.body
    : null;
  const setOnRoot = !!options.setOnRoot;

  // Find all containers matching rootSelector
  function getContainers() {
    if (setOnRoot) return [document.documentElement];
    return Array.from(observeRoot.querySelectorAll(rootSelector));
  }

  // Debounce updates per container using requestAnimationFrame
  const pending = new Set();
  let rafScheduled = false;
  function scheduleUpdate(container) {
    if (!container) return;
    pending.add(container);
    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(() => {
        pending.forEach((el) => updateSideIndicatorColor(el, mapping));
        pending.clear();
        rafScheduled = false;
      });
    }
  }

  // Initial update
  getContainers().forEach((el) => updateSideIndicatorColor(el, mapping));

  // Helper: find nearest ancestor matching rootSelector
  function nearestContainer(node) {
    if (setOnRoot) return document.documentElement;
    let el = node instanceof Element ? node : null;
    while (el && el !== observeRoot && !el.matches(rootSelector)) {
      el = el.parentElement;
    }
    return el && el.matches(rootSelector) ? el : null;
  }

  // MutationObserver callback
  function handleMutations(mutations) {
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((node) => {
          if (node.nodeType === 1) { // Element
            if (node.matches && node.matches(rootSelector)) {
              scheduleUpdate(node);
            }
            // If .colour-indicator added
            const indicators = node.querySelectorAll
              ? node.querySelectorAll('.colour-indicator')
              : [];
            indicators.forEach((ind) => {
              const container = nearestContainer(ind) || ind.closest(rootSelector);
              scheduleUpdate(container);
            });
          }
        });
      } else if (m.type === 'characterData') {
        const ind = m.target.parentElement;
        if (ind && ind.classList.contains('colour-indicator')) {
          const container = nearestContainer(ind) || ind.closest(rootSelector);
          scheduleUpdate(container);
        }
      }
    }
  }

  // Observe attribute changes for 'class' and 'style' if needed
  // Defensive: only instantiate MutationObserver if available (browser env)
  let observer = null;
  if (observeRoot && typeof MutationObserver !== 'undefined') {
    try {
      observer = new MutationObserver(handleMutations);
      observer.observe(observeRoot, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    } catch (e) {
      // Defensive: if observe fails, leave observer null
      observer = null;
    }
  } else {
    observer = null;
  }

  // DOMContentLoaded handling
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      getContainers().forEach((el) => updateSideIndicatorColor(el, mapping));
    }, { once: true });
  }

  return {
    // Defensive: disconnect is a no-op if observer is null (non-browser env)
    disconnect: () => { if (observer) observer.disconnect(); },
    refresh: (newMapping) => {
      const map = newMapping || mapping;
      getContainers().forEach((el) => updateSideIndicatorColor(el, map));
    },
  };
}