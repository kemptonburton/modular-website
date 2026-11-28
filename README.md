# Modular Website

Reusable Astro and React website framework for independently branded sites. Shared
code lives here; each consuming repository owns its content, configuration, assets,
custom pages, and explicitly declared overrides.

**AI agents: read [AI-USAGE.md](AI-USAGE.md) before editing a consuming website.**
The repository's [AGENTS.md](AGENTS.md) defines the same ownership boundary.

## Guide

- [Daily commands and website menu](#daily-commands-and-website-menu)
- [Content locations](#content-locations)
- [Add documentation](#add-documentation)
- [Create and manage documentation versions](#create-and-manage-documentation-versions)
- [Add posts](#add-posts)
- [Add projects and other areas](#add-projects-and-other-areas)
- [Markdown, images and diagrams](#markdown-images-and-diagrams)
- [Prepare content and publish](#prepare-content-and-publish)
- [Installation and development](#installation-and-development)
- [Site configuration and overrides](#site-configuration-and-overrides)
- [Updating the framework](#updating-the-framework)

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

## Daily commands and website menu

Run these commands **from the consuming website checkout**, such as
`personal-website`, `dartwic-website`, or `flex-website`. The library repository
itself is a package, not a runnable website.

```sh
npm ci
npm run site:menu
```

The interactive menu offers:

| Choice | What it does |
| --- | --- |
| Start dev server | Previews local content and available configured external sources. |
| Manage docs | Creates, refreshes, or deletes saved documentation versions locally. |
| Publish website | Prepares external content, checks Markdown, runs checks/build, and reviews a commit and push to `main`. Hosting publication follows the site's deployment policy. |

Useful direct commands, already present in the three consuming websites:

| Command | Purpose |
| --- | --- |
| `npm run dev -- --host 127.0.0.1 --port 4321` | Start a local preview; use 4322 for DARTWIC or 4323 for Flex. |
| `npm run site:menu -- --help` | Show supported menu arguments. |
| `npm run framework:prepare` | Materialize the installed shared framework. |
| `npx modular-website prepare --check` | Check that generated files match the installed package. |
| `npm run content:check-markdown` | Read-only Markdown and media preflight. |
| `npm run content:publish -- --strict --dry-run` | Preview preparation of configured external content. |
| `npm run check` | Run the site's type/content checks. |
| `npm run build` | Produce the static website in `dist/`. |

Use one dev server per checkout. Stop it with Ctrl+C in its terminal before a
check/build; Astro shares generated caches even when servers use different ports.
Restart the preview afterward. A stale lock is recovered automatically when its
processes have exited; do not delete a live server's `.astro/dev-server.lock`.

## Content locations

| Location in a website | Owner and use |
| --- | --- |
| `resources/site.config.mjs` | Branding, header, navigation, docsets, source paths, and custom pages. |
| `resources/docs/<docset>/versions/latest/` | Editable local docs, when no external authoring source is configured. |
| `resources/docs/<docset>/.website-source.json` | Optional pointer to the authoritative external documentation folder. |
| `resources/docs/<docset>/versions/<number>/` | Saved documentation snapshots and their manifests. |
| `resources/posts/` | Standalone Markdown posts; `_attachments/` holds images/data. |
| `resources/area-categories/<category>/<area>/` | Project/trip/other area articles, images, optional metadata and custom components. |
| `resources/releases/` | Prepared or authored release notes for configured docsets. |
| `resources/pages/`, `public/`, custom `src/pages/` | Site-owned copy, public assets, and custom routes. |
| Website root `docs/` | Maintainer guides; these are not public product documentation collections. |

Check the website's configuration before editing. DARTWIC and Flex keep their
ongoing product documentation in their existing public product-content sources;
the private websites consume prepared snapshots. Edit the authoritative source,
not its generated website copy. A local Obsidian junction is only an editing
shortcut; it does not publish content or replace source configuration.

## Add documentation

### Configure a documentation set

Enable `features.docs` in `modular-website.json`. Add a docset to
`resources/site.config.mjs` (merge this into the site's existing configuration):

```js
docs: [{
  id: "my-product",
  title: "My Product Docs",
  currentVersion: "auto",
  navigation: {
    defaultPage: "Getting Started/Overview",
    sections: ["Getting Started", "Guides", "Reference"],
    paths: {
      "Getting Started": ["Overview", "Installation"],
      "Guides": ["First Project"],
    },
  },
  source: {
    type: "filesystem",
    root: ".",
    docsPath: "resources/docs/my-product/versions",
    releasesPath: "resources/releases",
    useVersionManifests: true,
  },
}],
```

Use a stable, unique docset ID. `navigation.sections` orders top-level folders;
`navigation.paths` orders children using paths relative to the version root and
names without `.md`. Nested groups use keys such as `"Guides/Advanced"`.
`defaultPage` selects the landing article. Add a Docs header link to `/docs` if
desired. An optional `area` associates the docs with an existing area's shell;
omit it for a standalone product site. `appearance` can set `style: "minimal"`,
`sidebarWidth`, and `contentWidth` for the reading layout.

### Write a page

With local authoring, create
`resources/docs/my-product/versions/latest/Getting Started/Overview.md`:

```markdown
---
title: Overview
summary: Start using My Product.
order: 1
---

An introduction to the product.

## First steps

Read [Installation](./Installation.md).
```

Every doc belongs inside a section folder, with further subfolders as needed.
Titles default from filenames; `order` helps sort articles. `status: coming-soon`
marks an intentionally unfinished page. Link to neighboring Markdown files and
images relative to the article; the loader rewrites those links for its docset
and selected version. Add the page/group to navigation ordering when needed.
Preview it through `/docs`, then use search, the explorer, and the version selector
to check discovery and links. The URL structure is
`/docs/<docset>/<version>/<section>/<page-slug>`.

### Use an external authoring source

For a sibling public content repository, create
`resources/docs/my-product/.website-source.json`:

```json
{"path": "../../../../my-product-public/docs"}
```

The path is relative to the folder containing that JSON file, not the website
root. The source contains section folders directly (for example,
`Getting Started/Overview.md`). When available, development reads and watches it
directly. Production reads prepared content committed inside the website.
Preparation does not pull Git repositories; update the authoring checkout first.
Use `npm run content:publish -- --strict` before checking/building a publication.
Without an external source, author directly in the local `versions/latest/` folder.

## Create and manage documentation versions

`latest` is the editable/prepared storage folder. Readers see it as **Current**,
with `current` in URLs. Numbered folders such as `1.2.0` are saved snapshots.
`currentVersion: "auto"` selects Current when available, otherwise the newest
saved version. It does not create a new version automatically.

Open `npm run site:menu`, choose **Manage docs > Create or refresh a version**,
select a docset, then choose an explicit version or major/minor/patch bump.
Review the proposed changes before writing. The command reads the configured
external source, or local `latest` when no source is configured.

Preview and then create an explicit snapshot:

```sh
npm run docs:version -- --docset my-product --version 1.2.0 --dry-run
npm run docs:version -- --docset my-product --version 1.2.0
```

Preview a bump through the menu's command interface:

```sh
npm run site:menu -- --operation docs:version --docset my-product --bump patch --dry-run
npm run docs:patch -- --docset my-product
```

`docs:major` and `docs:minor` work the same way. `--docset` accepts a single ID,
comma-separated IDs, or `all`; specify one when you intend to update just one
product. The direct version command also accepts `--source-version <folder>`
to snapshot a different local source and `--from-version <version>` to select
the inheritance base. Normally leave these unset.

Choosing an existing version refreshes that snapshot from the current source.
Other saved versions retain their original inherited pages, including when an
older snapshot is refreshed. Asset-only changes are included. The tool maintains
the version index and `_version.manifest.md` inheritance metadata; do not hand-edit
manifests or copy only the visible delta files as if they were complete snapshots.
Review the resulting Git diff and preview both the new version and an older one.
Creating a version does not commit, push, deploy, create a GitHub release, or build
a product/SDK. Product-specific generators remain in their owning repositories.

To remove a saved version, choose **Manage docs > Delete saved versions** or:

```sh
npm run docs:delete -- --docset my-product --versions 1.2.0 --dry-run
npm run docs:delete -- --docset my-product --versions 1.2.0
```

The second command asks for confirmation before local deletion. Editable `latest`
and external source files stay intact; surviving snapshots preserve inherited
pages. It does not delete GitHub tags/releases. Review and publish the website
separately after any version operation.

## Add posts

Create a standalone file such as `resources/posts/Building my first project.md`:

```markdown
---
slug: building-my-first-project
summary: What I built and learned.
date: 2026-11-27
draft: true
tags: [engineering, update]
---

The post starts here.

![Project photograph](./_attachments/first-project.jpg)
```

The filename supplies the title unless `title` frontmatter overrides it. A stable
`slug` preserves the URL when the file is renamed. Omit `area` for a general post
at `/posts/<slug>`, or set it to an existing area's ID for an area-associated post
at `/areas/<area>/posts/<slug>` under the default routes. Site-owned routing can
intentionally use top-level product posts instead.

Put media in `resources/posts/_attachments/`. The first rendered image supplies
the list thumbnail; no image produces a text-only entry. Set `draft: false` when
ready. Drafts and future-dated posts are excluded even in development, including
search and feeds. Dates display in UTC; a future post needs a production build
on or after its date to become visible on a static site.

## Add projects and other areas

Enable `features.areas` and call `discoverAreaCategories` in site configuration
to use the default areas directory. Create
`resources/area-categories/projects/my-project/index.md`:

```markdown
---
title: My Project
summary: What I built and why.
cover: images/cover.jpg
coverAlt: A photograph of the project
coverFit: contain
badges: [hardware, engineering]
role: Project lead
period: January - June 2026
---

Your writeup goes here.

## Background

![Project detail](./images/cover.jpg)
```

Put media beside the article in `images/`. Use unique, lowercase, hyphen-separated
area/category folder names. Areas retain `/areas/<area-id>` URLs when moved
between categories. A single `index.md` opens directly; additional Markdown pages
create a collection. Optional `area.json` can select `entry: "document"`,
`"collection"`, or `"custom"` and a component path relative to the area folder.
Keep custom product overview implementations in their website repository.

An optional category-level `category.json` supplies `title`, `summary`, and numeric
`order`. Category folders create navigation tabs automatically; commit a
`category.json` to preserve an otherwise empty category. `homePage.featuredArea`
can promote an area on the default homepage. To make a directory card open a
separate website, set the area's `header: {label: "My Project", href:
"https://project.example"}` metadata. Check the website's custom card/navigation
overrides if it has replaced the default implementation.

## Markdown, images and diagrams

Docs, posts, and area articles share Markdown rendering. Use level-two and
level-three headings for the automatic table of contents. Relative Markdown links,
Obsidian links, figures, responsive tables, videos, and syntax highlighting are
handled by the framework. Plain `.md` is sufficient for ordinary articles;
custom Astro/React components stay outside authored Markdown when practical.

An italic paragraph immediately below an image becomes its caption. Consecutive
images/captions form a responsive gallery. Images keep their proportions and open
in the larger image viewer. Add useful alternative text and check mobile layouts.
Use a fenced `mermaid` block for diagrams:

````markdown
```mermaid
flowchart LR
    Source --> Website --> Reader
```
````

Diagrams follow the selected theme, support enlargement, and retain readable source
if rendering fails. Run `npm run content:check-markdown` to find known syntax and
missing-image issues, then preview the page; preflight cannot verify visual layout.

## Prepare content and publish

1. Update the authoritative content sources and review the website's Git changes.
2. Stop this checkout's dev server before checks/builds.
3. Preview preparation with `npm run site:menu -- --operation publish --dry-run`.
4. Run `npm run site:menu` and choose **Publish website** on `main`. It checks source
   availability, prepares content under `resources/`, checks Markdown, runs the
   site's check/build, and reviews the commit and push. The menu stages the
   checkout's changes together, so review unrelated edits first.
5. Follow the website's hosting policy to deploy the reviewed commit, then verify
   the hosted pages. A successful Git push does not prove a deployment succeeded.

The publication dry run writes nothing and does not build, commit, or push.
Markdown warnings show file/line details and offer Continue anyway, Back, or
Cancel; the full report is `.astro/markdown-preflight.json`. Declining publication
keeps prepared work local. Ordinary `git push` does not prepare external content.
Do not use `--yes` to skip a requested review; agents should use existing session
authorization and the site's instructions to choose the appropriate workflow.

Automatic Git deployments are currently disabled in the three websites. The menu's
push therefore saves reviewed source; production publication is a separate manual
Vercel operation when authorized. Library changes likewise require explicit
consumer dependency updates, as described below.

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
    "check": "astro check",
    "presite:menu": "npm run framework:prepare",
    "site:menu": "node scripts/site-menu.mjs",
    "precontent:publish": "npm run framework:prepare",
    "content:publish": "node scripts/content-publish.mjs",
    "precontent:check-markdown": "npm run framework:prepare",
    "content:check-markdown": "node scripts/markdown-preflight.mjs",
    "predocs:version": "npm run framework:prepare",
    "docs:version": "node scripts/docs-version.mjs",
    "predocs:delete": "npm run framework:prepare",
    "docs:delete": "node scripts/docs-delete.mjs",
    "predocs:major": "npm run framework:prepare",
    "docs:major": "node scripts/docs-version.mjs --bump major",
    "predocs:minor": "npm run framework:prepare",
    "docs:minor": "node scripts/docs-version.mjs --bump minor",
    "predocs:patch": "npm run framework:prepare",
    "docs:patch": "node scripts/docs-version.mjs --bump patch"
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

Each site controls its own Vercel project. All three currently use
`git.deploymentEnabled: false`, so pushing source does not publish it. Flex also
retains its project-level ignored build command of `exit 0` while awaiting review.
Personal and DARTWIC production deployments are manual, from their reviewed Git
commits. Verify the team, project, commit, and production environment before
deploying. Keep deployment holds in place until publication is requested.

## Checks

`npm test` verifies preparation ownership, overrides, drift protection, package
updates, obsolete files, and path containment. Consumer checks and production
builds exercise Astro, real content, and site-specific integrations.

This public repository has no open-source license grant yet (`UNLICENSED`). Add a
license deliberately if third-party reuse is intended.
