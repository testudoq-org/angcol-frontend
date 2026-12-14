// Helper functions for rendering lectionary readings

export function formatReadingType(type) {
    const formatMap = {
        'RCL': 'Revised Common Lectionary',
        'DEL': 'Daily Eucharistic Lectionary',
        'Other_Readings_Morning': 'Morning Prayer',
        'Other_Readings_Evening': 'Evening Prayer',
        'FAS': 'FAS',
        'ANZPB/HKMOA': 'ANZPB'
    };
    return formatMap[type] || type.replace(/_/g, ' ');
}

export function renderReadingElement(type, reading) {
    const el = document.createElement('div');
    el.className = 'reading-block';
    if (!reading || typeof reading !== 'object') {
        el.textContent = `[Missing ${type} reading]`;
        return el;
    }
    // Reference
    const ref = document.createElement('div');
    ref.className = 'reading-ref';
    ref.textContent = reading.reference || '[No reference]';
    el.appendChild(ref);
    // Text
    const txt = document.createElement('div');
    txt.className = 'reading-text';
    txt.textContent = reading.text || '';
    el.appendChild(txt);
    return el;
}

export function renderReadingGroup(groupKey, groupLabel, readingsObj) {
    // Use semantic <section> for group container so tests and accessibility expect SECTION elements.
    const card = document.createElement('section');
    card.className = `reading-group group-${groupKey.replace(/\//g, '-').replace(/_/g, '-')}`;
    card.setAttribute('role', 'region');
    card.setAttribute('data-qa', `reading-card-${groupKey}`);
    const h2 = document.createElement('h2');
    h2.id = `group-${groupLabel.replace(/\s+/g, '-').toLowerCase().replace(/[^a-z0-9-]/g, '')}-heading`;
    h2.textContent = groupLabel;
    card.appendChild(h2);
    const ul = document.createElement('ul');
    ul.setAttribute('aria-labelledby', h2.id);
    ul.setAttribute('role', 'list');
    if (!readingsObj || typeof readingsObj !== 'object') {
        readingsObj = {};
    }
    ['OT', 'Psalm', 'NT', 'Gospel'].forEach(type => {
        const ref = readingsObj[type];
        const li = document.createElement('li');
        // Include a stable "reading" class so legacy selectors like ".reading a" continue to match.
        li.className = `reading reading-item reading-${type.toLowerCase()}`;
        li.setAttribute('data-qa', `reading-item-${groupKey}-${type.toLowerCase()}`);
        const label = document.createElement('span');
        label.className = 'reading-label';
        label.textContent = `${type}: `;
        const refSpan = document.createElement('span');
        if (ref) {
            refSpan.className = 'reading-ref';
            refSpan.textContent = ref;
            // Wrap the <span class="reading-ref"> inside a secondary control so the span remains
            // available for existing selectors while the control provides a clear touch target.
            // Use an <a> with role="button" so existing E2E selectors that expect anchors still match,
            // while preserving the reading-text hook for event delegation.
            const refBtn = document.createElement('a');
            // Add both reading-text and reading classes so older and newer selectors match
            refBtn.className = 'btn btn--secondary reading-text reading';
            refBtn.setAttribute('role', 'button');
            refBtn.setAttribute('href', '#');
            refBtn.setAttribute('aria-label', `Show reading reference: ${ref}`);
            // Keep the original span in the DOM (tests/selectors may rely on .reading-ref)
            refBtn.appendChild(refSpan);
            li.appendChild(label);
            li.appendChild(refBtn);
        } else {
            li.classList.add('reading-missing');
            refSpan.className = 'reading-missing-text';
            refSpan.textContent = '—';
            li.appendChild(label);
            li.appendChild(refSpan);
        }
        ul.appendChild(li);
    });
    card.appendChild(ul);
    return card;
}