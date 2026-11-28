import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const videoTypes = {
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm",
  ".ogv": "video/ogg", ".ogg": "video/ogg", ".mov": "video/quicktime",
};
export const videoAssetsKey = "__websiteVideoAssets";
const cache = new Map();

export function videoType(url) {
  return videoTypes[path.extname(String(url).split(/[?#]/)[0]).toLowerCase()];
}

/** Hash referenced recordings so edits get fresh URLs in dev and static output. */
export async function registerVideo(sourcePath) {
  const info = await stat(sourcePath);
  const cached = cache.get(sourcePath);
  if (cached?.size === info.size && cached.mtimeMs === info.mtimeMs) return cached.asset;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(sourcePath)) hash.update(chunk);
  const fileName = `${hash.digest("hex")}${path.extname(sourcePath).toLowerCase()}`;
  const asset = { fileName, sourcePath };
  cache.set(sourcePath, { size: info.size, mtimeMs: info.mtimeMs, asset });
  return asset;
}

export function collectVideoAssets(entries) {
  const assets = new Map();
  for (const entry of entries) {
    if (entry.data?.draft === true) continue;
    for (const asset of entry.rendered?.metadata?.frontmatter?.[videoAssetsKey] ?? []) {
      assets.set(asset.fileName, asset);
    }
  }
  return [...assets.values()];
}

/** Emit recordings as static files; the deployment host handles byte-range requests. */
export async function videoResponse(sourcePath) {
  const bytes = await readFile(sourcePath);
  return new Response(bytes, { headers: { "Content-Type": videoType(sourcePath), "Content-Length": String(bytes.length) } });
}
