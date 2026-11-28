export interface WebsiteBrandConfig {
  name: string;
  shortName?: string;
  description?: string;
}

export interface WebsiteNavItem {
  label: string;
  href: string;
  activePrefix?: string;
}

export interface WebsiteHeaderConfig {
  /** Text and mark shown at the left side of this shell. */
  label?: string;
  mark?: string;
  /** Image URL, or an asset path relative to the owning area. Replaces the text mark. */
  image?: string;
  /** Optional browser-tab overrides. Icon defaults to the header image. */
  tab?: { title?: string; icon?: string };
  /** Defaults to the owning area's home, or / for the personal site. */
  href?: string;
  /** Minimal treatment for a custom landing page; docs retain a full search bar. */
  landingStyle?: "standard" | "overlay";
  navigation?: WebsiteNavItem[];
  search?: {
    /** Search all configured content, or just the associated documentation. */
    scope: "site" | "docs";
    label?: string;
  };
}

export interface AreaConfig {
  id: string;
  category: string;
  title: string;
  summary?: string;
  root: string;
  /** The first experience an area presents. Defaults to a collection. */
  entry?: "collection" | "document" | "custom";
  /** Used by a document area when its entry file is not index.md. */
  entrySlug?: string;
  /** An image stored beside the area's Markdown, or an absolute URL. */
  cover?: string;
  coverAlt?: string;
  coverFit?: "cover" | "contain";
  badges?: string[];
  updated?: string;
  links?: Array<{
    label: string;
    href: string;
  }>;
  /** Required only for custom areas. */
  component?: string;
  /** Optional area-owned shell for a custom page, docs, or related pages. */
  header?: WebsiteHeaderConfig;
}

export interface AreaCategoryConfig {
  id: string;
  title: string;
  summary?: string;
  order?: number;
}

export interface DocsetConfig {
  id: string;
  title: string;
  root?: string;
  currentVersion: string;
  /** The area whose shell should wrap this documentation set. */
  area?: string;
  /** Docs-only presentation; widths are CSS lengths (for example, 17rem). */
  appearance?: {
    style?: "standard" | "minimal";
    sidebarWidth?: string;
    contentWidth?: string;
  };
  navigation?: {
    /** Page opened when this docset or one of its versions is visited. */
    defaultPage?: string;
    /** Top-level documentation sections, in explorer order. */
    sections?: string[];
    /** Ordered child labels keyed by their path from the version root. */
    paths?: Record<string, string[]>;
  };
  source?: {
    type: "filesystem";
    root: string;
    docsPath?: string;
    releasesPath?: string;
    previewLatestInDev?: boolean;
    ignoreVersions?: string[];
    useVersionManifests?: boolean;
  };
}

export interface CustomPageConfig {
  route: string;
  title: string;
  component: string;
}

export interface WebsiteHomePageConfig {
  component?: string;
  /** Area ID promoted above the home page's project grid. */
  featuredArea?: string;
}

export interface WebsiteConfig {
  brand: WebsiteBrandConfig;
  /** Default header for the personal site. */
  header?: WebsiteHeaderConfig;
  areas?: AreaConfig[];
  categories?: AreaCategoryConfig[];
  docs?: DocsetConfig[];
  releases?: {
    area?: string;
  };
  homePage?: WebsiteHomePageConfig;
  customPages?: CustomPageConfig[];
}

export function defineWebsite(config: WebsiteConfig) {
  return config;
}
