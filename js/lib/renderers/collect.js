export function createCollectSection(dayData) {
    if (!(dayData && (dayData.collect || dayData.collects))) return null;
    const collectSection = document.createElement('div');
    collectSection.className = 'collect-section';
    collectSection.setAttribute('role', 'region');
    collectSection.setAttribute('data-qa', 'collect-section');
    const h3 = document.createElement('h3');
    h3.setAttribute('data-qa', 'collect-title');
    h3.textContent = 'Collect';
    collectSection.appendChild(h3);
    if (dayData.collect) {
      const p = document.createElement('p');
      p.setAttribute('data-qa', 'collect-reference');
      p.innerHTML = `<strong>Reference:</strong> ${dayData.collect}`;
      collectSection.appendChild(p);
    }
    if (dayData.collect_maori) {
      const pMaori = document.createElement('p');
      pMaori.setAttribute('data-qa', 'collect-reference-maori');
      pMaori.innerHTML = `<strong>Reference (Māori):</strong> ${dayData.collect_maori}`;
      collectSection.appendChild(pMaori);
    }
    if (dayData.collects) {
      Object.entries(dayData.collects).forEach(([collectType, collectText]) => {
        const div = document.createElement('div');
        div.setAttribute('data-collect-type', collectType);
        div.setAttribute('data-qa', `collect-type-${collectType}`);
        div.style.marginBottom = '1rem';
        div.innerHTML = `<strong>${collectType.replace(/_/g, ' ')}:</strong><p style="margin-top:0.5rem;font-style:italic;">${collectText}</p>`;
        collectSection.appendChild(div);
      });
    }
    if (dayData.variation_maori) {
      const variationDiv = document.createElement('div');
      variationDiv.setAttribute('data-qa', 'collect-variation-maori');
      variationDiv.style.marginBottom = '1rem';
      variationDiv.innerHTML = `<strong>Variation (Māori):</strong><p style="margin-top:0.5rem;font-style:italic;">${dayData.variation_maori}</p>`;
      collectSection.appendChild(variationDiv);
    }
    if (dayData.celebrating_common_prayer_maori) {
      const ccpDiv = document.createElement('div');
      ccpDiv.setAttribute('data-qa', 'collect-ccp-maori');
      ccpDiv.style.marginBottom = '1rem';
      ccpDiv.innerHTML = `<strong>Celebrating Common Prayer (Māori):</strong><p style="margin-top:0.5rem;font-style:italic;">${dayData.celebrating_common_prayer_maori}</p>`;
      collectSection.appendChild(ccpDiv);
    }
    return collectSection;
}