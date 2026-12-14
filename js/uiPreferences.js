// uiPreferences.js
// State management for UI overlay panel (language, view mode, translator opt-out)
// Uses localStorage for persistence and provides graceful fallbacks

export const PREFERENCE_KEYS = {
  LANGUAGE: 'ui_language',
  VIEW: 'ui_view_mode',
  TRANSLATOR_OPT_OUT: 'translatorOptOut'
};

export function getPreference(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value !== null ? value : fallback;
  } catch {
    return fallback;
  }
}

export function setPreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // fallback: do nothing
  }
}

export function isTranslatorOptedOut() {
  return getPreference(PREFERENCE_KEYS.TRANSLATOR_OPT_OUT, 'false') === 'true';
}

export function optOutTranslator() {
  setPreference(PREFERENCE_KEYS.TRANSLATOR_OPT_OUT, 'true');
}

export function optInTranslator() {
  setPreference(PREFERENCE_KEYS.TRANSLATOR_OPT_OUT, 'false');
}

// Documented for maintainability and extensibility
// All keys and logic are centralized here for easy updates