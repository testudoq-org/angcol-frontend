/**
 * Date utility functions for the Anglican Lectionary Viewer
 * Pure functions for date formatting, parsing, and initial date computation.
 */

export function formatDate(date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDateForAPI(date) {
  if (!date) return '';
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatDateForDisplay(dateStr) {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-NZ', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  } catch (error_) {
    try { console.debug('[date-utils] formatDateForDisplay failed', error_); } catch (error__) {}
    return dateStr;
  }
}

// ---------------------------------------------------------------------------
// Display-mode formatting (Anglican NZ vs Episcopalian US)
// Display only: formats the same local Date components; never feeds picker
// values, API params, URL params, or cache keys (those stay ISO YYYY-MM-DD).
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function normalizeDateFormatMode(mode) {
  return mode === 'episcopalian' ? 'episcopalian' : 'anglican';
}

/**
 * Resolve the current display mode from body dataset, falling back to the
 * persisted uiSettings preference. The localStorage fallback covers the
 * init-order race where main.js renders before initUISettings() applies
 * saved prefs to <body>. Unknown/missing values default to 'anglican'.
 */
export function getDateFormatMode() {
  try {
    if (typeof document !== 'undefined' && document.body) {
      const fromBody = document.body.getAttribute('data-date-format')
        || (document.body.dataset && document.body.dataset.dateFormat);
      if (fromBody) return normalizeDateFormatMode(fromBody);
    }
  } catch (e) { /* fall through to localStorage */ }
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem('uiPref:uiDateFormat');
      if (stored) return normalizeDateFormatMode(stored);
    }
  } catch (e) { /* ignore */ }
  return 'anglican';
}

function isValidDate(date) {
  return date instanceof Date && !isNaN(date.getTime());
}

function formatNumericDate(date, monthFirst) {
  if (!isValidDate(date)) return '';
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return monthFirst ? `${mm}/${dd}/${yyyy}` : `${dd}/${mm}/${yyyy}`;
}

export function formatDateNZ(date) {
  return formatNumericDate(date, false);
}

export function formatDateUS(date) {
  return formatNumericDate(date, true);
}

export function formatDateForDisplayMode(date, mode) {
  return normalizeDateFormatMode(mode) === 'episcopalian'
    ? formatDateUS(date)
    : formatDateNZ(date);
}

export function formatDateLongNZ(date) {
  if (!isValidDate(date)) return '';
  return `${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDateLongUS(date) {
  if (!isValidDate(date)) return '';
  return `${MONTH_NAMES[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatDateLongForDisplayMode(date, mode) {
  return normalizeDateFormatMode(mode) === 'episcopalian'
    ? formatDateLongUS(date)
    : formatDateLongNZ(date);
}

export function parseDateFromQuery() {
  try {
    if (typeof window === 'undefined' || !window.location || !window.location.search) return null;
    const params = new URLSearchParams(window.location.search);
    const q = params.get('date');
    if (!q || !/^\d{4}-\d{2}-\d{2}$/.test(q)) return null;
    const d = new Date(q + 'T00:00:00');
    if (isNaN(d.getTime())) return null;
    return d;
  } catch (e) {
    return null;
  }
}

export function getInitialDateFromPicker() {
  const dp = document.getElementById('date-picker');
  if (dp && dp.value) {
    try { return new Date(dp.value + 'T00:00:00'); } catch (e) { /* fallthrough */ }
  }
  return null;
}

export function computeInitialCurrentDate(now = new Date()) {
  // 1) Prefer explicit ?date=YYYY-MM-DD in URL (applies at module evaluation time)
  const fromUrl = parseDateFromQuery();
  if (fromUrl) return fromUrl;

  // 2) Then prefer an initial value already present on the picker element
  const fromPicker = getInitialDateFromPicker();
  if (fromPicker) {
    return fromPicker;
  }

  // 3) Fall back to local today's date (midnight local time)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  return today;
}