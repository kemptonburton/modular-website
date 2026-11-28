import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createExternalContentWatcher } from "./externalContentWatcher.mjs";
import { resolveContentRoot } from "./contentSource.mjs";
import { createSourceMarkdownRenderer } from "./sourceMarkdownRenderer.mjs";
import { rewriteDocsHtmlLinks } from "./docLinks.mjs";

/**
 * @param {{ docsets?: any[] }} options
 */
export function resourceDocsLoader({ docsets = [] } = {}) {
  let activeContext = null;
  const renderSourceMarkdown = createSourceMarkdownRenderer();
  const registerExternalContentWatcher = createExternalContentWatcher({
    name: "resource-docs-loader",
    reload: () => (activeContext ? loadDocs(activeContext) : undefined),
  });

  async function loadDocs(context) {
    activeContext = context;
    const { config, parseData, store: publishedStore, generateDigest, watcher } = context;
    // Keep the last complete collection available while a refresh renders.
    // A failed refresh must not replace working pages with a partial collection.
    const entries = new Map();
    const store = { set: (entry) => entries.set(entry.id, entry) };
    const renderMarkdown = (body, filePath) => renderSourceMarkdown(body, filePath, config);
    const projectRoot = fileURLToPath(config.root);
    const resourcesDocsRoot = path.join(projectRoot, "resources", "docs");
    const configuredDocsets = await getConfiguredDocsets(projectRoot, resourcesDocsRoot, docsets);
    registerExternalContentWatcher(
      watcher,
      configuredDocsets.flatMap((docsetConfig) => [docsetConfig.versionsRoot, docsetConfig.liveRoot]),
    );

    for (const docsetConfig of configuredDocsets) {
      const { docset, versionsRoot, ignoredVersions } = docsetConfig;
      const versions = await safeReaddir(versionsRoot);
      for (const versionEntry of versions) {
        const versionPath = path.join(versionsRoot, versionEntry.name);
        const versionStats = versionEntry.isDirectory() ? null : await safeStat(versionPath);
        if (!versionEntry.isDirectory() && !versionStats?.isDirectory()) {
          continue;
        }

        const storageVersion = versionEntry.name;
        if (ignoredVersions.has(storageVersion.toLowerCase()) || storageVersion.startsWith("_")) {
          continue;
        }
        // Live source replaces the prepared current snapshot, including removals.
        if (docsetConfig.liveRoot && ["latest", "current"].includes(storageVersion.toLowerCase())) {
          continue;
        }
        const version = storageVersion.toLowerCase() === "latest" ? "current" : storageVersion;

        const files = await listVersionMarkdownFiles(docsetConfig, storageVersion);
        for (const relativePath of files) {
          const source = await readVersionFile(docsetConfig, storageVersion, relativePath);
          const id = posixPath("docs", docset, "versions", version, relativePath);
          await storeMarkdown({
            id,
            data: source.data,
            body: source.body,
            filePath: source.filePath,
            projectRoot,
            parseData,
            store,
            generateDigest,
            renderMarkdown,
          });
        }
      }

      if (docsetConfig.liveRoot) {
        const files = (await listMarkdownFiles(docsetConfig.liveRoot)).filter((file) => file !== "_version.manifest.md");
        for (const relativePath of files) {
          const filePath = path.join(docsetConfig.liveRoot, ...relativePath.split("/"));
          const source = await readMarkdownFile(filePath);
          const id = posixPath("docs", docsetConfig.docset, "versions", "current", relativePath);
          await storeMarkdown({
            id,
            data: source.data,
            body: source.body,
            filePath: source.filePath,
            projectRoot,
            parseData,
            store,
            generateDigest,
            renderMarkdown,
          });
        }
      }
    }

    publishedStore.clear();
    for (const entry of entries.values()) publishedStore.set(entry);
  }

  return {
    name: "resource-docs-loader",
    load: loadDocs,
  };
}

async function getConfiguredDocsets(projectRoot, resourcesDocsRoot, docsets) {
  if (docsets.length > 0) {
    return Promise.all(docsets.map(async (docset) => {
      if (docset.source?.type === "filesystem") {
        const sourceRoot = path.resolve(projectRoot, docset.source.root);
        const versionsRoot = path.resolve(sourceRoot, docset.source.docsPath ?? "docs");
        const liveContent = await resolveContentRoot(path.dirname(versionsRoot));
        return {
          docset: docset.id,
          versionsRoot,
          liveRoot: liveContent.source ? liveContent.root : null,
          usesVersionManifests: docset.source.useVersionManifests !== false,
          ignoredVersions: getIgnoredVersions({
            ignoreVersions: docset.source.ignoreVersions,
            previewLatestInDev: docset.source.previewLatestInDev,
          }),
        };
      }

      return {
        docset: docset.id,
        versionsRoot: docset.root
          ? path.join(projectRoot, "resources", docset.root, "versions")
          : path.join(resourcesDocsRoot, docset.id, "versions"),
        usesVersionManifests: true,
        ignoredVersions: getIgnoredVersions(),
      };
    }));
  }

  const entries = await safeReaddir(resourcesDocsRoot);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => ({
      docset: entry.name,
      versionsRoot: path.join(resourcesDocsRoot, entry.name, "versions"),
      usesVersionManifests: true,
      ignoredVersions: getIgnoredVersions(),
    }));
}

function getIgnoredVersions({ ignoreVersions = [] } = {}) {
  return new Set(
    [
      "staging",
      ...ignoreVersions,
    ]
      .map((version) => String(version).toLowerCase()),
  );
}

async function storeMarkdown({
  id,
  data,
  body,
  filePath,
  projectRoot,
  parseData,
  store,
  generateDigest,
  renderMarkdown,
}) {
  const contents = serializeMarkdown(data, body);
  // Include the rendered output: a renderer/link fix must invalidate cached
  // HTML even when the source note itself did not change.
  const parsedData = await parseData({ id, data, filePath });
  const rendered = await renderMarkdown(body, filePath);
  rendered.html = rewriteDocsHtmlLinks(rendered.html, id);
  const digest = generateDigest(filePath + contents + rendered.html);
  store.set({
    id,
    data: parsedData,
    body,
    filePath: posixPath(path.relative(projectRoot, filePath)),
    digest,
    rendered,
    assetImports: rendered.metadata.imagePaths,
  });
}

async function listVersionMarkdownFiles(docsetConfig, version) {
  const versionRoot = path.join(docsetConfig.versionsRoot, version);
  const localFiles = (await listMarkdownFiles(versionRoot)).filter((file) => file !== "_version.manifest.md");
  const manifest = docsetConfig.usesVersionManifests ? await readVersionManifest(versionRoot) : null;
  return Array.from(new Set([...localFiles, ...(manifest?.inherited ?? [])])).sort(sortPath);
}

async function readVersionFile(docsetConfig, version, relativePath) {
  const localPath = path.join(docsetConfig.versionsRoot, version, ...relativePath.split("/"));
  if (await exists(localPath)) {
    const contents = await fs.readFile(localPath, "utf8");
    return {
      ...parseMarkdown(contents),
      filePath: localPath,
    };
  }

  const manifest = docsetConfig.usesVersionManifests
    ? await readVersionManifest(path.join(docsetConfig.versionsRoot, version))
    : null;
  if (manifest?.inherited?.includes(relativePath) && manifest.from) {
    return readVersionFile(docsetConfig, manifest.from, relativePath);
  }

  throw new Error(`Version file not found: ${docsetConfig.docset}/${version}/${relativePath}`);
}

async function readMarkdownFile(filePath) {
  const contents = await fs.readFile(filePath, "utf8");
  return {
    ...parseMarkdown(contents),
    filePath,
  };
}

async function readVersionManifest(versionRoot) {
  const manifestPath = path.join(versionRoot, "_version.manifest.json");
  if (!(await exists(manifestPath))) {
    return null;
  }
  return JSON.parse(await fs.readFile(manifestPath, "utf8"));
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
  if (!contents.startsWith("---")) {
    return { data: {}, body: contents };
  }

  const end = contents.indexOf("\n---", 3);
  if (end === -1) {
    return { data: {}, body: contents };
  }

  const frontmatter = contents.slice(3, end).trim();
  const body = contents.slice(end + 4).replace(/^\r?\n/, "");
  return {
    data: parseFrontmatter(frontmatter),
    body,
  };
}

function parseFrontmatter(frontmatter) {
  const data = {};
  for (const line of frontmatter.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;
    const value = rawValue.trim();
    if (value === "") {
      data[key] = undefined;
    } else if (/^-?\d+(\.\d+)?$/.test(value)) {
      data[key] = Number(value);
    } else if (value === "true" || value === "false") {
      data[key] = value === "true";
    } else {
      data[key] = value.replace(/^["']|["']$/g, "");
    }
  }
  return data;
}

function serializeMarkdown(data, body) {
  const frontmatter = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join("\n");
  return frontmatter ? `---\n${frontmatter}\n---\n\n${body}` : body;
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

async function safeStat(target) {
  try {
    return await fs.stat(target);
  } catch {
    return null;
  }
}

function sortPath(left, right) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

function posixPath(...parts) {
  return parts.join("/").replaceAll("\\", "/");
}
