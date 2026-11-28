/** Offer a vertical layout for wide flowcharts without changing their nodes or edges. */
/** @param {string} source */
export function stackedFlowchart(source) {
  const frontmatter = source.match(/^\s*---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] ?? "";
  const body = source.slice(frontmatter.length);
  const declaration = body.match(/(^|\n)([\t ]*)(flowchart|graph)([\t ]+)(LR|RL)(?=[\t ;\r\n]|$)/);
  if (!declaration) return null;
  const stacked = body.replace(declaration[0], declaration[0].replace(/(LR|RL)$/, declaration[5] === "LR" ? "TB" : "BT"));
  // Wrap plain connector labels without altering quoted/Markdown labels or node text.
  return frontmatter + stacked.replace(/"(?:\\.|[^"\\])*"|`[^`]*`|([<]?[-.=]+>?)\|([^|\r\n]+)\|/g, (match, arrow, label) => {
    if (!arrow || /["`<>]/.test(label)) return match;
    const lines = [""];
    for (const word of label.trim().split(/\s+/)) {
      const last = lines.length - 1;
      if (lines[last] && lines[last].length + word.length + 1 > 18) lines.push(word);
      else lines[last] += (lines[last] ? " " : "") + word;
    }
    return `${arrow}|${lines.join("<br/>")}|`;
  });
}
