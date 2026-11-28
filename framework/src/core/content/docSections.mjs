import {fromHtml} from 'hast-util-from-html';

/** Find headings with no prose, code, table, or media before their section ends. */
export function emptyDocSections(html) {
  const nodes = fromHtml(html, {fragment: true}).children;
  const headingDepth = node => /^h[1-6]$/.test(node.tagName ?? '') ? Number(node.tagName[1]) : 0;
  const text = node => node.type === 'text' ? node.value : (node.children ?? []).map(text).join('');
  const hasContent = node => {
    if (headingDepth(node) || ['script', 'style', 'hr'].includes(node.tagName)) return false;
    if (['img', 'video', 'audio', 'iframe'].includes(node.tagName)) return true;
    if (node.type === 'text') return !!node.value.trim();
    return (node.children ?? []).some(hasContent);
  };
  return nodes.flatMap((node, index) => {
    const depth = headingDepth(node);
    if (!depth) return [];
    let end = index + 1;
    while (end < nodes.length && (!headingDepth(nodes[end]) || headingDepth(nodes[end]) > depth)) end++;
    return nodes.slice(index + 1, end).some(hasContent) ? [] : [{id: node.properties?.id ?? '', title: text(node)}];
  });
}
