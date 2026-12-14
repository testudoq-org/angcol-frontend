/**
 * Lightweight i18n shim for browser E2E tests and simple frontend usage.
 * Avoids bare-module imports (e.g. `i18next`) which the dev server may not resolve.
 * This provides the minimal surface the app uses: .use(), .init(), .addResourceBundle(), .changeLanguage().
 *
 * NOTE: This is intentionally minimal — replace with a real i18next integration for full i18n behaviour.
 */
const i18next = (function createShim() {
  const store = { en: { translation: {} }, mi: { translation: {} } };
  let currentLang = 'en';
  let initialized = false;
  const api = {
    resources: store,
    use() { return api; },
    init(options = {}) {
      // merge initial resources if provided
      if (options && options.resources) {
        Object.assign(store, options.resources);
      }
      if (options && options.fallbackLng) currentLang = options.fallbackLng;
      initialized = true;
      return Promise.resolve(api);
    },
    addResourceBundle(lang, ns, data = {}, deep = true, overwrite = true) {
      try {
        if (!lang) return;
        store[lang] = store[lang] || {};
        store[lang][ns] = overwrite ? (data || {}) : Object.assign(store[lang][ns] || {}, data || {});
      } catch (e) {
        // best-effort no-op
      }
    },
    changeLanguage(lng) {
      currentLang = lng || currentLang;
      return Promise.resolve(currentLang);
    },
    t(key, opts) {
      // Minimal translator: attempt to return the configured resource string, else key
      try {
        const parts = String(key || '').split('.');
        const ns = 'translation';
        const res = (store[currentLang] && store[currentLang][ns]) || {};
        let cur = res;
        for (const p of parts) {
          if (cur && Object.prototype.hasOwnProperty.call(cur, p)) cur = cur[p];
          else { cur = null; break; }
        }
        return cur || key;
      } catch (e) {
        return key;
      }
    }
  };
  return api;
})();

export default i18next;