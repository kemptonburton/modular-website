import fs from "node:fs/promises";
import path from "node:path";
import {createHash} from "node:crypto";

export function snapshotVersion(value) {
  if (!/^[a-z0-9][a-z0-9._+-]*$/i.test(value) || /^(latest|current|staging)$/i.test(value)) throw new Error(`Not a saved docs version: ${value}`);
  return value;
}
const json = async file => JSON.parse(await fs.readFile(file, "utf8"));
async function optionalJson(file) {
  try { return await json(file); } catch (error) { if (error.code === "ENOENT") return null; throw error; }
}
async function files(root, relative = "") {
  const result = [];
  for (const entry of await fs.readdir(path.join(root, relative), {withFileTypes: true})) {
    if (entry.isSymbolicLink()) throw new Error(`Docs snapshots cannot contain links: ${path.join(root, relative, entry.name)}`);
    const file = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) result.push(...await files(root, file));
    else result.push(file);
  }
  return result.sort();
}
async function assertRoot(root) {
  for (let current = path.resolve(root);; current = path.dirname(current)) {
    if ((await fs.lstat(current)).isSymbolicLink()) throw new Error(`Docs snapshot path contains a link: ${current}`);
    if (path.dirname(current) === current) break;
  }
}
function pagePath(value) {
  if (typeof value !== "string" || value.includes("\\") || path.posix.isAbsolute(value) || value.split("/").some(part => !part || part === ".." || part === ".") || value.includes(":")) throw new Error(`Unsafe inherited docs path: ${value}`);
  return value;
}
async function manifests(root) {
  const entries = await fs.readdir(root, {withFileTypes: true});
  const result = new Map();
  for (const entry of entries) {
    if (!entry.isDirectory() || /^(latest|current|staging)$/i.test(entry.name)) continue;
    snapshotVersion(entry.name);
    result.set(entry.name, await optionalJson(path.join(root, entry.name, "_version.manifest.json")));
  }
  return result;
}
async function effectivePage(root, version, file, index, seen = new Set()) {
  if (version !== "latest") snapshotVersion(version);
  pagePath(file);
  if (seen.has(version)) throw new Error(`Circular docs inheritance at ${version}`);
  seen.add(version);
  try { return await fs.readFile(path.join(root, version, file)); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const manifest = index.get(version);
  if (!manifest?.from || !manifest.inherited?.includes(file)) throw new Error(`Missing inherited docs page ${version}/${file}`);
  return effectivePage(root, manifest.from, file, index, seen);
}
function dependsOn(version, targets, index, seen = new Set()) {
  if (seen.has(version)) throw new Error(`Circular docs inheritance at ${version}`);
  seen.add(version);
  const from = index.get(version)?.from;
  if (!from) return false;
  if (from === "latest") return false; // Legacy snapshots may refer to editable content.
  snapshotVersion(from);
  return targets.has(from) || dependsOn(from, targets, index, seen);
}
async function preservedPages(root, targets) {
  const index = await manifests(root);
  const preserved = [];
  for (const [version, manifest] of index) {
    if (targets.has(version) || !manifest || !dependsOn(version, targets, index)) continue;
    const inherited = manifest.inherited ?? [];
    if (!Array.isArray(inherited)) throw new Error(`Invalid inherited pages in ${version}`);
    if (manifest.copied !== undefined && !Array.isArray(manifest.copied)) throw new Error(`Invalid copied pages in ${version}`);
    const pages = await Promise.all(inherited.map(async file => ({file: pagePath(file), data: await effectivePage(root, version, file, index)})));
    preserved.push({version, manifest, pages});
  }
  return preserved;
}
async function writePreserved(root, preserved) {
  for (const {version, manifest, pages} of preserved) {
    for (const {file, data} of pages) {
      await fs.mkdir(path.dirname(path.join(root, version, file)), {recursive: true});
      await fs.writeFile(path.join(root, version, file), data);
    }
    await fs.writeFile(path.join(root, version, "_version.manifest.json"), JSON.stringify({...manifest, from: null, inherited: [],
      copied: [...new Set([...(manifest.copied ?? []), ...pages.map(page => page.file)])]}, null, 2) + "\n");
  }
}
/** Keep surviving snapshots independent of a version about to be overwritten. */
export async function preserveSnapshotDependents(root, versions) {
  await assertRoot(root);
  await files(root); // Validate all links before the first write.
  await writePreserved(root, await preservedPages(root, new Set(versions.map(snapshotVersion))));
}
export async function planDocsDeletion({root, versions}) {
  root = path.resolve(root);
  await assertRoot(root);
  versions = [...new Set(versions.map(snapshotVersion))].sort();
  if (!versions.length) throw new Error("Select at least one saved docs version.");
  for (const version of versions) if (!(await fs.lstat(path.join(root, version))).isDirectory()) throw new Error(`Docs version is not a directory: ${version}`);
  const hash = createHash("sha256");
  for (const file of await files(root)) hash.update(file).update("\0").update(await fs.readFile(path.join(root, file)));
  const preserved = await preservedPages(root, new Set(versions));
  const indexPath = path.join(root, "_docset.manifest.json");
  const manifest = await optionalJson(indexPath);
  if (manifest && !Array.isArray(manifest.versions)) throw new Error("Invalid docs version index.");
  return {root, versions, fingerprint: hash.digest("hex"), deletePaths: versions.map(version => path.join(root, version)),
    preservedVersions: preserved.map(entry => entry.version),
    writePaths: preserved.flatMap(entry => [...entry.pages.map(page => path.join(root, entry.version, page.file)), path.join(root, entry.version, "_version.manifest.json")]),
    indexPath};
}
export async function applyDocsDeletion(plan) {
  const current = await planDocsDeletion(plan);
  if (JSON.stringify(current) !== JSON.stringify(plan)) throw new Error("Docs changed after deletion review; review again.");
  const preserved = await preservedPages(plan.root, new Set(plan.versions));
  const manifest = await optionalJson(plan.indexPath);
  await writePreserved(plan.root, preserved);
  for (const directory of plan.deletePaths) await fs.rm(directory, {recursive: true});
  if (manifest) {
    const versions = [...(await manifests(plan.root)).keys()];
    const retained = (manifest.versions ?? []).filter(version => versions.includes(version));
    for (const version of versions) if (!retained.includes(version)) retained.push(version);
    await fs.writeFile(plan.indexPath, JSON.stringify({...manifest, versions: retained,
      currentVersion: retained.includes(manifest.currentVersion) ? manifest.currentVersion : retained[0] ?? "latest",
      updatedAt: new Date().toISOString()}, null, 2) + "\n");
  }
  return {removedPaths: plan.deletePaths};
}
