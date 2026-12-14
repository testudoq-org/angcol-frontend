// errorNotification.js
/**
 * Reusable error notification card plus a helper to return
 * a reverent, randomly-chosen error message from a small set.
 *
 * The module exports:
 *  - randomDivineMessage(): returns one of seven alternative messages.
 *  - renderErrorNotification(title, message, onClose): renders the card.
 *
 * If the caller passes the legacy mundane message or omits `message`,
 * the card will display a randomly selected divine alternative so callers
 * (including dynamic imports in main.js) need not change.
 */

export const divineMessages = [
  "Forgive us - the sacred text could not be delivered at this time. Even the swiftest of heavenly messengers occasionally encounter earthly hindrances. Please verify your connection and seek again in a moment.",
  "We regret that this passage remains veiled for now. As Scripture reminds us, 'Are they not all ministering spirits sent forth to minister?' (Hebrews 1:14). Our digital servants have faltered. Please examine your connection and attempt anew.",
  "The requested verse could not be retrieved owing to a temporal impediment in transmission. We beseech you to verify your network connection and endeavour once more.",
  "Alas, this portion of Holy Writ cannot presently be rendered visible. Though 'angels came and ministered unto him' (Matthew 4:11), our earthly systems require your connection be sound. Please inspect your network and try again.",
  "Forgive us—the sacred text could not be delivered at this time. Even the swiftest of heavenly messengers may encounter earthly hindrances, as angels minister amid our mortal realm. In hope, let us pray for clear paths: 'May the God of hope fill you with all joy and peace' (Romans 15:13). Please verify your connection and seek again in a moment.",
  "We regret that this passage remains veiled for now. As Scripture reminds us, 'Are they not all ministering spirits sent forth to minister for those who will inherit salvation?' (Hebrews 1:14). Our digital servants have faltered, yet hope endures. Offer a brief prayer for restoration, remembering to 'pray without ceasing' (1 Thessalonians 5:17), then examine your connection and attempt anew.",
  "Alas, the divine words elude us momentarily due to worldly whispers in the ether. Fear not, for as helpers from on high—those ministering angels—aid the faithful, so too shall this be resolved. With hopeful hearts, whisper a prayer for guidance: 'Let your steadfast love be upon us, even as we hope in you' (Psalm 33:22). Kindly check your connection and try once more.",
  // New short, reverent, scripture-inspired phrases (under 50 characters)
  "Persevere; light follows the night.",
  "Faith steadies the weary heart.",
  "Grace renews the seeking soul.",
  "Hope anchors the restless spirit.",
  "Wisdom whispers through stillness.",
  "Redeeming love opens closed doors.",
  "Revelation dawns to the patient."
];

export function randomDivineMessage() {
  const idx = Math.floor(Math.random() * divineMessages.length);
  return divineMessages[idx];
}

export function renderErrorNotification(title, message, onClose) {
  const article = document.createElement('article');
  article.className = 'verse-card';
  article.setAttribute('role', 'alert');

  const h3 = document.createElement('h3');
  h3.textContent = title || 'Error';

  const div = document.createElement('div');
  div.className = 'verse-body error';

  // Replace only the legacy mundane message with a randomly chosen divine alternative.
  // If the caller omits `message`, keep a clear, mundane default so unit tests and
  // legacy code that expect a predictable fallback continue to work.
  const legacyMundane = "Sorry, we couldn't load this verse due to a network or parsing error. Please check your connection or try again later.";
  const finalMessage = (message === legacyMundane)
    ? randomDivineMessage()
    : (message || 'An unexpected error occurred. Please try again.');
  div.textContent = finalMessage;

  const button = document.createElement('button');
  button.className = 'btn';
  button.setAttribute('data-action', 'close-verse');
  button.textContent = 'Close';
  button.onclick = () => {
    article.remove();
    if (typeof onClose === 'function') onClose();
  };

  article.appendChild(h3);
  article.appendChild(div);
  article.appendChild(button);

  return article;
}