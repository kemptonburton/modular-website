import type { CollectionEntry } from "astro:content";

export function entrySlug(id: string) {
  return id.replace(/\.mdx?$/, "").replace(/\/index$/, "");
}

export function slugifySegment(segment: string) {
  return segment
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const contentAssetUrls = import.meta.glob<string>("/resources/**/*", {
  eager: true,
  import: "default",
  query: "?url",
});

export function contentAssetUrl(collection: string, id: string, relativePath?: string) {
  if (!relativePath) {
    return undefined;
  }

  if (/^(https?:)?\/\//.test(relativePath) || relativePath.startsWith("/")) {
    return relativePath;
  }

  const entryFolder = entrySlug(id);
  const assetPath = relativePath.replace(/^\.\//, "");
  const resourceFolder = entryFolder === collection || entryFolder.startsWith(`${collection}/`) || entryFolder.startsWith("area-categories/")
    ? entryFolder
    : `${collection}/${entryFolder}`;
  const key = `/resources/${resourceFolder}/${assetPath}`;

  return contentAssetUrls[key] ?? relativePath;
}

export function byDateDesc<T extends { data: { date: Date } }>(a: T, b: T) {
  return b.data.date.getTime() - a.data.date.getTime();
}

export function byFeaturedThenDate<T extends { data: { featured: boolean; date: Date } }>(
  a: T,
  b: T,
) {
  if (a.data.featured !== b.data.featured) {
    return a.data.featured ? -1 : 1;
  }

  return byDateDesc(a, b);
}

export function prettyDocTitle(id: string, title?: string) {
  if (title) {
    return title;
  }

  const filename = entrySlug(id).split("/").pop() ?? "Documentation";

  if (/^readme$/i.test(filename)) {
    return "Documentation";
  }

  return filename
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function byDocOrder(
  a: CollectionEntry<"docs">,
  b: CollectionEntry<"docs">,
) {
  if (a.data.order !== b.data.order) {
    return a.data.order - b.data.order;
  }

  return prettyDocTitle(a.id, a.data.title).localeCompare(prettyDocTitle(b.id, b.data.title));
}
