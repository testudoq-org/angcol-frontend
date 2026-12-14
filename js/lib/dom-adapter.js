/**
 * DOM adapter module for safe DOM access and event handling.
 * Provides cached references and safe event listeners.
 */

export function initRefs() {
  return {
    datePicker: document.getElementById('date-picker'),
    prevBtn: document.getElementById('prev-day'),
    nextBtn: document.getElementById('next-day'),
    dateSpan: document.getElementById('current-date'),
    contentArea: document.getElementById('content-area'),
    readingsContainer: document.getElementById('readings-container'),
    loadDayBtn: document.getElementById('load-day'),
    loadTodayBtn: document.getElementById('load-today'),
    verseRoot: document.getElementById('verse-card-container'),
    versionSelect: document.getElementById('bible-version-select'),
    versionLabel: document.getElementById('bible-version-current'),
    uiPreviewIndicator: document.getElementById('ui-preview-indicator'),
    lectionaryDisplay: document.getElementById('lectionary-display')
  };
}

export function getById(id) {
  return document.getElementById(id);
}

export function on(el, event, handler, opts) {
  if (el && typeof el.addEventListener === 'function') {
    el.addEventListener(event, handler, opts);
    return true;
  }
  return false;
}

export function off(el, event, handler) {
  if (el && typeof el.removeEventListener === 'function') {
    el.removeEventListener(event, handler);
  }
}

export function query(sel, root = document) {
  return root.querySelector(sel);
}