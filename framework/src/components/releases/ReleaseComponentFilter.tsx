import * as React from "react";
import SearchableSelect, { type SearchableOption } from "../ui/searchable-select";

export default function ReleaseComponentFilter({ options }: { options: SearchableOption[] }) {
  const [value, setValue] = React.useState("all");
  const rootRef = React.useRef<HTMLDivElement>(null);
  return <div ref={rootRef} data-release-component>
    <SearchableSelect value={value} label="Component" options={options} searchPlaceholder="Search components..." emptyMessage="No components found." onValueChange={next => {
      setValue(next);
      rootRef.current?.dispatchEvent(new CustomEvent("release-component-change", { bubbles: true, detail: next }));
    }} />
  </div>;
}
