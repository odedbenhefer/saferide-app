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

export const chip = (ok, yes, no) => el('span', { class: `chip ${ok ? 'ok' : 'none'}` }, icon(ok ? 'check' : 'x', 14), ok ? yes : no);
// A status chip with an icon, as in the prototype: kind is ok, wait, no, none, out or back.
export const statusChip = (kind, iconName, text, large = false) => el('span', { class: `chip ${kind}${large ? ' lg' : ''}` }, icon(iconName, large ? 16 : 14), text);
// The direction chip of a ride row: blue arrow for the way there, peach arrow for the way back.
export const dirChip = (label) => (label === 'הלוך' ? statusChip('out', 'out', label) : statusChip('back', 'back', label));

// Line icons of the prototype (24 grid, round caps), as [tag, attributes] pairs. Aliases: person, close, overview, chevron, goback (the way back on screens).
const ICONS = {
  check: [['path',{d:'M5 12.5l4.5 4.5L19 7.5'}]],
  clock: [['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M12 7v5l3 2'}]],
  minus: [['path',{d:'M5 12h14'}]],
  x: [['path',{d:'M6 6l12 12M18 6L6 18'}]],
  shield: [['path',{d:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'}],['path',{d:'M8.5 12l2.5 2.5 4.5-5'}]],
  out: [['path',{d:'M19 12H5M11 6l-6 6 6 6'}]],
  back: [['path',{d:'M5 12h14M13 6l6 6-6 6'}]],
  goback: [['path',{d:'M9 5l7 7-7 7'}]],
  plus: [['path',{d:'M12 5v14M5 12h14'}]],
  home: [['path',{d:'M4 11l8-7 8 7'}],['path',{d:'M6 10v9h12v-9'}],['path',{d:'M10 19v-5h4v5'}]],
  // a line-style car from the side, for the round "back to the open trip" button (js/nav.js)
  'car-side': [['circle',{cx:'7',cy:'17',r:'2'}],['circle',{cx:'17',cy:'17',r:'2'}],['path',{d:'M5 17h-2v-6l2-5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6-6h15m-6 0v-5'}]],
  car: [['path',{d:'M6 11l1.5-4.2A2 2 0 0 1 9.4 5.5h5.2a2 2 0 0 1 1.9 1.3L18 11'}],['rect',{x:'3',y:'11',width:'18',height:'6.5',rx:'2'}],['path',{d:'M6.5 17.5V20M17.5 17.5V20'}],['circle',{cx:'7.5',cy:'14.2',r:'.9'}],['circle',{cx:'16.5',cy:'14.2',r:'.9'}]],
  user: [['circle',{cx:'12',cy:'8',r:'4'}],['path',{d:'M4 20c0-4 3.6-6 8-6s8 2 8 6'}]],
  users: [['circle',{cx:'9',cy:'8',r:'3.5'}],['path',{d:'M2.5 20c0-3.5 3-5.5 6.5-5.5s6.5 2 6.5 5.5'}],['circle',{cx:'17',cy:'9',r:'2.5'}],['path',{d:'M17 14c3 0 4.5 2 4.5 4.5'}]],
  sparkle: [['path',{d:'M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z'}],['path',{d:'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z'}]],
  bell: [['path',{d:'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z'}],['path',{d:'M10 21h4'}]],
  ball: [['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M3 12h18M12 3v18'}],['path',{d:'M5.5 5.5c4 3 4 10 0 13M18.5 5.5c-4 3-4 10 0 13'}]],
  judo: [['circle',{cx:'12',cy:'5',r:'2.5'}],['path',{d:'M8 21l2.5-7M16 21l-2.5-7M5.5 10.5l6.5 2.5 6.5-2.5M9 14h6'}]],
  palette: [['path',{d:'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.7-1.5.3-3 2-3H18a3 3 0 0 0 3-3c0-5-4-10-9-10z'}],['circle',{cx:'8',cy:'11',r:'1'}],['circle',{cx:'12',cy:'7.5',r:'1'}],['circle',{cx:'16',cy:'11',r:'1'}]],
  music: [['path',{d:'M9 18V6l10-2v12'}],['circle',{cx:'7',cy:'18',r:'2.5'}],['circle',{cx:'17',cy:'16',r:'2.5'}]],
  chevron: [['path',{d:'M5 9l7 7 7-7'}]],
  fwd: [['path',{d:'M9 5l7 7-7 7'}]],
  up: [['path',{d:'M5 15l7-7 7 7'}]],
  down: [['path',{d:'M5 9l7 7 7-7'}]],
  info: [['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M12 11v5M12 8h.01'}]],
  alert: [['path',{d:'M12 3l10 18H2z'}],['path',{d:'M12 10v5M12 18h.01'}]],
  search: [['circle',{cx:'11',cy:'11',r:'6.5'}],['path',{d:'M16 16l4.5 4.5'}]],
  cal: [['rect',{x:'4',y:'5',width:'16',height:'15',rx:'3'}],['path',{d:'M8 3v4M16 3v4M4 10h16'}]],
  send: [['path',{d:'M21 3L10 14M21 3l-7 18-4-7-7-4z'}]],
  edit: [['path',{d:'M4 20h4L19 9l-4-4L4 16z'}]],
  trash: [['path',{d:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'}]],
  pin: [['path',{d:'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z'}],['circle',{cx:'12',cy:'10',r:'2.5'}]],
  phone: [['path',{d:'M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z'}]],
  mail: [['rect',{x:'3',y:'5',width:'18',height:'14',rx:'2'}],['path',{d:'M3 7l9 6 9-6'}]],
  flag: [['path',{d:'M5 21V4M5 4h11l-2 4 2 4H5'}]],
  mega: [['path',{d:'M3 10v4l12 5V5z'}],['path',{d:'M7 15l1 5h3l-1-4'}],['path',{d:'M18 9c1.5 1 1.5 5 0 6'}]],
  sliders: [['path',{d:'M4 7h9M17 7h3M4 17h3M11 17h9'}],['circle',{cx:'15',cy:'7',r:'2'}],['circle',{cx:'9',cy:'17',r:'2'}]],
  key: [['circle',{cx:'8',cy:'15',r:'4'}],['path',{d:'M11 12l9-9M16 7l3 3M14 9l2 2'}]],
  upload: [['path',{d:'M12 16V4M7 9l5-5 5 5M5 20h14'}]],
  arrowup: [['path',{d:'M12 19V5M5 12l7-7 7 7'}]],
  logout: [['path',{d:'M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4'}],['path',{d:'M16 8l4 4-4 4M20 12H9'}]],
  grid: [['rect',{x:'4',y:'4',width:'7',height:'7',rx:'2'}],['rect',{x:'13',y:'4',width:'7',height:'7',rx:'2'}],['rect',{x:'4',y:'13',width:'7',height:'7',rx:'2'}],['rect',{x:'13',y:'13',width:'7',height:'7',rx:'2'}]],
  person: [['circle',{cx:'12',cy:'8',r:'4'}],['path',{d:'M4 20c0-4 3.6-6 8-6s8 2 8 6'}]],
  close: [['path',{d:'M6 6l12 12M18 6L6 18'}]],
  overview: [['rect',{x:'4',y:'4',width:'7',height:'7',rx:'2'}],['rect',{x:'13',y:'4',width:'7',height:'7',rx:'2'}],['rect',{x:'4',y:'13',width:'7',height:'7',rx:'2'}],['rect',{x:'13',y:'13',width:'7',height:'7',rx:'2'}]],
  chat: [['path',{d:'M4 5h16v11H9l-5 4z'}]],
  lock: [['rect',{x:'5',y:'11',width:'14',height:'9',rx:'2'}],['path',{d:'M8 11V8a4 4 0 0 1 8 0v3'}]],
  ban: [['circle',{cx:'12',cy:'12',r:'9'}],['path',{d:'M5.6 5.6l12.8 12.8'}]],
};

// Icons are drawn from path data, so no markup strings are parsed.
export function icon(name, size = 24) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [key, value] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
    'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: `ic ic-${name}` })) svg.setAttribute(key, value);
  for (const [tag, attrs] of ICONS[name] ?? []) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    svg.append(node);
  }
  return svg;
}

// Tabs: [{ id, label, badge, render }]. render() returns the content of the tab.
export function tabs(items, startId, onChange) {
  const panel = el('div', { class: 'tab-panel', role: 'tabpanel' });
  const bar = el('div', { class: 'tabs', role: 'tablist' });
  const draw = (id) => {
    for (const button of bar.children) {
      const on = button.dataset.id === id;
      button.setAttribute('aria-selected', String(on));
      button.tabIndex = on ? 0 : -1;
    }
    panel.replaceChildren(items.find((item) => item.id === id).render());
    onChange?.(id);
  };
  // choosing a tab starts it from its first line, not from where the other tab was scrolled to (the first draw leaves the page alone).
  // A page that was scrolled goes to the place where the header is fully collapsed (--hrange), so the content starts right under it
  // and the title, the tabs and the first card are in view. A page at the very top stays at the top.
  const show = (id) => {
    const scrolled = window.scrollY > 0;
    draw(id);
    const range = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hrange')) || 0;
    window.scrollTo(0, scrolled ? range : 0);
  };
  for (const item of items) {
    bar.append(el('button', { type: 'button', role: 'tab', class: 'tab', 'data-id': item.id, onclick: () => show(item.id) },
      item.label, item.badge ? el('span', { class: 'badge' }, String(item.badge)) : null));
  }
  draw(startId);
  return { node: el('div', {}, bar, panel), show };
}

export const hebrewDay = (index) => ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][index];
// a full date is always written day/month/year
export const fullDate = (iso) => iso.split('-').reverse().join('/');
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
