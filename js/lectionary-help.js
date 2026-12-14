if (typeof document === 'undefined') {
  console.info('lectionary-help: running in non-DOM environment; automatic init skipped');
}

async function init(root) {
  // Defer access to the DOM until runtime; do not reference `document` at module import time.
  if (root == null) {
    if (typeof document !== 'undefined') {
      root = document;
    } else {
      // No DOM available — nothing to initialise.
      return;
    }
  }
  // Removed help-root and help-search references; nothing to initialize.
  return;
}

let lectionaryData = null;
let parsedSections = {};

/**
 * Load the lectionary-help JSON (relative to help.html)
 * Stores parsed data in module-level variables, handles errors,
 * then calls parseContent() and displayContent().
 */
async function loadLectionaryData(relativePath = 'data/lectionary-help.json') {
  try {
    const res = await fetch(relativePath, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const json = await res.json();
    lectionaryData = json;
    parsedSections = parseContent(json);
    console.info('Lectionary help loaded, sections:', Object.keys(parsedSections));
    displayContent(); // render into #contentArea
  } catch (err) {
    console.warn('Failed to load lectionary help JSON:', err);
    const contentArea = document.getElementById('contentArea');
    if (contentArea) {
      // Lazy-load the centralized error card for consistent, divine messaging.
      import(new URL('./errorNotification.js', import.meta.url).href).then(mod => {
        try {
          const title = 'Divine guidance:';
          const safeDetail = escapeHtml(err?.message ?? String(err));
          const message = `Divine guidance: Failed to load lectionary data — ${safeDetail}`;
          const notification = mod.renderErrorNotification(title, message, () => {
            try { contentArea.innerHTML = ''; } catch (error_) { console.debug('[lectionary-help] clear contentArea failed', error_); }
          });
          try { contentArea.innerHTML = ''; contentArea.appendChild(notification); } catch (error_) { console.debug('[lectionary-help] append notification failed', error_); }
        } catch (error_) {
          // If module usage throws, fall back to inline accessible message below.
          try { console.error('[lectionary-help] errorNotification render failed', error_); } catch (error_) { console.debug('[lectionary-help] console.error failed', error_); }
          try { contentArea.innerHTML = ''; } catch (error_) { console.debug('[lectionary-help] clear contentArea failed', error_); }
          const errDiv = document.createElement('div');
          errDiv.className = 'error';
          errDiv.setAttribute('role','alert');
          const shortMsg = document.createElement('strong');
          shortMsg.textContent = 'Divine guidance:';
          errDiv.appendChild(shortMsg);
          errDiv.appendChild(document.createTextNode(' lectionary failed'));
          const details = document.createElement('div');
          details.className = 'sr-only';
          details.textContent = escapeHtml(err?.message ?? String(err));
          errDiv.appendChild(details);
          try { contentArea.appendChild(errDiv); } catch (error_) { console.debug('[lectionary-help] append errDiv failed', error_); }
        }
      }).catch((error_) => {
        // Import failed — degrade to an inline accessible message and keep technical details out of visual UI.
        try { console.error('[lectionary-help] failed to import errorNotification', error_); } catch (error_) { console.debug('[lectionary-help] console.error failed', error_); }
        try { contentArea.innerHTML = ''; } catch (error_) { console.debug('[lectionary-help] clear contentArea failed', error_); }
        const errDiv = document.createElement('div');
        errDiv.className = 'error';
        errDiv.setAttribute('role','alert');
        const shortMsg = document.createElement('strong');
        shortMsg.textContent = 'Divine guidance:';
        errDiv.appendChild(shortMsg);
        errDiv.appendChild(document.createTextNode(' lectionary failed'));
        const details = document.createElement('div');
        details.className = 'sr-only';
        details.textContent = escapeHtml(err?.message ?? String(err));
        errDiv.appendChild(details);
        try { contentArea.appendChild(errDiv); } catch (error_) { console.debug('[lectionary-help] append errDiv failed', error_); }
      });
    }
    // Removed help-root error rendering (element no longer exists)
  }
}

/**
 * Parse the incoming JSON structure and return a mapping of
 * section-key -> raw text block.
 *
 * Accepts the shape found in apps/frontend/src/public/data/lectionary-help.json:
 * { title, sections: [{ title, content }] }
 *
 * Splits the (HTML-ish) content into logical sections using heading markers.
 */
function parseContent(json = lectionaryData) {
  const out = {};
  if (!json) {
    console.warn('parseContent called with no data');
    return out;
  }

  // Obtain raw content string(s) from a few possible locations
  const candidates = [];
  if (Array.isArray(json.sections)) {
    json.sections.forEach(s => {
      if (typeof s.content === 'string') candidates.push(s.content);
      else if (typeof s.text === 'string') candidates.push(s.text);
    });
  } else if (typeof json.content === 'string') {
    candidates.push(json.content);
  } else if (Array.isArray(json)) {
    json.forEach(item => { if (typeof item.content === 'string') candidates.push(item.content); });
  }

  if (!candidates.length) {
    console.warn('No content found in lectionary JSON; check keys (sections/content)');
    // As a fallback, return the whole JSON as one section
    out.overview = JSON.stringify(json, null, 2);
    return out;
  }

  // Join candidate blocks into one large text block and normalize
  let raw = candidates.join('\n\n');
  // Replace form feed chars and common separators with newlines
  raw = raw.replace(/\f/g, '\n\n');
  // Convert some simple HTML to plain text markers (paragraph -> double newline)
  raw = raw.replace(/<br\s*\/?>/gi, '\n');
  raw = raw.replace(/<\/p>\s*<p>/gi, '\n\n');
  // Strip remaining tags but keep their inner text
  raw = raw.replace(/<\/?(?:p|div|span|strong|em|h[1-6]|ol|ul|li|a|code|blockquote)[^>]*>/gi, match => {
    // Convert starting tags that imply breaks into newlines
    if (/^<\s*\/?p/i.test(match) || /^<\s*h[1-6]/i.test(match) || /^<\s*br/i.test(match) || /^<\s*li/i.test(match)) return '\n';
    return '';
  });
  // Remove any other tags conservatively
  raw = raw.replace(/<[^>]+>/g, '');

  // Normalize whitespace
  raw = raw.replace(/\r\n?/g, '\n');
  raw = raw.replace(/\t/g, ' ');
  raw = raw.split('\n').map(l => l.trim()).join('\n');

  // Known heading markers -> canonical keys
  const headingMap = {
    'HOW TO USE THE LECTIONARY': 'how-to-use',
    'OUR PURPOSE': 'purpose',
    'NAVIGATION': 'navigation',
    'SEARCH': 'search',
    'LICENSE': 'license',
    'UNDERSTANDING THE LECTIONARY': 'understanding',
    'UNDERSTANDING': 'understanding',
    'LITURGICAL COLOURS': 'colors',
    'COMMON OF THE SAINTS': 'saints',
    'COLLECTS': 'collects',
    'PLANNING SPECIAL OCCASIONS': 'planning',
    'CALENDAR': 'calendar',
    'THE PSALMS': 'psalms',
    'THE LECTIONARY': 'overview',
    'INTRODUCTION': 'overview',
    'MAKING CHOICES IN PLANNING COMMON PRAYER': 'planning',
    'NOTES ON THE CALENDAR': 'calendar'
  };
  
  // Build a regex to detect headings (case-insensitive)
  const headingKeys = Object.keys(headingMap);
  // Also accept lines that are ALL CAPS (4+ chars) as headings
  const headingRegex = new RegExp(`^(${headingKeys.join('|')})$`, 'i');

  let currentKey = 'overview';
  let buffer = [];

  const lines = raw.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) {
      buffer.push(''); // preserve paragraph gaps
      continue;
    }
    const normalized = line.replace(/\s+/g, ' ').trim();
    // test explicit map first
    const found = Object.keys(headingMap).find(k => k.toLowerCase() === normalized.toLowerCase());
    if (found) {
      // flush previous
      if (buffer.join('\n').trim()) out[currentKey] = (out[currentKey] || '') + buffer.join('\n').trim() + '\n\n';
      buffer = [];
      currentKey = headingMap[found];
      continue;
    }
    // test generic ALL CAPS (and not too short) as heading
    if (/^[A-Z0-9 '’,:-]{4,}$/.test(normalized) && normalized === normalized.toUpperCase()) {
      if (buffer.join('\n').trim()) out[currentKey] = (out[currentKey] || '') + buffer.join('\n').trim() + '\n\n';
      buffer = [];
      // map unknown uppercase heading to kebab key
      currentKey = normalized.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      continue;
    }
    // otherwise accumulate
    buffer.push(line);
  }
  // flush last
  if (buffer.join('\n').trim()) out[currentKey] = (out[currentKey] || '') + buffer.join('\n').trim();

  // Trim whitespace on all sections
  Object.keys(out).forEach(k => { out[k] = out[k].trim(); });

  if (!Object.keys(out).length) {
    console.warn('parseContent produced no sections; providing fallback overview');
    out.overview = raw.trim();
  }

  return out;
}

/**
 * Convert plain text block to safe HTML.
 * - split paragraphs on double newlines -> <p>
 * - bulleted lists lines starting with - or * -> <ul><li>
 * - numbered lists like "1." -> <ol><li>
 * - headings: ALL CAPS lines -> <h3>, lines starting with '#' -> <h3>
 * - convert URLs to <a> with target="_blank" rel="noopener"
 * - inline emphasis: **bold**, *em*
 * - sanitize < and > in text nodes
 */
function formatTextContent(text) {
  if (!text) return '';
  // Ensure working with string
  let s = String(text).replace(/\r\n?/g, '\n');

  // Escape HTML entities to prevent unsafe tags in output.
  const escapeHtml = t => String(t)
    .replace(/[&<>"']/g, c => ({
      '&': '&',
      '<': '<',
      '>': '>',
      '"': '"',
      "'": '&#39;'
    }[c] || c));

  // Strip any tags not in the allowed list before formatting
  // Only allow: p, ul, ol, li, strong, em, a, code, br, h3
  // Replace any other tags with their escaped equivalents
  s = s.replace(/<(\/?)([a-zA-Z0-9\-]+)([^>]*)>/g, (match, slash, tag, attrs) => {
    const allowed = ['p','ul','ol','li','strong','em','a','code','br','h3'];
    return allowed.includes(tag.toLowerCase())
      ? match
      : '';
  });

  const blocks = s.split(/\n{2,}/g).map(b => b.trim());
  const out = [];

  const urlRe = /(https?:\/\/[^\s)]+)/g;

  blocks.forEach(block => {
    if (!block) return;
    // If block starts with list markers (multiline)
    const lines = block.split('\n').map(l => l.trim());
    const allBullets = lines.every(l => /^[-*]\s+/.test(l));
    const allNumbered = lines.every(l => /^\d+\.\s+/.test(l));
    // Single-line heading: either starts with '#' or is ALL CAPS
    if (lines.length === 1 && (/^#\s+/.test(lines[0]) || (/^[A-Z0-9 '’:,-]+$/.test(lines[0]) && lines[0] === lines[0].toUpperCase()))) {
      const headingText = lines[0].replace(/^#\s+/, '');
      out.push(`<h3>${inlineFormat(escapeHtml(headingText))}</h3>`);
      return;
    }
    if (allBullets) {
      const li = lines.map(l => {
        const content = l.replace(/^[-*]\s+/, '');
        return `<li>${inlineFormat(escapeHtml(content))}</li>`;
      }).join('');
      out.push(`<ul>${li}</ul>`);
      return;
    }
    if (allNumbered) {
      const li = lines.map(l => {
        const content = l.replace(/^\d+\.\s+/, '');
        return `<li>${inlineFormat(escapeHtml(content))}</li>`;
      }).join('');
      out.push(`<ol>${li}</ol>`);
      return;
    }
    // Otherwise treat as paragraph; preserve internal single newlines as <br>
    const paragraph = escapeHtml(block).replace(/\n/g, '<br>');
    out.push(`<p>${inlineFormat(paragraph)}</p>`);
  });

  // Convert URLs to anchors and keep attributes safe.
  // `str` is expected to have text nodes already escaped; we must escape any URLs used in attributes too.
  function inlineFormat(str) {
    // Convert Markdown links [text](url) first (naive)
    str = str.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (m, t, u) => {
      return `<a href="${escapeHtml(u)}" target="_blank" rel="noopener">${escapeHtml(t)}</a>`;
    });
    // Then raw URLs
    str = str.replace(urlRe, (m) => `<a href="${escapeHtml(m)}" target="_blank" rel="noopener">${escapeHtml(m)}</a>`);
    // Bold **text**
    str = str.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    // Emphasis *text* (not inside strong)
    str = str.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '<em>$1</em>');
    // Preserve inline code `code`
    str = str.replace(/`([^`]+)`/g, '<code>$1</code>');
    return str;
  }

  return out.join('\n');
}

/**
 * Display parsedSections into the page.
 * - Renders a contentArea with section blocks
 * - Renders contentArea with section blocks
 * - Wires navigation buttons (data-section attributes) found in the page
 */
function displayContent() {
 const contentArea = document.getElementById('contentArea');
 if (contentArea == null) {
   console.warn('No target element found to display help content (#contentArea)');
   return;
 }

 // If no parsedSections (maybe loadLectionaryData not called), attempt to parse now
 if (!parsedSections || Object.keys(parsedSections).length === 0) {
   parsedSections = parseContent(lectionaryData);
 }

 // Build a consistent ordering: common keys first, then others
 const preferredOrder = ['overview','purpose','how-to-use','understanding','planning','calendar','colors','saints','collects','psalms','navigation','search','license'];
 const keys = Array.from(new Set([...preferredOrder, ...Object.keys(parsedSections)]));

 // Render into contentArea as sizeable sections
 contentArea.innerHTML = '';
 keys.forEach(k => {
   const raw = parsedSections[k];
   if (!raw) return;
   // Use semantic <article> for help sections, add data-qa and role for accessibility/testing
   const sec = document.createElement('article');
   sec.className = 'section help-card';
   sec.id = `section-${k}`;
   sec.setAttribute('role', 'region');
   sec.setAttribute('data-qa', `help-section-${k}`);

   // Add skeleton loader for async content (if not loaded yet)
   if (!raw) {
     sec.classList.add('skeleton');
     sec.setAttribute('aria-busy', 'true');
   }

   const heading = document.createElement('h2');
   heading.textContent = prettifyKey(k);
   sec.appendChild(heading);

   const body = document.createElement('div');
   body.className = 'text-content';
   body.innerHTML = formatTextContent(raw);
   sec.appendChild(body);

   contentArea.appendChild(sec);
 });
 // Show the first section by default
 const first = contentArea.querySelector('.section');
 if (first) {
   first.classList.add('active');
 }

 // Wire navigation buttons (top nav)
 const navButtons = document.querySelectorAll('.nav-btn[data-section]');
 navButtons.forEach(btn => {
   btn.removeEventListener('click', navClickHandler);
   btn.addEventListener('click', navClickHandler);
 });

 // Wire search box (top search)
 const searchBox = document.getElementById('searchBox');
 if (searchBox) {
   setupSearch(searchBox, document.getElementById('contentArea'));
 }
}

/* Helper: prettify key to human title */
function prettifyKey(k) {
  return k.replace(/[-_]/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
}

/* Navigation click handler */
function navClickHandler(e) {
  const btn = e.currentTarget;
  const sectionKey = btn.getAttribute('data-section');
  const container = document.getElementById('contentArea');
  if (!container) return;
  // toggle active button styling
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  // show matching section
  const target = container.querySelector(`#section-${sectionKey}`);
  if (target) {
    container.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    target.classList.add('active');
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  } else {
    // If no exact section, try to find fallback in help HTML
    let fallbackContent = null;
    // Search for a <p> or heading containing "ON SUNDAYS AND OTHER SPECIAL DAYS"
    const helpHtml = document.getElementById('contentArea');
    if (helpHtml) {
      const candidates = helpHtml.querySelectorAll('p, h2, h3, h4, h5, h6');
      candidates.forEach(el => {
        if (
          el.textContent &&
          el.textContent.trim().toUpperCase().includes('ON SUNDAYS AND OTHER SPECIAL DAYS')
        ) {
          let content = '';
          let next = el.nextElementSibling;
          while (next && !/^(H2|H3|H4|H5|H6)$/i.test(next.tagName)) {
            content += next.outerHTML || next.textContent || '';
            next = next.nextElementSibling;
          }
          fallbackContent = `<div class="section active" id="section-sundays_and_special_days"><h2>Sundays & Special Days</h2>${content}</div>`;
        }
      });
    }
    if (fallbackContent) {
      // Remove active from all sections
      container.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
      // Remove any previous fallback section
      const prevFallback = container.querySelector('#section-sundays_and_special_days');
      if (prevFallback) prevFallback.remove();
      // Insert fallback section
      container.insertAdjacentHTML('beforeend', fallbackContent);
      // Scroll into view
      const newSec = container.querySelector('#section-sundays_and_special_days');
      if (newSec && typeof newSec.scrollIntoView === 'function') {
        newSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    // If still not found, show closest (overview) and notify
    console.info(`Section "${sectionKey}" not found; showing overview`);
    const first = container.querySelector('.section');
    if (first) {
      container.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
      first.classList.add('active');
      if (typeof first.scrollIntoView === 'function') {
        first.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }
}

/**
 * Lightweight client-side search:
 * - searches raw parsedSections text
 * - shows only matching sections in #contentArea
 * - highlights matches by wrapping in <mark class="search-term">
 */
function setupSearch(searchEl, contentContainer) {
  if (!searchEl || !contentContainer) return;

  // Target both .section and .help-section for search/hide/highlight logic (unit tests and help markup require identical behavior)
  searchEl.addEventListener('input', () => {
    const term = searchEl.value.trim();
    const sections = Array.from(contentContainer.querySelectorAll('.section, .help-section'));
    let anyHidden = false;

    sections.forEach(section => {
      // Remove previous highlights (restore original HTML)
      // Remove all <mark class="search-term"> tags
      section.innerHTML = section.innerHTML.replace(/<mark class="search-term">(.*?)<\/mark>/gi, '$1');

      const text = section.textContent || '';
      if (term) {
        // Case-insensitive search
        if (text.toLowerCase().includes(term.toLowerCase())) {
          section.style.display = '';
          // Highlight all matches (case-insensitive, partial)
          // Use a regex to wrap matches, avoiding double-wrapping
          // Only highlight in the text-content area, not headings
          const body = section.querySelector('.text-content') || section.querySelector('.accordion-panel');
          if (body) {
            // Remove previous marks in body
            body.innerHTML = body.innerHTML.replace(/<mark class="search-term">(.*?)<\/mark>/gi, '$1');
            // Highlight matches
            const safeTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (safeTerm.length > 0) {
              body.innerHTML = body.innerHTML.replace(
                new RegExp(`(${safeTerm})`, 'gi'),
                '<mark class="search-term">$1</mark>'
              );
            }
          }
        } else {
          section.style.display = 'none';
          anyHidden = true;
        }
      } else {
        // If search is empty, remove highlights and show all
        section.style.display = '';
        const body = section.querySelector('.text-content') || section.querySelector('.accordion-panel');
        if (body) {
          body.innerHTML = body.innerHTML.replace(/<mark class="search-term">(.*?)<\/mark>/gi, '$1');
        }
      }
    });

    // Ensure at least one section is hidden if there are non-matching sections
    // (test expects this behavior)
    // No extra action needed: anyHidden will be true if any section was hidden

  });
}

/* Remove <mark class="search-term"> wrappers */
function removeHighlights(container) {
  const marks = container.querySelectorAll('mark.search-term');
  marks.forEach(m => {
    const parent = m.parentNode;
    parent.replaceChild(document.createTextNode(m.textContent), m);
    parent.normalize();
  });
}

/* Highlight plain text matches by walking text nodes (safe) */
function highlightText(rootEl, term) {
  if (!term) return;
  // NodeFilter may not be defined in jsdom; fallback to SHOW_TEXT = 3
  const SHOW_TEXT = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 3;
  const walk = document.createTreeWalker(rootEl, SHOW_TEXT, null, false);
  const nodes = [];
  while (walk.nextNode()) {
    nodes.push(walk.currentNode);
  }
  const termLower = term.toLowerCase();
  nodes.forEach(textNode => {
    // Defensive: skip null text nodes (jsdom bug)
    if (!textNode || typeof textNode.nodeValue !== 'string') return;
    const text = textNode.nodeValue;
    const idx = text.toLowerCase().indexOf(termLower);
    if (idx >= 0) {
      const span = document.createElement('mark');
      span.className = 'search-term';
      const matched = text.substr(idx, term.length);
      const before = document.createTextNode(text.substr(0, idx));
      const after = document.createTextNode(text.substr(idx + term.length));
      span.textContent = matched;
      const parent = textNode.parentNode;
      parent.insertBefore(before, textNode);
      parent.insertBefore(span, textNode);
      parent.insertBefore(after, textNode);
      parent.removeChild(textNode);
    }
  });
}

/* Basic HTML escape for error messages */
function escapeHtml(s) {
  // Properly escape special HTML characters for safe insertion into the DOM.
  return String(s)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#39;');
}

/* Retain markdown-ish helpers for backward compatibility (simple) */
function mdToHtml(md) {
  if (!md) return '';
  const lines = String(md).split(/\r?\n/);
  let out = '';
  let inUl = false;
  // Reuse a safe escaper consistent with escapeHtml above.
  const esc = s => String(s)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"')
    .replace(/'/g, '&#39;');

  lines.forEach(lineRaw => {
    let line = lineRaw.replace(/\t/g,' ').trim();
    if (!line) {
      if (inUl) { out += '</ul>'; inUl = false; }
      return;
    }
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      if (inUl) { out += '</ul>'; inUl = false; }
      const level = hMatch[1].length;
      out += `<h${level}>${inlineMd(hMatch[2])}</h${level}>`;
      return;
    }
    const ulMatch = line.match(/^[-*]\s+(.*)$/);
    if (ulMatch) {
      if (!inUl) { out += '<ul>'; inUl = true; }
      out += `<li>${inlineMd(ulMatch[1])}</li>`;
      return;
    }
    out += `<p>${inlineMd(esc(line))}</p>`;
  });

  if (inUl) out += '</ul>';
  return out;
}

function inlineMd(text) {
  if (!text) return '';
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (m,t,u) => `<a href="${u}" rel="noopener noreferrer" target="_blank">${t}</a>`);
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*(.+?)\*/g, '<em>$1</em>');
  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  return text;
}

/* Auto-initialize top UI once the DOM is ready */
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    // Wire top nav buttons (data-section)
    const nav = document.getElementById('navButtons');
    if (nav) {
      nav.querySelectorAll('.nav-btn[data-section]').forEach(btn => {
        btn.addEventListener('click', (e) => {
          nav.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          // prefer the displayContent nav handler
          navClickHandler({ currentTarget: btn });
        });
      });
    }
    // Remove inline onkeyup if present (defensive)
    const topSearch = document.getElementById('searchBox');
    if (topSearch) {
      topSearch.removeAttribute('onkeyup');
    }
    // Load data and render
    loadLectionaryData().catch(err => console.warn('Auto loadLectionaryData failed', err));
  });
} else {
  // Non-DOM environment: automatic DOM-based initialization intentionally skipped.
}


function render(data, container) {
  container.innerHTML = '';
  const title = (data && (data.title || data.name)) || 'Help';
  const h = document.createElement('h2');
  h.textContent = title;
  container.appendChild(h);

  const list = Array.isArray(data.sections) ? data.sections : (Array.isArray(data) ? data : (data && data.pages) || []);
  if (list == null || list.length === 0) {
    const p = document.createElement('p');
    p.textContent = 'No help content available.';
    container.appendChild(p);
    return;
  }

  list.forEach((sec, i) => {
    const id = `help-section-${i}`;
    const section = document.createElement('section');
    section.className = 'help-section';

    const btn = document.createElement('button');
    btn.className = 'accordion-toggle';
    btn.setAttribute('aria-expanded','false');
    btn.setAttribute('aria-controls', `${id}-panel`);
    btn.id = `${id}-button`;
    btn.type = 'button';
    btn.textContent = sec.title || sec.heading || `Section ${i+1}`;
    btn.addEventListener('click', () => toggleSection(panel, btn));
    btn.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSection(panel, btn); }});

    const panel = document.createElement('div');
    panel.className = 'accordion-panel';
    panel.id = `${id}-panel`;
    panel.setAttribute('role','region');
    panel.setAttribute('aria-labelledby', btn.id);
    panel.hidden = true;

    const contentHtml = mdToHtml(sec.content || sec.body || sec.text || '');
    panel.innerHTML = contentHtml;

    section.appendChild(btn);
    section.appendChild(panel);
    container.appendChild(section);
  });
}

function toggleSection(panel, btn) {
  const expanded = btn.getAttribute('aria-expanded') === 'true';
  if (expanded) {
    btn.setAttribute('aria-expanded','false');
    panel.hidden = true;
  } else {
    btn.setAttribute('aria-expanded','true');
    panel.hidden = false;
    if (typeof panel.focus === 'function') panel.focus();
  }
}

/* Internal helper: search for content rendered into #contentArea (sections with id=section-<key>)
   Uses existing removeHighlights and highlightText helpers and the parsedSections map. */
function setupSearchInternalContent(searchEl, contentContainer) {
  if (!searchEl || !contentContainer) return;
  let last = '';
  searchEl.addEventListener('input', () => {
    const q = searchEl.value.trim();
    if (q === last) return;
    last = q;
    const term = q.toLowerCase();
    const keys = Object.keys(parsedSections || {});
    let any = false;
    keys.forEach(k => {
      const raw = (parsedSections[k] || '').toLowerCase();
      const sectionEl = contentContainer.querySelector(`#section-${k}`);
      if (!sectionEl) return;
      // remove previous highlights
      removeHighlights(sectionEl);
      if (!term) {
        sectionEl.style.display = '';
      } else {
        if (raw.includes(term)) {
          sectionEl.style.display = '';
          highlightText(sectionEl, term);
          any = true;
        } else {
          sectionEl.style.display = 'none';
        }
      }
    });
    if (!term && !any) {
      // show first by default
      const first = contentContainer.querySelector('.section');
      if (first) {
        contentContainer.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
        first.classList.add('active');
      }
    }
  });
}

/* Internal helper: legacy search for accordion-style help (elements with .help-section) */
function setupSearchInternalHelp(searchEl, container) {
  if (!searchEl || !container) return;
  searchEl.addEventListener('input', () => {
    const q = searchEl.value.trim().toLowerCase();
    const sections = Array.from(container.querySelectorAll('.help-section'));
    sections.forEach(sec => {
      const title = (sec.querySelector('.accordion-toggle')?.textContent || '').toLowerCase();
      const content = (sec.querySelector('.accordion-panel')?.textContent || '').toLowerCase();
      const match = !q || title.includes(q) || content.includes(q);
      sec.style.display = match ? '' : 'none';
    });
  });
}
/**
 * Anglican NZ Lectionary Year API (global, non-ESM, ES6-style)
 * - window.getLectionaryYear()
 * - window.getLectionaryString()
 * - window.injectLectionary(selector, template)
 */
(function() {
  if (typeof window === 'undefined') return;

  // Returns { year: YYYY, lectionary: 'A'|'B'|'C' }
  function getLectionaryYear(year) {
    const y = typeof year === 'number' ? year : new Date().getFullYear();
    // 2025 => C, 2026 => A, 2027 => B, repeat
    const letters = ['A', 'B', 'C'];
    // 2025 is index 2 ('C'), so (year - 2025 + 2) % 3
    const idx = ((y - 2025 + 2) % 3);
    return { year: y, lectionary: letters[idx] };
  }

  // Returns formatted string, e.g. "Year C - 2025"
  function getLectionaryString(year, template) {
    const { year: y, lectionary: l } = getLectionaryYear(year);
    const tpl = template || 'Year {lectionary} - {year}';
    return tpl.replace('{year}', y).replace('{lectionary}', l);
  }

  // Injects formatted string into first element matching selector
  function injectLectionary(selector, template) {
    if (typeof document === 'undefined') return;
    const el = document.querySelector(selector);
    if (!el) return;
    el.innerHTML = getLectionaryString(undefined, template);
  }

  window.getLectionaryYear = getLectionaryYear;
  window.getLectionaryString = getLectionaryString;
  window.injectLectionary = injectLectionary;
})();
// Expose helpers for test environments (Vitest/VM/Window)
if (typeof window !== 'undefined') {
  window.parseContent = parseContent;
  window.formatTextContent = formatTextContent;
  window.loadLectionaryData = loadLectionaryData;
  window.displayContent = displayContent;
  window.setupSearch = setupSearch;
}
