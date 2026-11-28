import { fromHtml } from "hast-util-from-html";

/** Read the first rendered image, including Astro's local-image placeholder. */
export function firstPostImage(html = "") {
  function findImage(node) {
    if (node.type === "element" && node.tagName === "img") {
      const properties = node.properties ?? {};
      const image = properties.__astro_image_
        ? JSON.parse(String(properties.__astro_image_))
        : properties;
      return image.src ? { src: String(image.src), alt: String(image.alt ?? "") } : undefined;
    }
    for (const child of node.children ?? []) {
      const image = findImage(child);
      if (image) return image;
    }
  }
  return findImage(fromHtml(html, { fragment: true }));
}
