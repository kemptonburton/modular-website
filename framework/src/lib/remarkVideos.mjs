import path from "node:path";
import { registerVideo, videoAssetsKey, videoType } from "../core/content/videoAssets.mjs";

const escapeHtml = (value) => String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const identifier = (value) => String(value).trim().replace(/\s+/g, " ").toLowerCase();

/** Markdown and Obsidian video embeds use native players, never image optimization. */
export default function remarkVideos() {
  return async (tree, file) => {
    const definitions = new Map();
    function collect(node) {
      if (node.type === "definition") definitions.set(identifier(node.identifier), node.url);
      for (const child of node.children ?? []) collect(child);
    }
    collect(tree);
    const assets = new Map();
    async function transform(node) {
      const url = node.type === "image" ? node.url : node.type === "imageReference" ? definitions.get(identifier(node.identifier)) : undefined;
      if (url && videoType(url)) {
        let src = url;
        if (!/^(?:https?:)?\/\//i.test(url) && !url.startsWith("/")) {
          if (/^[a-z][\w+.-]*:/i.test(url)) throw new Error(`Unsupported video URL: ${url}`);
          if (!file.path) throw new Error(`Video embed needs a source Markdown file: ${url}`);
          const suffixIndex = url.search(/[?#]/);
          const name = suffixIndex < 0 ? url : url.slice(0, suffixIndex);
          const suffix = suffixIndex < 0 ? "" : url.slice(suffixIndex);
          const sourcePath = path.resolve(path.dirname(file.path), decodeURIComponent(name));
          let asset;
          try { asset = await registerVideo(sourcePath); }
          catch (error) { throw new Error(`Cannot load video ${url} from ${file.path}: ${error.message}`, { cause: error }); }
          assets.set(asset.fileName, asset);
          src = `/content-media/${asset.fileName}${suffix}`;
        }
        const label = node.alt || path.basename(url.split(/[?#]/)[0]).replace(/\.[^.]+$/, "").replaceAll(/[-_]/g, " ");
        const width = String(node.data?.hProperties?.width ?? "");
        node.type = "html";
        node.value = `<video controls playsinline preload="metadata" src="${escapeHtml(src)}" aria-label="${escapeHtml(label)}"${/^\d+$/.test(width) ? ` width="${width}"` : ""}><a href="${escapeHtml(src)}">Download video</a></video>`;
        delete node.children;
        return;
      }
      for (const child of node.children ?? []) await transform(child);
    }
    await transform(tree);
    if (assets.size) {
      file.data.astro ??= {};
      file.data.astro.frontmatter ??= {};
      file.data.astro.frontmatter[videoAssetsKey] = [...assets.values()];
    }
  };
}
