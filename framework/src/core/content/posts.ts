import { getCollection, type CollectionEntry } from "astro:content";
import { publishedPostEntries } from "./postEntries.mjs";
export { postUrl, postsUrl, formatPostDate } from "./postEntries.mjs";

export async function getPublishedPosts(area?: string): Promise<CollectionEntry<"posts">[]> {
  const entries = publishedPostEntries(await getCollection("posts"));
  return area ? entries.filter(post => post.data.area === area) : entries;
}
