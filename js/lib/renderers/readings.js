/* global document, console */
/* eslint-disable no-console */
import { formatReadingType } from './helpers.js';

export function createReadingsSection(dayData, helpers) {
    const { renderReadingGroup } = helpers;
    // For compatibility with existing tests, render readings container as a DIV while retaining ARIA role.
    const readingsSection = document.createElement('div');
    readingsSection.className = 'readings-section';
    readingsSection.setAttribute('data-qa', 'readings-section');
    readingsSection.setAttribute('role', 'region');

    // Prefer normalised payload when available (sets array). Fall back to legacy dayData.readings.
    try {
      const normalised = dayData && dayData.readings_normalised ? dayData.readings_normalised : null;

      if (normalised && Array.isArray(normalised.sets) && normalised.sets.length) {
        // Determine ordered list of set ids from displayOrder if available, otherwise from sets order
        const order = (Array.isArray(normalised.displayOrder) && normalised.displayOrder.length)
          ? normalised.displayOrder
          : normalised.sets.map(s => s.id);

        // Build a map of sets by id for fast lookup
        const setsById = {};
        for (const s of normalised.sets) {
          if (s && s.id) setsById[s.id] = s;
        }

        // For each set id in order, render OT/ Psalm/ NT/ Gospel from set.readings
        for (const setId of order) {
          const s = setsById[setId] || normalised.sets.find(x => x && x.id === setId);
          if (!s) continue;

          const readingsObj = s.readings || {};
          // Use existing renderReadingGroup to preserve DOM structure and CSS classes.
          const section = renderReadingGroup(s.id || String(setId), formatReadingType(s.id || String(setId)), readingsObj);
          readingsSection.appendChild(section);
        }
        return readingsSection;
      }
    } catch (e) {
      try { console.debug('[DEBUG _createReadingsSection] normalised rendering failed', e); } catch (ee) { void ee; }
    }

    // Legacy rendering: fallback to previous groups when normalised data isn't present
    // i18n integration
    // i18n integration already imported at top

    const groups = [
        { key: 'DEL', label: formatReadingType('DEL'), fallback: ['ANZPB/HKMOA'] },
        { key: 'Other_Readings_Morning', label: formatReadingType('Other_Readings_Morning') },
        { key: 'DEL', label: formatReadingType('DEL'), fallback: ['ANZPB/HKMOA'] },
        { key: 'Other_Readings_Evening', label: formatReadingType('Other_Readings_Evening') },
        { key: 'RCL', label: formatReadingType('RCL') },
        { key: 'FAS', label: formatReadingType('FAS') },
        { key: 'ANZPB/HKMOA', label: formatReadingType('ANZPB/HKMOA') }
    ];
    groups.forEach(group => {
        let readings = dayData.readings && dayData.readings[group.key];
        if (!readings && group.fallback) {
            for (const fb of group.fallback) {
                if (dayData.readings && dayData.readings[fb]) {
                    readings = dayData.readings[fb];
                    break;
                }
            }
        }
        // Always render the group, even if no readings
        const section = renderReadingGroup(group.key, group.label, readings || {});
        readingsSection.appendChild(section);
    });
    return readingsSection;
}