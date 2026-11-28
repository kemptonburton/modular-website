import type { CollectionEntry } from "astro:content";
import { entrySlug, prettyDocTitle, slugifySegment } from "@/lib/content";
import siteConfig, { getAreaConfig } from "@/core/config/site";

export interface AreaRef {
  area: string;
  category: string;
  relativePath: string;
  slug: string;
}

export function getAreas(category?: string) {
  return (siteConfig.areas ?? []).filter((area) => !category || area.category === category);
}

export function getAreaCategories() {
  return siteConfig.categories ?? [];
}

export function getAreaCategory(category: string) {
  return getAreaCategories().find((item) => item.id === category);
}

export function areaCategoryUrl(category: string) {
  return `/areas/${category}`;
}

export function areaAssetId(area: string) {
  return `${getAreaConfig(area)?.root ?? `areas/${area}`}/index`;
}

export function parseAreaId(id: string): AreaRef | null {
  const normalized = id.replace(/\.mdx?$/, "");
  const parts = normalized.split("/");
  if (parts.length < 4 || parts[0] !== "area-categories") {
    return null;
  }

  const [, category, area, ...rest] = parts;
  if (!area || rest.length === 0) {
    return null;
  }

  const slug = rest
    .map((segment, index) => {
      if (index === rest.length - 1 && /^index$/i.test(segment)) {
        return "";
      }
      return slugifySegment(segment);
    })
    .filter(Boolean)
    .join("/");

  return {
    area,
    category,
    relativePath: rest.join("/"),
    slug,
  };
}

export function getAreaEntries(entries: CollectionEntry<"areas">[], area: string) {
  return entries
    .map((entry) => ({ entry, ref: parseAreaId(entry.id) }))
    .filter((item): item is { entry: CollectionEntry<"areas">; ref: AreaRef } => item.ref !== null && item.ref.area === area)
    .sort((left, right) => {
      if (left.entry.data.order !== right.entry.data.order) {
        return (left.entry.data.order ?? 0) - (right.entry.data.order ?? 0);
      }
      return prettyDocTitle(left.entry.id, left.entry.data.title).localeCompare(
        prettyDocTitle(right.entry.id, right.entry.data.title),
      );
    });
}

export function getAreaEntry(entries: CollectionEntry<"areas">[], area: string, slug: string) {
  return getAreaEntries(entries, area).find((item) => item.ref.slug === slug);
}

export function areaTitle(entry: CollectionEntry<"areas">) {
  return prettyDocTitle(entry.id, entry.data.title);
}

export function areaUrl(area: string, slug = "") {
  const base = getAreaConfig(area)?.header?.href ?? `/areas/${area}`;
  return slug ? `${base.replace(/\/$/, "")}/${slug}` : base;
}

export function getAreaEntrySlug(area: string) {
  return getAreaConfig(area)?.entrySlug?.replace(/^\/+|\/+$/g, "") ?? "";
}

export function getAreaLandingUrl(area: string) {
  const config = getAreaConfig(area);
  if (config?.entry === "document" && getAreaEntrySlug(area)) {
    return areaUrl(area, getAreaEntrySlug(area));
  }

  return areaUrl(area);
}

export function areaFallbackTitle(area: string) {
  return getAreaConfig(area)?.title ?? entrySlug(area);
}
