/**
 * Voluntary support configuration for the Anglican Lectionary.
 *
 * All three values ship empty (""); the repository owner supplies real URLs
 * later. A support link renders only when its URL passes isValidSupportUrl().
 * If every value is empty or invalid, no support block is rendered at all.
 *
 * Kept separate from uiPreferences.js: this is site configuration, not
 * user preference state (no localStorage).
 */

/**
 * Configured support destinations. All empty by default.
 *
 * Only one URL per platform key is supported. If you want both testudo and
 * testudoq linked for GitHub Sponsors, pick one here and mention the other
 * in SUPPORT.md or the help page.
 */
export const SUPPORT_CONFIG = {
  githubSponsors: "",
  buyMeACoffee: "https://buymeacoffee.com/testudoq",
  koFi: "https://ko-fi.com/testudoq",
};

/**
 * Validate a support URL.
 *
 * Rules:
 * - Must be a string (non-strings rejected)
 * - Must be non-empty after trimming
 * - Must parse as a URL via the URL constructor
 * - Must use the https: protocol only (http rejected)
 *
 * @param {unknown} url - The candidate URL to validate.
 * @returns {boolean} true when the URL is a valid HTTPS support destination.
 */
export function isValidSupportUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed === '') return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
