const slugify = value => value.trim().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const decode = value => { try { return decodeURIComponent(value); } catch { return value; } };

/** Resolve note links using the logical version, including inherited snapshot pages. */
export function normalizeDocsMarkdownLink(href, sourceDocPath) {
  const raw = String(href ?? '').trim();
  if (!raw || raw.startsWith('#') || /^(?:[a-z][\w+.-]*:|\/\/)/i.test(raw)) return null;
  const index = raw.search(/[?#]/);
  const pathname = decode(index < 0 ? raw : raw.slice(0, index));
  const suffix = index < 0 ? '' : raw.slice(index);
  let target = raw;
  if (!raw.startsWith('/') && /\.mdx?$/i.test(pathname)) {
    const parts = String(sourceDocPath).replace(/\\/g, '/').split('/');
    if (parts[0] !== 'docs' || parts[2] !== 'versions' || parts.length < 6) return null;
    parts.pop();
    for (const part of pathname.split('/')) {
      if (part === '..') parts.pop();
      else if (part && part !== '.') parts.push(part);
    }
    if (parts[0] !== 'docs' || parts[2] !== 'versions' || parts.length < 5) return null;
    const [, docset, , version, category, ...rest] = parts;
    const slugs = rest.map((part, i) => i === rest.length - 1 && /^readme\.mdx?$/i.test(part) ? '' : slugify(part.replace(/\.mdx?$/i, ''))).filter(Boolean);
    target = `/docs/${docset}/${version}/${category}${slugs.length ? '/' + slugs.join('/') : ''}${suffix}`;
  }

  return target === raw ? null : target;
}

/** Preserve Astro image placeholders and the rest of the rendered HTML verbatim. */
export function rewriteDocsHtmlLinks(html, sourceDocPath) {
  return html.replace(/\bhref="([^"]*)"/g, (attribute, href) => {
    const next = normalizeDocsMarkdownLink(href, sourceDocPath);
    return next ? `href="${next.replace(/"/g, '&quot;')}"` : attribute;
  });
}
