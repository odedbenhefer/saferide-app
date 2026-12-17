// M1 status page: shows that the site, the functions and Supabase talk to each other.
import { client } from '../supabase.js';
import { callApi } from '../api.js';
import { API_BASE } from '../config.js';

function show(id, ok, text) {
  const item = document.getElementById(id);
  item.dataset.state = ok ? 'ok' : 'bad';
  item.querySelector('span').textContent = text;
}

async function check(id, path, describe) {
  if (!API_BASE) return show(id, false, 'עדיין לא הוגדרה כתובת השרת');
  try {
    const data = await callApi(path);
    show(id, data.ok, data.ok ? describe(data) : data.message);
  } catch {
    show(id, false, 'אין תשובה מהשרת');
  }
}

show('client', Boolean(client), client ? 'נוצר חיבור' : 'עדיין לא הוגדר פרויקט');
check('ask', '/api/ask', (d) => `${d.message} · ${d.today}`);
check('decide', '/api/decide', (d) => (d.testRowRead ? 'קראה שורה ממסד הנתונים' : 'אין שורת בדיקה'));
