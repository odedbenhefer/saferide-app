// Sign-in state and routing by role. The real protection is the database policies, not these redirects.
import { client } from './supabase.js';
import { holdSplash } from './splash.js';
import { showEarlyNav } from './early-nav.js';

// set after a successful check: the next page draws the bottom bar at once instead of waiting for the check
const SIGNED_IN = 'saferide.in';
const PAGES = { admin: 'admin.html', child: 'child.html', parent: 'home.html' };
// phone is not readable from the browser, so the columns are listed one by one.
export const PARENT_COLUMNS = 'id,full_name,photo_path,activity_id,role,child_refs,can_drive,license_status,insurance_status,background_status,verified_at,children';

function go(page) {
  location.replace(page);
  return new Promise(() => {}); // the caller stops here while the browser navigates
}

async function loadMe(userId) {
  const { data, error } = await client.from('parents').select(PARENT_COLUMNS).eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

async function currentUser() {
  const { data } = await client.auth.getSession();
  return data.session?.user ?? null;
}

export async function signOut() {
  sessionStorage.removeItem('saferide.child');
  sessionStorage.removeItem('saferide.photos');
  sessionStorage.removeItem('saferide.badge');
  sessionStorage.removeItem(SIGNED_IN);
  await client.auth.signOut();
  await go('index.html');
}

// Every page except the sign-in page starts here.
export async function requireSession(role) {
  if (sessionStorage.getItem(SIGNED_IN)) showEarlyNav(role);
  const user = await currentUser();
  if (!user) return go('index.html');
  const me = await loadMe(user.id);
  if (!me) {
    await client.auth.signOut();
    return go('index.html?setup=1');
  }
  if (me.role !== role) return go(PAGES[me.role]);
  sessionStorage.setItem(SIGNED_IN, '1');
  showEarlyNav(role); // first page of a visit: the bar shows once the check passed
  await holdSplash();
  return me;
}

// Sends a signed-in user to the page of their role.
export async function goHomeIfSignedIn() {
  const user = await currentUser();
  if (!user) return;
  const me = await loadMe(user.id);
  if (!me) {
    await client.auth.signOut();
    throw new Error('no profile');
  }
  await go(PAGES[me.role]);
}
