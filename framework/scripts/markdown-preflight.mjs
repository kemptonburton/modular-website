import path from "node:path";
import {inspectMarkdownFiles, formatMarkdownFindings} from "../src/core/content/markdownPreflight.mjs";
const root = process.cwd();
const paths = process.argv.slice(2).filter((value) => !value.startsWith("--"));
const report = await inspectMarkdownFiles({paths: (paths.length ? paths : ["resources", "src/content", "src/pages"]).map((file) => path.resolve(root, file)), siteRoot: root});
console.log(process.argv.includes("--json") ? JSON.stringify(report, null, 2) : `${report.files} Markdown file(s) checked.\n${formatMarkdownFindings(report, root) || "No known rendering problems."}`);
if (report.findings.length) process.exitCode = 1;
