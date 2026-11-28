import { getCollection } from "astro:content";
import { getReleasesConfig } from "../config/site";
import { publishedUpdateEntries } from "./updateEntries.mjs";
export type { UpdateEntry } from "./updateEntries.mjs";

export async function getPublishedUpdates(area?: string) {
  const [posts, releases] = await Promise.all([getCollection("posts"), getCollection("releases")]);
  return publishedUpdateEntries(posts, releases, {area, releaseArea: getReleasesConfig()?.area});
}
