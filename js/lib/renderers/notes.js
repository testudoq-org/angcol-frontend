export function createNotesSection(dayData) {
  // Always render a notes section container for test and accessibility stability.
  // Tests expect a .notes-section node to exist even when there are no notes.
  const hasNotes = dayData && Array.isArray(dayData.notes) && dayData.notes.length > 0;
  const hasMaori = dayData && Array.isArray(dayData.notes_maori) && dayData.notes_maori.length > 0;
  const hasSpecial = dayData && Array.isArray(dayData.special_observances) && dayData.special_observances.length > 0;
  // Defensive: ensure dayData is an object to avoid runtime errors
  if (!dayData || typeof dayData !== 'object') {
    // Create an empty container so callers and tests have a stable DOM node
    const emptySection = document.createElement('section');
    emptySection.className = 'notes-section notes-card card--glass';
    emptySection.setAttribute('role', 'region');
    emptySection.setAttribute('aria-label', 'Notes');
    emptySection.setAttribute('data-qa', 'notes-card');
    // Provide an empty inner wrapper for note items
    const emptyBody = document.createElement('div');
    emptyBody.className = 'notes-body bilingual-container';
    emptySection.appendChild(emptyBody);
    return emptySection;
  }

  // Card container (matches alternative-readings nested-group visual pattern)
  // Include a stable `.notes-section` class and aria-label for tests and screen readers
  const notesCard = document.createElement('section');
  notesCard.className = 'notes-section notes-card card--glass';
  notesCard.setAttribute('role', 'region');
  // Provide a stable aria-label (tests expect an aria-label on the notes container)
  notesCard.setAttribute('aria-label', 'Notes');
  notesCard.setAttribute('aria-labelledby', 'notes-title');
  notesCard.setAttribute('data-qa', 'notes-card');

  // Header with bilingual title and badges container
  const header = document.createElement('header');
  header.className = 'notes-card-header';
  const h3 = document.createElement('h3');
  h3.id = 'notes-title';
  // Provide bilingual label (English / Māori)
  h3.innerHTML = '<span lang="en">Notes</span> / <span lang="mi">Ngā Kupu</span>';
  header.appendChild(h3);

  const badgesWrap = document.createElement('div');
  badgesWrap.className = 'notes-badges';
  badgesWrap.setAttribute('data-qa', 'notes-badges');
  header.appendChild(badgesWrap);
  notesCard.appendChild(header);

  // Body: bilingual container (mobile-first stacked)
  const body = document.createElement('div');
  body.className = 'notes-body bilingual-container';
  body.setAttribute('data-layout', 'stacked');

  // English notes list (aria-live so screen readers announce updates on day change)
  const notesList = document.createElement('div');
  notesList.className = 'notes-list';
  notesList.setAttribute('aria-live', 'polite');
  notesList.setAttribute('data-qa', 'notes-list');

  if (hasNotes) {
    dayData.notes.forEach((note, idx) => {
      const noteItem = document.createElement('div');
      noteItem.className = 'note-item';
      noteItem.setAttribute('data-qa', `note-item-${idx}`);
      // English by default
      const spanEn = document.createElement('div');
      spanEn.setAttribute('lang', 'en');
      spanEn.className = 'english-text';
      spanEn.textContent = note;
      noteItem.appendChild(spanEn);
      notesList.appendChild(noteItem);
    });
  }

  // Māori notes block (kept separate for styling and accessibility)
  const maoriBlock = document.createElement('div');
  maoriBlock.className = 'notes-maori';
  maoriBlock.setAttribute('data-qa', 'notes-maori');
  if (hasMaori) {
    dayData.notes_maori.forEach((mNote, idx) => {
      const mItem = document.createElement('div');
      mItem.setAttribute('lang', 'mi');
      mItem.className = 'te-reo-maori note-item';
      mItem.setAttribute('data-qa', `note-maori-${idx}`);
      mItem.textContent = mNote;
      maoriBlock.appendChild(mItem);
    });
    // Add a single Māori badge indicating presence (non-interactive)
    const mBadge = document.createElement('span');
    mBadge.className = 'badge badge-maori';
    mBadge.setAttribute('aria-hidden', 'true');
    mBadge.setAttribute('data-qa', 'badge-notes-maori');
    mBadge.textContent = 'Māori';
    badgesWrap.appendChild(mBadge);
  }

  // Special observances badges (summarised in header; details can remain in notes list)
  if (hasSpecial) {
    dayData.special_observances.forEach((obs, idx) => {
      const obsBadge = document.createElement('span');
      obsBadge.className = 'badge badge-special';
      obsBadge.setAttribute('data-qa', `badge-special-observance-${idx}`);
      obsBadge.setAttribute('aria-hidden', 'true');
      obsBadge.textContent = obs;
      badgesWrap.appendChild(obsBadge);
    });
  }

  // Compose card body
  body.appendChild(notesList);
  if (hasMaori) body.appendChild(maoriBlock);
  notesCard.appendChild(body);

  return notesCard;
}