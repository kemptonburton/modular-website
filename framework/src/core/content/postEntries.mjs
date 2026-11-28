/**
 * Filter once for every public surface so drafts and future posts stay unpublished.
 * @template {{ id: string, data: { draft: boolean, date: Date } }} T
 * @param {T[]} entries
 * @param {Date} now
 * @returns {T[]}
 */
export function publishedPostEntries(entries, now = new Date()) {
  return entries
    .filter(({ data }) => !data.draft && data.date.getTime() <= now.getTime())
    .sort((a, b) => b.data.date.getTime() - a.data.date.getTime() || a.id.localeCompare(b.id));
}

export function postsUrl(area) { return area ? `/areas/${encodeURIComponent(area)}/posts` : "/posts"; }
export function postUrl(id, area) { return `${postsUrl(area)}/${encodeURIComponent(id)}`; }
export function postFileTitle(filePath) {
  return filePath.replace(/\\/g, "/").split("/").pop().replace(/\.md$/i, "");
}

export function postFileId(filePath, slug) {
  const id = slug ?? postFileTitle(filePath).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    throw new Error(`Post ${filePath} needs a slug containing lowercase letters, numbers, and hyphens.`);
  }
  return id;
}
export function formatPostDate(date) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(date);
}
