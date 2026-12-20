// The contact details of the signed-in user and the form that edits them (the profile screens).
// The browser cannot read the phone or update `parents` directly: it asks the two database functions in db/profile.sql.
import { el, icon } from './dom.js';
import { client } from './supabase.js';
import { distinctChildren, clearSelectedChild } from './children.js';

const SAVED = 'saferide.saved';

export async function loadPhone() {
  const { data, error } = await client.rpc('get_my_phone');
  if (error) throw error;
  return data ?? '';
}

// The pick-up addresses of my children: { child_id: address }. The database lets a parent read only their own rows (db/trip.sql).
export async function loadAddresses() {
  const { data, error } = await client.from('child_addresses').select('child_id,address');
  if (error) throw error;
  return Object.fromEntries(data.map((row) => [row.child_id, row.address]));
}

// "The details were saved" is shown once, after the page reloads with the new data.
export function takeSavedNotice() {
  if (!sessionStorage.getItem(SAVED)) return null;
  sessionStorage.removeItem(SAVED);
  return el('p', { class: 'notice ok', role: 'status' }, 'הפרטים נשמרו.');
}

export const detailRow = (iconName, text, muted = false) => el('div', { class: `detail${muted ? ' mut' : ''}` }, icon(iconName, 18), el('span', {}, text));

// phone: the number, '' when none, or null when it could not be loaded.
export function contactCard(phone, onEdit) {
  return el('section', { class: 'card' },
    el('div', { class: 'row', style: 'justify-content:space-between' },
      el('h2', { class: 't3' }, 'פרטי קשר'),
      el('button', { type: 'button', class: 'btn secondary sm', onclick: onEdit }, icon('edit', 16), 'עריכה')),
    phone === null ? el('p', { class: 'bsm err' }, 'לא הצלחנו לטעון את מספר הטלפון.')
      : detailRow('phone', phone || 'לא הוזן מספר טלפון', !phone));
}

// The edit form: full name, phone, and the name of every child. Only these can change here.
export function editCard(me, phone, activityName, onCancel, addresses = {}) {
  const kids = distinctChildren(me.children ?? []);
  const field = (id, label, control) => el('div', { class: 'field' }, el('label', { for: id }, label), control);
  const name = el('input', { class: 'in', id: 'ed-name', value: me.full_name, maxlength: '60', autocomplete: 'name', required: true });
  const tel = el('input', { class: 'in', id: 'ed-phone', type: 'tel', value: phone ?? '', maxlength: '20', autocomplete: 'tel', dir: 'ltr', inputmode: 'tel' });
  const kidInputs = kids.map((kid, index) => el('input', { class: 'in', id: `ed-kid-${index}`, value: kid.name, maxlength: '40', required: true }));
  // one pick-up address per child (the same for every activity of that child)
  const addrInputs = kids.map((kid, index) => el('input', { class: 'in', id: `ed-addr-${index}`, value: kid.entries.map((c) => addresses[c.id]).find(Boolean) ?? '', maxlength: '120',
    autocomplete: 'street-address', placeholder: 'רחוב ומספר, יישוב' }));
  const message = el('p', { class: 'err', role: 'alert' });
  const save = el('button', { type: 'submit', class: 'btn primary' }, 'שמירה');
  const form = el('form', { class: 'card', novalidate: true, 'aria-label': 'עריכת פרטים' },
    el('h2', { class: 't3' }, 'עריכת פרטים'),
    field('ed-name', 'שם מלא', name),
    field('ed-phone', 'טלפון', tel),
    ...kids.flatMap((kid, index) => [
      field(`ed-kid-${index}`, `שם הילד/ה · ${kid.entries.map((c) => activityName[c.activity_id] ?? c.activity_id).join(', ')}`, kidInputs[index]),
      ...(me.role === 'parent' ? [field(`ed-addr-${index}`, `כתובת איסוף והורדה של ${kid.first}`, addrInputs[index])] : []),
    ]),
    message,
    el('div', { class: 'row' }, save, el('button', { type: 'button', class: 'btn secondary', onclick: onCancel }, 'ביטול')));

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    message.textContent = '';
    const fullName = name.value.trim();
    const phoneValue = tel.value.trim();
    const names = kidInputs.map((input) => input.value.trim());
    if (fullName.length < 2) { message.textContent = 'כתבו שם מלא.'; name.focus(); return; }
    if (phoneValue && !/^[0-9+() -]{7,20}$/.test(phoneValue)) { message.textContent = 'מספר הטלפון לא תקין. אפשר ספרות, מקף וסימן +.'; tel.focus(); return; }
    const addrValues = addrInputs.map((input) => input.value.trim());
    const badAddr = addrValues.findIndex((value) => value && (value.length < 3 || value.length > 120));
    if (badAddr >= 0) { message.textContent = 'הכתובת קצרה מדי. כתבו רחוב, מספר ויישוב.'; addrInputs[badAddr].focus(); return; }
    const emptyKid = names.findIndex((value) => !value);
    if (emptyKid >= 0) { message.textContent = 'כתבו שם לכל ילד.'; kidInputs[emptyKid].focus(); return; }
    // every entry of a child (one per activity) gets the new name
    const children = (me.children ?? []).map((child) => ({ ...child, name: names[kids.findIndex((kid) => kid.name === child.name)] }));
    save.disabled = true;
    message.className = 'bsm';
    message.textContent = 'שומרים…';
    const { error } = await client.rpc('update_my_profile', { p_name: fullName, p_phone: phoneValue, p_children: me.role === 'parent' ? children : null });
    if (error) {
      save.disabled = false;
      message.className = 'err';
      message.textContent = 'השמירה לא הצליחה. בדקו את הפרטים ונסו שוב.';
      return;
    }
    if (me.role === 'parent') {
      const items = kids.flatMap((kid, index) => kid.entries.map((c) => ({ child_id: c.id, address: addrValues[index] })));
      const { error: addressError } = await client.rpc('set_child_addresses', { p_items: items });
      if (addressError) {
        save.disabled = false;
        message.className = 'err';
        message.textContent = 'הפרטים נשמרו, אבל הכתובת לא. נסו שוב.';
        return;
      }
    }
    sessionStorage.setItem(SAVED, '1');
    clearSelectedChild();
    location.reload();
  });
  return form;
}
