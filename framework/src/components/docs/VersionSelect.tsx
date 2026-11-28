import SearchableSelect from "@/components/ui/searchable-select";

interface VersionSelectProps {
  value: string;
  label: string;
  options: { label: string; href: string }[];
  className?: string;
  placeholder?: string;
}

/** Navigation adapter for the shared picker, also used by download history. */
export default function VersionSelect({ value, label, options, className, placeholder = "Choose a version" }: VersionSelectProps) {
  const selected = value ? options.find(option => option.label === value) ?? options[0] : undefined;
  return <SearchableSelect
    value={selected?.href ?? ""}
    label={label}
    options={options.map(option => ({ label: option.label, value: option.href, keywords: option.href }))}
    className={className}
    placeholder={placeholder}
    searchPlaceholder="Search versions..."
    emptyMessage="No versions found."
    onValueChange={href => { window.location.href = href; }}
  />;
}
