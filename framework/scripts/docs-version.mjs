import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import siteConfig from "../resources/site.config.mjs";
import {readContentSource} from "../src/core/content/contentSource.mjs";
import {preserveSnapshotDependents} from "./docs-snapshots.mjs";

const repoRoot = process.cwd();
const reservedVersionNames = new Set(["latest", "staging", "current"]);

function parseArgs(argv) {
  const positional = [];
  const args = {
    docset: String(process.env.npm_config_docset ?? "").trim(),
    sourceVersion: String(process.env.npm_config_source_version ?? process.env.npm_config_staging_version ?? "latest").trim(),
    version: String(process.env.npm_config_version ?? process.env.npm_config_release_version ?? "").trim(),
    bump: String(process.env.npm_config_bump ?? "").trim(),
    fromVersion: String(process.env.npm_config_from_version ?? "").trim(),
    dryRun: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = String(argv[index] ?? "").trim();
    if (!current.startsWith("--")) {
      positional.push(current);
      continue;
    }
    if (current === "--docset") {
      args.docset = String(argv[index + 1] ?? "").trim();
      index += 1;
      continue;
    }
    if (current === "--source-version" || current === "--source" || current === "--staging-version" || current === "--staging") {
      args.sourceVersion = String(argv[index + 1] ?? args.sourceVersion).trim() || args.sourceVersion;
      index += 1;
      continue;
    }
    if (current === "--version" || current === "--release-version") {
      args.version = String(argv[index + 1] ?? "").trim();
      index += 1;
      continue;
    }
    if (current === "--bump") {
      args.bump = String(argv[index + 1] ?? "").trim().toLowerCase();
      index += 1;
      continue;
    }
    if (current === "--from-version") {
      args.fromVersion = String(argv[index + 1] ?? "").trim();
      index += 1;
      continue;
    }
    if (current === "--dry-run") {
      args.dryRun = true;
    }
  }

  if (!args.version && positional[0]) {
    args.version = positional[0];
  }
  return args;
}

function requireVersion(version) {
  const normalized = String(version ?? "").trim();
  if (!normalized) {
    throw new Error("Missing --version.");
  }
  if (reservedVersionNames.has(normalized.toLowerCase())) {
    throw new Error(`'${normalized}' is reserved for editable docs.`);
  }
  requireFolderName(normalized);
  return normalized;
}

function requireFolderName(value) {
  if (!/^[a-z0-9][a-z0-9._+-]*$/i.test(value)) throw new Error(`Invalid version folder '${value}'. Use a single folder name.`);
  return value;
}

function normalizeBump(value) {
  const bump = String(value ?? "").trim().toLowerCase();
  if (!bump) {
    return "";
  }
  if (!["major", "minor", "patch"].includes(bump)) {
    throw new Error(`Unsupported bump '${value}'. Use major, minor, or patch.`);
  }
  return bump;
}

function resolveDocsets(args) {
  const docsets = siteConfig.docs ?? [];
  if (docsets.length === 0) {
    throw new Error("No docs are configured in resources/site.config.");
  }

  const selectedDocset = String(args.docset || "all").trim().toLowerCase();
  const requested = selectedDocset.split(",").map((id) => id.trim());
  const unknown = requested.filter((id) => id !== "all" && !docsets.some((entry) => entry.id.toLowerCase() === id));
  if (unknown.length) throw new Error(`Unknown docsets: ${unknown.join(", ")}.`);
  const selectedDocsets = selectedDocset === "all" ? docsets
    : docsets.filter((candidate) => requested.includes(candidate.id.toLowerCase()));

  if (selectedDocsets.length === 0) {
    throw new Error(`Choose a docset with --docset. Available docsets: ${docsets.map((entry) => entry.id).join(", ")}`);
  }

  return selectedDocsets.map((docset) => {
    if (docset.source?.type !== "filesystem") {
      throw new Error(`Docset '${docset.id}' does not use a filesystem source.`);
    }

    const sourceRoot = path.resolve(repoRoot, docset.source.root);
    return {
      id: docset.id,
      title: docset.title,
      root: path.resolve(sourceRoot, docset.source.docsPath ?? "docs"),
    };
  });
}

async function publishVersion(args) {
  requireFolderName(args.sourceVersion);
  if (args.fromVersion) requireFolderName(args.fromVersion);
  const bump = normalizeBump(args.bump);
  const docsets = resolveDocsets(args);
  // Validate every source before creating any selected version.
  for (const docset of docsets) {
    const configured = args.sourceVersion === "latest" ? await readContentSource(path.dirname(docset.root)) : null;
    docset.editableRoot = configured?.sourceRoot ?? path.join(docset.root, args.sourceVersion);
    if (!(await exists(docset.editableRoot)) || !(await fs.stat(docset.editableRoot)).isDirectory()) throw new Error(`Editable docs source not found: ${docset.editableRoot}`);
  }
  console.log("");
  console.log("Docs to generate");
  for (const docset of docsets) {
    console.log(`- ${docset.title} (${docset.id})`);
  }

  for (const docset of docsets) {
    const version = args.version
      ? requireVersion(args.version)
      : await resolveBumpedVersion(docset.root, bump);
    await publishDocsetVersion(args, version, docset);
  }
}

async function publishDocsetVersion(args, version, docset) {
  const root = docset.root;
  const sourceRoot = docset.editableRoot;
  const targetRoot = path.join(root, version);
  const sourceRelative = path.relative(targetRoot, sourceRoot);
  if (!sourceRelative || (sourceRelative !== ".." && !sourceRelative.startsWith(".." + path.sep) && !path.isAbsolute(sourceRelative))) {
    throw new Error("The editable source cannot be inside the target documentation version.");
  }
  const targetExists = await exists(targetRoot);
  const targetManifest = targetExists ? await readManifest(targetRoot) : null;
  // Replacing a snapshot uses the complete current source, and must not alter
  // historical versions that inherited pages from the previous snapshot.
  const fromVersion = targetExists ? "" : args.fromVersion || targetManifest?.from || await findPreviousVersion(root, version);
  const comparisonVersion = targetExists ? version : fromVersion;

  if (!(await exists(sourceRoot))) {
    throw new Error(`Editable docs source not found: ${sourceRoot}`);
  }

  const stagedFiles = (await listFiles(sourceRoot))
    .filter((file) => file !== "_version.manifest.json");
  const copied = [];
  const inherited = [];
  const newPages = [];
  const changedPages = [];
  const copiedAssets = [];
  let assetsChanged = false;

  for (const relativePath of stagedFiles) {
    const sourcePath = path.join(sourceRoot, ...relativePath.split("/"));
    const markdown = isMarkdown(relativePath);
    const inheritedContents = markdown && fromVersion
      ? await readEffectiveFile(root, fromVersion, relativePath)
      : null;
    const comparisonContents = markdown && comparisonVersion
      ? await readEffectiveFile(root, comparisonVersion, relativePath)
      : null;
    const sourceContents = await fs.readFile(sourcePath);
    if (!markdown) {
      const previousAsset = comparisonVersion ? await readEffectiveFile(root, comparisonVersion, relativePath) : null;
      if (!previousAsset || !sameBuffer(sourceContents, previousAsset)) assetsChanged = true;
    }

    if (markdown && comparisonContents && sameBuffer(sourceContents, comparisonContents)) {
      // Keep rerun preflights honest: unchanged vs the existing target version is not a changed page.
    } else if (markdown && comparisonContents) {
      changedPages.push(relativePath);
    } else if (markdown) {
      newPages.push(relativePath);
    } else {
      copiedAssets.push(relativePath);
    }

    if (markdown && inheritedContents && sameBuffer(sourceContents, inheritedContents)) {
      inherited.push(relativePath);
      continue;
    }

    if (!markdown && !copiedAssets.includes(relativePath)) {
      copiedAssets.push(relativePath);
    }
    copied.push(relativePath);
  }

  const previousMarkdownFiles = comparisonVersion ? await listEffectiveMarkdownFiles(root, comparisonVersion) : [];
  const previousAssets = comparisonVersion ? (await listFiles(path.join(root, comparisonVersion))).filter(file => !isMarkdown(file) && file !== "_version.manifest.json") : [];
  const removed = [...previousMarkdownFiles, ...previousAssets].filter(file => !stagedFiles.includes(file));
  const hasContentChanges = newPages.length > 0 || changedPages.length > 0 || removed.length > 0 || assetsChanged;

  printPublishSummary({
    docset,
    args,
    version,
    fromVersion,
    comparisonVersion,
    targetExists,
    sourceRoot,
    targetRoot,
    copied,
    copiedAssets,
    inherited,
    newPages,
    changedPages,
    removed,
    hasContentChanges,
  });

  if (targetExists && !hasContentChanges) {
    return;
  }

  if (args.dryRun) {
    return;
  }

  if (targetExists) await preserveSnapshotDependents(root, [version]);
  await ensureCleanDirectory(targetRoot);
  for (const relativePath of copied) {
    await copyFile(
      path.join(sourceRoot, ...relativePath.split("/")),
      path.join(targetRoot, ...relativePath.split("/")),
    );
  }

  await writeJson(path.join(targetRoot, "_version.manifest.json"), {
    version,
    from: fromVersion || null,
    generatedAt: new Date().toISOString(),
    inherited,
    copied,
    removed,
  });

  await writeDocsetManifest(root, version);
}

function printPublishSummary({
  docset,
  args,
  version,
  fromVersion,
  comparisonVersion,
  targetExists,
  sourceRoot,
  targetRoot,
  copied,
  copiedAssets,
  inherited,
  newPages,
  changedPages,
  removed,
  hasContentChanges,
}) {
  console.log("");
  console.log("Docs version preflight");
  console.log(`- docset: ${docset.id}`);
  console.log(`- docs root: ${docset.root}`);
  console.log(`- source: ${sourceRoot}`);
  console.log(`- version: ${version}`);
  console.log(`- target: ${targetRoot}`);
  console.log(`- previous version: ${fromVersion || "(none)"}`);
  console.log(`- compared against: ${comparisonVersion || "(none)"}`);
  console.log(`- new pages: ${newPages.length}`);
  console.log(`- changed pages: ${changedPages.length}`);
  console.log(`- removed pages: ${removed.length}`);
  if (targetExists && !hasContentChanges) {
    console.log("- result: no content changes; existing version will not be rewritten");
    if (args.dryRun) {
      console.log("[dry-run] no write needed");
    }
    return;
  }
  console.log(`- inherited markdown pages: ${inherited.length}`);
  console.log(`- copied assets: ${copiedAssets.length}`);
  console.log(`- copied files total: ${copied.length}`);
  printList("New pages", newPages);
  printList("Changed pages", changedPages);
  printList("Removed pages", removed);
  if (args.dryRun) {
    console.log(`[dry-run] publish ${version}`);
  }
}

function printList(label, items, limit = 20) {
  if (items.length === 0) {
    return;
  }

  console.log(``);
  console.log(`${label}`);
  for (const item of items.slice(0, limit)) {
    console.log(`- ${item}`);
  }
  if (items.length > limit) {
    console.log(`- ... ${items.length - limit} more`);
  }
}

async function resolveBumpedVersion(root, bump) {
  if (!bump) {
    throw new Error("Missing --version or --bump.");
  }

  const previousVersion = await findPreviousVersion(root, "");
  if (!previousVersion) {
    if (bump === "major") {
      return "1.0.0";
    }
    if (bump === "minor") {
      return "0.1.0";
    }
    return "0.0.1";
  }

  return bumpVersion(previousVersion, bump);
}

function bumpVersion(version, bump) {
  const parsed = parseSemver(version);
  if (!parsed) {
    throw new Error(`Cannot ${bump}-bump non-semver version '${version}'. Pass --version explicitly.`);
  }

  if (bump === "major") {
    return `${parsed.major + 1}.0.0`;
  }
  if (bump === "minor") {
    return `${parsed.major}.${parsed.minor + 1}.0`;
  }
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

function parseSemver(version) {
  const match = String(version ?? "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/);
  if (!match) {
    return null;
  }

  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

async function findPreviousVersion(root, targetVersion) {
  const versions = (await listVersionDirs(root))
    .filter((version) => version !== targetVersion)
    .filter((version) => version !== "latest");
  if (versions.length > 0) {
    return versions[0];
  }

  return ""; // Saved versions never inherit from editable latest.
}

async function listVersionDirs(root) {
  const entries = await safeReaddir(root);
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => !name.startsWith("_"))
    .filter((name) => !reservedVersionNames.has(name.toLowerCase()))
    .sort(sortVersions);
}

async function listEffectiveMarkdownFiles(root, version, seen = new Set()) {
  const key = `${version}:*`;
  if (seen.has(key)) {
    return [];
  }
  seen.add(key);

  const versionRoot = path.join(root, version);
  const localFiles = (await listFiles(versionRoot)).filter(isMarkdown);
  const manifest = await readManifest(versionRoot);
  if (!manifest?.from) {
    return localFiles.sort(sortPath);
  }

  const inherited = Array.isArray(manifest.inherited) ? manifest.inherited.filter(isMarkdown) : [];
  const upstreamFiles = await listEffectiveMarkdownFiles(root, manifest.from, seen);
  return Array.from(new Set([
    ...localFiles,
    ...inherited,
    ...upstreamFiles.filter((file) => inherited.includes(file)),
  ])).sort(sortPath);
}

async function readEffectiveFile(root, version, relativePath, seen = new Set()) {
  const key = `${version}:${relativePath}`;
  if (seen.has(key)) {
    return null;
  }
  seen.add(key);

  const versionRoot = path.join(root, version);
  const localPath = path.join(versionRoot, ...relativePath.split("/"));
  if (await exists(localPath)) {
    return fs.readFile(localPath);
  }

  const manifest = await readManifest(versionRoot);
  if (manifest?.from && Array.isArray(manifest.inherited) && manifest.inherited.includes(relativePath)) {
    return readEffectiveFile(root, manifest.from, relativePath, seen);
  }

  return null;
}

async function writeDocsetManifest(root, currentVersion) {
  const versions = await listVersionDirs(root);
  if (!versions.includes(currentVersion)) {
    versions.unshift(currentVersion);
  }
  await writeJson(path.join(root, "_docset.manifest.json"), {
    currentVersion,
    versions: Array.from(new Set(versions)).sort(sortVersions),
    updatedAt: new Date().toISOString(),
  });
}

async function listFiles(root) {
  const files = [];
  await walk(root);
  return files.sort(sortPath);

  async function walk(current) {
    const entries = await safeReaddir(current);
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
        continue;
      }
      if (entry.isFile()) {
        files.push(toPosix(path.relative(root, fullPath)));
      }
    }
  }
}

async function ensureCleanDirectory(target) {
  await fs.rm(target, { recursive: true, force: true });
  await fs.mkdir(target, { recursive: true });
}

async function copyFile(source, destination) {
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.copyFile(source, destination);
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function readManifest(versionRoot) {
  const manifestPath = path.join(versionRoot, "_version.manifest.json");
  if (!(await exists(manifestPath))) {
    return null;
  }
  return JSON.parse(await fs.readFile(manifestPath, "utf8"));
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

function sameBuffer(left, right) {
  return hash(left) === hash(right);
}

function hash(contents) {
  return crypto.createHash("sha256").update(contents).digest("hex");
}

function isMarkdown(filePath) {
  return /\.(md|mdx)$/i.test(filePath);
}

function sortVersions(left, right) {
  const leftSemver = parseSemver(left);
  const rightSemver = parseSemver(right);
  if (leftSemver && rightSemver) {
    if (leftSemver.major !== rightSemver.major) {
      return rightSemver.major - leftSemver.major;
    }
    if (leftSemver.minor !== rightSemver.minor) {
      return rightSemver.minor - leftSemver.minor;
    }
    if (leftSemver.patch !== rightSemver.patch) {
      return rightSemver.patch - leftSemver.patch;
    }
  }
  if (leftSemver) {
    return -1;
  }
  if (rightSemver) {
    return 1;
  }
  return right.localeCompare(left, undefined, { numeric: true, sensitivity: "base" });
}

function sortPath(left, right) {
  return left.localeCompare(right, undefined, { numeric: true, sensitivity: "base" });
}

function toPosix(value) {
  return value.replaceAll("\\", "/");
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  await publishVersion(args);
}

main().catch((error) => {
  console.error("Failed to generate versioned docs.", error.message);
  process.exitCode = 1;
});
