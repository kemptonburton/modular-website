import { publishedPostEntries, postUrl } from './postEntries.mjs';

/** @typedef {import('astro:content').CollectionEntry<'posts'>} PostEntry */
/** @typedef {import('astro:content').CollectionEntry<'releases'>} ReleaseEntry */
/** @typedef {{id: string, title: string, summary: string, date: Date, href: string, area?: string}} UpdateBase */
/** @typedef {UpdateBase & ({kind: 'post', post: PostEntry} | {kind: 'release', release: ReleaseEntry})} UpdateEntry */

/** A shared, chronological feed of authored posts and release announcements.
 * Component package histories stay on releases/downloads rather than filling the news feed.
 * @param {PostEntry[]} posts
 * @param {ReleaseEntry[]} releases
 * @param {{area?: string, releaseArea?: string, releaseComponent?: string, now?: Date}} options
 * @returns {UpdateEntry[]}
 */
export function publishedUpdateEntries(posts, releases, {area, releaseArea, releaseComponent = releaseArea, now = new Date()} = {}) {
  /** @type {UpdateEntry[]} */
  const entries = publishedPostEntries(posts, now).map(post => ({
    kind: 'post', id: `post:${post.id}`, title: post.data.title, summary: post.data.summary,
    date: post.data.date, href: postUrl(post.id, post.data.area), area: post.data.area, post,
  }));
  for (const release of releases) {
    const [component, version, extra] = release.id.replace(/\.mdx?$/, '').split('/');
    if (extra !== undefined || component !== releaseComponent || !version || release.data.component !== releaseComponent
      || release.data.draft === true || release.data.publishedAt.getTime() > now.getTime()) continue;
    entries.push({kind: 'release', id: `release:${release.id}`, title: release.data.title, summary: release.data.summary,
      date: release.data.publishedAt, href: `/releases/${component}/${encodeURIComponent(version)}`, area: releaseArea, release});
  }
  return entries.filter(entry => !area || entry.area === area)
    .sort((a, b) => b.date.getTime() - a.date.getTime() || a.id.localeCompare(b.id));
}
