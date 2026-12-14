/**
 * Normalisation helper rules:
 *  - Prologue: convert `:\s*prologue` (case-insensitive) into ` 1:1` (e.g. `Sirach: prologue` → `Sirach 1:1`)
 *  - End-range: replace `-end\b` (case-insensitive) with `-*` (e.g. `Luke 10:38-end` → `Luke 10:38-*`)
 *  - Split on `;` into separate queries, trimming whitespace and removing empty parts
 * These transforms are intentionally chainable and implemented with regexes so they are easy to extend.
 */
export function normaliseQuery(query) {
  if (typeof query !== 'string') return [];
  const q = query.trim();
  if (!q) return [];
  // Apply prologue rule: replace ': prologue' (case-insensitive) with ' 1:1'
  const prologueApplied = q.replace(/:\s*prologue\b/gi, ' 1:1');
  // Apply end-range rule: replace '-end' with '-*'
  const endApplied = prologueApplied.replace(/-end\b/gi, '-*');
  // Split on semicolons, trim and remove empty parts
  return endApplied.split(/[;]+/).map(p => p.trim()).filter(Boolean);
}