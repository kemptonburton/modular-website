import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { collectVideoAssets, videoResponse } from "../../core/content/videoAssets.mjs";

export async function getStaticPaths() {
  const entries = (await Promise.all([
    getCollection("docs"), getCollection("areas"), getCollection("posts"), getCollection("releases"),
  ])).flat();
  return collectVideoAssets(entries).map(({ fileName, sourcePath }) => ({
    params: { file: fileName }, props: { sourcePath },
  }));
}

export const GET: APIRoute = ({ props }) => videoResponse(props.sourcePath);
