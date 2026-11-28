// Who counts as us. The live Instagram username used to be cached as "mmbrainrot",
// so replies to @hush_floor were treated as viewers. Every handle the channel has
// used is self, and the list is configurable on settings.ownHandles.

export const DEFAULT_OWN_HANDLES = ['hush_floor', 'hushfloor'];
export const DEFAULT_YT_CHANNELS = ['UC88L96f8BJKZm8wHMi6x_LQ'];
export const DEFAULT_YT_NAMES = ['rot', 'mamamiamayham', 'hush floor', 'hushfloor', 'hush_floor'];

export function normHandle(value: unknown): string {
  return String(value ?? '').replace(/^@/, '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function add(set: Set<string>, value: unknown) {
  const n = normHandle(value);
  if (n) set.add(n);
}

/** Instagram / display handles that must never get a reply. */
export function ownHandles(settings?: { ownHandles?: unknown; accounts?: { instagram?: { handle?: unknown; handles?: unknown } } }, extra: unknown[] = []): Set<string> {
  const set = new Set<string>(DEFAULT_OWN_HANDLES);
  const list = settings?.ownHandles;
  if (Array.isArray(list)) for (const h of list) add(set, h);
  add(set, settings?.accounts?.instagram?.handle);
  const more = settings?.accounts?.instagram?.handles;
  if (Array.isArray(more)) for (const h of more) add(set, h);
  for (const h of extra) add(set, h);
  return set;
}

export function ownYoutubeChannels(settings?: { ownHandles?: unknown; accounts?: { youtube?: { channelId?: unknown; handle?: unknown } } }, extra: unknown[] = []): Set<string> {
  const set = new Set<string>(DEFAULT_YT_CHANNELS);
  const id = settings?.accounts?.youtube?.channelId;
  if (typeof id === 'string' && id.startsWith('UC')) set.add(id);
  for (const h of extra) if (typeof h === 'string' && h.startsWith('UC')) set.add(h);
  return set;
}

export function ownYoutubeNames(settings?: { ownHandles?: unknown; accounts?: { youtube?: { handle?: unknown; name?: unknown } } }, extra: unknown[] = []): Set<string> {
  const set = new Set<string>(DEFAULT_YT_NAMES);
  add(set, settings?.accounts?.youtube?.handle);
  add(set, settings?.accounts?.youtube?.name);
  for (const h of extra) add(set, h);
  return set;
}

export function isOwnHandle(name: unknown, handles: Set<string>): boolean {
  const n = normHandle(name);
  return !!n && handles.has(n);
}
