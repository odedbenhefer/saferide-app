// Profile photos (M7, feature 23). A private bucket: <user_id>.jpg. Without such an object the person keeps `photo_path` (the demo images in the repo).
import { client } from './supabase.js';

const cache = new Map(); // user id -> signed address, or null when there is no photo
const KEY = 'saferide.photos';
const TTL = 50 * 60 * 1000; // the addresses are signed for an hour

// The addresses are kept for the visit, so the next screen does not ask again.
try {
  const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  if (saved && Date.now() - saved.at < TTL) for (const [id, url] of Object.entries(saved.map)) cache.set(id, url);
} catch { /* start empty */ }
const remember = () => {
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), map: Object.fromEntries(cache) })); } catch { /* not kept */ }
};
const asking = new Map(); // user id -> the call in flight, so parallel requests ask once

// Puts the address of the stored photo in `photo_path` of each person (an object with an id). A failure changes nothing.
export async function withStoredPhotos(people) {
  const list = people.filter((p) => p?.id);
  const missing = [...new Set(list.map((p) => p.id))].filter((id) => !cache.has(id) && !asking.has(id));
  if (missing.length) {
    const call = (async () => {
      try {
        const { data } = await client.storage.from('avatars').createSignedUrls(missing.map((id) => `${id}.jpg`), 3600);
        for (const row of data ?? []) {
          const id = row.path?.replace(/\.jpg$/, '');
          if (id) cache.set(id, row.signedUrl && !row.error ? row.signedUrl : null);
        }
      } catch { /* the demo photos stay */ }
      for (const id of missing) if (!cache.has(id)) cache.set(id, null);
      remember();
    })();
    for (const id of missing) asking.set(id, call);
    await call;
    for (const id of missing) asking.delete(id);
  }
  await Promise.all(list.map((p) => asking.get(p.id)).filter(Boolean));
  for (const person of list) if (cache.get(person.id)) person.photo_path = cache.get(person.id);
  return people;
}

// Scales the picture so that the long side is at most `max` pixels, and returns a JPEG.
export async function toJpeg(file, max = 1600) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/jpeg', 0.85));
}

// Uploads the photo of the signed-in parent. The policy lets a parent write only the object that carries their own id.
export async function uploadMyPhoto(userId, file) {
  const blob = await toJpeg(file);
  const { error } = await client.storage.from('avatars').upload(`${userId}.jpg`, blob, { upsert: true, contentType: 'image/jpeg' });
  if (error) throw error;
  cache.delete(userId);
  const person = { id: userId, photo_path: null };
  await withStoredPhotos([person]);
  return person.photo_path;
}
