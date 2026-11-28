import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createExternalContentWatcher } from "./externalContentWatcher.mjs";
import { resolveContentRoot } from "./contentSource.mjs";
import { parseFrontmatter } from "@astrojs/markdown-remark";
import { createSourceMarkdownRenderer } from "./sourceMarkdownRenderer.mjs";

/**
 * @param {{ docsets?: any[] }} options
 */
export function resourceReleasesLoader({ docsets = [] } = {}) {
  let activeContext = null;
  const renderMarkdown = createSourceMarkdownRenderer();
  const registerExternalContentWatcher = createExternalContentWatcher({
    name: "resource-releases-loader",
    reload: () => (activeContext ? loadReleases(activeContext) : undefined),
  });

  async function loadReleases(context) {
    activeContext = context;
    const { config, parseData, store, generateDigest, watcher } = context;
    const entries = [];
    const projectRoot = fileURLToPath(config.root);
    const resourcesDocsRoot = path.join(projectRoot, "resources", "docs");
    const configuredDocsets = await getConfiguredDocsets(projectRoot, resourcesDocsRoot, docsets);
    registerExternalContentWatcher(
      watcher,
      configuredDocsets.flatMap((docsetConfig) => [docsetConfig.localReleasesRoot, docsetConfig.releasesRoot]),
    );

    for (const docsetConfig of configuredDocsets) {
      const files = await listMarkdownFiles(docsetConfig.releasesRoot);
      for (const relativePath of files) {
        if (relativePath.split("/").length !== 2 || /^readme\.mdx?$/i.test(relativePath)) {
          continue;
        }

        const filePath = path.join(docsetConfig.releasesRoot, relativePath);
        const contents = await fs.readFile(filePath, "utf8");
        const { data, body } = parseMarkdown(contents);
        const id = relativePath.replace(/\.mdx?$/i, "");
        const digest = generateDigest(contents);
        const parsedData = await parseData({ id, data, filePath });
        // The website presents this generated block in its structured Artifacts
        // disclosure. Keep the source/GitHub note intact and avoid duplicating it.
        const articleBody = parsedData.artifacts?.length
          ? body.replace(/^<!-- [\w-]+:RELEASE-ARTIFACTS:START -->[ \t]*\r?\n[\s\S]*?^<!-- [\w-]+:RELEASE-ARTIFACTS:END -->[ \t]*(?:\r?\n)?/gm, "")
          : body;
        const rendered = await renderMarkdown(articleBody, filePath, config);

        entries.push({
          id,
          data: parsedData,
          body,
          filePath: posixPath(path.relative(projectRoot, filePath)),
          digest,
          rendered,
          assetImports: rendered.metadata.imagePaths,
        });
      }
    }
    store.clear();
    for (const entry of entries) store.set(entry);
  }

  return {
    name: "resource-releases-loader",
    load: loadReleases,
  };
}

async function getConfiguredDocsets(projectRoot, resourcesDocsRoot, docsets) {
  if (docsets.length > 0) {
    return Promise.all(docsets.map(async (docset) => {
      if (docset.source?.type === "filesystem") {
        const sourceRoot = path.resolve(projectRoot, docset.source.root);
        const localReleasesRoot = path.resolve(sourceRoot, docset.source.releasesPath ?? "releases");
        const activeContent = await resolveContentRoot(localReleasesRoot);
        return {
          docset: docset.id,
          localReleasesRoot,
          releasesRoot: activeContent.root,
        };
      }

      return {
        docset: docset.id,
        localReleasesRoot: docset.root
          ? path.join(projectRoot, "resources", docset.root, "releases")
          : path.join(resourcesDocsRoot, docset.id, "releases"),
        releasesRoot: docset.root
          ? path.join(projectRoot, "resources", docset.root, "releases")
          : path.join(resourcesDocsRoot, docset.id, "releases"),
      };
    }));
  }

  const entries = await safeReaddir(resourcesDocsRoot);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      docset: entry.name,
      localReleasesRoot: path.join(resourcesDocsRoot, entry.name, "releases"),
      releasesRoot: path.join(resourcesDocsRoot, entry.name, "releases"),
    }));
}

async function listMarkdownFiles(root) {
  if (!(await exists(root))) {
    return [];
  }

  const files = [];
  await walk(root);
  return files.filter((file) => /\.(md|mdx)$/i.test(file)).sort(sortPath);

  async function walk(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile()) {
        files.push(posixPath(path.relative(root, fullPath)));
      }
    }
  }
}

function parseMarkdown(contents) {
  const { frontmatter, content } = parseFrontmatter(contents);
  return { data: frontmatter, body: content };
}

async function exists(target) {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

async function safeReaddir(target) {
  try {
    return await fs.readdir(target, { withFileTypes: true });
  } catch {
    return [];
  }
}

function sortPath(left, right) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

function posixPath(...parts) {
  return parts.join("/").replaceAll("\\", "/");
}
