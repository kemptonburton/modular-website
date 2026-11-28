import path from "node:path";
import {fileURLToPath} from "node:url";
import * as prompts from "@clack/prompts";
import siteConfig from "../resources/site.config.mjs";
import {planDocsDeletion, applyDocsDeletion} from "./docs-snapshots.mjs";

export async function main(argv = process.argv.slice(2)) {
  const args = {};
  for (let index = 0; index < argv.length; index++) {
    const option = argv[index];
    if (["--yes", "--dry-run", "--json"].includes(option)) args[option.slice(2)] = true;
    else if (["--docset", "--versions", "--version", "--expected-fingerprint"].includes(option)) args[option.slice(2)] = argv[++index];
    else throw new Error(`Unknown docs deletion option: ${option}`);
  }
  const docset = (siteConfig.docs ?? []).find(entry => entry.id === args.docset && entry.source?.type === "filesystem");
  if (!docset) throw new Error("Choose one configured filesystem docset with --docset.");
  const root = path.resolve(process.cwd(), docset.source.root, docset.source.docsPath ?? "docs");
  const relative = path.relative(process.cwd(), root);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Only website-owned saved docs snapshots can be deleted.");
  const plan = await planDocsDeletion({root, versions: String(args.versions ?? args.version ?? "").split(",").filter(Boolean)});
  if (args["expected-fingerprint"] && args["expected-fingerprint"] !== plan.fingerprint) throw new Error("Docs changed after deletion review; review again.");
  if (args.json && !args["dry-run"]) throw new Error("--json requires --dry-run.");
  if (args.json) { console.log(JSON.stringify(plan)); return; }
  prompts.note(`Remove saved docs:\n${plan.deletePaths.join("\n")}\n\nPreserve inherited pages in: ${plan.preservedVersions.join(", ") || "None"}\nUpdate index: ${plan.indexPath}\n\nLatest and external source files stay unchanged. No Git tags, commits or pushes.`, "Review docs deletion");
  if (args["dry-run"]) return;
  if (!args.yes) {
    const confirmed = await prompts.confirm({message: "Delete these saved docs versions locally?", initialValue: false});
    if (prompts.isCancel(confirmed) || !confirmed) return;
  }
  await applyDocsDeletion(plan);
  prompts.log.success("Saved docs versions removed locally. Website publication is a separate action.");
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1; });
