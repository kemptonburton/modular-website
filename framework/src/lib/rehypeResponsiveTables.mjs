/** Keep native table layout while allowing wide Markdown tables to scroll. */
export default function rehypeResponsiveTables() {
  return function transform(tree) {
    function walk(parent) {
      if (!Array.isArray(parent.children)) return;
      parent.children = parent.children.map(node => {
        walk(node);
        if (node.type !== "element" || node.tagName !== "table" || parent.properties?.className?.includes("markdown-table-scroll")) return node;
        return {
          type: "element",
          tagName: "div",
          properties: { className: ["markdown-table-scroll"], tabIndex: 0, role: "region", ariaLabel: "Scrollable table" },
          children: [node],
        };
      });
    }
    walk(tree);
  };
}
