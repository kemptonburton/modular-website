import { fromHtml } from 'hast-util-from-html';

/** @typedef {{ src: string, alt: string }} ReleaseCover */
/** @typedef {{ component?: string, cover?: string | false, coverAlt?: string, githubRelease?: string, artifacts?: Array<{ id?: string, githubRelease?: string }> }} ReleaseCoverData */

/** Restrict server-side API requests to actual GitHub release URLs. */
export function githubReleaseApiUrl(href) {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.username || url.password || url.port) return null;
    const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/releases\/tag\/(.+)$/);
    if (!match) return null;
    const [, owner, repo, tag] = match;
    if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
    return `https://api.github.com/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(decodeURIComponent(tag))}`;
  } catch { return null; }
}

function imageUrl(value, baseUrl) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, baseUrl);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    // GitHub repository file-view links are pages, not embeddable image files.
    if (url.hostname === 'github.com' && /^\/[^/]+\/[^/]+\/blob\//.test(url.pathname)) {
      url.hostname = 'raw.githubusercontent.com';
      url.pathname = url.pathname.replace('/blob/', '/');
    }
    return url.href;
  } catch { return null; }
}

/** Read only the first usable image, never render GitHub HTML on our pages.
 * @returns {ReleaseCover | null}
 */
export function firstReleaseImage(html, releaseUrl) {
  if (typeof html !== 'string' || !html.trim()) return null;
  const tree = fromHtml(html, { fragment: true });
  const visit = node => {
    if (node.type === 'element' && ['pre', 'code', 'script', 'style'].includes(node.tagName)) return null;
    if (node.type === 'element' && node.tagName === 'img') {
      const src = imageUrl(node.properties?.src, releaseUrl);
      if (src) return { src, alt: typeof node.properties?.alt === 'string' ? node.properties.alt : '' };
    }
    for (const child of node.children ?? []) {
      const found = visit(child);
      if (found) return found;
    }
    return null;
  };
  return visit(tree);
}

/** Share concurrent lookups; callers can optionally cache within a session.
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, cacheTtlMs?: number, timeoutMs?: number }} options
 */
export function createReleaseCoverResolver({ fetchImpl = fetch, now = Date.now, cacheTtlMs = 0, timeoutMs = 5000 } = {}) {
  /** @type {Map<string, { expires: number, result: Promise<ReleaseCover | null> }>} */
  const cache = new Map();
  const inFlight = new Map();
  const fromGitHub = async href => {
    const apiUrl = githubReleaseApiUrl(href);
    if (!apiUrl) return null;
    if (inFlight.has(apiUrl)) return inFlight.get(apiUrl);
    const cached = cache.get(apiUrl);
    if (cached && cached.expires > now()) return cached.result;
    const result = (async () => {
      try {
        const response = await fetchImpl(apiUrl, {
          headers: { Accept: 'application/vnd.github.full+json' },
          cache: 'no-store', signal: AbortSignal.timeout(timeoutMs), redirect: 'error',
        });
        if (!response.ok) return null;
        const release = await response.json();
        if (release.draft) return null;
        return firstReleaseImage(release.body_html, href);
      } catch { return null; }
    })();
    cache.set(apiUrl, { expires: now() + cacheTtlMs, result });
    inFlight.set(apiUrl, result);
    try { return await result; }
    finally { if (inFlight.get(apiUrl) === result) inFlight.delete(apiUrl); }
  };

  /** @param {ReleaseCoverData} data @returns {Promise<ReleaseCover | null>} */
  return async data => {
    if (data.cover === false) return null;
    if (typeof data.cover === 'string') {
      const src = data.cover.startsWith('/') && !data.cover.startsWith('//')
        ? data.cover : imageUrl(data.cover);
      return src ? { src, alt: data.coverAlt ?? '' } : null;
    }
    // An explicit source wins; otherwise prioritize the matching component.
    const artifacts = data.artifacts ?? [];
    const sources = data.githubRelease ? [data.githubRelease] : [
      ...artifacts.filter(artifact => artifact.id === data.component),
      ...artifacts.filter(artifact => artifact.id !== data.component),
    ].map(artifact => artifact.githubRelease).filter(Boolean);
    for (const href of new Set(sources)) {
      const cover = await fromGitHub(href);
      if (cover) return { ...cover, alt: data.coverAlt ?? cover.alt };
    }
    return null;
  };
}

export const resolveReleaseCover = createReleaseCoverResolver();
