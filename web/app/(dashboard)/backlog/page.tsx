import Link from 'next/link';
import { loadAll } from '@/lib/db';
import { posted, upcoming } from '@/lib/model';
import { tiktokCaption } from '@/lib/tiktok';

export const metadata = { title: 'TikTok queue' };

export default async function Backlog() {
  const { data } = await loadAll();
  const rows = [...upcoming(data), ...posted(data)].filter((v) => v.platforms.tiktok?.status !== 'published' && !v.platforms.tiktok?.url);
  const pairs = new Map<string, typeof rows>();
  for (const v of rows) {
    const key = v.arc || v.title || v.id;
    pairs.set(key, [...(pairs.get(key) ?? []), v]);
  }
  return (
    <div className="stack-lg">
      <div className="page-head">
        <h1>TikTok queue</h1>
        <p className="muted">Part 1 and Part 2 stay together. When TikTok is connected on Posting, the site uploads these itself. Until then the box reads <span className="tabular">/workspace/hushfloor/tiktok-queue.json</span> or calls <span className="tabular">GET /api/tiktok</span> with the <span className="tabular">x-autopost-key</span> header.</p>
      </div>
      <section className="card" style={{ padding: 0 }}>
        <table className="grid">
          <thead><tr><th>Episode</th><th>Part</th><th>Series</th><th>TikTok</th><th>Caption</th></tr></thead>
          <tbody>
            {rows.length === 0 ? <tr><td colSpan={5}>Nothing waiting.</td></tr> : rows.map((v) => (
              <tr key={v.id}>
                <td><Link href={v.status === 'posted' ? `/posted/${v.id}` : `/upcoming/${v.id}`}>{v.id}</Link><div className="muted small">{v.title}</div></td>
                <td className="tabular">{v.part ?? '—'}</td>
                <td>{v.arc || '—'}</td>
                <td>{v.platforms.tiktok?.status || 'not posted'}</td>
                <td className="small">{tiktokCaption({ title: v.title, hook: v.hook, part: v.part, series: v.arc })}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint" style={{ padding: '10px 14px' }}>{pairs.size} series · peak UK windows 07:00–09:00, 12:00–14:00, 18:00–22:00. Post a pair the same day.</p>
      </section>
    </div>
  );
}
