// The shared message board: parents and the manager write short text messages, newest on top.
// Text only: everything goes through textContent. The database decides who may read and write (db/talk.sql).
import { client } from './supabase.js';
import { el, icon } from './dom.js';
import { todayInJerusalem, timeInJerusalem } from '../shared/dates.js';
import { selectedChild, visibleEntries } from './children.js';

export const TALK_MAX = 500;
const COLUMNS = 'id,author_id,activity_id,child_id,body,created_at,author:parents!author_id(id,full_name,role,children)';

const stamp = (iso) => {
  const at = new Date(iso);
  const day = todayInJerusalem(at);
  return day === todayInJerusalem() ? timeInJerusalem(at) : `${day.split('-').reverse().slice(0, 2).join('.')} ${timeInJerusalem(at)}`;
};

// What a parent sees when a child is chosen: the manager's messages, and those about that child's activities.
function relevant(message, me) {
  if (me.role === 'admin' || message.author?.role === 'admin') return true;
  const chosen = selectedChild();
  if (message.author_id === me.id && (chosen === 'all' || !me.children.length)) return true;
  return visibleEntries(me.children).some((child) => child.activity_id === message.activity_id);
}

function bubble(message, me, lists) {
  const author = message.author;
  const name = author?.role === 'admin' ? 'מנהל החוג' : author?.full_name ?? 'משתמש לא ידוע';
  const child = author?.children?.find((c) => c.id === message.child_id);
  const context = [`חוג ${lists.activityName[message.activity_id] ?? message.activity_id}`, child ? `הילד: ${child.name}` : null].filter(Boolean).join(' · ');
  return el('div', { class: `bub ${message.author_id === me.id ? 'own' : 'oth'}` },
    el('div', { class: 'bn' }, name), el('div', { class: 'bc' }, context),
    el('div', { class: 'bt' }, message.body), el('div', { class: 'bm' }, stamp(message.created_at)));
}

// Returns { node, redraw, focus }. redraw() re-applies the child filter.
export function createBoard({ me, lists }) {
  const isAdmin = me.role === 'admin';
  let messages = [];
  let failed = false;
  // the activity is chosen with buttons (this is a phone app: no drop-down list); 'chosen' holds the activity id
  let chosen = '';
  const activityChoices = el('div', { class: 'choices', role: 'group', 'aria-label': 'חוג' });
  const childLine = el('p', { class: 'cap mut' });
  const text = el('textarea', { id: 'talk-text', class: 'in', rows: '3', maxlength: String(TALK_MAX), placeholder: 'כתבו הודעה (טקסט בלבד)' });
  const note = el('p', { class: 'err', role: 'status' });
  // a round arrow floats at the corner of the text field, like the send button in the chat with Ridi
  const send = el('button', { type: 'submit', class: 'send-fab idle', 'aria-label': 'שליחה' }, icon('arrowup', 24));
  text.addEventListener('input', () => send.classList.toggle('idle', !text.value.trim()));
  const list = el('div', { class: 'talk', 'aria-label': 'הודעות, החדשה ביותר למעלה' });

  const activities = () => {
    if (isAdmin || !me.children.length) return lists.activities.map((a) => a.id);
    return [...new Set(visibleEntries(me.children).map((c) => c.activity_id))];
  };
  const drawForm = () => {
    const ids = activities();
    chosen = ids.includes(chosen) ? chosen : ids[0];
    activityChoices.style.gridTemplateColumns = `repeat(${Math.min(ids.length, 3) || 1}, 1fr)`;
    activityChoices.replaceChildren(...ids.map((id) => el('button', { type: 'button', class: 'choice', 'aria-pressed': String(id === chosen),
      onclick: () => { chosen = id; drawForm(); drawList(); } }, lists.activityName[id] ?? id)));
    const child = isAdmin ? null : visibleEntries(me.children).find((c) => c.activity_id === chosen);
    childLine.textContent = child ? `הילד שיופיע בהודעה: ${child.name}` : '';
  };
  const drawList = () => {
    // two filters work together: the child chosen in the header (what this parent may see), and the activity chosen above the text field (only that activity's messages)
    const mine = messages.filter((m) => relevant(m, me));
    const shown = chosen ? mine.filter((m) => m.activity_id === chosen) : mine;
    list.replaceChildren(...(failed ? [el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון את ההודעות.')]
      : shown.length ? shown.map((m) => bubble(m, me, lists))
        : [el('p', { class: 'mut empty-msg' }, mine.length ? 'אין הודעות בחוג הזה.' : 'עוד אין הודעות. תהיו הראשונים לכתוב.')]));
  };
  const load = async () => {
    try {
      const { data, error } = await client.from('talk_messages').select(COLUMNS).order('created_at', { ascending: false }).limit(100);
      failed = Boolean(error);
      messages = error ? [] : data;
    } catch {
      failed = true;
      messages = [];
    }
    drawList();
  };

  const form = el('form', { class: 'card talkf', novalidate: true },
    el('div', { class: 'field' }, el('label', { for: 'talk-text' }, 'הודעה לקבוצה'), el('div', { class: 'ask-box' }, text, send), note),
    el('div', { class: 'field' }, el('span', { class: 'lbl' }, 'חוג'), activityChoices, childLine));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const body = text.value.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, TALK_MAX);
    if (!body) { note.textContent = 'כתבו הודעה לפני השליחה.'; text.focus(); return; }
    note.textContent = '';
    send.disabled = true;
    send.classList.add('busy');
    const child = isAdmin ? null : visibleEntries(me.children).find((c) => c.activity_id === chosen);
    let saved = false;
    try {
      const { error } = await client.from('talk_messages').insert({
        author_id: me.id, activity_id: chosen, child_id: child?.id ?? null, body,
      });
      saved = !error;
    } catch { /* reported below */ }
    send.disabled = false;
    send.classList.remove('busy');
    if (!saved) { note.textContent = 'השליחה לא הצליחה. נסו שוב.'; return; }
    text.value = '';
    send.classList.add('idle');
    await load();
  });

  drawForm();
  drawList();
  load();
  return {
    node: el('div', { class: 'stack' }, form, el('h2', { class: 'talk-sep' }, el('span', {}, 'הודעות שנשלחו')), list),
    redraw: () => { drawForm(); drawList(); },
    focus: () => { text.scrollIntoView({ block: 'center' }); text.focus(); },
  };
}
