import path from 'node:path';
import os from 'node:os';
import { bundle } from '@remotion/bundler';
import { renderStill, renderMedia, selectComposition, openBrowser } from '@remotion/renderer';
import { ROOT } from '../core/config.ts';
import { browserExecutable } from '../core/bins.ts';
import { StudioError } from '../core/errors.ts';

let bundled: Promise<string> | null = null;
export function getBundle(): Promise<string> {
  if (!bundled) {
    bundled = bundle({ entryPoint: path.join(ROOT, 'src', 'index.ts'), publicDir: path.join(ROOT, 'public'), onProgress: () => undefined })
      .catch(e => { bundled = null; throw new StudioError('E_RENDER', 'render', `Bundling the Remotion project failed: ${(e as Error).message}`, 'Run `npm run typecheck` to find the code error', e); });
  }
  return bundled;
}

export type GlMode = 'swangle' | 'angle' | 'swiftshader' | 'egl' | null;
let browser: Awaited<ReturnType<typeof openBrowser>> | null = null;
let browserGl: GlMode | undefined;
export async function getBrowser(gl: GlMode = 'angle') {
  if (browser && browserGl === gl) return browser;
  if (browser) await browser.close({ silent: true }).catch(() => undefined);
  const exe = browserExecutable();
  browser = await openBrowser('chrome', { browserExecutable: exe ?? undefined, chromiumOptions: { gl: gl ?? undefined, headless: true } as any, logLevel: 'error' } as any);
  browserGl = gl;
  return browser;
}
export async function closeBrowser() { if (browser) { await browser.close({ silent: true }).catch(() => undefined); browser = null; } }

export function concurrencyFor(cfg: 'auto' | number): number {
  if (typeof cfg === 'number') return cfg;
  const cores = os.cpus().length;
  // small runners (2 cores, e.g. GitHub Actions) are ~10% faster with one tab per core
  let c = cores <= 2 ? cores : Math.max(1, Math.min(cores - 1, 8));
  if (os.freemem() < 4 * 1024 ** 3) c = Math.min(c, 2);
  return Math.max(1, c);
}

export async function stills(compId: string, inputProps: Record<string, unknown>, frames: number[], outFile: (f: number) => string, gl: GlMode = 'angle'): Promise<string[]> {
  const serveUrl = await getBundle();
  const puppeteerInstance = await getBrowser(gl);
  const composition = await selectComposition({ serveUrl, id: compId, inputProps, puppeteerInstance, chromiumOptions: { gl } as any, logLevel: 'error' } as any);
  const out: string[] = [];
  for (const frame of frames) {
    const f = Math.max(0, Math.min(composition.durationInFrames - 1, frame));
    const file = outFile(frame);
    await renderStill({ serveUrl, composition, inputProps, frame: f, output: file, puppeteerInstance, imageFormat: 'png', chromiumOptions: { gl } as any, timeoutInMilliseconds: 60000, logLevel: 'error' } as any);
    out.push(file);
  }
  return out;
}

export async function renderVideo(o: { compId: string; inputProps: Record<string, unknown>; out: string; crf: number; concurrency: number; gl?: GlMode; timeoutMs?: number; onProgress?: (p: number, fps: number) => void; frameRange?: [number, number]; scale?: number }) {
  const serveUrl = await getBundle();
  const gl = o.gl ?? 'angle';
  const puppeteerInstance = await getBrowser(gl);
  const composition = await selectComposition({ serveUrl, id: o.compId, inputProps: o.inputProps, puppeteerInstance, chromiumOptions: { gl } as any, logLevel: 'error' } as any);
  const t0 = Date.now();
  await renderMedia({
    serveUrl, composition, inputProps: o.inputProps, codec: 'h264', crf: o.crf, pixelFormat: 'yuv420p', muted: true,
    outputLocation: o.out, concurrency: o.concurrency, puppeteerInstance, chromiumOptions: { gl } as any,
    imageFormat: 'jpeg', jpegQuality: 92, timeoutInMilliseconds: 60000, logLevel: 'error', frameRange: o.frameRange ?? null,
    x264Preset: 'medium', colorSpace: 'bt709', scale: o.scale ?? 1,
    onProgress: ({ renderedFrames }: { renderedFrames: number }) => o.onProgress?.(renderedFrames / composition.durationInFrames, renderedFrames / Math.max(0.001, (Date.now() - t0) / 1000)),
  } as any);
  return { frames: composition.durationInFrames };
}
