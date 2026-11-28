/**
 * @typedef {{docset: string, version: string, category: string, slug: string}} DocParams
 * @typedef {{href: string, sections: Record<string, string>}} DocRedirect
 * @typedef {{from: string, to: string, sections?: Record<string, string>}} RedirectRule
 */

/**
 * Add aliases only to current docs, without replacing a real or historical page.
 * @param {Array<{params: DocParams}>} paths
 * @param {Record<string, RedirectRule[]>} rules
 * @param {(docset: string, version: string, reference: string) => {params: DocParams, href: string}} resolvePath
 */
export function createDocRedirectPaths(paths, rules, resolvePath) {
  const key = (params) => JSON.stringify([params.docset, params.version, params.category, params.slug]);
  const occupied = new Set(paths.map((entry) => key(entry.params)));
  /** @type {Array<{params: DocParams, props: {legacyRedirect: DocRedirect}}>} */
  const aliases = [];
  for (const [docset, entries] of Object.entries(rules)) {
    for (const entry of entries) {
      const source = resolvePath(docset, "current", entry.from);
      const target = resolvePath(docset, "current", entry.to);
      if (occupied.has(key(source.params)) || !occupied.has(key(target.params))) continue;
      /** @type {Record<string, string>} */
      const sections = {};
      for (const [anchor, destination] of Object.entries(entry.sections ?? {})) {
        const section = resolvePath(docset, "current", destination);
        if (!occupied.has(key(section.params))) {
          throw new Error(`Missing documentation redirect target: ${destination}`);
        }
        sections[anchor] = section.href;
      }
      aliases.push({ params: source.params, props: { legacyRedirect: { href: target.href, sections } } });
    }
  }
  return aliases;
}

/**
 * Fragments are browser-only; route a known old section to its new owner.
 * @param {DocRedirect} redirect
 * @param {string} hash
 */
export function resolveDocRedirect(redirect, hash = "") {
  let anchor = hash.replace(/^#/, "");
  try { anchor = decodeURIComponent(anchor); } catch { /* Keep malformed fragments as supplied. */ }
  const target = Object.hasOwn(redirect.sections, anchor) ? redirect.sections[anchor] : undefined;
  return target ?? (redirect.href + (hash && !redirect.href.includes("#") ? hash : ""));
}
