import { getCollection } from "astro:content";
import { areaTitle, areaUrl, getAreaCategories, getAreaEntries, getAreaLandingUrl, getAreas } from "../core/content/areas";
import type { DocNavSection, DocTreeItem } from "../core/content/docs";
import type { ExplorerNode } from "../components/navigation/types";
import { getPublishedPosts, postUrl } from "../core/content/posts";

export async function getSiteExplorerSections(): Promise<ExplorerNode[]> {
  const entries = await getCollection("areas");
  const sections: ExplorerNode[] = getAreaCategories().map(category => {
    const areas = getAreas(category.id);
    return { id: category.id, title: category.title, count: areas.length, children: areas.map(area => {
      const href = getAreaLandingUrl(area.id);
      const pages = area.entry === "custom" ? [] : getAreaEntries(entries, area.id).filter(({ ref }) => ref.slug && areaUrl(area.id, ref.slug) !== href);
      return { id: area.id, title: area.title, href, keywords: area.badges?.join(" "), ...(pages.length ? { children: pages.map(({ entry, ref }) => ({ id: `${area.id}/${ref.slug}`, title: areaTitle(entry), href: areaUrl(area.id, ref.slug) })) } : {}) };
    }) };
  });
  const posts = await getPublishedPosts();
  sections.push({ id: "posts", title: "Posts", href: "/posts", count: posts.length, ...(posts.length ? {
    children: posts.map(post => ({ id: `posts/${post.id}`, title: post.data.title, href: postUrl(post.id, post.data.area), keywords: [post.data.area ?? "general", ...post.data.tags].join(" ") })),
  } : {}) });
  return sections;
}

export function getDocsExplorerSections(sections: DocNavSection[]): ExplorerNode[] {
  const adapt = (items: DocTreeItem[], prefix: string): ExplorerNode[] => items.map((item, index) => ({
    id: `${prefix}/${index}`, title: item.title,
    ...(item.kind === "doc" && item.status === "coming-soon" ? { badge: "Soon" } : {}),
    ...(item.kind === "doc" ? { href: item.href } : { children: adapt(item.items, `${prefix}/${index}`) }),
  }));
  return sections.map(section => ({ id: section.category, title: section.title, children: adapt(section.items, section.category) }));
}
