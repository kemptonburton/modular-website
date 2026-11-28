import fs from "node:fs";
import path from "node:path";

const explicitTargets = new Map();

function slugifySegment(segment) {
  return segment
    .trim()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function splitHref(value) {
  const raw = String(value ?? "");
  const suffixIndex = [raw.indexOf("?"), raw.indexOf("#")]
    .filter((index) => index >= 0)
    .sort((left, right) => left - right)[0] ?? -1;

  if (suffixIndex === -1) {
    return { pathname: raw, suffix: "" };
  }

  return {
    pathname: raw.slice(0, suffixIndex),
    suffix: raw.slice(suffixIndex),
  };
}

function decodePathname(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function isExternalHref(value) {
  return /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(String(value ?? "").trim());
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function encodePathSegments(value) {
  return value
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function linkHrefForDocsTarget(target, markdownFile) {
  const { pathname, suffix } = splitHref(target);
  const decodedPathname = decodePathname(pathname);
  if (!decodedPathname || isExternalHref(decodedPathname) || decodedPathname.startsWith("/")) {
    return null;
  }

  if (!/\.(md|mdx)$/i.test(decodedPathname)) {
    return null;
  }

  if (!markdownFile) {
    return null;
  }

  const markdownPath = path.normalize(markdownFile);
  const docsRootMarker = `${path.sep}src${path.sep}content${path.sep}docs`;
  const docsRootIndex = markdownPath.lastIndexOf(docsRootMarker);
  if (docsRootIndex === -1) {
    return null;
  }

  const docsRoot = markdownPath.slice(0, docsRootIndex + docsRootMarker.length);
  const resolvedTarget = path.resolve(path.dirname(markdownPath), decodedPathname);
  const relativeTarget = path.relative(docsRoot, resolvedTarget);

  if (relativeTarget.startsWith("..") || path.isAbsolute(relativeTarget)) {
    return null;
  }

  const normalizedTarget = relativeTarget.replaceAll(path.sep, "/").replace(/\.(md|mdx)$/i, "");
  const parts = normalizedTarget.split("/").filter(Boolean);

  if (parts.length < 2) {
    return null;
  }

  const [version, category, ...rest] = parts;
  const slug = rest
    .map((segment, index) => {
      if (index === rest.length - 1 && /^readme$/i.test(segment)) {
        return "";
      }
      return slugifySegment(segment);
    })
    .filter(Boolean)
    .join("/");

  const docSegments = [version, category, ...(slug ? slug.split("/") : [])].map((segment) =>
    encodeURIComponent(segment),
  );

  return `/docs/${docSegments.join("/")}${suffix}`;
}

function linkForTarget(target) {
  const [rawPath, alias] = target.split("|");
  const label = (alias || rawPath).trim();
  const normalized = decodePathname(rawPath.trim().replace(/\.md$/i, ""));
  const explicit = explicitTargets.get(normalized.toLowerCase());

  if (explicit) {
    return { href: explicit, label };
  }

  const lastSegment = normalized.split("/").filter(Boolean).pop() || normalized;
  const slug = slugifySegment(lastSegment);

  return {
    href: slug ? `/docs/${slug}` : "/docs",
    label,
  };
}

function rewriteMarkdownLink(node, markdownFile) {
  if (!node || node.type !== "link" || typeof node.url !== "string") {
    return;
  }

  const nextHref = linkHrefForDocsTarget(node.url, markdownFile);
  if (nextHref) {
    node.url = nextHref;
  }
}

function imageNodeForTarget(target, markdownFile) {
  const [rawName, rawSize] = target.split("|");
  const name = rawName.trim();
  const width = rawSize?.trim();
  const fileDirectory = markdownFile ? path.dirname(markdownFile) : undefined;
  const candidates = fileDirectory
    ? [
        path.join(fileDirectory, "_attachments", name),
        path.join(fileDirectory, name),
        path.join(fileDirectory, "..", "_attachments", name),
      ]
    : [];
  const found = candidates.find((candidate) => fs.existsSync(candidate));

  if (!found) {
    return {
      type: "html",
      value: `<span class="missing-attachment">Missing attachment: ${escapeHtml(name)}</span>`,
    };
  }

  const relativePath = path.relative(fileDirectory, found).replaceAll(path.sep, "/");
  const image = {
    type: "image",
    url: encodePathSegments(relativePath),
    alt: name.replace(/\.[a-z0-9]+$/i, ""),
  };

  if (width && /^\d+$/.test(width)) {
    image.data = {
      hProperties: {
        width,
      },
    };
  }

  return image;
}

function nodesForWikiSyntax(value, markdownFile) {
  const pattern = /(!)?\[\[([^\]]+)\]\]/g;
  const nodes = [];
  let cursor = 0;
  let match;

  while ((match = pattern.exec(value)) !== null) {
    if (match.index > cursor) {
      nodes.push({ type: "text", value: value.slice(cursor, match.index) });
    }

    const isImage = Boolean(match[1]);
    const target = match[2];

    if (isImage) {
      nodes.push(imageNodeForTarget(target, markdownFile));
    } else {
      const link = linkForTarget(target);
      nodes.push({
        type: "html",
        value: `<a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a>`,
      });
    }

    cursor = match.index + match[0].length;
  }

  if (cursor < value.length) {
    nodes.push({ type: "text", value: value.slice(cursor) });
  }

  return nodes;
}

function nodeTextContent(node) {
  if (!node) {
    return "";
  }

  if (typeof node.value === "string") {
    return node.value;
  }

  if (!Array.isArray(node.children)) {
    return "";
  }

  return node.children.map((child) => nodeTextContent(child)).join("");
}

function prettifyCalloutType(value) {
  return value
    .trim()
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function normalizeCalloutType(value) {
  return value.trim().toLowerCase();
}

function calloutToneForType(value) {
  const normalized = normalizeCalloutType(value);

  if (["abstract", "summary", "tldr", "tip", "hint", "important"].includes(normalized)) {
    return "tip";
  }

  if (["info", "todo", "note"].includes(normalized)) {
    return "info";
  }

  if (["success", "check", "done"].includes(normalized)) {
    return "success";
  }

  if (["question", "help", "faq"].includes(normalized)) {
    return "question";
  }

  if (["warning", "caution", "attention"].includes(normalized)) {
    return "warning";
  }

  if (["failure", "fail", "missing", "danger", "error", "bug"].includes(normalized)) {
    return "danger";
  }

  if (["example"].includes(normalized)) {
    return "example";
  }

  if (["quote", "cite"].includes(normalized)) {
    return "quote";
  }

  return "note";
}

function transformCalloutBlockquote(node) {
  if (!node || node.type !== "blockquote" || !Array.isArray(node.children) || node.children.length === 0) {
    return;
  }

  const [firstChild, ...restChildren] = node.children;
  if (!firstChild || firstChild.type !== "paragraph") {
    return;
  }

  const sourceText = nodeTextContent(firstChild).trim();
  const [calloutHeader = "", ...bodyLines] = sourceText.split(/\r?\n/);
  const match = calloutHeader.trim().match(/^\[!([a-z0-9_-]+)\]([+-])?\s*(.*)$/i);
  if (!match) {
    return;
  }

  const [, rawType, foldMarker, rawTitle] = match;
  const calloutType = normalizeCalloutType(rawType);
  const tone = calloutToneForType(calloutType);
  const title = rawTitle.trim() || prettifyCalloutType(calloutType);

  node.data = {
    ...(node.data ?? {}),
    hProperties: {
      ...(node.data?.hProperties ?? {}),
      className: ["obsidian-callout"],
      "data-callout": calloutType,
      "data-callout-tone": tone,
      ...(foldMarker ? { "data-callout-foldable": "true", "data-callout-fold": foldMarker } : {}),
    },
  };

  const titleNode = {
    type: "paragraph",
    data: {
      hName: "div",
      hProperties: {
        className: ["obsidian-callout-title"],
      },
    },
    children: [
      {
        type: "text",
        value: title,
      },
    ],
  };

  const bodyText = bodyLines.join("\n").trim();
  const inlineBodyNode =
    bodyText.length > 0
      ? {
          type: "paragraph",
          children: [
            {
              type: "text",
              value: bodyText,
            },
          ],
        }
      : null;

  const contentChildren = [
    ...(inlineBodyNode ? [inlineBodyNode] : []),
    ...restChildren,
  ];
  node.children = [titleNode, ...contentChildren];
}

function transformNode(node, markdownFile) {
  if (node?.type === "blockquote") {
    for (const child of node.children ?? []) {
      transformNode(child, markdownFile);
    }

    transformCalloutBlockquote(node);
    return;
  }

  rewriteMarkdownLink(node, markdownFile);

  if (!node || !Array.isArray(node.children)) {
    return;
  }

  const nextChildren = [];

  for (const child of node.children) {
    if (child.type === "text" && child.value.includes("[[")) {
      nextChildren.push(...nodesForWikiSyntax(child.value, markdownFile));
      continue;
    }

    transformNode(child, markdownFile);
    nextChildren.push(child);
  }

  node.children = nextChildren;
}

export default function remarkObsidianLinks() {
  return (tree, file) => {
    transformNode(tree, file?.history?.[0]);
  };
}
