# AI usage guide

Read this before editing a website that depends on `@kemptonburton/modular-website`.

## Find the owner first

1. Read the website's `AGENTS.md`, `package.json`, `modular-website.json`, and
   `resources/site.config.mjs`.
2. Check `framework-files.json` in the installed package or the sibling library
   checkout. A listed path absent from `overrides` is generated library source.
3. Edit shared behavior in `modular-website/framework/<path>`. Never make a lasting
   fix only in a website's generated `src/`, generated `scripts/`, or `node_modules`.

Shared fixes include Markdown/media rendering, documentation loaders and versions,
search, generic menus and navigation, reading layouts, reusable components, and
generic post/area behavior. Site-owned changes include authored content, branding,
custom overview pages and demos, product downloads/licensing, SDK generation, and
declared presentation overrides.

Do not add an override just to avoid updating the library. If a website-specific
extension is needed, add a narrow reusable extension point when practical and
keep the product implementation in the website.

## Carry shared changes through to consumers

- Inspect the existing local changes in every affected repository and preserve
  them. Never reset or replace another agent's or the user's work.
- Make the library change once, test it, then commit and push it before pinning
  consumers. Use the exact library commit in `package.json` and the lockfile.
- Update all consumers affected by the shared fix, unless the user limits scope.
  A layout, navigation, or Markdown change normally affects all three websites.
- Run `npm run framework:prepare`, each affected site's checks and build, and
  verify the relevant pages in local previews. Report any site not verified.
- If testing with `file:../modular-website`, restore a pushed GitHub commit pin
  before finishing. Never commit a dependency on a machine-specific path.
- Finish with clean committed repositories and matching remote commits when the
  user asks for a completed/pushed change. List the library commit and consumers.

## Privacy and deployments

`modular-website` and `personal-website` are public. `dartwic-website` and
`flex-website` are private. Do not move product content, private SDK implementation,
private application code, credentials, or environment files into public repos.
Keep docs/release authoring in the existing public product-content sources; website
build snapshots are prepared content, not a replacement authoring location.

A push is not permission to publish. Respect each site's Vercel deployment hold.
Do not enable auto-deployments, change domains, create hosted previews, or publish
when the user requested local review only. Keep production credentials server-only.

## Local review

The normal local ports are personal `4321`, DARTWIC `4322`, and Flex `4323`.
Use a separate Astro process per checkout. Check for an existing dev-server lock
before launching. Builds and checks can modify Astro's generated content cache;
complete them before starting the final review servers. Keep those servers running
when the user asks to review the three websites.

The preparation CLI refuses modified generated files. Preserve the edit, move the
fix into the owning library source, then regenerate; do not discard it or disable
the protection. For an intentional site override, declare and track the file and
remove its exact generated-path entry from `.gitignore`.
