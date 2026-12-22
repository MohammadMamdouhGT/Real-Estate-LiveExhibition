export function profileFor(site) {
  return site.profile;
}
export function projectsFor(site) {
  return site.projects;
}
const pending = new WeakMap();
export async function ensurePhotos(project) {
  if (!project?.extra) return;
  if (!pending.has(project)) {
    const load = async () => {
      try {
        const res = await fetch(project.extra);
        if (!res.ok) {
          if ([401, 403].includes(res.status)) window.dispatchEvent(new Event('expired'));
          return;
        }
        const { photo } = await res.json();
        if (photo && !project.photos.includes(photo)) project.photos.push(photo);
        project.cover ||= photo || '';
      } catch {
        // Keep the catalogue's photos if unit enrichment is unavailable.
      } finally {
        project.extra = null;
      }
    };
    pending.set(project, load());
  }
  await pending.get(project);
}
