import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface SearchableOption { label: string; value: string; keywords?: string; }
interface Props {
  value: string;
  label: string;
  options: SearchableOption[];
  onValueChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
}

/** Shared searchable picker for documentation, filters, and version navigation. */
export default function SearchableSelect({ value, label, options, onValueChange, className, placeholder = "Choose an option", searchPlaceholder = "Search options...", emptyMessage = "No options found." }: Props) {
  const id = React.useId();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const selected = options.find(option => option.value === value);
  const filtered = options.filter(option => `${option.label} ${option.keywords ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()));
  const close = () => { setOpen(false); triggerRef.current?.focus(); };

  React.useEffect(() => { if (open) searchRef.current?.focus({ preventScroll: true }); }, [open]);
  React.useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!open) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? []);
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = current < 0 ? (event.key === "ArrowDown" ? 0 : items.length - 1) : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  };

  return <div ref={rootRef} data-searchable-select onKeyDown={onKeyDown} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
  }} className={cn("relative block min-w-0 space-y-2 text-sm text-muted-foreground", className)}>
    <label htmlFor={`${id}-trigger`} className="block font-medium">{label}</label>
    <div className="relative">
    <Button ref={triggerRef} id={`${id}-trigger`} type="button" variant="outline"
      className={cn("h-8 w-full justify-between rounded-lg border-border bg-background px-3 text-[13px] font-medium shadow-none", open && "border-primary/35 bg-accent/50")}
      onClick={() => { setQuery(""); setOpen(current => !current); }}
      onKeyDown={event => { if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) { event.preventDefault(); setQuery(""); setOpen(true); } }}
      aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${id}-list` : undefined}>
      <span className="min-w-0 truncate text-left">{selected?.label ?? placeholder}</span>
      <ChevronsUpDown className="text-muted-foreground size-3.5 shrink-0" />
    </Button>
    {open && <div className="bg-popover text-popover-foreground absolute top-full left-0 z-50 mt-2 w-full overflow-hidden rounded-xl border border-border shadow-[var(--shadow-panel)]">
      <div className="border-border border-b p-2"><Input ref={searchRef} value={query} onChange={event => setQuery(event.target.value)} aria-label={`Search ${label.toLowerCase()}`} placeholder={searchPlaceholder} className="h-9 rounded-lg border-border bg-background pl-3 text-sm" /></div>
      <div id={`${id}-list`} className="max-h-64 overflow-auto p-1" role="listbox" aria-label={label}>
        {filtered.length ? filtered.map(option => <button key={option.value} type="button" role="option" aria-selected={option.value === value}
          className={cn("flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition", option.value === value ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-accent/70 hover:text-accent-foreground")}
          onClick={() => { close(); onValueChange(option.value); }}>
          <span className="min-w-0 flex-1 truncate">{option.label}</span>{option.value === value && <Check className="size-4 shrink-0" />}
        </button>) : <div className="text-muted-foreground rounded-lg px-3 py-2 text-sm" role="status">{emptyMessage}</div>}
      </div>
    </div>}
    </div>
  </div>;
}
