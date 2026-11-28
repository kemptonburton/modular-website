import { pathToFileURL } from "node:url";
import { createMarkdownProcessor } from "@astrojs/markdown-remark";

/** Render relative links/assets from their source note and register images with Astro. */
export function createSourceMarkdownRenderer() {
  let processor = null;
  let markdownOptions = null;
  let imageOptions = null;

  return async (body, filePath, config) => {
    // Each processor owns a highlighter; keep it across ordinary content refreshes.
    if (!processor || markdownOptions !== config.markdown || imageOptions !== config.image) {
      markdownOptions = config.markdown;
      imageOptions = config.image;
      processor = createMarkdownProcessor({ image: config.image, ...config.markdown });
    }
    let markdown;
    try {
      markdown = await processor;
    } catch (error) {
      processor = null;
      throw error;
    }
    const result = await markdown.render(body, { fileURL: pathToFileURL(filePath) });
    return {
      html: result.code,
      metadata: {
        ...result.metadata,
        imagePaths: [...result.metadata.localImagePaths, ...result.metadata.remoteImagePaths],
      },
    };
  };
}
