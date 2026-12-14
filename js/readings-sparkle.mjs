/*
  readings-sparkle.mjs
  - Idempotent style injection for the readings sparkle effect
  - Legacy anchor augmentation: converts server-rendered
    <a class="btn btn--secondary reading-text reading"><span class="reading-ref">...</span></a>
    into an augmented control with .dots_border, .sparkle SVG and .text_button.
  - Exported function: enhanceLegacyReadingButtons(root)
  - Self-runs on import for convenience (lazy import from index.html will activate immediately).
*/

export function enhanceLegacyReadingButtons(root = document) {
  console.log('[readings-sparkle] enhanceLegacyReadingButtons called with root:', root);
  if (!root || !root.querySelector) {
    console.log('[readings-sparkle] no root or no querySelector, returning 0');
    return 0;
  }

  // Inject styles once
  if (!document.getElementById('readings-sparkle-styles')) {
    console.log('[readings-sparkle] injecting styles');
    const css = `
  /* Use the demo's exact control styles so the index page matches docs/readings-sparkle-demo.html */
  
  /* Base control */
  .reading-text.btn.btn-secondary,
  .reading-text.reading.btn--secondary,
  .reading-text.reading {
    --border_radius: 9999px;
    --transtion: 0.3s ease-in-out;
    --offset: 2px;
    cursor: pointer;
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    transform-origin: center;
    padding: 0.5rem 1rem;
    background-color: transparent;
    border: none;
    border-radius: var(--border_radius);
    transform: scale(calc(1 + (var(--active, 0) * 0.05)));
    transition: transform var(--transtion);
  }
  
  /* Base surface */
  .reading-text.btn.btn-secondary::before,
  .reading-text.reading::before {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 100%;
    height: 100%;
    background-color: var(--black-700, hsl(0 0% 12% / 1));
    border-radius: var(--border_radius);
    box-shadow: inset 0 0.5px hsl(0, 0%, 100%), inset 0 -1px 2px 0 hsl(0, 0%, 0%),
      0px 4px 10px -4px hsla(0 0% 0% / calc(1 - var(--active, 0))),
      0 0 0 calc(var(--active, 0) * 0.375rem) hsl(260 97% 50% / 0.75);
    transition: all var(--transtion);
    z-index: 0;
  }
  
  /* Active overlay */
  .reading-text.btn.btn-secondary::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 100%;
    height: 100%;
    background-color: hsla(260 97% 61% / 0.75);
    background-image: radial-gradient(at 51% 89%, hsla(266, 45%, 74%, 1) 0px, transparent 50%),
      radial-gradient(at 100% 100%, hsla(266, 36%, 60%, 1) 0px, transparent 50%),
      radial-gradient(at 22% 91%, hsla(266, 36%, 60%, 1) 0px, transparent 50%);
    background-position: top;
    opacity: var(--active, 0);
    border-radius: var(--border_radius);
    transition: opacity var(--transtion);
    z-index: 2;
  }
  
  /* Hover/focus toggles active */
  .reading-text.btn.btn-secondary:is(:hover, :focus-visible),
  .reading-text.reading:is(:hover, :focus-visible) {
    --active: 1;
  }
  
  /* Outer rotating band exactly as demo */
  .reading-text.btn.btn-secondary .dots_border,
  .reading-text.reading .dots_border,
  .reading-text .dots_border {
    --size_border: calc(100% + 2px);
    overflow: hidden;
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: var(--size_border);
    height: var(--size_border);
    background-color: transparent;
    border-radius: var(--border_radius);
    z-index: -10;
    pointer-events: none;
  }
  
  .reading-text.btn.btn-secondary .dots_border::before,
  .reading-text.reading .dots_border::before,
  .reading-text .dots_border::before {
    content: "";
    position: absolute;
    top: 30%;
    left: 50%;
    transform: translate(-50%, -50%);
    transform-origin: left;
    transform: rotate(0deg);
    width: 100%;
    height: 2rem;
    background-color: white;
    mask: linear-gradient(transparent 0%, white 120%);
    animation: rotate 2s linear infinite;
  }
  
  @keyframes rotate {
    to { transform: rotate(360deg); }
  }
  
  /* Sparkle SVG and animation from demo */
  .reading-text.btn.btn-secondary .sparkle,
  .reading-text.reading .sparkle,
  .reading-text .sparkle {
    position: relative;
    z-index: 10;
    width: 1.75rem;
    height: 1.75rem;
    display: inline-block;
    flex: 0 0 auto;
  }
  
  .reading-text.btn.btn-secondary .sparkle .path,
  .reading-text.reading .sparkle .path,
  .reading-text .sparkle .path {
    fill: currentColor;
    stroke: currentColor;
    transform-origin: center;
    color: hsl(0 0% 100%);
    transition: transform .22s linear;
  }
  
  /* Sparkle scale timings mirror demo */
  .reading-text.btn.btn-secondary:is(:hover, :focus) .sparkle .path,
  .reading-text.reading:is(:hover, :focus) .sparkle .path,
  .reading-text:is(:hover, :focus) .sparkle .path {
    animation: path 1.5s linear 0.5s infinite;
  }
  
  .reading-text.btn.btn-secondary .sparkle .path:nth-child(1),
  .reading-text.reading .sparkle .path:nth-child(1) { --scale_path_1: 1.2; }
  .reading-text.btn.btn-secondary .sparkle .path:nth-child(2),
  .reading-text.reading .sparkle .path:nth-child(2) { --scale_path_2: 1.3; }
  .reading-text.btn.btn-secondary .sparkle .path:nth-child(3),
  .reading-text.reading .sparkle .path:nth-child(3) { --scale_path_3: 1.15; }
  
  @keyframes path {
    0%,34%,71%,100% { transform: scale(1); }
    17% { transform: scale(var(--scale_path_1,1)); }
    49% { transform: scale(var(--scale_path_2,1)); }
    83% { transform: scale(var(--scale_path_3,1)); }
  }
  
  /* Text styling */
  .reading-text.btn.btn-secondary .text_button,
  .reading-text.reading .text_button,
  .reading-text .text_button {
    position: relative;
    z-index: 10;
    background-image: linear-gradient(90deg, hsla(0 0% 100% / 1) 0%, hsla(0 0% 100% / var(--active, 0)) 120%);
    background-clip: text;
    -webkit-background-clip: text;
    font-size: 1rem;
    color: transparent;
  }
  
  /* Light theme adjustments to match demo */
  @media (prefers-color-scheme: light) {
    .reading-text.btn.btn-secondary { --black-700: hsla(0 0% 95% / 1); }
    .reading-text.btn.btn-secondary::before {
      box-shadow: inset 0 0.5px hsl(0,0%,20%), inset 0 -1px 2px 0 hsl(0,0%,80%),
        0px 4px 10px -4px hsla(0 0% 0% / calc(1 - var(--active, 0))),
        0 0 0 calc(var(--active, 0) * 0.375rem) hsl(260 97% 50% / 0.75);
    }
    .reading-text.btn.btn-secondary .dots_border::before { background-color: hsl(260,97%,50%); }
    .reading-text.btn.btn-secondary .sparkle .path { color: hsl(260,97%,50%); }
    .reading-text.btn.btn-secondary .text_button {
      background-image: linear-gradient(90deg, hsla(260 97% 50% / 1) 0%, hsla(260 97% 50% / var(--active, 0)) 120%);
    }
  }
  `;
    const s = document.createElement('style');
    s.id = 'readings-sparkle-styles';
    s.textContent = css;
    document.head.appendChild(s);
  }

  // Tighten selector: target elements that are explicitly marked as reading controls
  const candidates = Array.from(root.querySelectorAll('.reading-text.reading, .reading-text.btn--secondary, .reading-text.btn.btn-secondary'));
  console.log('[readings-sparkle] found candidates:', candidates.length, candidates.map(el => ({ tag: el.tagName, classes: el.className, text: el.textContent.slice(0, 50) })));

  let processed = 0;
  const svgNS = 'http://www.w3.org/2000/svg';
 
  candidates.forEach((el) => {
    console.log('[readings-sparkle] processing candidate:', el.tagName, el.className, el.textContent.slice(0, 50));
    // Only augment elements that contain a .reading-ref text node (protect other .btn uses)
    const refSpan = el.querySelector('.reading-ref');
    if (!refSpan) {
      console.log('[readings-sparkle] no .reading-ref found, skipping');
      return;
    }
    console.log('[readings-sparkle] found .reading-ref:', refSpan.textContent);

    // Mark element as processed for idempotence, but do not skip re-checks for missing pieces
    if (!el.dataset.__sparkleAug) el.dataset.__sparkleAug = '1';
    // Ensure consistent classes
    console.log('[readings-sparkle] adding classes btn, btn-secondary');
    el.classList.add('btn', 'btn-secondary', 'reading-text');
 
    // Insert dots_border for outer rotating effect if missing (always ensure it's present)
    if (!el.querySelector('.dots_border')) {
      const dots = document.createElement('div');
      dots.className = 'dots_border';
      el.insertBefore(dots, el.firstChild);
    }
 
    // Ensure sparkle svg exists; if missing, insert it (this makes re-runs idempotent and restorative)
    if (!el.querySelector('.sparkle')) {
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.classList.add('sparkle');
      const paths = [
        'M14.187 8.096L15 5.25L15.813 8.096C16.0231 8.83114 16.4171 9.50062 16.9577 10.0413C17.4984 10.5819 18.1679 10.9759 18.903 11.186L21.75 12L18.904 12.813C18.1689 13.0231 17.4994 13.4171 16.9587 13.9577C16.4181 14.4984 16.0241 15.1679 15.814 15.903L15 18.75L14.187 15.904C13.9769 15.1689 13.5829 14.4994 13.0423 13.9587C12.5016 13.4181 11.8321 13.0241 11.097 12.814L8.25 12L11.096 11.187C11.8311 10.9769 12.5006 10.5829 13.0413 10.0423C13.5819 9.50162 13.9759 8.83214 14.186 8.097L14.187 8.096Z',
        'M6 14.25L5.741 15.285C5.59267 15.8785 5.28579 16.4206 4.85319 16.8532C4.42059 17.2858 3.87853 17.5927 3.285 17.741L2.25 18L3.285 18.259C3.87853 18.4073 4.42059 18.7142 4.85319 19.1468C5.28579 19.5794 5.59267 20.1215 5.741 20.715L6 21.75L6.259 20.715C6.40725 20.1216 6.71398 19.5796 7.14639 19.147C7.5788 18.7144 8.12065 18.4075 8.714 18.259L9.75 18L8.714 17.741C8.12065 17.5925 7.5788 17.2856 7.14639 16.853C6.71398 16.4204 6.40725 15.8784 6.259 15.285L6 14.25Z',
        'M6.5 4L6.303 4.5915C6.24777 4.75718 6.15472 4.90774 6.03123 5.03123C5.90774 5.15472 5.75718 5.24777 5.5915 5.303L5 5.5L5.5915 5.697C5.75718 5.75223 5.90774 5.84528 6.03123 5.96877C6.15472 6.09226 6.24777 6.24282 6.303 6.4085L6.5 7L6.697 6.4085C6.75223 6.24282 6.84528 6.09226 6.96877 5.96877C7.09226 5.84528 7.24282 5.75223 7.4085 5.697L8 5.5L7.4085 5.303C7.24282 5.24777 7.09226 5.15472 6.96877 5.03123C6.84528 4.90774 6.75223 4.75718 6.697 4.5915L6.5 4Z'
      ];
      paths.forEach((d) => {
        const p = document.createElementNS(svgNS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', 'path');
        p.setAttribute('fill', 'currentColor');
        p.setAttribute('stroke', 'currentColor');
        svg.appendChild(p);
      });
      // Prefer inserting before the text span if present
      const ref = el.querySelector('.reading-ref');
      if (ref) el.insertBefore(svg, ref);
      else el.appendChild(svg);
    }
 
    // Promote .reading-ref to .text_button for styling (ensure present on re-runs)
    const ref = el.querySelector('.reading-ref');
    if (ref && !ref.classList.contains('text_button')) ref.classList.add('text_button');
 
    processed++;
  });
  console.log('[readings-sparkle] processed', processed, 'elements');

  // Set up MutationObserver for dynamic content
  if (!root.__readingsSparkleObserver) {
    const observer = new MutationObserver((mutations) => {
      let shouldCheck = false;
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          for (const node of mutation.addedNodes) {
            if (node.nodeType === Node.ELEMENT_NODE && (node.matches('.reading-text.reading, .reading-text.btn--secondary, .reading-text.btn.btn-secondary') || node.querySelector('.reading-text.reading, .reading-text.btn--secondary, .reading-text.btn.btn-secondary'))) {
              shouldCheck = true;
              break;
            }
          }
        }
      }
      if (shouldCheck) {
        console.log('[readings-sparkle] mutation detected, re-checking for candidates');
        enhanceLegacyReadingButtons(root);
      }
    });
    observer.observe(root, { childList: true, subtree: true });
    root.__readingsSparkleObserver = observer;
    console.log('[readings-sparkle] MutationObserver set up');
  }

  return processed;
}

// Auto-run when module is imported (lazy import from index.html will execute)
try {
  if (typeof window !== 'undefined' && document && document.readyState !== 'loading') {
    enhanceLegacyReadingButtons(document);
  } else if (typeof window !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => enhanceLegacyReadingButtons(document));
  }
} catch (e) {
  // fail gracefully in non-DOM test environments
  // console.warn('[readings-sparkle] auto-run failed', e);
}