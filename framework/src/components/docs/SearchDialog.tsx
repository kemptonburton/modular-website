import { useEffect, useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

interface SearchItem {
  title: string;
  href: string;
  group: string;
  keywords?: string[];
}

interface SearchDialogProps {
  items: SearchItem[];
  label?: string;
  compact?: boolean;
  inverse?: boolean;
}

export default function SearchDialog({ items, label = "Search", compact = false, inverse = false }: SearchDialogProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((current) => !current);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return items;
    }

    const terms = normalized.split(/\s+/);
    return items.filter((item) => {
      const haystack = [item.title, item.group, ...(item.keywords ?? [])].join(" ").toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
  }, [items, query]);

  const grouped = useMemo(() => {
    return filteredItems.reduce<Record<string, SearchItem[]>>((acc, item) => {
      acc[item.group] ??= [];
      acc[item.group].push(item);
      return acc;
    }, {});
  }, [filteredItems]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className={compact ? `inline-flex size-9 items-center justify-center rounded-full transition ${inverse ? "border border-white/25 text-white hover:bg-white/10" : "text-muted-foreground hover:text-foreground hover:bg-accent"}` : "border-border bg-card text-muted-foreground hover:text-foreground flex h-9 w-full items-center gap-3 rounded-lg border px-3 text-sm transition"}
        >
          <Search className="size-4" />
          {!compact && <><span className="flex-1 text-left">{label}</span>
          <kbd>Ctrl K</kbd></>}
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm" />
        <DialogPrimitive.Content className="bg-popover text-popover-foreground border-border fixed top-[9rem] left-1/2 z-50 flex w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 flex-col overflow-hidden rounded-2xl border shadow-2xl outline-none">
          <DialogPrimitive.Title className="sr-only">{label}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Find a page by title or topic.</DialogPrimitive.Description>
          <div className="border-border flex items-center gap-3 border-b px-3 py-3">
            <Search className="text-muted-foreground size-4" />
            <Input
              autoFocus
              aria-label={label}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={label}
              className="h-auto border-0 bg-transparent px-0 py-0 text-sm shadow-none focus-visible:ring-0"
            />
            <DialogPrimitive.Close aria-label="Close search" className="text-muted-foreground hover:text-foreground rounded-md p-1 transition">
              <X className="size-4" />
            </DialogPrimitive.Close>
          </div>
          <div className="max-h-[26rem] overflow-y-auto px-3 py-3">
            {Object.entries(grouped).length > 0 ? (
              <div className="space-y-5">
                {Object.entries(grouped).map(([group, groupItems]) => (
                  <section key={group} className="space-y-2">
                    <h2 className="text-muted-foreground px-1 text-xs font-medium">{group}</h2>
                    <div className="space-y-1">
                      {groupItems.map((item) => (
                        <a
                          key={`${group}-${item.href}`}
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className="border-border hover:bg-accent hover:text-accent-foreground flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition"
                        >
                          <ArrowRight className="text-muted-foreground size-4 shrink-0" />
                          <span className="min-w-0 flex-1 truncate">{item.title}</span>
                        </a>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : (
              <div className="text-muted-foreground px-1 py-6 text-sm">No pages matched that search.</div>
            )}
          </div>
          <div className="border-border bg-card flex items-center justify-between border-t px-4 py-2 text-xs text-muted-foreground">
            <span>Press Esc to close</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
