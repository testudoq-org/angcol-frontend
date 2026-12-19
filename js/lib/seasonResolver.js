/**
 * Liturgical season resolver — pure function.
 *
 * Resolves the liturgical season AND colour for a single lectionary day object.
 * Never calls `new Date()` internally: the caller passes the day data for the
 * selected date, so someone viewing an April reading in December sees the
 * Easter theme, not the current date's season.
 *
 * Source of truth: the day object's existing `variation`, `title`, and
 * `liturgical_colour` fields. The JSON schema is not modified — no `season`
 * field is added to the year files.
 *
 * Returns { season, colour }:
 *   season — one of advent, christmas, epiphany, lent, holy-week, easter,
 *            pentecost, ordinary, or null when the season cannot be resolved
 *            from the day's own data (caller should fall back to neutral).
 *   colour — primary letter of `liturgical_colour` (first char in VWGR),
 *            or null when no colour letter is present.
 *
 * Matching rules:
 *   - Whole-word regex only (never `includes()`), because `variation` values
 *     can embed narrative text (e.g. "Lent)\nDay of Self-Examination...").
 *   - Compound variations split on `,` and `/` (e.g. "Advent/Christmas",
 *     "Christmas, Saint").
 *   - Feasts and saints change colour only, never season (no `feast-white`
 *     season token).
 *   - No colour-only guesses: empty variation + V/W/R does not default to a
 *     season. Empty variation + G → ordinary; otherwise null.
 *   - `liturgical_boundaries` is not used: the resolver is pure per-day and
 *     has no cross-day context.
 */

const SEASON_MATCHERS = [
  [/\badvent\b/i, 'advent'],
  [/\bchristmas\b/i, 'christmas'],
  [/\bepiphany\b/i, 'epiphany'],
  [/\blent\b/i, 'lent'],
  [/\bholy.?week\b/i, 'holy-week'],
  [/\beaster\b/i, 'easter'],
  [/\bpentecost\b/i, 'pentecost'],
  [/\bordinary\b/i, 'ordinary'],
];

function matchSeason(text) {
  for (const [regex, name] of SEASON_MATCHERS) {
    if (regex.test(text)) return name;
  }
  return null;
}

export function resolveSeasonAndColour(dayData) {
  if (!dayData || typeof dayData !== 'object') {
    return { season: null, colour: null };
  }

  const variation = String(dayData.variation || '');
  const title = String(dayData.title || '');
  const liturgicalColour = String(dayData.liturgical_colour || '');

  // Colour: primary letter of liturgical_colour (first char in VWGR).
  const colourMatch = liturgicalColour.match(/[VWGR]/i);
  const colour = colourMatch ? colourMatch[0].toUpperCase() : null;

  // Split compound variation on `,` and `/` into parts.
  const parts = variation.split(/[\/,]/).map(p => p.trim()).filter(p => p.length > 0);
  const variationText = parts.join(' ');

  // 1. Match season from variation parts.
  let season = matchSeason(variationText);

  // 2. Fallback: match season from title.
  if (!season) {
    season = matchSeason(title);
  }

  // 3. Pentecost: only Pentecost Sunday is pentecost season; days after are
  //    Ordinary Time. The `variation` field is "Pentecost" for both, so the
  //    title must say "Day of Pentecost" / "Whitsunday" to keep pentecost.
  if (season === 'pentecost') {
    if (/\bday of pentecost\b/i.test(title) || /\bwhitsunday\b/i.test(title)) {
      season = 'pentecost';
    } else {
      season = 'ordinary';
    }
  }

  // 4. Feast days that fall inside a season: Palm Sunday / Good Friday are
  //    Holy Week regardless of surrounding variation (e.g. "Lent"). Overrides
  //    any season already matched from variation or title.
  if (/\bpalm.?sunday\b/i.test(title) || /\bgood.?friday\b/i.test(title)) {
    season = 'holy-week';
  }

  // 5. Compound variation tiebreaker: variation contains both Advent and
  //    Christmas. Colour primary letter breaks the tie: W → christmas,
  //    V → advent. (e.g. Christmas Eve 2024-12-24: "Advent/Christmas", W)
  const hasAdvent = /\badvent\b/i.test(variationText);
  const hasChristmas = /\bchristmas\b/i.test(variationText);
  if (hasAdvent && hasChristmas) {
    season = colour === 'W' ? 'christmas' : 'advent';
  }

  // 6. Empty variation: match title (done above). If still no season,
  //    G → ordinary; otherwise null. No colour-only guesses for V/W/R.
  if (!season && variation === '') {
    if (colour === 'G') season = 'ordinary';
  }

  return { season, colour };
}
