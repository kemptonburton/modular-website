const meaningful = (children = []) => children.filter((node) => node.type !== "text" || node.value.trim());
const isElement = (node, tag) => node?.type === "element" && node.tagName === tag;

/** An image followed by an italic caption becomes a figure in every Markdown document. */
export default function rehypeFigures() {
  return (tree) => {
    const nodes = meaningful(tree.children);
    const figures = [];
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index];
      const children = meaningful(node.children);
      if (!isElement(node, "p") || children.length !== 1 || !isElement(children[0], "img")) {
        figures.push(node);
        continue;
      }
      const image = children[0];
      const next = nodes[index + 1];
      const nextChildren = meaningful(next?.children);
      const caption = isElement(next, "p") && nextChildren.length === 1 && isElement(nextChildren[0], "em") ? nextChildren[0] : null;
      const figure = {
        type: "element", tagName: "figure", properties: { className: ["markdown-figure"] },
        children: [{
          type: "element", tagName: "button",
          properties: { type: "button", "data-image-zoom": "", ariaLabel: `Enlarge ${image.properties?.alt || "image"}` },
          children: [image],
        }],
      };
      if (caption) {
        figure.children.push({ type: "element", tagName: "figcaption", properties: {}, children: caption.children });
        index++;
      }
      figures.push(figure);
    }
    tree.children = [];
    for (let index = 0; index < figures.length; index++) {
      if (!isElement(figures[index], "figure")) { tree.children.push(figures[index]); continue; }
      const group = [figures[index]];
      while (isElement(figures[index + 1], "figure")) group.push(figures[++index]);
      tree.children.push(group.length === 1 ? group[0] : {
        type: "element", tagName: "div", properties: { className: ["markdown-image-gallery"] }, children: group,
      });
    }
  };
}
