import { execFileSync } from 'node:child_process';
import { ffmpeg } from '../core/bins.ts';

/** Tile PNGs into one contact sheet (each tile 270x480) with ffmpeg's xstack. */
export async function contactSheet(files: string[], out: string, cols = 6): Promise<void> {
  if (!files.length) return;
  const n = files.length, rows = Math.ceil(n / cols);
  const args: string[] = ['-v', 'error', '-y'];
  files.forEach(f => args.push('-i', f));
  const pads = cols * rows - n;
  const filters: string[] = files.map((_, i) => `[${i}:v]scale=270:480,setsar=1[t${i}]`);
  for (let i = 0; i < pads; i++) filters.push(`color=c=black:s=270x480:d=1[p${i}]`);
  const labels = [...files.map((_, i) => `[t${i}]`), ...Array.from({ length: pads }, (_, i) => `[p${i}]`)];
  const layout = labels.map((_, i) => `${(i % cols) * 270}_${Math.floor(i / cols) * 480}`).join('|');
  filters.push(`${labels.join('')}xstack=inputs=${labels.length}:layout=${layout}:fill=black[o]`);
  if (labels.length === 1) { execFileSync(ffmpeg(), [...args, '-vf', 'scale=270:480', '-frames:v', '1', out]); return; }
  execFileSync(ffmpeg(), [...args, '-filter_complex', filters.join(';'), '-map', '[o]', '-frames:v', '1', out]);
}
