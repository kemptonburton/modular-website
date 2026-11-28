import { lazy, Suspense } from "react";
import type { ComponentType } from "react";

const pageModules = import.meta.glob("../../../resources/pages/**/*.tsx");

interface CustomReactPageProps {
  component: string;
}

export default function CustomReactPage({ component }: CustomReactPageProps) {
  const normalizedComponent = component.replace(/^\/+/, "");
  const loadPage = pageModules[`../../../resources/${normalizedComponent}`] as undefined | (() => Promise<{ default: ComponentType }>);

  if (!loadPage) {
    return (
      <section className="page-shell page-stack">
        <p className="text-muted-foreground">Custom page component not found: {component}</p>
      </section>
    );
  }

  const Page = lazy(loadPage);

  return (
    <Suspense fallback={<section className="page-shell page-stack text-muted-foreground">Loading...</section>}>
      <Page />
    </Suspense>
  );
}
