import { stackedFlowchart } from "../core/content/mermaidLayout.mjs";

interface Diagram {
  source: string;
  chart: HTMLElement;
  details: HTMLDetailsElement;
  message: HTMLElement;
  theme?: string;
  rendered: boolean;
  width?: number;
}

const diagrams = new Map<HTMLElement, Diagram>();
let library: Promise<typeof import("mermaid")["default"]> | undefined;
let queue = Promise.resolve();
let revision = 0;
let diagramId = 0;
let resizeTimer: ReturnType<typeof setTimeout>;
const sizes = new ResizeObserver(entries => {
  if (!entries.some(entry => Math.abs(entry.contentRect.width - (diagrams.get(entry.target as HTMLElement)?.width ?? 0)) > 1)) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(scheduleDiagrams, 100);
});

function collectDiagrams() {
  for (const figure of diagrams.keys()) if (!figure.isConnected) { sizes.unobserve(figure); diagrams.delete(figure); }
  document.querySelectorAll<HTMLElement>('.docs-prose pre code.language-mermaid, .docs-prose pre[data-language="mermaid"] code').forEach(code => {
    const pre = code.closest("pre")!;
    if (pre.dataset.mermaidSource) return;
    pre.dataset.mermaidSource = "true";
    const source = code.textContent ?? "";
    const block = pre.closest<HTMLElement>(".code-block-shell") ?? pre;
    const figure = document.createElement("figure");
    figure.className = "mermaid-diagram";
    const chart = document.createElement("div");
    chart.className = "mermaid-chart";
    chart.tabIndex = 0;
    chart.setAttribute("role", "region");
    chart.setAttribute("aria-label", "Diagram. Scroll horizontally if needed, or click to enlarge.");
    const message = document.createElement("p");
    message.className = "mermaid-error";
    message.setAttribute("role", "status");
    message.hidden = true;
    const details = document.createElement("details");
    details.className = "mermaid-source";
    details.open = true;
    const summary = document.createElement("summary");
    summary.textContent = "Diagram source";
    details.append(summary);
    block.replaceWith(figure);
    details.append(block);
    figure.append(chart, message, details);
    const diagram = { source, chart, details, message, rendered: false };
    diagrams.set(figure, diagram);
    sizes.observe(figure);
  });
}

async function renderDiagrams(request: number) {
  if (request !== revision) return;
  collectDiagrams();
  const theme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
  const pending = [...diagrams].filter(([figure, diagram]) => figure.clientWidth > 0 && (diagram.theme !== theme || Math.abs(figure.clientWidth - (diagram.width ?? 0)) > 1));
  if (!pending.length) return;
  library ??= import("mermaid").then(module => module.default).catch(error => { library = undefined; throw error; });
  const mermaid = await library;
  await document.fonts.ready;
  if (request !== revision) return;
  const dark = theme === "dark";
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    suppressErrorRendering: true,
    theme: "base",
    look: "classic",
    layout: "dagre",
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
    htmlLabels: false,
    flowchart: { htmlLabels: false, nodeSpacing: 16, rankSpacing: 48, padding: 12, diagramPadding: 12, wrappingWidth: 120, minNodeWidth: 100, curve: "rounded", subGraphTitleMargin: { top: 12, bottom: 16 } },
    themeCSS: ".node rect, .node polygon, .node path { stroke-width: 1.25px; filter: none; } .node rect { rx: 8px; ry: 8px; } .cluster rect { rx: 12px; ry: 12px; stroke-width: 1px; filter: none; } .nodeLabel, .cluster-label { font-weight: 500; } .edgePath .path, .flowchart-link { stroke-width: 1.4px; } .edgeLabel rect { opacity: 1; rx: 4px; ry: 4px; }",
    themeVariables: {
      darkMode: dark,
      fontSize: "16px",
      primaryColor: dark ? "#121e2c" : "#f0f5fc",
      primaryTextColor: dark ? "#e5edf7" : "#17263b",
      primaryBorderColor: dark ? "#5c7799" : "#8ca4c3",
      lineColor: dark ? "#9aadc2" : "#64748b",
      secondaryColor: dark ? "#182434" : "#eaf1fa",
      tertiaryColor: dark ? "#0e141d" : "#f8fafc",
      clusterBkg: dark ? "#0e141d" : "#f8fafc",
      clusterBorder: dark ? "#37485e" : "#bac8da",
      edgeLabelBackground: dark ? "#0a0a0a" : "#ffffff",
    },
  });
  for (const [figure, diagram] of pending) {
    if (request !== revision) return;
    if (!figure.isConnected) continue;
    try {
      const width = figure.clientWidth;
      const parseDrawing = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
      const viewBox = (drawing: Element) => drawing.getAttribute("viewBox")!.split(/[\s,]+/).map(Number);
      let drawing = parseDrawing((await mermaid.render(`mermaid-${++diagramId}`, diagram.source)).svg);
      let layout = "original";
      // Reflow before scaling: tiny labels are not made readable by sharper pixels.
      const stacked = width / viewBox(drawing)[2] < .85 ? stackedFlowchart(diagram.source) : null;
      if (stacked) {
        try {
          const alternative = parseDrawing((await mermaid.render(`mermaid-${++diagramId}`, stacked)).svg);
          if (viewBox(alternative)[2] < viewBox(drawing)[2]) { drawing = alternative; layout = "stacked"; }
        } catch {
          // An optional compact layout must never hide a valid authored diagram.
        }
      }
      if (request !== revision || !figure.isConnected) continue;
      const dimensions = viewBox(drawing);
      drawing.setAttribute("width", String(dimensions[2]));
      drawing.setAttribute("height", String(dimensions[3]));
      const title = drawing.querySelector("title")?.textContent || "Mermaid diagram";
      const zoomSource = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(drawing))}`;
      // Render SVG directly so text and paths stay crisp at the page's pixel density.
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.imageZoom = "";
      button.dataset.imageZoomSrc = zoomSource;
      button.dataset.imageZoomAlt = title;
      button.setAttribute("aria-label", `Enlarge ${title}`);
      button.style.width = `${Math.min(width, Math.ceil(dimensions[2]))}px`;
      // Keep labels at least 14px; exceptionally wide charts scroll inside the column.
      button.style.minWidth = `${Math.ceil(dimensions[2] * .875)}px`;
      button.append(drawing);
      diagram.chart.replaceChildren(button);
      diagram.message.hidden = true;
      if (!diagram.rendered) diagram.details.open = false;
      diagram.rendered = true;
      diagram.theme = theme;
      diagram.width = width;
      figure.dataset.mermaidTheme = theme;
      figure.dataset.mermaidLayout = layout;
    } catch (error) {
      if (request !== revision || !figure.isConnected) continue;
      diagram.theme = theme;
      diagram.width = figure.clientWidth;
      diagram.message.textContent = "Could not render this diagram. Its source is shown below.";
      diagram.message.hidden = false;
      diagram.details.open = true;
      console.warn("Could not render Mermaid diagram", error);
    }
  }
}

function scheduleDiagrams() {
  const request = ++revision;
  queue = queue.then(() => renderDiagrams(request)).catch(error => {
    // Keep the readable source if the diagram library cannot be loaded.
    console.warn("Could not load Mermaid diagrams", error);
  });
}

document.addEventListener("astro:page-load", scheduleDiagrams);
document.addEventListener("astro:before-swap", () => { revision++; });
new MutationObserver(scheduleDiagrams).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
scheduleDiagrams();
