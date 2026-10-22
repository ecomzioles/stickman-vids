// SQL for the Supabase connector (execute_sql): night.put(collection, id, data, merge) and night.log(level, msg).
// JSON is dollar-quoted with the tag $j$; data containing that tag is rejected (it cannot be quoted safely).
export const lit = (v: string) => `'${v.replace(/'/g, "''")}'`;
export function jsonb(o: unknown): string {
  const t = JSON.stringify(o);
  if (t.includes('$j$')) throw new Error('refusing to quote data containing $j$');
  return `$j$${t}$j$::jsonb`;
}
export const put = (collection: string, id: string, data: unknown, merge = true) => `select night.put(${lit(collection)}, ${lit(id)}, ${jsonb(data)}, ${merge});`;
export const log = (level: 'info' | 'warn' | 'error', msg: string) => `select night.log(${lit(level)}, ${lit(msg.slice(0, 500))});`;
/** Query the agent runs to export state into the local mirror (rows.json) before comments:plan. */
export const EXPORT_QUERY = "select collection, id, data from night.docs where collection in ('posts','comments','actions','polls','settings','requests','commentstate') and (collection <> 'comments' or updated_at > now() - interval '14 days') order by collection, id;";
/** Strip $j$ from user text before it reaches SQL (a comment could contain it). */
export const sanitize = (s: string) => s.replace(/\$j\$/g, '$ j $');
