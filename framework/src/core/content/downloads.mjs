/** @typedef {{id: string, name: string, group: string, description: string, tagPrefix?: string, sourceArchives?: boolean, docsHref?: string}} ArtifactDefinition */
/** @typedef {{name: string, url: string, size: number | null}} DownloadAsset */
/** @typedef {{version: string, href: string, prerelease: boolean, publishedAt?: string, assets: DownloadAsset[]}} DownloadVersion */
/** @typedef {ArtifactDefinition & {versions: DownloadVersion[]}} DownloadArtifact */
/** @typedef {{repository: string, githubHref: string, artifacts: ArtifactDefinition[]}} DownloadSource */
/** @typedef {{status: 'ready' | 'unavailable', catalog: DownloadArtifact[], generatedAt?: string, source: 'published' | 'bundled' | 'saved' | 'none'}} DownloadResult */

/** Published GitHub assets and opt-in source archives; never infer a download URL.
 * @param {any[]} releases
 * @param {ArtifactDefinition[]} artifacts
 * @param {string} repositoryUrl
 * @returns {DownloadArtifact[]}
 */
export function downloadCatalog(releases, artifacts, repositoryUrl) {
  const repository = new URL(repositoryUrl);
  const repositoryPath = repository.pathname.replace(/\/releases\/?$/, '').replace(/\/$/, '');
  const safeUrl = (value, prefix) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === repository.hostname && !url.username && !url.password && !url.port
        && url.pathname.startsWith(`${repositoryPath}/releases/${prefix}/`) ? url.href : null;
    } catch { return null; }
  };
  return artifacts.flatMap(artifact => {
    const versions = releases.flatMap(release => {
      if (release.draft || typeof release.tag_name !== 'string') return [];
      const prefix = artifact.tagPrefix ?? `${artifact.id}-v`;
      if (!release.tag_name.startsWith(prefix)) return [];
      const version = release.tag_name.slice(prefix.length);
      const href = safeUrl(release.html_url, 'tag');
      if (!href || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(version)) return [];
      const assets = (Array.isArray(release.assets) ? release.assets : []).flatMap(asset => {
        // Operational release metadata stays on GitHub, outside the package buttons.
        if (typeof asset.name !== 'string' || asset.name.toLowerCase() === 'plugin.json' || /^(?:release[-_]manifest(?:[-_.]|$)|(?:sha(?:1|224|256|384|512)?sums?|md5sums?|checksums?)(?:[-_.]|$))/i.test(asset.name)
          || /\.(?:sha(?:1|224|256|384|512)|md5)(?:\.(?:txt|asc|sig))?$/i.test(asset.name)) return [];
        const url = safeUrl(asset.browser_download_url, 'download');
        return url && typeof asset.name === 'string' && asset.state === 'uploaded'
          ? [{ name: asset.name, url, size: Number.isFinite(asset.size) && asset.size >= 0 ? asset.size : null }] : [];
      });
      if (artifact.sourceArchives) {
        for (const [field, format, name] of [['zipball_url', 'zipball', 'Source code (ZIP)'], ['tarball_url', 'tarball', 'Source code (tar.gz)']]) {
          try {
            const url = new URL(release[field]);
            if (url.origin === 'https://api.github.com' && !url.username && !url.password
              && url.pathname === `/repos${repositoryPath}/${format}/${encodeURIComponent(release.tag_name)}` && !url.search && !url.hash) {
              // GitHub's published source archive is also available directly;
              // clicking it should not spend the visitor's REST API quota.
              const extension = format === 'zipball' ? 'zip' : 'tar.gz';
              assets.push({ name, url: `https://github.com${repositoryPath}/archive/refs/tags/${encodeURIComponent(release.tag_name)}.${extension}`, size: null });
            }
          } catch { /* An absent or malformed archive is not a download. */ }
        }
      }
      if (!assets.length) return [];
      return [{ version, href, prerelease: Boolean(release.prerelease), publishedAt: release.published_at, assets }];
    }).sort((left, right) => compareVersions(right.version, left.version));
    return versions.length ? [{ ...artifact, versions }] : [];
  });
}

/** SemVer precedence, including numeric prerelease identifiers. */
export function compareVersions(left, right) {
  const parse = value => {
    const [core, prerelease] = value.split('+')[0].split(/-(.*)/s);
    return { core: core.split('.').map(Number), prerelease: prerelease?.split('.') };
  };
  const a = parse(left), b = parse(right);
  for (let i = 0; i < 3; i++) if (a.core[i] !== b.core[i]) return a.core[i] < b.core[i] ? -1 : 1;
  if (!a.prerelease || !b.prerelease) return a.prerelease === b.prerelease ? 0 : a.prerelease ? -1 : 1;
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i], y = b.prerelease[i];
    if (x === y) continue;
    if (x === undefined || y === undefined) return x === undefined ? -1 : 1;
    const xn = /^\d+$/.test(x), yn = /^\d+$/.test(y);
    if (xn && yn) return BigInt(x) < BigInt(y) ? -1 : 1;
    if (xn !== yn) return xn ? -1 : 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export function formatDownloadSize(bytes) {
  if (bytes === null) return '';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Validate the whole document before replacing any displayed downloads.
 * Links still pass through the same per-repository URL and asset checks.
 * @param {any} document
 * @param {DownloadSource[]} sources
 */
export function catalogDownloads(document, sources) {
  if (document?.schemaVersion !== 1 || typeof document.generatedAt !== 'string' || !Number.isFinite(Date.parse(document.generatedAt))
    || !document.repositories || typeof document.repositories !== 'object'
    || sources.some(source => !Array.isArray(document.repositories[source.repository]))) throw new Error('Invalid or incomplete downloads catalog.');
  return sources.flatMap(source => downloadCatalog(document.repositories[source.repository], source.artifacts, source.githubHref));
}

/** One CDN-cached JSON request per visit; never query the GitHub releases API.
 * @returns {(url: string, sources: DownloadSource[], fallbackUrl?: string) => Promise<DownloadResult>}
 */
export function createDownloadLoader({fetchImpl = fetch, storage = undefined} = {}) {
  const pending = new Map();
  const saved = new Map();
  return async (url, sources, fallbackUrl = '') => {
    const key = `downloads:catalog:v1:${url}`;
    const requestKey = JSON.stringify([url, fallbackUrl, sources]);
    let request = pending.get(requestKey);
    if (!request) {
      request = (async () => {
        const fetchCatalog = async target => {
          const response = await fetchImpl(target, {cache: 'default', signal: AbortSignal.timeout(8000)});
          if (!response.ok) throw new Error('Downloads catalog is unavailable.');
          const document = await response.json();
          const catalog = catalogDownloads(document, sources);
          return {document, catalog};
        };
        try {
          const {document, catalog} = await fetchCatalog(url);
          saved.set(key, document);
          try { storage?.setItem(key, JSON.stringify(document)); } catch { /* Optional offline fallback. */ }
          return {status: 'ready', catalog, generatedAt: document.generatedAt, source: 'published'};
        } catch {
          const candidates = [];
          let snapshot = saved.get(key);
          try { snapshot = JSON.parse(storage?.getItem(key) || 'null') ?? snapshot; } catch { /* Storage may be disabled. */ }
          try {
            if (snapshot) candidates.push({status: 'unavailable', catalog: catalogDownloads(snapshot, sources), generatedAt: snapshot.generatedAt, source: 'saved'});
          } catch { /* An older or malformed snapshot is not a usable fallback. */ }
          if (fallbackUrl) {
            try {
              const {document, catalog} = await fetchCatalog(fallbackUrl);
              candidates.push({status: 'unavailable', catalog, generatedAt: document.generatedAt, source: 'bundled'});
            } catch { /* Keep any previously validated catalog. */ }
          }
          return candidates.sort((a, b) => Date.parse(b.generatedAt) - Date.parse(a.generatedAt))[0]
            ?? {status: 'unavailable', catalog: [], source: 'none'};
        }
      })();
      pending.set(requestKey, request);
    }
    try { return await request; }
    finally { if (pending.get(requestKey) === request) pending.delete(requestKey); }
  };
}

export const loadDownloads = createDownloadLoader({storage: {
  getItem: key => globalThis.localStorage?.getItem(key),
  setItem: (key, value) => globalThis.localStorage?.setItem(key, value),
}});
