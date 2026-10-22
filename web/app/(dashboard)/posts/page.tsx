import type { Metadata } from 'next';
import { PostsBrowser, type BrowserRow } from '@/components/PostsBrowser';
import { loadAll } from '@/lib/db';
import { postHistory, postRows } from '@/lib/derive';

export const metadata: Metadata = { title: 'Posts' };

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function PostsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === 'string' ? (sp[k] as string) : undefined);
  const { data, fetchedAt } = await loadAll();
  const rows: BrowserRow[] = postRows(data).map((r) => ({
    id: r.id,
    post: r.post,
    at: r.at,
    views: r.views,
    total: r.total,
    history: postHistory(data, r.id),
  }));
  return (
    <PostsBrowser
      rows={rows}
      now={fetchedAt}
      initial={{ platform: one('platform'), status: one('status'), story: one('story'), sort: one('sort'), open: one('open') }}
    />
  );
}
