import path from "node:path";

/** Refresh the folder registry when categories, area metadata, or entry points change. */
export function watchAreaCategories() {
  return {
    name: "area-category-folders",
    configureServer(server) {
      const root = path.resolve(server.config.root, "resources/area-categories");
      let timer;
      const onChange = (event, file) => {
        const relative = path.relative(root, path.resolve(file));
        if (relative.startsWith("..") || path.isAbsolute(relative)) return;
        const parts = relative.split(path.sep);
        const metadata = /^(category|area)\.json$/.test(parts.at(-1) ?? "");
        const entry = /^index\.mdx?$/.test(parts.at(-1) ?? "") && parts.length === 3;
        const structure = ["addDir", "unlinkDir"].includes(event) && parts.length <= 2;
        const document = ["add", "unlink"].includes(event) && /\.mdx?$/.test(file);
        if (!metadata && !entry && !structure && !document) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          server.restart().catch((error) => server.config.logger.error(`Cannot refresh area categories: ${error.message}`));
        }, 300);
      };
      server.watcher.add(root);
      server.watcher.on("all", onChange);
      server.httpServer?.once("close", () => {
        clearTimeout(timer);
        server.watcher.off("all", onChange);
      });
    },
  };
}
