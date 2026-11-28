import {getCollection} from 'astro:content';
import siteConfig from '../config/site';
import {prettyDocTitle} from '../../lib/content';
import {buildDocUrl, getCategoryLandingUrl, getCurrentDocVersion, getDefaultDocUrl, getDocCategories, getDocs, getDocsLandingUrl, getDocVersions, prettyCategoryName} from './docs';

async function buildDocsSearchItems() {
  const docs = await getCollection('docs');
  const docsets = siteConfig.docs ?? [];
  const latest = docsets.flatMap(docset => {
    const version = getCurrentDocVersion(docset.id, getDocVersions(docs, docset.id));
    return getDocCategories(docs, docset.id, version).flatMap(category => getDocs(docs, docset.id, category, version).map(({doc, ref}) => ({
      title: prettyDocTitle(doc.id, doc.data.title), href: buildDocUrl(docset.id, version, category, ref.slug),
      group: `${docset.title} / ${prettyCategoryName(category)}`, keywords: [docset.id, category, version, ref.slug, doc.data.summary ?? ""],
    })));
  });
  return [
    {title: 'Documentation', href: getDocsLandingUrl(docs) ?? '/docs', group: 'Pages', keywords: ['documentation']},
    ...docsets.flatMap(docset => {
      const version = getCurrentDocVersion(docset.id, getDocVersions(docs, docset.id));
      return [
        {title: docset.title, href: getDefaultDocUrl(docs, docset.id, version) ?? `/docs/${docset.id}`, group: 'Docs', keywords: [docset.id, version]},
        {title: `${docset.title} Releases`, href: `/docs/${docset.id}/releases`, group: 'Releases', keywords: [docset.id, 'releases']},
        ...getDocCategories(docs, docset.id, version).map(category => ({
          title: `${docset.title} ${prettyCategoryName(category)}`, href: getCategoryLandingUrl(docs, docset.id, version, category) ?? `/docs/${docset.id}`,
          group: 'Pages', keywords: [docset.id, category, version],
        })),
      ];
    }),
    ...latest,
  ];
}

let buildItems: ReturnType<typeof buildDocsSearchItems> | undefined;
export function getDocsSearchItems() {
  // Content is fixed during a production build. Avoid rebuilding the same
  // navigation/search index thousands of times; dev always reads fresh content.
  if (import.meta.env.PROD) return buildItems ??= buildDocsSearchItems();
  return buildDocsSearchItems();
}
