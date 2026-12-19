// A parent's children, grouped by name (one child can be in several activities), and the child filter.
const KEY = 'saferide.child';

export function distinctChildren(children) {
  const byName = new Map();
  for (const child of children) byName.set(child.name, [...(byName.get(child.name) ?? []), child]);
  return [...byName].map(([name, entries]) => ({ name, first: name.split(' ')[0], entries }));
}

export const selectedChild = () => sessionStorage.getItem(KEY) ?? 'all';
export const setSelectedChild = (name) => sessionStorage.setItem(KEY, name);
export const clearSelectedChild = () => sessionStorage.removeItem(KEY);

// The entries the screens work on: all children, or the one chosen in the filter.
export function visibleEntries(children) {
  const chosen = selectedChild();
  const picked = children.filter((child) => child.name === chosen);
  return picked.length ? picked : children; // a leftover choice that is not this user's child shows everything
}
