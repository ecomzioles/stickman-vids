/** UK short-form peaks: the lunch break and the evening scroll (minutes after midnight, UK time). */
export const PEAKS = [
  { from: 12 * 60, to: 13 * 60 + 30, label: 'Lunch peak' },
  { from: 19 * 60, to: 22 * 60, label: 'Evening peak' },
];

export function slotMinutes(s: string): number {
  return Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
}

export function peakOf(slot: string): string | null {
  const m = slotMinutes(slot);
  return PEAKS.find((p) => m >= p.from && m <= p.to)?.label ?? null;
}
