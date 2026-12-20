// The frame of a signed-in screen: the header shows the user, the sheet shows the screen title.
import { el, icon, ridi } from './dom.js';
import { signOut } from './auth.js';
import { mountNav } from './nav.js';
import { distinctChildren, selectedChild, setSelectedChild } from './children.js';

// me: the parent row, for the bottom bar and the child filter. nav: which bar item is active.
export function renderShell({ name, role, tone, title, subtitle, wide, me, nav, back, signOutButton = !nav, onFilter }) {
  const content = el('div', { class: 'stack' });
  const kids = me ? distinctChildren(me.children) : [];
  const filter = kids.length >= 2 && onFilter ? el('div', { class: 'kids', role: 'group', 'aria-label': 'סינון לפי ילד' },
    [{ name: 'all', first: 'כל הילדים' }, ...kids].map((kid) => el('button', {
      type: 'button', class: 'kid', 'aria-pressed': String(selectedChild() === kid.name),
      onclick: (event) => {
        setSelectedChild(kid.name);
        for (const button of event.currentTarget.parentElement.children) button.setAttribute('aria-pressed', String(button === event.currentTarget));
        onFilter();
      },
    }, kid.first))) : null;
  document.body.replaceChildren(
    el('div', { class: wide ? 'app wide' : 'app' },
      el('header', { class: nav && me ? 'hd has-ridi' : 'hd' },
        el('div', { class: 'hd-top' },
          el('span', { class: 'logo', dir: 'ltr' }, el('span', { class: 'safe' }, 'Safe'), el('span', { class: 'ride' }, 'Ride')),
          nav ? el('a', { class: 'prof-btn', href: me?.role === 'admin' ? 'admin-profile.html' : 'profile.html', 'aria-label': 'הפרופיל שלי' }, icon('person')) : null),
        el('div', { class: 'who' },
          el('span', { class: `av ${tone}`, 'aria-hidden': 'true' }, name.charAt(0)),
          el('div', {}, el('div', { class: 'kick' }, role), el('div', { class: 't2' }, name))),
        filter,
        nav && me ? ridiRow(me) : null),
      el('main', { class: 'sheet' },
        back ? el('a', { class: 'back', href: back.href }, icon('back', 20), back.label) : null,
        el('div', { class: 'pgttl' }, el('h1', { class: 't2' }, title), subtitle && el('p', { class: 'bsm mut' }, subtitle)),
        content,
        signOutButton ? el('p', { style: 'margin-top:24px' },
          el('button', { type: 'button', class: 'btn secondary block', onclick: signOut }, 'יציאה')) : null)));
  if (nav && me) mountNav(nav, me);
  return content;
}

export function showLoadError() {
  document.body.replaceChildren(el('div', { class: 'app' }, el('main', { class: 'sheet', style: 'margin-top:0' },
    el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון את המסך. בדקו את החיבור ורעננו.'))));
}

// Ridi's small intro bubble under the user in the header. A driving parent gets to the ride form, where Ridi fills it in.
function ridiRow(me) {
  const face = el('span', { class: 'ridi' }, ridi(44));
  const say = el('span', { class: 'ridi-say' }, el('b', {}, 'אני רידי,'), el('br'), 'סוכן ה-AI החכם שלך');
  return me.can_drive
    ? el('a', { class: 'ridi-row', href: 'new-ride.html', 'aria-label': 'רידי, סוכן ה-AI. פתיחת הסעה בעזרת רידי' }, face, say)
    : el('div', { class: 'ridi-row' }, face, say);
}
