import fs from "node:fs/promises";
import {existsSync} from "node:fs";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {createMarkdownProcessor, parseFrontmatter} from "@astrojs/markdown-remark";
import {markdownConfig} from "./markdownConfig.mjs";

const processors = new Map();
function processor(renderer) {
  if (!processors.has(renderer)) processors.set(renderer, createMarkdownProcessor({
    ...(renderer === "website" ? markdownConfig : {gfm: true, smartypants: false}), syntaxHighlight: false,
  }));
  return processors.get(renderer);
}

/** Advisory rendering checks, using the site's actual Markdown plugins. */
export async function inspectMarkdown({markdown, filePath, renderer = "website", siteRoot = "", assetExists}) {
  if (!["website", "github"].includes(renderer)) throw new Error(`Unknown Markdown renderer: ${renderer}`);
  const findings = [];
  const add = (code, message, needle = "", explicitLine) => {
    const offset = needle ? markdown.indexOf(needle) : -1;
    const line = explicitLine ?? (offset < 0 ? 1 : markdown.slice(0, offset).split(/\r?\n/).length);
    if (!findings.some((item) => item.code === code && item.line === line)) findings.push({file: filePath, line, renderer, code, message});
  };
  let parsed;
  try { parsed = parseFrontmatter(markdown, {frontmatter: "empty-with-lines"}); }
  catch (error) { add("frontmatter", `Invalid frontmatter: ${error.reason ?? error.message}`, "", (error.mark?.line ?? 0) + 2); return findings; }
  if (/^\uFEFF?---\s*\r?\n/.test(markdown) && !parsed.rawFrontmatter) add("frontmatter", "Frontmatter has no closing --- line.");
  for (const key of ["title", "summary", "description"]) {
    if (typeof parsed.frontmatter[key] === "string" && /!?\[\[|!\[/.test(parsed.frontmatter[key])) {
      add("metadata-markdown", `${key} is displayed as plain text; image/wiki markup will appear literally.`, `${key}:`);
    }
  }
  let fence = null;
  for (const [index, line] of parsed.content.split(/\r?\n/).entries()) {
    const match = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (!match) continue;
    if (!fence && !(match[1][0] === "`" && match[2].includes("`"))) fence = {character: match[1][0], length: match[1].length, line: index + 1};
    else if (fence && match[1][0] === fence.character && match[1].length >= fence.length && !match[2].trim()) fence = null;
  }
  if (fence) add("code-fence", "Unclosed code fence can hide the rest of this page inside a code block.", "", fence.line);
  let rendered;
  try { rendered = await (await processor(renderer)).render(parsed.content, {fileURL: pathToFileURL(filePath), frontmatter: parsed.frontmatter}); }
  catch (error) { add("render", error.message); return findings; }
  const html = rendered.code.replace(/<(pre|code)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
  const visible = html.replace(/<[^>]*>/g, "");
  if (renderer === "website") {
    if (/class="language-math"/.test(rendered.code) || /^\s*\$\$\s*$/m.test(parsed.content) && visible.includes("$$")) add("math", "Math markup has no configured math renderer.", "$$");
  }
  if (/class="[^"]*missing-attachment/.test(html)) add("image", "An Obsidian image attachment cannot be found.", (parsed.content.match(/!\[\[[^\n]+/) ?? [""])[0]);
  const rules = [
    ["wiki", /!?\[\[[^\[\]\n]+\]\]|!?\[\[[^\[\]\n]*(?=$)/gm, renderer === "github" ? "Unconverted Obsidian link/embed will appear literally on GitHub." : "Unresolved or malformed Obsidian link/embed."],
    ["directive", /:::[a-z][^\n]*/gi, "Markdown directives are not enabled for this destination."],
    ["highlight", /==[^=\n]+==/g, "Obsidian highlight syntax is not enabled for this destination."],
    ["comment", /%%[\s\S]*?%%/g, "Obsidian comments are not hidden by this destination."],
    ["image-reference", /!\[[^\]\n]*\]\[[^\]\n]*\]/g, "Image reference has no matching definition."],
  ];
  for (const [code, pattern, message] of rules) for (const match of visible.matchAll(pattern)) add(code, message, match[0]);
  if (renderer === "github") {
    for (const match of html.matchAll(/<blockquote\b[^>]*>\s*<p>\[!([a-z_-]+)\]([+-])?([^\n<]*)/gi)) {
      if (!["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"].includes(match[1].toUpperCase())) add("callout", `GitHub does not support the ${match[1]} callout type.`, match[0]);
      else if (match[2] || match[3].trim()) add("callout", "GitHub alerts do not support Obsidian folding or custom titles.", `[!${match[1]}]`);
    }
    if (/<(?:script|style|iframe)\b/i.test(html)) add("html", "GitHub removes this script/style/iframe HTML.");
  }
  const imageUrls = new Set([...rendered.metadata.localImagePaths,
    ...[...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi)].map((match) => match[1]),
    ...(renderer === "website" && typeof parsed.frontmatter.cover === "string" ? [parsed.frontmatter.cover] : []),
  ]);
  for (const url of imageUrls) {
    if (/^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(url)) continue;
    let name;
    try { name = decodeURIComponent(url.split(/[?#]/)[0]); }
    catch { add("image", `Malformed image URL: ${url}`, url); continue; }
    if (name.startsWith("/")) {
      if (siteRoot && !existsSync(path.join(siteRoot, "public", name))) add("image", `Site image cannot be verified under public/: ${url}`, url);
      continue;
    }
    if (path.extname(name) && !/\.(?:apng|avif|bmp|gif|ico|jpe?g|png|svg|webp)$/i.test(name)) add("image-format", `Embedded file is not a supported image: ${url}`, url);
    const candidate = path.resolve(path.dirname(filePath), name);
    if (!(assetExists ? assetExists(name, candidate) : existsSync(candidate))) add("image", `Image file is missing: ${url}`, url);
  }
  return findings;
}

export async function markdownFiles(paths) {
  const files = new Set();
  async function walk(file) {
    const info = await fs.stat(file).catch((error) => { if (error.code === "ENOENT") return null; throw error; });
    if (!info) return;
    if (info.isFile()) { if (/\.mdx?$/i.test(file)) files.add(path.resolve(file)); return; }
    if (!info.isDirectory()) return;
    for (const entry of await fs.readdir(file, {withFileTypes: true})) if (!entry.isSymbolicLink() && ![".git", "node_modules"].includes(entry.name)) await walk(path.join(file, entry.name));
  }
  for (const file of paths) await walk(file);
  return [...files].sort();
}

export async function inspectMarkdownFiles({paths, renderer = "website", siteRoot = ""}) {
  const files = await markdownFiles(paths), findings = [], hash = createHash("sha256");
  for (const filePath of files) {
    const markdown = await fs.readFile(filePath, "utf8"); hash.update(filePath).update(markdown);
    findings.push(...await inspectMarkdown({markdown, filePath, renderer, siteRoot}));
  }
  return {files: files.length, findings, fingerprint: hash.digest("hex")};
}

export function formatMarkdownFindings(report, root = process.cwd(), limit = 25) {
  return report.findings.slice(0, limit).map((item) => `${path.relative(root, item.file) || item.file}:${item.line} [${item.renderer}] ${item.message}`)
    .concat(report.findings.length > limit ? [`${report.findings.length - limit} more warning(s); see the full report.`] : []).join("\n");
}
