import { ArrowRight, BookOpenText, FileCode2, Layers3, Sparkles } from "lucide-react";

interface ProductHeroProps {
  eyebrow: string;
  title: string;
  summary: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export default function ProductHero({
  eyebrow,
  title,
  summary,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
}: ProductHeroProps) {
  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(23rem,0.85fr)] lg:items-center">
      <div className="space-y-7">
        <div className="space-y-5">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="display-title max-w-4xl">{title}</h1>
          <p className="lede">{summary}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <a
            className="bg-primary text-primary-foreground hover:bg-primary/90 inline-flex h-12 items-center gap-2 rounded-full px-6 text-sm font-semibold shadow-[var(--shadow-soft)]"
            href={primaryHref}
          >
            {primaryLabel}
            <ArrowRight className="size-4" />
          </a>
          {secondaryHref && secondaryLabel ? (
            <a
              className="border-border bg-card/80 hover:border-primary/35 hover:bg-accent/70 inline-flex h-12 items-center rounded-full border px-6 text-sm font-semibold shadow-[var(--shadow-soft)]"
              href={secondaryHref}
            >
              {secondaryLabel}
            </a>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              icon: BookOpenText,
              label: "Versioned docs",
              value: "Guides, clients, plugins, and release notes in one place",
            },
            {
              icon: FileCode2,
              label: "Developer-first",
              value: "Readable code samples, stable navigation, and fast version switching",
            },
            {
              icon: Sparkles,
              label: "Modern shell",
              value: "A cleaner product site that looks purposeful instead of improvised",
            },
          ].map(({ icon: Icon, label, value }) => (
            <div className="glass-panel space-y-3 px-4 py-4" key={label}>
              <div className="text-primary bg-primary/12 inline-flex rounded-2xl p-2">
                <Icon className="size-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">{label}</p>
                <p className="text-sm leading-6 text-muted-foreground">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="glass-panel overflow-hidden p-4 sm:p-5" aria-hidden="true">
        <div className="from-primary/18 via-accent/12 to-background relative overflow-hidden rounded-[1.65rem] border border-border/70 bg-gradient-to-br p-5 shadow-[var(--shadow-panel)]">
          <div className="absolute inset-x-0 top-0 h-32 bg-[radial-gradient(circle_at_top,_color-mix(in_oklab,var(--primary)_24%,transparent)_0%,transparent_60%)]" />
          <div className="relative space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/70 px-4 py-3 text-white shadow-2xl dark:bg-black/20">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-rose-400" />
                <span className="size-2.5 rounded-full bg-amber-300" />
                <span className="size-2.5 rounded-full bg-emerald-400" />
              </div>
              <span className="font-display text-sm tracking-wide text-white/70">{eyebrow} hub</span>
            </div>
            <div className="grid gap-3 rounded-[1.5rem] border border-border/60 bg-card/90 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-muted-foreground text-xs uppercase tracking-[0.28em]">Current focus</p>
                  <p className="font-display mt-1 text-xl font-semibold">Docs that feel like a product</p>
                </div>
                <div className="text-primary bg-primary/12 rounded-2xl p-3">
                  <Layers3 className="size-5" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  "areas/example",
                  "docs/example",
                  "docs/example/releases",
                  "dashboard",
                ].map((item, index) => (
                  <div
                    className="rounded-2xl border border-border/60 bg-background/85 px-4 py-3 shadow-sm"
                    key={item}
                  >
                    <p className="text-primary text-xs font-semibold uppercase tracking-[0.2em]">
                      {index === 0 ? "Pinned" : "Indexed"}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{item}</p>
                  </div>
                ))}
              </div>
              <div className="grid gap-3 rounded-2xl border border-dashed border-primary/25 bg-primary/8 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="font-display text-base font-semibold">Faster structure, less clutter</p>
                  <p className="text-sm leading-6 text-muted-foreground">
                    A focused docs explorer, stronger hierarchy, and cleaner release pages.
                  </p>
                </div>
                <span className="text-primary rounded-full border border-primary/25 px-3 py-1 text-sm font-semibold">
                  v1 refresh
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
