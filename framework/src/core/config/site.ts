import siteConfig from "../../../resources/site.config";

export default siteConfig;

export function getAreaConfig(areaId: string) {
  return siteConfig.areas?.find((area) => area.id === areaId);
}

export function getDocsetConfig(docsetId: string) {
  return siteConfig.docs?.find((docset) => docset.id === docsetId);
}

export function getReleasesConfig() {
  return siteConfig.releases;
}

export function getCustomPageConfig(pathname: string) {
  const normalizedPath = normalizeRoute(pathname);
  return siteConfig.customPages?.find((page) => normalizeRoute(page.route) === normalizedPath);
}

function normalizeRoute(route: string) {
  const trimmed = route.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }

  return `/${trimmed.replace(/^\/+|\/+$/g, "")}`;
}
