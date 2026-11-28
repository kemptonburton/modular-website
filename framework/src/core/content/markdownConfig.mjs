import remarkObsidianLinks from "../../lib/remarkObsidianLinks.mjs";
import remarkVideos from "../../lib/remarkVideos.mjs";
import rehypeResponsiveTables from "../../lib/rehypeResponsiveTables.mjs";
import rehypeFigures from "../../lib/rehypeFigures.mjs";

export const markdownConfig = {
  remarkPlugins: [remarkObsidianLinks, remarkVideos],
  rehypePlugins: [rehypeResponsiveTables, rehypeFigures],
  syntaxHighlight: {type: "shiki", excludeLangs: ["math", "mermaid"]},
  shikiConfig: {themes: {light: "github-light", dark: "github-dark"}, defaultColor: false},
};
