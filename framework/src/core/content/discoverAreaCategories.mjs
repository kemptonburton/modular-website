import fs from "node:fs";
import path from "node:path";
import { parseFrontmatter } from "@astrojs/markdown-remark";

const labelFor = (name) => name.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const folders = (root) => fs.existsSync(root)
  ? fs.readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => entry.name).sort()
  : [];
const readJson = (file) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const compare = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title);
const validId = (id) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
function hasChildDocuments(folder, root = true) {
  return fs.readdirSync(folder, { withFileTypes: true }).some((entry) => {
    if (entry.name.startsWith(".") || ["custom", "images", "_attachments"].includes(entry.name)) return false;
    if (entry.isDirectory()) return hasChildDocuments(path.join(folder, entry.name), false);
    return /\.mdx?$/.test(entry.name) && (!root || !/^index\.mdx?$/.test(entry.name));
  });
}

/** Category and area folders are the registry; metadata only customizes presentation. */
export function discoverAreaCategories(root) {
  const categories = folders(root).map((id) => {
    if (!validId(id)) throw new Error(`Use lowercase, hyphen-separated category folder names: ${id}`);
    const metadata = readJson(path.join(root, id, "category.json"));
    return { ...metadata, id, title: metadata.title ?? labelFor(id) };
  }).sort(compare);
  const ids = new Set(categories.map((category) => category.id));
  const areas = categories.flatMap((category) => folders(path.join(root, category.id)).flatMap((id) => {
    const folder = path.join(root, category.id, id);
    const metadata = readJson(path.join(folder, "area.json"));
    const indexFile = ["index.md", "index.mdx"].find((name) => fs.existsSync(path.join(folder, name)));
    // Ignore asset-only folders and unfinished areas until they have an entry point.
    if (!indexFile && !metadata.component && !metadata.entrySlug) return [];
    if (!validId(id)) {
      throw new Error(`Use lowercase, hyphen-separated category and area folder names: ${category.id}/${id}`);
    }
    if (ids.has(id)) throw new Error(`Area IDs must be unique and cannot match a category: ${id}`);
    ids.add(id);
    const frontmatter = indexFile ? parseFrontmatter(fs.readFileSync(path.join(folder, indexFile), "utf8")).frontmatter : {};
    // Draft areas stay in the repository but are omitted from every public route and directory.
    if (frontmatter.draft === true) return [];
    const hasChildren = hasChildDocuments(folder);
    const contentRoot = `area-categories/${category.id}/${id}`;
    const area = {
      ...frontmatter,
      entry: hasChildren ? "collection" : "document",
      ...metadata,
      id,
      category: category.id,
      root: contentRoot,
      title: metadata.title ?? frontmatter.title ?? labelFor(id),
    };
    if (area.component) area.component = `${contentRoot}/${area.component.replace(/^\.\//, "")}`;
    if (area.updated instanceof Date) area.updated = area.updated.toISOString().slice(0, 10);
    return [area];
  }).sort(compare));
  return { categories, areas };
}
