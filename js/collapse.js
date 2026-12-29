// The header of a signed-in screen shrinks as the page scrolls, and stays at the top (the collapsed header: the logo, the profile button,
// a small Ridi and the child buttons). The greeting goes away, Ridi's bubble goes away, and the white sheet with its round corners rises.
// Everything follows the scroll (p = 0 at the top of the page, 1 when collapsed), so scrolling back up opens it again.
// the old header reached 32px under the white sheet; Ridi still sits on that lower edge
const LIFT = 32;
const BIG = 78; // Ridi's size at the top of the page
const RAISE = 20; // and how far above the lower edge it floats
const clamp = (value) => Math.min(1, Math.max(0, value));

export function collapseHeader(header) {
  const app = header.parentElement;
  const who = header.querySelector('.who');
  const ridiRow = header.querySelector('.ridi-row');
  const bubble = header.querySelector('.ridi-say');
  const spacer = document.createElement('div');
  spacer.className = 'hd-spacer';
  header.before(spacer);
  let expanded = 0;
  let collapsed = 0;
  let range = 1;

  // measure the two states; the header is fixed on top of the page, so a spacer keeps its place in the flow
  const measure = () => {
    header.classList.remove('hd-live');
    header.style.removeProperty('--p');
    header.style.removeProperty('width');
    header.style.removeProperty('left');
    expanded = header.offsetHeight;
    header.style.setProperty('--who-h', `${who ? who.offsetHeight : 0}px`);
    const box = app.getBoundingClientRect();
    header.style.width = `${box.width}px`;
    header.style.left = `${box.left}px`;
    header.classList.add('hd-live');
    header.style.setProperty('--p', '1');
    collapsed = header.offsetHeight;
    range = Math.max(1, expanded - collapsed);
    spacer.style.height = `${expanded}px`;
    document.documentElement.style.setProperty('--hcol', `${collapsed}px`);
    document.documentElement.style.setProperty('--hrange', `${range}px`); // the scroll at which the header is fully collapsed: the content starts right under it
    update();
  };

  const update = () => {
    const p = clamp(window.scrollY / range);
    header.style.setProperty('--p', String(p));
    if (!ridiRow) return;
    // Ridi: from the big face on the lower edge of the header to a small one next to the profile button
    const size = BIG - 38 * p;
    const now = expanded - range * p + LIFT;
    ridiRow.style.width = `${size}px`;
    ridiRow.style.height = `${size}px`;
    ridiRow.style.left = `${32 + 40 * p}px`; // 32px from the edge at the top, next to the profile button when collapsed
    ridiRow.style.bottom = 'auto';
    ridiRow.style.top = `${(1 - p) * (now - BIG - RAISE) + p * (12 + (44 - size) / 2)}px`;
    if (bubble) {
      bubble.style.opacity = String(Math.max(0, 1 - p * 4));
      bubble.style.visibility = p > 0.25 ? 'hidden' : 'visible';
    }
  };

  let waiting = false;
  window.addEventListener('scroll', () => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; update(); });
  }, { passive: true });
  window.addEventListener('resize', measure);
  // the header is fixed, so it copies the width and place of the page. When the page gets long, a desktop scrollbar appears and the page
  // moves a few pixels without any resize event; measure again in that same frame, before it is drawn, so the purple does not jump later
  const place = () => { const box = app.getBoundingClientRect(); return `${box.left}/${box.width}`; };
  let seen = place();
  new ResizeObserver(() => {
    if (place() !== seen) { seen = place(); measure(); }
  }).observe(document.documentElement);
  measure();
  document.fonts?.ready.then(measure);
}
