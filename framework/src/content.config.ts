import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";
import siteConfig from "../resources/site.config";
import { resourceDocsLoader } from "./core/content/resourceDocsLoader.mjs";
import { resourceReleasesLoader } from "./core/content/resourceReleasesLoader.mjs";
import { resourcePostsLoader } from "./core/content/resourcePostsLoader.mjs";
import { releaseArtifactSchema } from "./core/content/releaseArtifactSchema.mjs";

const configuredDocsets = (siteConfig.docs ?? []) as any[];

// Custom loaders resolve source assets; releases present generated artifacts separately.
const docs = defineCollection({
  loader: resourceDocsLoader({ docsets: configuredDocsets }),
  schema: z
    .object({
      title: z.string().optional(),
      summary: z.string().optional(),
      order: z.number().default(0),
      created: z.coerce.date().optional(),
      updated: z.coerce.date().optional(),
      status: z.enum(["coming-soon"]).optional(),
      banner: z.string().optional().nullable(),
      banner_position: z.number().optional(),
    })
    .passthrough(),
});

const releases = defineCollection({
  loader: resourceReleasesLoader({ docsets: configuredDocsets }),
  schema: z
    .object({
      component: z.string(),
      releaseType: z.enum(["component", "bundled"]).default("component"),
      releaseMode: z.enum(["quick", "planned"]).default("planned"),
      impact: z.enum(["major", "minor", "patch", "pre-release"]).default("pre-release"),
      version: z.string(),
      channel: z.enum(["stable", "pre-release"]).default("stable"),
      releaseTrain: z.string().optional(),
      artifacts: z.array(releaseArtifactSchema).optional(),
      title: z.string(),
      summary: z.string(),
      publishedAt: z.coerce.date(),
      featured: z.boolean().default(false),
      cover: z.union([z.string(), z.literal(false)]).optional(),
      coverAlt: z.string().optional(),
      githubRelease: z.string().url().optional(),
    })
    .passthrough(),
});

const areas = defineCollection({
  loader: glob({
    base: "./resources",
    pattern: ["area-categories/*/*/**/*.{md,mdx}", "!area-categories/*/*/custom/**"],
    generateId: ({ entry }) => entry.replace(/\\/g, "/").replace(/\.mdx?$/, ""),
  }),
  schema: z
    .object({
      title: z.string().optional(),
      summary: z.string().optional(),
      organization: z.string().optional(),
      role: z.string().optional(),
      period: z.string().optional(),
      subtitle: z.string().optional(),
      order: z.number().default(0),
      buttons: z
        .array(z.object({
          label: z.string(),
          href: z.string(),
        }))
        .optional(),
      created: z.coerce.date().optional(),
      updated: z.coerce.date().optional(),
      cover: z.string().optional(),
      coverAlt: z.string().optional(),
      coverFit: z.enum(["cover", "contain"]).optional(),
      badges: z.array(z.string()).optional(),
      links: z.array(z.object({ label: z.string(), href: z.string() })).optional(),
    })
    .passthrough(),
});

const posts = defineCollection({
  loader: resourcePostsLoader(),
  schema: z.object({
    title: z.string(),
    slug: z.string().optional(),
    summary: z.string().optional(),
    date: z.coerce.date(),
    draft: z.boolean().default(false),
    area: z.string().refine((id) => (siteConfig.areas ?? []).some((area) => area.id === id), {
      message: "Use an existing area folder name, or omit area for a general post.",
    }).optional(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = {
  posts,
  areas,
  docs,
  releases,
};
