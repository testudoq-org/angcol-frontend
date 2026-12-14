import { renderReadingGroup, formatReadingType } from './helpers.js';

export function createAlternativeReadingsSection(dayData) {
    if (!(dayData && dayData.alternative_readings && typeof dayData.alternative_readings === 'object' && Object.keys(dayData.alternative_readings).length > 0)) return null;
    const altReadingsSection = document.createElement('div');
    altReadingsSection.className = 'alternative-readings-section';
    altReadingsSection.setAttribute('role', 'region');
    altReadingsSection.setAttribute('data-qa', 'alternative-readings-section');
    const h3 = document.createElement('h3');
    h3.setAttribute('data-qa', 'alternative-readings-title');
    h3.textContent = 'Alternative Readings';
    altReadingsSection.appendChild(h3);

    function renderNestedGroups(obj, parentKey = '') {
        Object.entries(obj).forEach(([key, value]) => {
            const groupKey = parentKey ? `${parentKey}-${key}` : key;
            if (
                value &&
                typeof value === 'object' &&
                !Array.isArray(value) &&
                (
                    Object.keys(value).some(k => ['OT', 'Psalm', 'NT', 'Gospel'].includes(k))
                )
            ) {
                // This is a reading group (leaf)
                const groupLabel = formatReadingType(key);
                const groupSection = renderReadingGroup(groupKey, groupLabel, value);
                groupSection.setAttribute('data-qa', `alternative-reading-group-${groupKey}`);
                altReadingsSection.appendChild(groupSection);
            } else if (value && typeof value === 'object' && !Array.isArray(value)) {
                // This is a nested group
                const nestedContainer = document.createElement('div');
                nestedContainer.className = 'alternative-readings-nested-group';
                nestedContainer.setAttribute('data-qa', `alternative-nested-group-${groupKey}`);
                const nestedTitle = document.createElement('h4');
                nestedTitle.textContent = formatReadingType(key);
                nestedTitle.setAttribute('data-qa', `alternative-nested-title-${groupKey}`);
                nestedContainer.appendChild(nestedTitle);
                renderNestedGroups(value, groupKey);
                // Append all children rendered in altReadingsSection after this title
                // To keep nesting visually grouped, append after rendering children
                // But since we're appending to altReadingsSection, we need to append the nestedContainer itself
                // and not its children directly
                // So, collect children rendered in this call and append to nestedContainer
                // To do this, temporarily store the current child count
                const beforeCount = altReadingsSection.childNodes.length;
                renderNestedGroups(value, groupKey);
                const afterCount = altReadingsSection.childNodes.length;
                for (let i = beforeCount; i < afterCount; i++) {
                    nestedContainer.appendChild(altReadingsSection.childNodes[beforeCount]);
                }
                altReadingsSection.appendChild(nestedContainer);
            }
        });
    }

    renderNestedGroups(dayData.alternative_readings);

    return altReadingsSection;
}