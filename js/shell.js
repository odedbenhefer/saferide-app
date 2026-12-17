// The frame of a signed-in screen: the header shows the user, the sheet shows the screen title.
import { el } from './dom.js';
import { signOut } from './auth.js';

export function renderShell({ name, role, tone, title, subtitle, wide }) {
  const content = el('div', { class: 'stack' });
  document.body.replaceChildren(
    el('div', { class: wide ? 'app wide' : 'app' },
      el('header', { class: 'hd' },
        el('div', { class: 'hd-top' },
          el('span', { class: 'logo', dir: 'ltr' }, el('span', { class: 'safe' }, 'Safe'), el('span', { class: 'ride' }, 'Ride'))),
        el('div', { class: 'who' },
          el('span', { class: `av ${tone}`, 'aria-hidden': 'true' }, name.charAt(0)),
          el('div', {}, el('div', { class: 'kick' }, role), el('div', { class: 't2' }, name)))),
      el('main', { class: 'sheet' },
        el('div', { class: 'pgttl' }, el('h1', { class: 't2' }, title), subtitle && el('p', { class: 'bsm mut' }, subtitle)),
        content,
        el('p', { style: 'margin-top:24px' },
          el('button', { type: 'button', class: 'btn secondary block', onclick: signOut }, 'יציאה')))));
  return content;
}

export function showLoadError() {
  document.body.replaceChildren(el('div', { class: 'app' }, el('main', { class: 'sheet', style: 'margin-top:0' },
    el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון את המסך. בדקו את החיבור ורעננו.'))));
}
