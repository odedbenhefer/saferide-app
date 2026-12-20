import { client } from '../supabase.js';
import { goHomeIfSignedIn } from '../auth.js';
import { ridi } from '../dom.js';
import { holdSplash, hideSplash } from '../splash.js';

document.getElementById('mascot').append(ridi(96));

const form = document.getElementById('login');
const message = document.getElementById('error');
const button = form.querySelector('button');
const NOT_SET_UP = 'החשבון עוד לא הוגדר. פנו למנהל החוג.';

async function enter() {
  try {
    await goHomeIfSignedIn();
  } catch (error) {
    message.textContent = error.message === 'no profile' ? NOT_SET_UP : 'לא הצלחנו להתחבר. נסו שוב.';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.textContent = '';
  button.disabled = true;
  button.textContent = 'נכנסים…';
  try {
    const { error } = await client.auth.signInWithPassword({ email: form.email.value.trim(), password: form.password.value });
    if (error) message.textContent = error.status === 400 ? 'אימייל או סיסמה שגויים.' : 'לא הצלחנו להתחבר. נסו שוב.';
    else await enter();
  } catch {
    message.textContent = 'לא הצלחנו להתחבר. נסו שוב.';
  }
  button.disabled = false;
  button.textContent = 'כניסה';
});

if (new URLSearchParams(location.search).has('setup')) message.textContent = NOT_SET_UP;
else enter();

holdSplash().then(() => hideSplash(document.getElementById('splash')));
