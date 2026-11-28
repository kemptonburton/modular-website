export interface ReleaseRef {
  component: string;
  version: string;
}

export type ReleaseImpact = "major" | "minor" | "patch" | "pre-release";
export type ReleaseMode = "quick" | "planned";

interface ReleaseLinkSource {
  component: string;
  releaseType: "component" | "bundled";
  githubRelease?: string;
  artifacts?: { id: string; name: string; githubRelease?: string; githubTag?: string; githubRepository?: string }[];
}

/** Use author-provided destinations; never infer a repository or release tag. */
export function releaseGitHubLinks(release: ReleaseLinkSource) {
  const isGitHub = (href: string | undefined): href is string => {
    if (!href) return false;
    try {
      const url = new URL(href);
      return url.protocol === "https:" && url.hostname === "github.com" && !url.username && !url.password && !url.port;
    } catch { return false; }
  };
  if (isGitHub(release.githubRelease)) return [{ label: "View on GitHub", href: release.githubRelease }];

  const artifacts = release.artifacts ?? [];
  const matching = artifacts.filter(artifact => artifact.id === release.component);
  const candidates = release.releaseType === "component" && matching.length ? matching : artifacts;
  const seen = new Set<string>();
  const links = candidates.flatMap(artifact => {
    const href = [artifact.githubRelease, artifact.githubTag, artifact.githubRepository].find(isGitHub);
    if (!href || seen.has(href)) return [];
    seen.add(href);
    return [{ label: `${artifact.name} on GitHub`, href }];
  });
  return links.length === 1 ? [{ ...links[0], label: "View on GitHub" }] : links;
}

export function releaseImpactLabel(impact: ReleaseImpact) {
  return impact === "pre-release" ? "Pre-release" : `${impact[0].toUpperCase()}${impact.slice(1)}`;
}

export function releaseModeLabel(mode: ReleaseMode) {
  return mode === "quick" ? "Quick release" : "Planned release";
}

export function parseReleaseId(id: string): ReleaseRef | null {
  const normalized = id.replace(/\.mdx?$/, "");
  const parts = normalized.split("/");
  if (parts.length !== 2) {
    return null;
  }
  return { component: parts[0], version: parts[1] };
}

/** Announcement slugs identify notes; only actual versions get a version badge. */
export function releaseVersionLabel(release: { version: string }) {
  return /^\d+\.\d+\.\d+(?:[-+].+)?$/.test(release.version) ? release.version : "";
}
