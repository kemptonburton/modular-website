import { glob } from "astro/loaders";
import { postFileId, postFileTitle } from "./postEntries.mjs";

export function resourcePostsLoader() {
  const loader = glob({
    base: "./resources/posts",
    pattern: "*.md",
    generateId: ({ entry, data }) => postFileId(entry, data.slug),
  });
  return {
    ...loader,
    name: "resource-posts-loader",
    load(context) {
      return loader.load({
        ...context,
        parseData: ({ data, filePath, ...options }) => context.parseData({
          ...options,
          filePath,
          data: { ...data, title: data.title ?? postFileTitle(filePath) },
        }),
      });
    },
  };
}
