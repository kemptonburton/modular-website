import fs from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawn, spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import * as prompts from "@clack/prompts";
import siteConfig from "../resources/site.config.mjs";
import {readContentSource} from "../src/core/content/contentSource.mjs";
import {inspectMarkdownFiles, formatMarkdownFindings} from "../src/core/content/markdownPreflight.mjs";
import {snapshotVersion} from "./docs-snapshots.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const menuChoices = [
  {value: "dev", label: "Start dev server", hint: "preview local and configured external content"},
  {value: "docs:version", label: "Manage docs", hint: "create, refresh or delete saved versions locally"},
  {value: "publish", label: "Publish website", hint: "prepare content, check, build and review a push to main"},
];
class Cancelled extends Error {}
function answer(value) {
  if (prompts.isCancel(value)) throw new Cancelled();
  return value;
}

export function normalizeOperation(value) {
  const aliases = {site: "dev", docs: "docs:version", version: "docs:version", "docs-version": "docs:version",
    "docs:generate": "docs:version", generate: "docs:version", major: "docs:version", minor: "docs:version",
    patch: "docs:version", "docs:major": "docs:version", "docs:minor": "docs:version", "docs:patch": "docs:version",
    push: "publish", "1": "dev", "2": "docs:version", "3": "publish"};
  return aliases[value] ?? value;
}

function parseArgs(argv) {
  const args = {operation: "", host: "0.0.0.0", port: "", docset: "", version: "", bump: "", fromVersion: "", yes: false, dryRun: false, help: false};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i];
    if (key === "--yes" || key === "-y") args.yes = true;
    else if (key === "--dry-run") args.dryRun = true;
    else if (key === "--help" || key === "-h") args.help = true;
    else if (["--operation", "--host", "--port", "--docset", "--version", "--release-version", "--bump", "--from-version"].includes(key)) {
      const field = key === "--release-version" ? "version" : key === "--from-version" ? "fromVersion" : key.slice(2);
      if (!argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error(`Missing value for ${key}.`);
      args[field] = argv[++i];
    } else throw new Error(`Unknown option: ${key}`);
  }
  if (!args.bump && /^(?:docs:)?(major|minor|patch)$/.test(args.operation)) args.bump = args.operation.replace("docs:", "");
  args.operation = normalizeOperation(args.operation);
  return args;
}

export function docsVersionArgs(args, {dryRun = false} = {}) {
  return ["scripts/docs-version.mjs", "--docset", args.docset,
    ...(args.version ? ["--version", args.version] : ["--bump", args.bump]),
    ...(args.fromVersion ? ["--from-version", args.fromVersion] : []), ...(dryRun ? ["--dry-run"] : [])];
}

function npmArgs(script, args = []) {
  const cli = process.env.npm_execpath || path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js");
  return [cli, "run", script, ...(args.length ? ["--", ...args] : [])];
}

export async function runCommand(command, args, {cwd = repoRoot} = {}) {
  await new Promise((resolve, reject) => {
    const child = spawn(command, args, {cwd, stdio: "inherit", shell: false, windowsHide: true});
    child.on("error", reject);
    child.on("exit", (code) => code === 0 ? resolve() : reject(new Error(`Command failed (${code}): ${command} ${args.join(" ")}`)));
  });
}

function gitAt(root, args) {
  const result = spawnSync("git", args, {cwd: root, encoding: "utf8", windowsHide: true});
  if (result.status !== 0) throw new Error(result.stderr?.trim() || "Git command failed.");
  return args.includes("-z") ? result.stdout : result.stdout.trim();
}

async function reviewSignature(root, git) {
  const hash = createHash("sha256").update(git(["status", "--short", "--untracked-files=all"])).update(git(["diff", "HEAD", "--binary"]));
  for (const file of git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean)) {
    const fullPath = path.join(root, file);
    const stats = await fs.lstat(fullPath);
    hash.update(file).update("\0").update(stats.isSymbolicLink() ? await fs.readlink(fullPath) : await fs.readFile(fullPath));
  }
  return hash.digest("hex");
}

/** Prepare locally, then ask once before committing and pushing the website. */
export async function reviewMarkdownWarnings(report, {root = repoRoot, select = prompts.select} = {}) {
  if (!report.findings.length) return true;
  const reportPath = path.join(root, ".astro/markdown-preflight.json");
  await fs.mkdir(path.dirname(reportPath), {recursive: true});
  await fs.writeFile(reportPath, JSON.stringify(report, null, 2));
  prompts.note(`${formatMarkdownFindings(report, root)}\n\nFull report: ${reportPath}`, "Markdown rendering warnings");
  const choice = answer(await select({message: "Continue despite Markdown rendering warnings?", initialValue: "back", options: [
    {value: "continue", label: "Continue anyway"}, {value: "back", label: "Back — keep preparation local"}, {value: "cancel", label: "Cancel publication"},
  ]}));
  if (choice === "cancel") throw new Cancelled();
  return choice === "continue";
}

export async function publishWebsite({root = repoRoot, dryRun = false, yes = false, run = runCommand,
  git = (args) => gitAt(root, args), confirm = prompts.confirm, text = prompts.text, markdownReview = reviewMarkdownWarnings} = {}) {
  if (path.resolve(git(["rev-parse", "--show-toplevel"])).toLowerCase() !== path.resolve(root).toLowerCase()) throw new Error("Publish must run in the website Git checkout.");
  if (git(["branch", "--show-current"]) !== "main") throw new Error("Publish website requires main. Review and merge your branch into main first.");
  const remote = git(["remote", "get-url", "origin"]);
  prompts.note(`Website: ${root}\nDestination: ${remote}\nBranch: main`, "Publication destination");
  await run(process.execPath, ["scripts/content-publish.mjs", "--strict", "--dry-run"], {cwd: root});
  if (dryRun) {
    prompts.log.info("Would prepare content, run check and build, then review the commit and push. No files or remote state changed.");
    return false;
  }
  prompts.log.step("Preparing configured content");
  await run(process.execPath, ["scripts/content-publish.mjs", "--strict"], {cwd: root});
  const markdownReport = await inspectMarkdownFiles({paths: ["resources", "src/content", "src/pages"].map((entry) => path.join(root, entry)), siteRoot: root});
  if (!await markdownReview(markdownReport, {root})) return false;
  for (const script of ["check", "build"]) {
    prompts.log.step(`Running website ${script}`);
    await run(process.execPath, npmArgs(script), {cwd: root});
  }
  const currentMarkdown = await inspectMarkdownFiles({paths: ["resources", "src/content", "src/pages"].map((entry) => path.join(root, entry)), siteRoot: root});
  if (currentMarkdown.fingerprint !== markdownReport.fingerprint) throw new Error("Markdown changed after its rendering review. Review publication again.");
  const status = git(["status", "--short", "--untracked-files=all"]);
  const head = git(["rev-parse", "HEAD"]);
  const signature = await reviewSignature(root, git);
  prompts.note(status || "Working tree is clean; push the existing main commit.", "Website changes to publish");
  const message = status ? yes ? "site: publish website" : answer(await text({message: "Commit message", initialValue: "site: publish website", validate: (value) => !value?.trim() ? "Enter a commit message." : undefined})) : "";
  if (!yes && !answer(await confirm({message: "Commit the reviewed changes and push main now?", initialValue: false}))) {
    prompts.log.info("Prepared website saved locally. Nothing was committed or pushed.");
    return false;
  }
  if (git(["branch", "--show-current"]) !== "main" || git(["rev-parse", "HEAD"]) !== head || await reviewSignature(root, git) !== signature) {
    throw new Error("Website changed during review. Run Publish website again.");
  }
  if (status) {
    git(["add", "-A", "--", "."]);
    git(["commit", "-m", message.trim()]);
  }
  git(["push", "origin", "HEAD:refs/heads/main"]);
  prompts.log.success("Pushed website main. Check the hosting deployment for completion.");
  return true;
}

async function chooseDocs(args) {
  const docsets = (siteConfig.docs ?? []).filter((entry) => entry.source?.type === "filesystem");
  if (!docsets.length) throw new Error("No documentation is configured in resources/site.config.mjs.");
  const options = await Promise.all(docsets.map(async (entry) => {
    const versionsRoot = path.resolve(repoRoot, entry.source.root, entry.source.docsPath ?? "docs");
    const configured = await readContentSource(path.dirname(versionsRoot));
    const source = configured?.sourceRoot ?? path.join(versionsRoot, "latest");
    return {value: entry.id, label: entry.title, hint: `${configured ? "Configured folder" : "Website content"}: ${source}`};
  }));
  if (!args.docset) args.docset = answer(await prompts.multiselect({message: "Which documentation should be versioned?", options, initialValues: options.length === 1 ? [options[0].value] : [], required: true})).join(",");
  if (!args.version && !args.bump) {
    const bump = answer(await prompts.select({message: "Documentation version", initialValue: "patch", options: [
      {value: "patch", label: "Next patch"}, {value: "minor", label: "Next minor"}, {value: "major", label: "Next major"},
      {value: "custom", label: "Enter a version"},
    ]}));
    if (bump === "custom") args.version = answer(await prompts.text({message: "Version", validate: (value) => !/^[a-z0-9][a-z0-9._+-]*$/i.test(value ?? "") || /^(latest|current|staging)$/i.test(value) ? "Enter a version such as 2.1.0." : undefined}));
    else args.bump = bump;
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Website menu: npm run site:menu\n\nStart dev server: --operation dev [--host localhost] [--port 4321]\nVersion docs: --operation docs:version --docset your-docset --bump patch\nDelete saved docs: --operation docs:delete --docset your-docset --version 1.0.1\nPublish website: --operation publish\n\nUse --dry-run to preview without writes, builds or pushes. Versioning uses configured source files; it never pulls Git repositories. --docset accepts comma-separated IDs or all. The docs:major, docs:minor and docs:patch operation aliases remain supported.");
    return;
  }
  prompts.intro("Website menu");
  let operation = args.operation || answer(await prompts.select({message: "What would you like to do?", options: menuChoices}));
  if (!menuChoices.some((entry) => entry.value === operation) && operation !== "docs:delete") throw new Error(`Unknown operation: ${operation}`);
  if (operation === "docs:version" && !args.version && !args.bump) {
    const action = answer(await prompts.select({message: "Documentation action", options: [
      {value: "version", label: "Create or refresh a version", hint: "an existing version is refreshed from current source"},
      {value: "delete", label: "Delete saved versions", hint: "latest and external source files stay unchanged"},
    ]}));
    if (action === "delete") operation = "docs:delete";
  }
  if (operation === "dev") {
    const commandArgs = npmArgs("dev", ["--host", args.host, ...(args.port ? ["--port", args.port] : [])]);
    if (args.dryRun) prompts.log.info(`[dry-run] Start dev server: ${process.execPath} ${commandArgs.join(" ")}`);
    else await runCommand(process.execPath, commandArgs);
  } else if (operation === "docs:delete") {
    const docsets = (siteConfig.docs ?? []).filter(entry => entry.source?.type === "filesystem");
    args.docset ||= answer(await prompts.select({message: "Which documentation?", options: docsets.map(entry => ({value: entry.id, label: entry.title}))}));
    const docset = docsets.find(entry => entry.id === args.docset);
    if (!docset) throw new Error("Choose one configured docset.");
    const root = path.resolve(repoRoot, docset.source.root, docset.source.docsPath ?? "docs");
    const versions = (await fs.readdir(root, {withFileTypes: true})).filter(entry => {
      if (!entry.isDirectory()) return false;
      try { snapshotVersion(entry.name); return true; } catch { return false; }
    }).map(entry => entry.name);
    if (!versions.length) { prompts.log.info("No saved docs versions."); return; }
    const selected = args.version ? args.version.split(",") : answer(await prompts.multiselect({message: "Saved docs versions to delete", required: true, initialValues: [], options: versions.map(version => ({value: version, label: version}))}));
    await runCommand(process.execPath, ["scripts/docs-delete.mjs", "--docset", args.docset, "--versions", selected.join(","), ...(args.dryRun ? ["--dry-run"] : []), ...(args.yes ? ["--yes"] : [])]);
  } else if (operation === "docs:version") {
    await chooseDocs(args);
    await runCommand(process.execPath, docsVersionArgs(args, {dryRun: true}));
    if (!args.dryRun && (args.yes || answer(await prompts.confirm({message: "Create these documentation versions locally?", initialValue: false})))) {
      await runCommand(process.execPath, docsVersionArgs(args));
      prompts.log.success("Documentation versions prepared locally. Choose Publish website when ready.");
    } else if (!args.dryRun) prompts.log.info("Versioning cancelled; no files changed.");
  } else await publishWebsite(args);
  prompts.outro("Website menu finished");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => {
  if (error instanceof Cancelled) return prompts.cancel("Website menu cancelled.");
  prompts.log.error(error.message);
  process.exitCode = 1;
});
