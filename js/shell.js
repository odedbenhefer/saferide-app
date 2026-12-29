// The frame of a signed-in screen: the header shows the user, the sheet shows the screen title.
import { el, icon, ridi } from './dom.js';
import { signOut } from './auth.js';
import { mountNav } from './nav.js';
import { collapseHeader } from './collapse.js';
import { distinctChildren, selectedChild, setSelectedChild } from './children.js';

// me: the parent row, for the bottom bar and the child filter. nav: which bar item is active.
export function renderShell({ name, role, tone, title, kick, heading, subtitle, hideTitle = false, wide, me, nav, back, signOutButton = !nav, onFilter, noRidi = false }) {
  const content = el('div', { class: 'stack' });
  const kids = me ? distinctChildren(me.children) : [];
  // as in the prototype: the small line says whose parent this is, the big line greets by first name
  const joinNames = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} ו${names[names.length - 1]}`);
  const isParent = me && me.role !== 'admin';
  const kickText = () => {
    if (kick !== undefined) return kick;
    if (!isParent) return '';
    const chosen = selectedChild();
    const shown = kids.filter((kid) => chosen === 'all' || kid.name === chosen);
    return shown.length ? `הורה של ${joinNames(shown.map((kid) => kid.first))}` : 'הורה';
  };
  const kickLine = el('div', { class: 'kick' }, kickText());
  const bigLine = heading ?? (isParent ? `שלום, ${name.split(' ')[0]}` : role);
  const filter = kids.length >= 2 && onFilter ? el('div', { class: 'kids', role: 'group', 'aria-label': 'סינון לפי ילד' },
    [{ name: 'all', first: 'כל הילדים' }, ...kids].map((kid) => el('button', {
      type: 'button', class: 'kid', 'aria-pressed': String(selectedChild() === kid.name),
      onclick: (event) => {
        setSelectedChild(kid.name);
        kickLine.textContent = kickText();
        for (const button of event.currentTarget.parentElement.children) button.setAttribute('aria-pressed', String(button === event.currentTarget));
        onFilter();
      },
    }, kid.first))) : null;
  document.body.replaceChildren(
    el('div', { class: wide ? 'app wide' : 'app' },
      el('header', { class: nav && me && !noRidi ? 'hd has-ridi' : 'hd' },
        el('div', { class: 'hd-top' },
          el('span', { class: 'logo', dir: 'ltr' }, el('span', { class: 'safe' }, 'Safe'), el('span', { class: 'ride' }, 'Ride')),
          nav && me ? profileButton(me, name) : el('span')),
        el('div', { class: 'who' }, kickLine, el('div', { class: 't1' }, bigLine)),
        filter,
        nav && me && !noRidi ? ridiRow(me) : null),
      el('main', { class: 'sheet' },
        back ? el('a', { class: 'back', href: back.href }, icon('goback', 20), back.label) : null,
        el('div', { class: hideTitle ? 'pgttl sr-only' : 'pgttl' }, el('h1', { class: 't2' }, title), subtitle && el('p', { class: 'bsm mut' }, subtitle)),
        content,
        signOutButton ? el('p', { style: 'margin-top:24px' },
          el('button', { type: 'button', class: 'btn secondary block', onclick: signOut }, 'יציאה')) : null)));
  if (nav && me) {
    mountNav(nav, me);
    collapseHeader(document.querySelector('header.hd'));
  }
  return content;
}

// The profile button of the header opens a small sheet with two options: the details of the user, and signing out.
function profileButton(me, name) {
  const close = () => { sheet.hidden = true; button.focus(); };
  const opt = (tag, props, iconName, title, sub) => el(tag, { class: 'opt', ...props }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(iconName, 26)),
    el('span', { class: 'grow' }, el('span', { class: 'bs' }, title), el('span', { class: 'cap mut' }, sub)));
  const details = me.role === 'admin' ? 'admin-profile.html' : 'profile.html';
  const sheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === sheet) close(); } },
    el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'הפרופיל שלי' },
      el('div', { class: 'menu-hd' },
        el('div', {}, el('h2', { class: 't2' }, name), el('p', { class: 'bsm mut' }, me.role === 'admin' ? 'מנהל החוג' : me.can_drive ? 'הורה מסיע' : 'הורה')),
        el('button', { type: 'button', class: 'menu-x', 'aria-label': 'סגירה', onclick: close }, icon('x', 22))),
      el('div', { class: 'opts' },
        opt('a', { href: details, class: 'opt tone-ride' }, 'user', 'הפרטים שלי', me.role === 'admin' ? 'פרטים אישיים ועריכה' : 'פרטים אישיים, ילדים, חוגים ועריכה'),
        opt('button', { type: 'button', class: 'opt tone-cancel', onclick: signOut }, 'logout', 'יציאה', 'התנתקות מהמשתמש'))));
  const button = el('button', { type: 'button', class: 'prof-btn', 'aria-label': 'הפרופיל שלי', 'aria-haspopup': 'dialog',
    onclick: () => { sheet.hidden = false; sheet.querySelector('a.opt').focus(); } }, icon('person'));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !sheet.hidden) close(); });
  queueMicrotask(() => document.querySelector('.app')?.append(sheet));
  return button;
}

export function showLoadError() {
  document.body.replaceChildren(el('div', { class: 'app' }, el('main', { class: 'sheet', style: 'margin-top:0' },
    el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון את המסך. בדקו את החיבור ורעננו.'))));
}

// Ridi's small intro bubble under the user in the header. A driving parent gets to the ride form, where Ridi fills it in.
function ridiRow(me) {
  const face = el('span', { class: 'ridi' }, ridi(50));
  const say = el('span', { class: 'ridi-say' }, el('b', {}, 'אני רידי,'), el('br'), 'סוכן ה-AI החכם שלך');
  return me.role === 'parent'
    ? el('a', { class: 'ridi-row', href: 'new-ride.html', 'aria-label': 'רידי, סוכן ה-AI. שיחה עם רידי' }, face, say)
    : el('div', { class: 'ridi-row' }, face, say);
}
