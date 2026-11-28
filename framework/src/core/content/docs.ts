import type { CollectionEntry } from "astro:content";
import { prettyDocTitle, slugifySegment } from "@/lib/content";
import siteConfig, { getDocsetConfig } from "@/core/config/site";

export interface DocRef {
  docset: string;
  version: string;
  category: string;
  relativePath: string;
  slug: string;
}

export interface DocTreeLeaf {
  kind: "doc";
  title: string;
  href: string;
  slug: string;
  order: number;
  status?: "coming-soon";
}

export interface DocTreeGroup {
  kind: "group";
  title: string;
  items: DocTreeItem[];
}

export type DocTreeItem = DocTreeLeaf | DocTreeGroup;

export interface DocNavSection {
  category: string;
  title: string;
  href: string;
  isActive: boolean;
  items: DocTreeItem[];
}

export function parseDocId(id: string): DocRef | null {
  const normalized = id.replace(/\.mdx?$/, "");
  const parts = normalized.split("/");
  if (parts.length < 6 || parts[0] !== "docs" || parts[2] !== "versions") {
    return null;
  }

  const [, docset, , version, category, ...rest] = parts;
  if (!docset || !version || !category || rest.length === 0) {
    return null;
  }

  const relativePath = rest.join("/");
  const slug = rest
    .map((segment, index) => {
      if (index === rest.length - 1 && /^readme$/i.test(segment)) {
        return "";
      }
      return slugifySegment(segment);
    })
    .filter(Boolean)
    .join("/");

  return {
    docset,
    version,
    category,
    relativePath,
    slug,
  };
}

export function getDocsets() {
  return siteConfig.docs ?? [];
}

export function getDocCategories(docs: CollectionEntry<"docs">[], docset: string, version?: string) {
  const categories = Array.from(new Set(
    docs
      .map((doc) => parseDocId(doc.id))
      .filter((ref): ref is DocRef => ref !== null)
      .filter((ref) => ref.docset === docset)
      .filter((ref) => !version || ref.version === version)
      .map((ref) => ref.category),
  ));

  return sortLabels(categories, getDocsetConfig(docset)?.navigation?.sections);
}

export function sortVersions(left: string, right: string) {
  if (left === "current" || right === "current") return left === right ? 0 : left === "current" ? -1 : 1;
  return right.localeCompare(left, undefined, { numeric: true, sensitivity: "base" });
}

export function getDocs(
  docs: CollectionEntry<"docs">[],
  docset: string,
  category: string,
  version: string,
) {
  return docs
    .map((doc) => ({ doc, ref: parseDocId(doc.id) }))
    .filter((entry): entry is { doc: CollectionEntry<"docs">; ref: DocRef } => entry.ref !== null)
    .filter((entry) => (
      entry.ref.docset === docset
      && entry.ref.category === category
      && entry.ref.version === version
      && entry.ref.slug.length > 0
    ))
    .sort((left, right) => {
      if (left.doc.data.order !== right.doc.data.order) {
        return left.doc.data.order - right.doc.data.order;
      }
      return prettyDocTitle(left.doc.id, left.doc.data.title).localeCompare(
        prettyDocTitle(right.doc.id, right.doc.data.title),
      );
    });
}

export function getDocVersions(docs: CollectionEntry<"docs">[], docset: string) {
  return Array.from(new Set(
    docs
      .map((doc) => parseDocId(doc.id))
      .filter((ref): ref is DocRef => ref !== null)
      .filter((ref) => ref.docset === docset)
      .map((ref) => ref.version),
  )).sort(sortVersions);
}

export function getCurrentDocVersion(docset: string, versions: string[]) {
  if (versions.includes("current")) return "current";
  const configuredVersion = getDocsetConfig(docset)?.currentVersion;
  if (configuredVersion && configuredVersion !== "auto" && versions.includes(configuredVersion)) {
    return configuredVersion;
  }

  return versions[0] ?? "";
}

export function getDocsVersionDisplayLabel(version: string) {
  return version === "current" ? "Current" : version;
}

export function buildDocsVersionOptions(
  versions: string[],
  getHref: (version: string) => string,
) {
  return versions.map((version) => ({
    label: getDocsVersionDisplayLabel(version),
    href: getHref(version),
  }));
}

export function prettyCategoryName(category: string) {
  return category;
}

function prettyFolderTitle(segment: string) {
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

export function buildDocUrl(docset: string, version: string, category: string, slug: string) {
  return `/docs/${docset}/${version}/${category}/${slug}`;
}

export function buildCategoryUrl(docset: string, version: string, category: string) {
  return `/docs/${docset}/${version}/${category}`;
}

export function buildDocsetUrl(docset: string) {
  return `/docs/${docset}`;
}

function normalizeDocPath(value: string) {
  return value
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .replace(/\.mdx?$/i, "")
    .toLocaleLowerCase();
}

function getConfiguredIndex(label: string, configuredOrder?: string[]) {
  if (!configuredOrder) return -1;
  const normalizedLabel = normalizeDocPath(label);
  return configuredOrder.findIndex((item) => normalizeDocPath(item) === normalizedLabel);
}

function compareLabels(left: string, right: string, configuredOrder?: string[]) {
  const leftIndex = getConfiguredIndex(left, configuredOrder);
  const rightIndex = getConfiguredIndex(right, configuredOrder);
  if (leftIndex !== rightIndex) {
    if (leftIndex === -1) return 1;
    if (rightIndex === -1) return -1;
    return leftIndex - rightIndex;
  }

  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

function sortLabels(labels: string[], configuredOrder?: string[]) {
  return labels.sort((left, right) => compareLabels(left, right, configuredOrder));
}

function sortTreeItems(items: DocTreeItem[], configuredOrder?: string[]) {
  items.sort((left, right) => {
    const configuredComparison = compareLabels(left.title, right.title, configuredOrder);
    const leftIsConfigured = getConfiguredIndex(left.title, configuredOrder) !== -1;
    const rightIsConfigured = getConfiguredIndex(right.title, configuredOrder) !== -1;
    if (leftIsConfigured || rightIsConfigured) {
      return configuredComparison;
    }

    if (left.kind === "doc" && right.kind === "doc" && left.order !== right.order) {
      return left.order - right.order;
    }

    return configuredComparison;
  });
}

export function getDefaultDocUrl(
  docs: CollectionEntry<"docs">[],
  docset: string,
  version?: string,
) {
  const versions = getDocVersions(docs, docset);
  const resolvedVersion = version ?? getCurrentDocVersion(docset, versions);
  if (!resolvedVersion) return undefined;

  const configuredPath = getDocsetConfig(docset)?.navigation?.defaultPage;
  if (configuredPath) {
    const normalizedConfiguredPath = normalizeDocPath(configuredPath);
    const configuredDoc = docs
      .map((doc) => ({ doc, ref: parseDocId(doc.id) }))
      .find((entry) => entry.ref
        && entry.ref.docset === docset
        && entry.ref.version === resolvedVersion
        && normalizeDocPath(`${entry.ref.category}/${entry.ref.relativePath}`) === normalizedConfiguredPath);
    if (configuredDoc?.ref) {
      return buildDocUrl(docset, resolvedVersion, configuredDoc.ref.category, configuredDoc.ref.slug);
    }
  }

  for (const category of getDocCategories(docs, docset, resolvedVersion)) {
    const firstDoc = getDocs(docs, docset, category, resolvedVersion)[0];
    if (firstDoc) {
      return buildDocUrl(docset, resolvedVersion, category, firstDoc.ref.slug);
    }
  }

  return undefined;
}

export function getCategoryLandingUrl(
  docs: CollectionEntry<"docs">[],
  docset: string,
  version: string,
  category: string,
) {
  const section = buildNavSections(docs, docset, version, category)
    .find((item) => item.category === category);

  const getFirstDocUrl = (items: DocTreeItem[]): string | undefined => {
    for (const item of items) {
      if (item.kind === "doc") return item.href;
      const nestedUrl = getFirstDocUrl(item.items);
      if (nestedUrl) return nestedUrl;
    }
    return undefined;
  };

  return (section && getFirstDocUrl(section.items)) ?? getDefaultDocUrl(docs, docset, version);
}

export function getDocsLandingUrl(docs: CollectionEntry<"docs">[]) {
  for (const docset of getDocsets()) {
    const defaultUrl = getDefaultDocUrl(docs, docset.id);
    if (defaultUrl) return defaultUrl;
  }

  return undefined;
}

export function buildNavSections(
  docs: CollectionEntry<"docs">[],
  docset: string,
  version: string,
  currentCategory: string,
): DocNavSection[] {
  const configuredPaths = getDocsetConfig(docset)?.navigation?.paths ?? {};
  const getPathOrder = (path: string) => {
    const normalizedPath = normalizeDocPath(path);
    const configuredPath = Object.keys(configuredPaths).find((key) => normalizeDocPath(key) === normalizedPath);
    return configuredPath ? configuredPaths[configuredPath] : undefined;
  };

  return getDocCategories(docs, docset, version).map((category) => {
    const categoryDocs = getDocs(docs, docset, category, version);
    const items: DocTreeItem[] = [];
    const groups = new Map<string, DocTreeGroup>();

    for (const entry of categoryDocs) {
      const pathParts = entry.ref.relativePath.split("/");
      const folderParts = pathParts.slice(0, -1);
      const leaf: DocTreeLeaf = {
        kind: "doc",
        title: prettyDocTitle(entry.doc.id, entry.doc.data.title),
        href: buildDocUrl(docset, version, category, entry.ref.slug),
        slug: entry.ref.slug,
        order: entry.doc.data.order,
        status: entry.doc.data.status,
      };

      if (folderParts.length === 0) {
        items.push(leaf);
        continue;
      }

      let currentItems = items;
      let currentPath = "";
      for (const folderPart of folderParts) {
        currentPath = currentPath ? `${currentPath}/${folderPart}` : folderPart;
        let group = groups.get(currentPath);
        if (!group) {
          group = {
            kind: "group",
            title: prettyFolderTitle(folderPart),
            items: [],
          };
          groups.set(currentPath, group);
          currentItems.push(group);
        }
        currentItems = group.items;
      }

      currentItems.push(leaf);
    }

    const sortGroup = (groupItems: DocTreeItem[], parentPath: string) => {
      sortTreeItems(groupItems, getPathOrder(parentPath));
      for (const item of groupItems) {
        if (item.kind === "group") {
          sortGroup(item.items, `${parentPath}/${item.title}`);
        }
      }
    };
    sortGroup(items, category);

    return {
      category,
      title: prettyCategoryName(category),
      href: buildCategoryUrl(docset, version, category),
      isActive: category === currentCategory,
      items,
    };
  });
}
