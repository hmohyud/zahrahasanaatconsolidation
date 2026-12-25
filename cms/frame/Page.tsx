/** A document of the website as visitors see it, drawn by the website's own components */
import React from 'react';
import ContentView from '../../components/ContentView';
import HomeView from '../../components/HomeView';
import { Here } from '../../components/Layout';
import NotFoundView from '../../components/NotFoundView';
import SearchView from '../../components/SearchView';
import SitemapView, { sitemapColumns } from '../../components/SitemapView';
import StoriesView, { StoryCard } from '../../components/StoriesView';
import type { Tile } from '../../lib/content';
import { moreStories } from '../../lib/stories';
import { slugOf } from '../admin/util';

export type PageProps = {
  kind: 'page' | 'story' | 'home' | 'site';
  docId: string;
  /** For the menus and footer: which of the site's listing pages they are shown on */
  view: string;
  doc: any;
  site: any;
  home: any;
  stories: StoryCard[];
  tiles: Record<string, Tile>;
  /** What stands in place of the text while it is edited */
  text?: React.ReactNode;
};
function View({ kind, docId, view, doc, site, home, stories, tiles, text }: PageProps) {
  if (kind === 'page' || kind === 'story') return <ContentView kind={kind} doc={doc} file={slugOf(docId)} site={site} body={text} tiles={tiles} more={kind === 'story' ? moreStories(stories, slugOf(docId)) : undefined} />;
  if (view === 'stories') return <StoriesView site={site} stories={stories} themes={Array.from(new Set(stories.flatMap((s) => s.tags))).sort()} />;
  if (view === 'sitemap') return <SitemapView site={site} columns={sitemapColumns(site.nav)} stories={stories.map((s) => ({ label: s.title, href: `${s.slug}.html` }))} />;
  if (view === 'search') return <SearchView site={site} />;
  if (view === 'notfound') return <NotFoundView site={site} />;
  const featured: string[] = home.featuredStories || [];
  return <HomeView site={site} home={home} featured={featured.map((slug) => stories.find((s) => s.slug === slug)).filter((story): story is StoryCard => !!story).slice(0, 3)} tiles={tiles} />;
}
export default function Page(props: PageProps) {
  const { kind, docId, view } = props;
  return (
    <Here.Provider value={view || (kind === 'page' || kind === 'story' ? slugOf(docId) : 'index')}>
      <View {...props} />
    </Here.Provider>
  );
}
