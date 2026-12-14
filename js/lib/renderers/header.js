import i18next from '../i18n.js';

export function createHeader(dayData, formattedDate, rawIndicator) {
    // Render as <header class="header-liturgical"> to match static HTML
    const header = document.createElement('header');
    header.className = 'header-liturgical';
    header.setAttribute('data-qa', 'header-root');
    header.setAttribute('tabindex', '0');
    header.setAttribute('role', 'banner');
    header.setAttribute('aria-label', i18next.t('lectionaryHeader'));

    // Inner layout for cross and titles
    const inner = document.createElement('div');
    inner.className = 'header-inner';

    // Optional: Add a decorative cross (SVG or element)
    const cross = document.createElement('div');
    cross.className = 'header-cross';
    cross.setAttribute('aria-hidden', 'true');
    cross.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><rect x="28" y="4" width="8" height="56" rx="3" fill="#D4AF37"></rect><rect x="8" y="18" width="48" height="8" rx="3" fill="#D4AF37"></rect></svg>`;
    inner.appendChild(cross);

    // Title wrap (bilingual)
    const titleWrap = document.createElement('div');
    titleWrap.className = 'header-title-wrap';
    
    // Ensure a stable titles container exists (tests expect .liturgical-titles present)
    const titlesContainer = document.createElement('div');
    titlesContainer.className = 'liturgical-titles';
    titlesContainer.setAttribute('data-qa', 'header-titles');
    titleWrap.appendChild(titlesContainer);
    
    // English title (render as a semantic block inside the titles container)
    if (dayData && (dayData.title_en || dayData.title)) {
        const titleEn = document.createElement('div');
        titleEn.className = 'liturgical-title';
        titleEn.setAttribute('data-qa', 'header-title-en');
        titleEn.setAttribute('lang', 'en');
        titleEn.textContent = dayData.title_en || dayData.title;
        titlesContainer.appendChild(titleEn);
    }
    // Māori title
    if (dayData && dayData.title_maori) {
        const titleMi = document.createElement('div');
        titleMi.className = 'liturgical-title-maori';
        titleMi.setAttribute('data-qa', 'header-title-maori');
        titleMi.setAttribute('lang', 'mi');
        titleMi.textContent = dayData.title_maori;
        titlesContainer.appendChild(titleMi);
    }

    // Subtitle (English & Māori)
    if (
        dayData &&
        (dayData.subtitle_en || dayData.subtitle || dayData.subtitle_mi || dayData.subtitle_maori)
    ) {
        const subtitleWrap = document.createElement('div');
        subtitleWrap.className = 'header-subtitle-wrap';
        subtitleWrap.setAttribute('data-qa', 'header-subtitles');

        if (dayData.subtitle_en || dayData.subtitle) {
            const subtitleEn = document.createElement('span');
            subtitleEn.className = 'header-subtitle subtitle-en';
            subtitleEn.setAttribute('data-qa', 'header-subtitle-en');
            subtitleEn.setAttribute('lang', 'en');
            subtitleEn.textContent = dayData.subtitle_en || dayData.subtitle;
            subtitleWrap.appendChild(subtitleEn);
        }
        if (dayData.subtitle_mi || dayData.subtitle_maori) {
            const subtitleMi = document.createElement('span');
            subtitleMi.className = 'header-subtitle subtitle-mi';
            subtitleMi.setAttribute('data-qa', 'header-subtitle-maori');
            subtitleMi.setAttribute('lang', 'mi');
            subtitleMi.textContent = dayData.subtitle_mi || dayData.subtitle_maori;
            subtitleWrap.appendChild(subtitleMi);
        }
        titleWrap.appendChild(subtitleWrap);
    }

    // Year and season
    if (dayData && dayData.liturgical_year) {
        const yearSpan = document.createElement('span');
        yearSpan.className = 'lectionary-year';
        yearSpan.setAttribute('data-qa', 'header-year');
        yearSpan.textContent = `${i18next.t('year')} ${dayData.liturgical_year}`;
        titleWrap.appendChild(yearSpan);
    }
    if (dayData && dayData.season) {
        const seasonSpan = document.createElement('span');
        seasonSpan.className = 'lectionary-season';
        seasonSpan.setAttribute('data-qa', 'header-season');
        seasonSpan.textContent = dayData.season;
        titleWrap.appendChild(seasonSpan);
    }

    inner.appendChild(titleWrap);
    
    // Add indicator (liturgical colour) — render indicator as a direct child of header
    // so automated tests and visual layout expecting the indicator first-child continue to pass.
    const indicator = _createIndicator(rawIndicator);
    if (indicator) {
        indicator.setAttribute('aria-label', i18next.t('liturgicalColour'));
        // Place indicator before the inner content so it can be the header's firstElementChild when required.
        header.appendChild(indicator);
        if (rawIndicator) header.setAttribute('data-liturgical-colour', String(rawIndicator).toUpperCase());
    }
    
    header.appendChild(inner);

    // Date and day
    const dateHeader = document.createElement('h2');
    dateHeader.setAttribute('data-qa', 'header-date');
    dateHeader.textContent = dayData && dayData.date ? `${dayData.day_of_week || ''} - ${formattedDate}` : formattedDate;
    header.appendChild(dateHeader);

    // Church and month metadata
    if (dayData && dayData.church) {
        const churchContainer = document.createElement('div');
        churchContainer.className = 'lectionary-church';
        if (dayData.church.name_en) {
            const churchEn = document.createElement('div');
            churchEn.className = 'lectionary-church-en';
            churchEn.setAttribute('data-qa', 'header-church-en');
            churchEn.textContent = dayData.church.name_en;
            churchContainer.appendChild(churchEn);
        }
        if (dayData.church.name_mi) {
            const churchMi = document.createElement('div');
            churchMi.className = 'lectionary-church-mi';
            churchMi.setAttribute('data-qa', 'header-church-mi');
            churchMi.textContent = dayData.church.name_mi;
            churchContainer.appendChild(churchMi);
        }
        header.appendChild(churchContainer);
    }
    if (dayData && dayData.month) {
        const monthDiv = document.createElement('div');
        monthDiv.className = 'lectionary-month';
        monthDiv.setAttribute('data-qa', 'header-month');
        monthDiv.textContent = dayData.month;
        header.appendChild(monthDiv);
    }

    // Celebrating Common Prayer (English)
    if (dayData && (dayData.celebrating_common_prayer_en || dayData.celebrating_common_prayer)) {
        const ccpDiv = document.createElement('div');
        ccpDiv.className = 'celebrating-common-prayer';
        ccpDiv.setAttribute('data-qa', 'header-celebrating-common-prayer');
        ccpDiv.textContent = dayData.celebrating_common_prayer_en || dayData.celebrating_common_prayer;
        header.appendChild(ccpDiv);
    }

    // Variation (English)
    if (dayData && (dayData.variation_en || dayData.variation)) {
        const variationDiv = document.createElement('div');
        variationDiv.className = 'variation';
        variationDiv.setAttribute('data-qa', 'header-variation');
        variationDiv.textContent = dayData.variation_en || dayData.variation;
        header.appendChild(variationDiv);
    }

    // Decorative waves (optional, for parallax/glass effect)
    const waves = document.createElement('div');
    waves.className = 'header-waves';
    waves.setAttribute('aria-hidden', 'true');
    waves.innerHTML = `<svg width="100%" height="54" viewBox="0 0 400 54" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 27C66.667 54 133.333 0 200 27C266.667 54 333.333 0 400 27V54H0V27Z" fill="#fff" fill-opacity="0.12"/></svg>`;
    header.appendChild(waves);

    return header;
}

function _createIndicator(raw) {
    if (!raw) return null;
    try {
        const indicator = document.createElement('div');
        indicator.className = 'colour-indicator';
        indicator.setAttribute('data-qa', 'header-colour-indicator');
        indicator.setAttribute('role', 'img');
        indicator.setAttribute('aria-label', i18next.t('liturgicalColour'));
        const codeLetters = raw.split('').filter(ch => /[A-Za-z]/.test(ch)).map(ch => ch.toUpperCase());
        codeLetters.forEach(c => indicator.classList.add(c));
        indicator.textContent = raw.toUpperCase();
        return indicator;
    } catch (e) {
        console.warn('[renderDay] failed to create liturgical colour indicator', e);
        return null;
    }
}