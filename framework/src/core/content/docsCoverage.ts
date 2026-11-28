import fs from "node:fs/promises";
import path from "node:path";

export interface DocsCoverageComponent {
  id: string;
  label: string;
  version: string;
}

export interface DocsCoverage {
  components: DocsCoverageComponent[];
  categories: Record<string, string[]>;
}

export async function getDocsCoverage(docset: string, version: string): Promise<DocsCoverage> {
  const storageVersion = version === "current" ? "latest" : version;
  const coveragePath = path.resolve("resources", "docs", docset, "versions", storageVersion, "_coverage.json");
  try {
    return JSON.parse(await fs.readFile(coveragePath, "utf8"));
  } catch (error: any) {
    if (error?.code !== "ENOENT") throw error;
    return {components: [{id: "docs", label: "Documentation snapshot", version}], categories: {}};
  }
}

export function getCategoryCoverage(coverage: DocsCoverage, category: string) {
  const ids = new Set(coverage.categories?.[category] ?? []);
  return coverage.components.filter((component) => ids.has(component.id));
}
