// The loading screen (Ridi and the slogan) is plain HTML in every page, so it shows before any script runs.
// On the first page of a visit it stays at least this long, so the slogan can be read. Later pages replace it as soon as they are ready.
const MIN_MS = 1200;
const KEY = 'saferide.splash';

export async function holdSplash() {
  if (sessionStorage.getItem(KEY)) return;
  const wait = MIN_MS - performance.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  sessionStorage.setItem(KEY, '1');
}

// The login page keeps the splash on top of the form and fades it out.
export function hideSplash(node) {
  if (!node) return;
  node.classList.add('out');
  setTimeout(() => node.remove(), 400);
}
