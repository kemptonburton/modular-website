import { z } from "astro/zod";

// Shared by Astro's collection and release validation so they accept the same metadata.
export const releaseArtifactSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  delivery: z.enum(["github-release", "source-repository", "documentation"]).default("github-release"),
  githubRelease: z.string().url().optional(),
  githubRepository: z.string().url().optional(),
  githubTag: z.string().url().optional(),
  minEngineVersion: z.string().optional(),
  minInterfaceVersion: z.string().optional(),
});
