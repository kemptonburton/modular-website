import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { contentSourceFileName, readContentSource } from "../src/core/content/contentSource.mjs";

const repoRoot = process.cwd();
const resourcesRoot = path.join(repoRoot, "resources");
const version = parseVersion(process.argv.slice(2));
const onlyIndex = process.argv.indexOf("--only");
const onlyRoot = onlyIndex === -1 ? null : path.resolve(repoRoot, process.argv[onlyIndex + 1] ?? "");
const dryRun = process.argv.includes("--dry-run");
const strict = process.argv.includes("--strict");
const configs = (await findSourceConfigs(resourcesRoot)).filter(root => !onlyRoot || path.resolve(root) === onlyRoot);

if (configs.length === 0) {
  console.log("No content source configs found.");
  process.exit(0);
}

// Check all inputs before changing any destination.
for (const localRoot of configs) {
  const source = await readContentSource(localRoot);
  const targetRoot = getTargetRoot(localRoot, version);
  if (strict && !(await isDirectory(source.sourceRoot))) throw new Error(`Content source unavailable: ${source.sourceRoot}`);
  const sourceRelative = path.relative(targetRoot, source.sourceRoot);
  if (!sourceRelative || (!sourceRelative.startsWith(".." + path.sep) && sourceRelative !== ".." && !path.isAbsolute(sourceRelative))) {
    throw new Error(`Content source must be outside its publication destination: ${source.sourceRoot}`);
  }
}

let copied = 0;
let skipped = 0;
for (const localRoot of configs) {
  const source = await readContentSource(localRoot);
  const targetRoot = getTargetRoot(localRoot, version);
  if (!(await isDirectory(source.sourceRoot))) {
    console.log(`Skipped ${path.relative(repoRoot, localRoot)} (source unavailable: ${source.sourceRoot})`);
    skipped += 1;
    continue;
  }
  if (path.resolve(source.sourceRoot) === path.resolve(targetRoot)) {
    throw new Error(`Source and target are the same: ${source.sourceRoot}`);
  }

  if (dryRun) {
    console.log(`[dry-run] ${source.sourceRoot} -> ${targetRoot}`);
    continue;
  }
  await emptyDirectory(targetRoot, targetRoot === localRoot ? new Set([contentSourceFileName]) : new Set());
  await fs.mkdir(targetRoot, { recursive: true });
  await fs.cp(source.sourceRoot, targetRoot, { recursive: true, force: true });
  console.log(`Published ${path.relative(repoRoot, localRoot)} -> ${path.relative(repoRoot, targetRoot)}`);
  copied += 1;
}

console.log(dryRun ? "Content preview complete; no files changed." : `Content publish complete: ${copied} copied, ${skipped} skipped.`);

function parseVersion(argv) {
  const index = argv.indexOf("--version");
  if (index === -1) return "latest";
  const value = String(argv[index + 1] ?? "").trim();
  if (!/^[a-z0-9][a-z0-9._+-]*$/i.test(value)) {
    throw new Error("--version must be a single folder name.");
  }
  return value;
}

async function findSourceConfigs(root) {
  const results = [];
  await walk(root);
  return results;

  async function walk(current) {
    const entries = await fs.readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isFile() && entry.name === contentSourceFileName) {
        results.push(current);
      }
    }
  }
}

function getTargetRoot(localRoot, selectedVersion) {
  const relative = path.relative(resourcesRoot, localRoot).split(path.sep);
  if (relative.length === 2 && relative[0] === "docs") {
    return path.join(localRoot, "versions", selectedVersion);
  }
  return localRoot;
}

async function emptyDirectory(targetRoot, preservedNames) {
  if (!(await isDirectory(targetRoot))) return;
  const entries = await fs.readdir(targetRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (preservedNames.has(entry.name)) continue;
    await fs.rm(path.join(targetRoot, entry.name), { recursive: true, force: true });
  }
}

async function isDirectory(target) {
  try {
    return (await fs.stat(target)).isDirectory();
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}
