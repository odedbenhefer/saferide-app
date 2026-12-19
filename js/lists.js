// The two closed lists that ship with the site.
const load = async (path) => (await fetch(path)).json();

export async function loadLists() {
  const [activities, areas] = await Promise.all([load('data/activities.json'), load('data/areas.json')]);
  const byId = (list) => Object.fromEntries(list.map((item) => [item.id, item.name]));
  return { activities, areas, activityName: byId(activities), areaName: byId(areas) };
}
