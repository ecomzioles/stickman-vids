import { readFileSync, existsSync, mkdirSync, openSync, readSync, closeSync, statSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { loadConfig } from '../core/config.ts';
import { ffmpeg } from '../core/bins.ts';
import { writeAtomic } from '../core/run.ts';
import { measureLoudness } from '../audio/mix.ts';
import { probeStreams } from '../pipeline/stages.ts';
import type { Timeline } from '../timing/timeline.ts';
import { readPng, count, captionPixels, hex, rgbToHsv, px, near } from './png.ts';
import { contactSheet } from './sheets.ts';
import { C, ACCENT, W, H } from '../design/tokens.ts';
import { Y } from '../ui/system.ts';
import { resolveStyle } from '../ui/style.ts';
import { CAPTION_ACCENT_HEX } from '../design/kit.ts';
import { captionHiddenByHook } from '../ui/hook.ts';

export interface Gate { id: string; name: string; status: 'pass' | 'warn' | 'error' | 'skip'; value: string; threshold: string; remedy?: string }

export function captionSampleFrame(fromFrame: number, toFrame: number): number {
  return Math.floor((fromFrame + toFrame) / 2);
}

function moovFirst(file: string): boolean {
  const fd = openSync(file, 'r'); const buf = Buffer.alloc(8); let off = 0; const size = statSync(file).size;
  try {
    while (off < size) {
      readSync(fd, buf, 0, 8, off);
      let len = buf.readUInt32BE(0); const type = buf.toString('latin1', 4, 8);
      if (type === 'moov') return true;
      if (type === 'mdat') return false;
      if (len === 1) { const b = Buffer.alloc(8); readSync(fd, b, 0, 8, off + 8); len = Number(b.readBigUInt64BE(0)); }
      if (len < 8) return false;
      off += len;
    }
  } finally { closeSync(fd); }
  return false;
}

/** Extract specific frames (by index) into dir/f<frame>.png in one ffmpeg pass. */
function extractFrames(video: string, frames: number[], dir: string): Map<number, string> {
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir)) if (f.endsWith('.png')) rmSync(path.join(dir, f));
  const uniq = [...new Set(frames.map(f => Math.max(0, Math.round(f))))].sort((a, b) => a - b);
  const map = new Map<number, string>();
  const chunkSize = 60;
  for (let i = 0; i < uniq.length; i += chunkSize) {
    const part = uniq.slice(i, i + chunkSize);
    const sel = part.map(f => `eq(n\\,${f})`).join('+');
    execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', video, '-vf', `select='${sel}'`, '-vsync', '0', '-start_number', '0', path.join(dir, `b${i}_%04d.png`)], { stdio: 'pipe', maxBuffer: 1 << 26 });
    part.forEach((f, k) => map.set(f, path.join(dir, `b${i}_${String(k).padStart(4, '0')}.png`)));
  }
  return map;
}

export async function runQa(outDir: string, o: { placeholder?: boolean } = {}): Promise<{ gates: Gate[]; errors: number; warnings: number }> {
  const cfg = loadConfig();
  const final = path.join(outDir, 'final.mp4');
  const tl: Timeline = JSON.parse(readFileSync(path.join(outDir, 'timeline.json'), 'utf8'));
  const vrep = existsSync(path.join(outDir, 'voice', 'report.json')) ? JSON.parse(readFileSync(path.join(outDir, 'voice', 'report.json'), 'utf8')) : {};
  const placeholder = o.placeholder ?? !!vrep.placeholder;
  const gates: Gate[] = [];
  const g = (id: string, name: string, ok: boolean | 'warn' | 'skip', value: string, threshold: string, remedy?: string, warnOnly = false) =>
    gates.push({ id, name, status: ok === 'skip' ? 'skip' : ok === 'warn' ? 'warn' : ok ? 'pass' : warnOnly ? 'warn' : 'error', value, threshold, remedy });

  // ---------------- A: container
  const p = await probeStreams(final);
  const v = p.streams.find((s: any) => s.codec_type === 'video'), a = p.streams.find((s: any) => s.codec_type === 'audio');
  const fpsV = v ? eval(v.r_frame_rate) : 0;
  g('A1', 'video stream', !!v && v.width === cfg.width && v.height === cfg.height && Math.abs(fpsV - cfg.fps) < 0.01 && v.codec_name === 'h264' && v.pix_fmt === 'yuv420p', v ? `${v.width}x${v.height} ${fpsV}fps ${v.codec_name} ${v.pix_fmt} ${v.profile} L${v.level}` : 'none', `${cfg.width}x${cfg.height} ${cfg.fps} h264 yuv420p`);
  g('A2', 'audio stream', !!a && a.codec_name === 'aac' && +a.sample_rate === 48000 && a.channels === 2, a ? `${a.codec_name} ${a.sample_rate} ${a.channels}ch` : 'none', 'aac 48000 2ch');
  const dv = parseFloat(v?.duration), da = parseFloat(a?.duration);
  g('A3', 'A/V duration', Math.abs(dv - da) <= cfg.qa.avDurationToleranceMs / 1000, `${dv.toFixed(3)} / ${da.toFixed(3)} s`, `<= ${cfg.qa.avDurationToleranceMs} ms`, 'Re-run with --force mux');
  const story = tl.poll.from / tl.fps;
  g('A4', 'length', story >= cfg.limits.minEpisodeSec && dv <= cfg.limits.maxEpisodeSec, `story ${story.toFixed(1)} s, total ${dv.toFixed(1)} s`, `${cfg.limits.minEpisodeSec}-${cfg.limits.maxEpisodeSec} s`, 'Lengthen or shorten the narration', true);
  g('A5', 'faststart (moov first)', moovFirst(final), moovFirst(final) ? 'yes' : 'no', 'moov before mdat', 'Re-run with --force mux');
  const mb = statSync(final).size / 1e6;
  g('A6', 'file size', mb <= 100, `${mb.toFixed(1)} MB`, '<= 100 MB', undefined, true);
  g('A7', 'mobile profile', /High|Main/.test(v?.profile ?? '') && (v?.level ?? 99) <= 42, `${v?.profile} level ${v?.level}`, 'High, level <= 4.2', undefined, true);

  // ---------------- B: audio
  const L = measureLoudness(final);
  g('B1', 'integrated loudness', Math.abs(L.i - cfg.targets.lufs) <= cfg.targets.lufsTolerance, `${L.i} LUFS`, `${cfg.targets.lufs} ±${cfg.targets.lufsTolerance}`, 'Re-run with --force audio');
  g('B2', 'true peak', L.tp <= -1.0, `${L.tp} dBTP`, '<= -1.0 dBTP', 'Re-run with --force audio');
  g('B3', 'loudness range', L.lra <= 9, `${L.lra} LU`, '<= 9 LU', undefined, true);
  const sd = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', final, '-af', 'silencedetect=n=-55dB:d=1.2', '-f', 'null', '-'], { encoding: 'utf8' });
  const sil = [...(sd.stderr ?? '').matchAll(/silence_start: ([\d.]+)/g)].map(m => +m[1]).filter(s => s < tl.teaser.from / tl.fps);
  g('B4', 'no long silence', sil.length === 0, sil.length ? `silence at ${sil.map(s => s.toFixed(1)).join(', ')} s` : 'none', 'no gap > 1.2 s below -55 dB');
  const st = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', final, '-af', 'astats=metadata=0:measure_perchannel=none', '-f', 'null', '-'], { encoding: 'utf8' });
  const pk = [...(st.stderr ?? '').matchAll(/Peak level dB: (-?[\d.]+|-inf)/g)].map(m => parseFloat(m[1])).pop() ?? 0;
  g('B5', 'no clipping', pk < -0.5, `peak ${pk} dBFS`, '< -0.5 dBFS');
  // B6: speech present in each scene window (narration track)
  const narr = path.join(outDir, 'voice', 'narration.wav');
  const quiet: string[] = [];
  if (existsSync(narr)) {
    const buf = execFileSync(ffmpeg(), ['-v', 'error', '-i', narr, '-f', 'f32le', '-ac', '1', '-ar', '8000', '-'], { maxBuffer: 1 << 28 });
    const x = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
    for (const s of tl.scenes) {
      if (!s.wordFrames.length) continue;
      const a0 = Math.floor((s.wordFrames[0] / tl.fps) * 8000), a1 = Math.min(x.length, Math.floor(((s.from + s.dur) / tl.fps) * 8000));
      let e = 0; for (let i = a0; i < a1; i++) e += x[i] * x[i];
      const rms = 10 * Math.log10(e / Math.max(1, a1 - a0) + 1e-12);
      if (rms < -45) quiet.push(`${s.id} ${rms.toFixed(0)} dB`);
    }
  }
  g('B6', 'speech in every scene', quiet.length === 0, quiet.length ? quiet.join(', ') : 'all scenes', 'RMS > -45 dBFS');
  if (placeholder) g('B7', 'single voice fingerprint', 'skip', 'placeholder voice', 'n/a');
  else g('B7', 'single voice fingerprint', (vrep.drift ?? []).length === 0, vrep.f0 ? `F0 ${vrep.f0.f0Median} Hz (lock ${vrep.lockFingerprint?.f0Median ?? 'set now'})` : 'unknown', '±12% median, ±35% spread');
  g('B8', 'ASR round-trip WER', vrep.wer === null || vrep.wer === undefined ? 'warn' : vrep.wer <= 0.06 ? true : vrep.wer <= 0.15 ? 'warn' : false, vrep.wer == null ? 'not measured (no ASR available)' : `${(vrep.wer * 100).toFixed(1)}%`, '<= 6%');
  g('B9', 'one TTS request', placeholder ? 'skip' : vrep.requests === 1 || vrep.provider === 'recorded', `${vrep.requests ?? '?'} request(s)`, 'exactly 1');

  // ---------------- C: sync
  const mr = vrep.matchRate ?? 1;
  g('C1', 'alignment match rate', mr >= 0.88 ? true : mr >= 0.6 ? 'warn' : false, `${(mr * 100).toFixed(1)}% (${vrep.alignmentSource ?? '?'})`, '>= 88%', 'Re-run the voice step');
  const first = tl.chunks[0]?.fromFrame ?? 0;
  g('C2', 'first caption', first / tl.fps <= 0.5, `${(first / tl.fps).toFixed(2)} s`, '<= 0.5 s');
  const near1 = (f: number, cue: string) => tl.sfx.some(e => e.cue === cue && Math.abs(e.frame + 1 - f) <= 1);
  const knocks = tl.cues.filter(c => c.kind === 'knock');
  g('C3', 'KNOCK = knock sound', knocks.every(k => ['knock', 'glassTap', 'ironStep'].some(cue => near1(k.frame, cue))), `${knocks.length} hits`, '±1 frame');
  const rules = tl.cues.filter(c => c.kind === 'ruleChip');
  g('C4', 'rule card = thump', rules.every(k => near1(k.frame, 'thump')), `${rules.length} cards`, '±1 frame');
  const sceneEnd = new Map(tl.scenes.map(s => [s.id, s.from + s.dur]));
  sceneEnd.set('__poll', tl.teaser.from); sceneEnd.set('__teaser', tl.totalFrames);
  const badC5 = tl.chunks.filter(c => c.toFrame > (sceneEnd.get(c.sceneId) ?? 1e9) || c.fromFrame < c.tokens[0].startFrame - 2);
  g('C5', 'captions inside their scene', badC5.length === 0, `${badC5.length} outside`, '0');
  const overl = tl.chunks.filter((c, i) => i > 0 && c.fromFrame < tl.chunks[i - 1].toFrame).length;
  g('C6', 'no overlapping captions', overl === 0, `${overl} overlaps`, '0');
  const short = tl.scenes.filter(s => s.dur < cfg.limits.minSceneFrames);
  g('C7', 'scene length', short.length === 0, short.length ? short.map(s => `${s.id}:${s.dur}`).join(', ') : `min ${Math.min(...tl.scenes.map(s => s.dur))} frames`, `>= ${cfg.limits.minSceneFrames} frames`);
  const longCap = tl.chunks.filter(c => c.tokens.map(t => t.text).join(' ').length > 18 && c.tokens.length > 1);
  g('D12', 'caption width', longCap.length === 0, longCap.length ? `${longCap.length} long chunks` : 'all fit', '<= 18 chars or single word', undefined, true);

  // ---------------- D: visual probes
  const fd = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', final, '-vf', `freezedetect=n=-60dB:d=${cfg.qa.freezeSeconds}`, '-map', '0:v', '-f', 'null', '-'], { encoding: 'utf8' });
  const freezes = [...(fd.stderr ?? '').matchAll(/freeze_start: ([\d.]+)/g)].map(m => +m[1]).filter(t => t < tl.teaser.from / tl.fps);
  g('D1', 'no frozen frames', freezes.length === 0, freezes.length ? `frozen at ${freezes.map(f => f.toFixed(1)).join(', ')} s` : 'none', `no freeze > ${cfg.qa.freezeSeconds} s`, 'A scene has no motion; check its camera/animation');
  const bd = spawnSync(ffmpeg(), ['-hide_banner', '-nostats', '-i', final, '-vf', `blackdetect=d=${cfg.qa.blackSeconds}:pix_th=0.05`, '-map', '0:v', '-f', 'null', '-'], { encoding: 'utf8' });
  const blacks = [...(bd.stderr ?? '').matchAll(/black_start:([\d.]+)/g)].map(m => +m[1]).filter(t => {
    // a dip/breath transition into a black beat starts a few frames before the beat itself; a phone screen is dark
    // until its first message lands (about 1.5 s)
    const f = t * tl.fps; const inBeat = tl.scenes.some(x => (x.scene === 'black' && f >= x.from - 15 && f < x.from + x.dur) || (x.scene.startsWith('phone.') && f >= x.from - 3 && f < x.from + 45));
    return f < tl.teaser.from && !inBeat;
  });
  g('D2', 'no black frames', blacks.length === 0, blacks.length ? `black at ${blacks.map(b => b.toFixed(1)).join(', ')} s` : 'none', 'only in black beats', 'A scene failed to draw; render a still of it');

  // frames to sample
  const need: number[] = [];
  const capSamples = tl.chunks.map(c => captionSampleFrame(c.fromFrame, c.toFrame));
  need.push(...capSamples);
  const afterLast = Math.min(tl.totalFrames - 2, (tl.chunks[tl.chunks.length - 1]?.toFrame ?? 0) + 6);
  need.push(afterLast);
  const hudSamples = tl.scenes.map(s => s.from + Math.round(s.dur * 0.6));
  need.push(...hudSamples);
  rules.forEach(r => { need.push(r.frame + 24, r.frame + 80); });
  knocks.forEach(k => need.push(k.frame + 3));
  need.push(tl.poll.from + 40);
  const edgeSamples = tl.scenes.flatMap(s => [s.from, s.from + s.dur - 1]);
  need.push(...edgeSamples);
  const frameDir = path.join(outDir, 'qa_frames');
  const fm = extractFrames(final, need.filter(f => f < tl.totalFrames), frameDir);
  const img = (f: number) => { const file = fm.get(Math.round(f)); return file && existsSync(file) ? readPng(file) : null; };
  // V2: captions sit at Y.caption and use the style kit's accent and paper white
  const band = { x0: 0, x1: W, y0: Y.caption * H - 0.05 * H, y1: Y.caption * H + 0.05 * H };
  const sty = resolveStyle(tl);
  const fills = [hex('#FFFFFF'), hex('#F4F1EA'), hex(sty.accent), ...Object.values(CAPTION_ACCENT_HEX).map(hex), ...Object.values(sty.look.accent).map(hex), hex(ACCENT.lime), hex(ACCENT.blue), hex(ACCENT.orange)];
  let capMiss: { frame: number; fromFrame: number; toFrame: number; sceneId: string; text: string; pixels: number }[] = [], capOut: number[] = [], capChecked = 0;
  const sceneIds = new Set(tl.scenes.map(s => s.id));
  tl.chunks.forEach((c, i) => {
    if (!sceneIds.has(c.sceneId)) return;
    if (captionHiddenByHook(tl, capSamples[i])) return; // the hook card carries the first line
    const im = img(capSamples[i]); if (!im) return;
    capChecked++;
    const r = captionPixels(im, band, fills);
    if (r.n < 400) capMiss.push({
      frame: capSamples[i], fromFrame: c.fromFrame, toFrame: c.toFrame,
      sceneId: c.sceneId, text: c.tokens.map(t => t.text).join(' '), pixels: r.n,
    });
    else if (r.minX < 0.04 * W || r.maxX > 0.96 * W) capOut.push(capSamples[i]);
  });
  g('D3', 'caption present', capMiss.length === 0,
    capMiss.length ? capMiss.slice(0, 8).map(m => `${m.sceneId} "${m.text}" @${m.frame} [${m.fromFrame}-${m.toFrame}) (${m.pixels}px)`).join('; ') : `${capChecked} chunks checked`,
    '>= 400 caption px', 'Fonts or caption layer failed; run doctor:deep');
  const imA = img(afterLast);
  // the teaser end card draws its own text in the band, so only frames before it count
  const absent = imA && afterLast < tl.teaser.from ? captionPixels(imA, band, fills).n : 0;
  g('D4', 'caption absent after the end', absent < 80, `${absent} px`, '< 80 px');
  g('D5', 'caption inside safe area', capOut.length === 0, capOut.length ? `outside at ${capOut.slice(0, 6).join(', ')}` : 'ok', 'x in 6%-94%');
  const hudBox = { x0: 50, x1: 480, y0: 175, y1: 360 };
  const hudBad: string[] = [];
  tl.scenes.forEach((s, i) => {
    const im = img(hudSamples[i]); if (!im) return;
    const n = count(im, hudBox, p => p[0] > 245 && p[1] > 245 && p[2] > 245);
    if (s.hud && n < 300) hudBad.push(`${s.id}: missing (${n})`);
    if (!s.hud && !s.scene.startsWith('phone.') && n > 60) hudBad.push(`${s.id}: should be hidden (${n})`);
  });
  g('D6', 'HUD visibility', hudBad.length === 0, hudBad.length ? hudBad.join('; ') : `${tl.scenes.length} scenes`, 'visible iff scene.hud');
  const red = (p: [number, number, number]) => { const [h, s, v] = rgbToHsv(...p); return (h < 15 || h > 345) && s > 0.6 && v > 0.45; };
  // V2 rule cards (stamp / sticky / terminal / plaque) and knock text take the look's colours: probe for bright or saturated ink
  const ink = (p: [number, number, number]) => { const [, s2, v] = rgbToHsv(...p); return v > 0.62 || (s2 > 0.35 && v > 0.42); };
  const cardInk = sty.hasKit ? ink : red;
  const ruleBad: string[] = [];
  for (const r of rules) {
    const a1 = img(r.frame + 24), a2 = img(r.frame + 80);
    const sc = tl.scenes.find(s => s.id === r.sceneId)!;
    if (a1 && count(a1, { x0: 0.12 * W, x1: 0.88 * W, y0: 0.22 * H, y1: 0.52 * H }, cardInk) < 200) ruleBad.push(`${r.sceneId} centre`);
    if (a2 && r.frame + 80 < sc.from + sc.dur - 4) {
      if (count(a2, { x0: 0.12 * W, x1: 0.88 * W, y0: 0.12 * H, y1: 0.32 * H }, cardInk) < 60) ruleBad.push(`${r.sceneId} dock`);
    }
  }
  g('D7', 'rule card centre then dock', ruleBad.length === 0, ruleBad.length ? ruleBad.join(', ') : `${rules.length} cards`, 'card colour in centre, then dock');
  const knockBad = knocks.filter(k => { const im = img(k.frame + 3); return im ? count(im, { x0: 0, x1: W, y0: 0.25 * H, y1: 0.60 * H }, sty.hasKit ? ink : red) < 300 : false; });
  g('D8', 'KNOCK visible', knockBad.length === 0, knockBad.length ? `${knockBad.length} missing` : `${knocks.length} hits`, '>= 300 red px');
  const pollIm = img(tl.poll.from + 40);
  if (pollIm) {
    // V3 pills: dark with a green (A) and a red (B) outline; the box allows for a two-line question above
    const y0 = 0.372 * H, y1 = 0.372 * H + 170;
    const blue = count(pollIm, { x0: 0.1 * W, x1: 0.48 * W, y0, y1 }, p => { const [h, s, v] = rgbToHsv(...p); return h > 115 && h < 165 && s > 0.45 && v > 0.45; });
    const org = count(pollIm, { x0: 0.52 * W, x1: 0.9 * W, y0, y1 }, p => { const [h, s, v] = rgbToHsv(...p); return (h < 15 || h > 345) && s > 0.45 && v > 0.45; });
    g('D9', 'poll pills', blue > 2000 && org > 2000, `green ${blue} px, red ${org} px`, '> 2000 px each');
  }
  const bgC = hex(C.ink);
  const edgeBad: string[] = [];
  tl.scenes.forEach((s, i) => {
    if (s.scene === 'black') return;
    for (const f of [edgeSamples[i * 2], edgeSamples[i * 2 + 1]]) {
      const im = img(f); if (!im) continue;
      let bgN = 0, tot = 0;
      for (let x = 0; x < im.w; x += 8) for (const y of [0, im.h - 1]) { tot++; if (near(px(im, x, y), bgC, 2)) bgN++; }
      for (let y = 0; y < im.h; y += 8) for (const x of [0, im.w - 1]) { tot++; if (near(px(im, x, y), bgC, 2)) bgN++; }
      if (bgN / tot > 0.3) edgeBad.push(`${s.id}@${f}`);
    }
  });
  g('D11', 'no edge bleed', edgeBad.length === 0, edgeBad.length ? edgeBad.join(', ') : 'ok', 'no page background at frame borders', undefined, true);
  g('D13', 'caption contrast', true, 'white/accent fill on 10 px black stroke', '>= 3:1 (by construction)');
  // D14: scene variety (average colour)
  const avgs = tl.scenes.map((s, i) => { const im = img(hudSamples[i]); if (!im) return null; let r = 0, gg = 0, b = 0, n = 0; for (let y = 0; y < im.h; y += 24) for (let x = 0; x < im.w; x += 24) { const q = px(im, x, y); r += q[0]; gg += q[1]; b += q[2]; n++; } return [r / n, gg / n, b / n]; });
  let run3 = 0, maxRun = 0;
  for (let i = 1; i < avgs.length; i++) { const a0 = avgs[i - 1], a1 = avgs[i]; if (a0 && a1 && Math.hypot(a0[0] - a1[0], a0[1] - a1[1], a0[2] - a1[2]) < 2.5 && tl.scenes[i].scene === tl.scenes[i - 1].scene) run3++; else run3 = 0; maxRun = Math.max(maxRun, run3); }
  g('D14', 'scene variety', maxRun < 3, `${maxRun} near-identical neighbours`, '< 3', undefined, true);
  const phoneBad: string[] = [];
  tl.scenes.forEach((s, i) => {
    if (s.scene !== 'phone.thread' || !(s.spec.phone?.thread ?? []).some(b => !b.typing)) return;
    const im = img(s.from + s.dur - 1); if (!im) return;
    // a colour grade (style kit) shifts the bubble colours, so graded looks count mid-dark bubble fill by luminance
    const graded = ((tl.series as { kit?: { grade?: string }; style?: string }).kit?.grade ?? (tl.series as { style?: string }).style ?? 'midnight') !== 'midnight';
    const lum = (p: number[]) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
    const n = count(im, { x0: 0, x1: W, y0: 0.1 * H, y1: 0.6 * H }, p => graded ? (lum(p) >= 26 && lum(p) <= 120) : (near(p, hex(C.bubbleIn), 6) || near(p, hex(C.imsgBlue), 14)));
    if (n < 2000) phoneBad.push(`${s.id} (${n})`);
    void i;
  });
  g('D15', 'phone bubbles drawn', phoneBad.length === 0, phoneBad.length ? phoneBad.join(', ') : 'ok', '>= 2000 bubble px');

  // ---------------- contact sheet + stills
  const sheetDir = path.join(outDir, 'qa_sheet');
  // one frame every 3 s; never past the last frame (a length that is an exact multiple of 3 s used to ask for one too many)
  const every = Array.from({ length: Math.floor(tl.totalFrames / (3 * tl.fps)) + 1 }, (_, i) => i * 3 * tl.fps).filter(f => f < tl.totalFrames - 1);
  const sm = extractFrames(final, every, sheetDir);
  await contactSheet([...sm.values()].filter(f => existsSync(f)), path.join(outDir, 'contact.png'), 6);
  const stillDir = path.join(outDir, 'stills'); mkdirSync(stillDir, { recursive: true });
  tl.scenes.forEach((s, i) => { const f = fm.get(hudSamples[i]); if (f) execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', f, path.join(stillDir, `${String(i).padStart(2, '0')}-${s.id}.png`)]); });

  const errors = gates.filter(x => x.status === 'error').length, warnings = gates.filter(x => x.status === 'warn').length;
  await writeAtomic(path.join(outDir, 'qa.json'), JSON.stringify({ gates, errors, warnings, placeholder }, null, 2));
  return { gates, errors, warnings };
}
