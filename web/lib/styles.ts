import type { StyleId } from './types';

export interface StyleDef {
  id: StyleId;
  name: string;
  bg: string;
  fg: string;
  extra?: string;
}

export const STYLES: Record<StyleId, StyleDef> = {
  midnight: { id: 'midnight', name: 'Midnight', bg: '#141B3A', fg: '#F2A33C' },
  crimson: { id: 'crimson', name: 'Crimson', bg: '#1A0608', fg: '#E0463C' },
  sodium: { id: 'sodium', name: 'Sodium', bg: '#1C130A', fg: '#FF9A2E' },
  ice: { id: 'ice', name: 'Ice', bg: '#0B1A24', fg: '#8FE3FF' },
  toxic: { id: 'toxic', name: 'Toxic', bg: '#07150D', fg: '#5CFF8A' },
  vhs: { id: 'vhs', name: 'VHS', bg: '#170C22', fg: '#FF4FD8' },
  noir: { id: 'noir', name: 'Noir', bg: '#0E0E0E', fg: '#E8E8E8', extra: '#D8332B' },
};

export const STYLE_IDS = Object.keys(STYLES) as StyleId[];

export function isStyle(v: unknown): v is StyleId {
  return typeof v === 'string' && v in STYLES;
}

export function styleOf(v: unknown): StyleDef | null {
  return isStyle(v) ? STYLES[v] : null;
}
