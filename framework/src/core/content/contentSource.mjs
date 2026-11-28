import fs from "node:fs/promises";
import path from "node:path";

export const contentSourceFileName = ".website-source.json";

export async function readContentSource(localRoot) {
  const configPath = path.join(localRoot, contentSourceFileName);
  let contents;
  try {
    contents = await fs.readFile(configPath, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }

  const config = JSON.parse(contents);
  if (!config || typeof config.path !== "string" || !config.path.trim()) {
    throw new Error(`${configPath} must contain a non-empty 'path' string.`);
  }

  if (config.sdkPath !== undefined && (typeof config.sdkPath !== "string" || !config.sdkPath.trim())) {
    throw new Error(`${configPath} must contain a non-empty 'sdkPath' string when supplied.`);
  }
  return {
    configPath,
    sdkSource: config.sdkPath ? path.resolve(localRoot, config.sdkPath) : null,
    localRoot,
    sourceRoot: path.resolve(localRoot, config.path),
  };
}

export async function resolveContentRoot(localRoot) {
  const source = await readContentSource(localRoot);
  if (!source || process.env.NODE_ENV === "production") {
    return { root: localRoot, source: null };
  }

  try {
    const stats = await fs.stat(source.sourceRoot);
    if (stats.isDirectory()) return { root: source.sourceRoot, source };
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  return { root: localRoot, source: null };
}
