import TurndownService from "turndown";

type ImageAlignment = "left" | "center" | "right";

// Robust Turndown configuration with fidelity rules
export const turndownService = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "_",
});

turndownService.addRule("taskListItem", {
  filter: (node) =>
    node.nodeName === "LI" &&
    (node.getAttribute("data-type") === "taskItem" ||
      node.classList.contains("task-list-item")),
  replacement: (content, node) => {
    const isChecked =
      (node as HTMLElement).getAttribute("data-checked") === "true" ||
      node.querySelector('input[type="checkbox"]:checked') !== null;
    return `${isChecked ? "- [x]" : "- [ ]"} ${content.trim()}\n`;
  },
});

turndownService.addRule("strikethrough", {
  filter: (node) =>
    node.nodeName === "S" ||
    node.nodeName === "DEL" ||
    node.nodeName === "STRIKE",
  replacement: (content) => `~~${content}~~`,
});

turndownService.addRule("underline", {
  filter: (node) => node.nodeName === "U" || node.nodeName === "INS",
  replacement: (content) => `<u>${content}</u>`,
});

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

turndownService.addRule("extendedImage", {
  filter: "img",
  replacement: (_content, node) => {
    const element = node as HTMLImageElement;
    const alt = element.getAttribute("alt") || "";
    const src = (element.getAttribute("src") || "").trim();
    if (!src) return "";
    const rawWidth = (element.getAttribute("width") || "").trim();
    const safeWidth = /^\d{1,5}$/.test(rawWidth) ? rawWidth : null;
    const rawAlign = (element.getAttribute("data-align") || "").trim().toLowerCase();
    const safeAlign: ImageAlignment | null =
      rawAlign === "center" || rawAlign === "right" || rawAlign === "left"
        ? rawAlign
        : null;

    if (!safeWidth && (!safeAlign || safeAlign === "left")) {
      const escapedAlt = alt.replace(/([[\]])/g, "\\$1");
      return `![${escapedAlt}](${src})`;
    }
    const alignAttr = safeAlign ? ` data-align="${safeAlign}"` : "";
    const widthAttr = safeWidth ? ` width="${safeWidth}"` : "";
    return `<img src="${escapeHtmlAttr(src)}" alt="${escapeHtmlAttr(alt)}"${widthAttr}${alignAttr} />`;
  },
});
