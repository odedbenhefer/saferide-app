// Small DOM helpers. Text always goes through textContent, never innerHTML.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value === null || value === undefined) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

export const chip = (ok, yes, no) => el('span', { class: `chip ${ok ? 'ok' : 'none'}` }, ok ? `✓ ${yes}` : `✕ ${no}`);

const ICONS = {
  home: ['M3 11.5 12 4l9 7.5', 'M5 10v10h5v-6h4v6h5V10'],
  car: ['M5 16.5 6.6 11a2 2 0 0 1 1.9-1.4h7a2 2 0 0 1 1.9 1.4L19 16.5', 'M4 16.5h16V19H4z', 'M7 19v1.5', 'M17 19v1.5'],
  bell: ['M6 17v-6a6 6 0 1 1 12 0v6l1.5 2h-15z', 'M10 21h4'],
  plus: ['M12 5v14', 'M5 12h14'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  chevron: ['M6 9l6 6 6-6'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  back: ['M9 5l7 7-7 7'],
  chat: ['M4 5h16v11H9l-5 4z'],
  send: ['M4 12 20 4l-4 16-4-7z'],
  overview: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
};

// Icons are drawn from path data, so no markup strings are parsed.
export function icon(name, size = 24) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: `ic ic-${name}` })) svg.setAttribute(key, value);
  for (const d of ICONS[name]) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// Tabs: [{ id, label, badge, render }]. render() returns the content of the tab.
export function tabs(items, startId, onChange) {
  const panel = el('div', { class: 'tab-panel', role: 'tabpanel' });
  const bar = el('div', { class: 'tabs', role: 'tablist' });
  const show = (id) => {
    for (const button of bar.children) {
      const on = button.dataset.id === id;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
    }
    panel.replaceChildren(items.find((item) => item.id === id).render());
    onChange?.(id);
  };
  for (const item of items) {
    bar.append(el('button', { type: 'button', role: 'tab', class: 'tab', 'data-id': item.id, onclick: () => show(item.id) },
      item.label, item.badge ? el('span', { class: 'badge' }, String(item.badge)) : null));
  }
  show(startId);
  return { node: el('div', {}, bar, panel), show };
}

export const hebrewDay = (index) => ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][index];
export const shortDate = (iso) => iso.split('-').reverse().slice(0, 2).join('.');

// Ridi, the assistant's face, drawn from shapes (no markup strings).
export function ridi(size = 36) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '4 9 56 56', width: size, height: size, 'aria-hidden': 'true', class: 'ridi-face' })) svg.setAttribute(key, value);
  const shape = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    svg.append(node);
  };
  shape('path', { d: 'M10 40c0-12 9-24 22-24s22 12 22 24v6a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z', fill: '#FF7A9A' });
  shape('circle', { cx: 32, cy: 34, r: 10, fill: '#fff' });
  shape('circle', { cx: 33, cy: 35, r: 5.5, fill: '#1E2340' });
  shape('circle', { cx: 35, cy: 33, r: 1.8, fill: '#fff' });
  for (const cx of [19, 45]) {
    shape('circle', { cx, cy: 50, r: 5, fill: '#1E2340' });
    shape('circle', { cx, cy: 50, r: 2, fill: '#E3E7F2' });
  }
  return svg;
}

// A person's round photo, or the first letter when there is no photo or it does not load.
export function avatar(person, tone = 'aqua') {
  const name = person?.full_name ?? '';
  const letter = el('span', { class: `av ${tone}`, 'aria-hidden': 'true' }, name.charAt(0) || '?');
  if (!person?.photo_path) return letter;
  const photo = el('img', { class: 'av-img', src: person.photo_path, alt: name, width: '48', height: '48' });
  photo.addEventListener('error', () => photo.replaceWith(letter));
  return photo;
}
