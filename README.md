# Modular Website

Reusable Astro and React website framework for independently branded sites. Shared
code lives here; each consuming repository owns its content, configuration, assets,
custom pages, and explicitly declared overrides.

**AI agents: read [AI-USAGE.md](AI-USAGE.md) before editing a consuming website.**
The repository's [AGENTS.md](AGENTS.md) defines the same ownership boundary.

## What is shared

- Documentation discovery, saved versions, navigation, search, reading layouts,
  table of contents, and media handling.
- Markdown and Obsidian links, figures, responsive tables, videos, Mermaid,
  syntax highlighting, and image viewing.
- Posts, areas, configurable navigation and branding, custom Astro/React pages,
  and release content loaders.
- Website menu, development server management, Markdown checks, content preparation,
  and documentation versioning commands.

Framework defaults are in `framework/`. `framework-files.json` lists the files the
package supplies. Product copy, private product integrations, licensing systems,
benchmark data, and product-specific demos do not belong here.

## Consuming websites

| Repository | Source visibility | Responsibility |
| --- | --- | --- |
| `personal-website` | Public | Portfolio, personal areas and posts |
| `dartwic-website` | Private | DARTWIC product pages, docs, releases and licensing UI |
| `flex-website` | Private | Flex product pages, demos, docs and SDK integration |

Each website has its own Vercel project and can update the framework independently.
The library does not require a Vercel project.

## Installation and development

Install a pinned framework commit in the website's `package.json`:

```json
{
  "dependencies": {
    "@kemptonburton/modular-website": "https://github.com/kemptonburton/modular-website/archive/FULL_COMMIT_SHA.tar.gz"
  },
  "scripts": {
    "framework:prepare": "modular-website prepare",
    "postinstall": "npm run framework:prepare",
    "predev": "npm run framework:prepare",
    "dev": "node scripts/dev-server.mjs",
    "prebuild": "npm run framework:prepare",
    "build": "astro build",
    "precheck": "npm run framework:prepare",
    "check": "astro check"
  }
}
```

The public archive URL is pinned to an immutable Git commit. npm records its
integrity hash in the lockfile, and Vercel does not need GitHub/SSH credentials.

Use Node.js 22 or later and the Astro/React dependencies declared by the consuming
website. Commit `package-lock.json`; a clean checkout uses `npm ci`, followed by
`npm run check`, `npm run build`, or `npm run dev`. The postinstall hook and
pre-hooks prepare the shared files before Astro starts, including when a product
repository launches the website menu directly.

Astro discovers routes and content through the consuming site's filesystem. The
`prepare` command therefore materializes package-owned source files into the site's
`src/` and `scripts/` directories. These generated files are ignored by Git; they
are not a second maintained copy of the framework. This keeps asset resolution,
custom components, the interactive menu, and existing Astro tools working from
the site root. The package's source is authoritative.

The command records hashes in ignored `.modular-website-state.json`, updates only
unchanged generated files, refuses to overwrite local modifications, preserves
declared overrides, and removes unchanged obsolete generated files. It preflights
the complete update before writing. `modular-website prepare --check` verifies
the projection without changing files. Do not run builds against a checkout that
has an active dev server: stop that site's server first to avoid Astro content
cache conflicts.

## Site configuration and overrides

`resources/site.config.mjs` owns branding, navigation, optional areas and docsets,
content sources, and custom pages. A product website can use a custom `/` page
and top-level `/posts`, `/docs`, `/releases`, and `/downloads` without exposing an
areas directory in its navigation. Sites retain full control of custom routes.

`modular-website.json` declares site-owned replacements of framework files:

```json
{
  "features": {"areas": false, "docs": true, "posts": true},
  "overrides": ["src/pages/index.astro", "src/layouts/BaseLayout.astro"]
}
```

Only use an override when behavior or presentation intentionally differs by site.
Generic fixes belong in this library. Preparation maintains a marked block of
literal generated paths in the consuming site's `.gitignore`, except declared
overrides, which must be tracked. Commit that block with dependency updates. Files outside the
manifest are always site-owned. `modular-website origin src/path/to/file` identifies
the owner of a framework path.

`features` enables optional default route groups; disabling `areas`, `docs`, or
`posts` omits that group's generated routes while keeping its reusable components
available. Site-owned routes and declared overrides remain under site control.
`astro.config.mjs` calls the shared `createWebsiteConfig` helper from the generated
`src/core/config/astro.mjs`; pass normal Astro overrides for site-specific setup.

## Updating the framework

1. Edit `framework/` here and run `npm test`.
2. Test the change in the affected consuming sites. For unpublished local work,
   temporarily use `file:../modular-website`, install, and run `framework:prepare`.
   Do not commit a local filesystem dependency.
3. Commit and push the library first. Update each affected website to that exact
   GitHub commit, run `npm install`, and commit both dependency files.
4. Run the sites' checks and production builds. Review shared navigation and
   reading surfaces in all three local previews for changes that affect them.
5. Commit and push each consumer. Report the library commit and the sites updated.

Changing this repository alone does not deploy or silently update another site.
This is intentional: package pins make builds reproducible and rollbacks clear.

## Vercel and publication

Each site controls its own Vercel project. During the initial split, all sites use
`git.deploymentEnabled: false` and a project-level ignored build command of `exit 0`
so pushing reviewed source does not publish it. Remove those holds only when
publication is requested. The personal site's existing production deployment can
continue serving while local changes are reviewed.

## Checks

`npm test` verifies preparation ownership, overrides, drift protection, package
updates, obsolete files, and path containment. Consumer checks and production
builds exercise Astro, real content, and site-specific integrations.

This public repository has no open-source license grant yet (`UNLICENSED`). Add a
license deliberately if third-party reuse is intended.
