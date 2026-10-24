// npm run preview -- <episode> : makes out/<ep>/preview.mp4 (720x1280, small, faststart) + poster.jpg for the dashboard player.
import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { cli } from '../src/cli.ts';
import { fail } from '../src/core/errors.ts';
import { ROOT } from '../src/core/config.ts';
import { ffmpeg } from '../src/core/bins.ts';
export const STORAGE_PREFIX = 'hf-u9Kq4mZ2vT7xR3pL';
export const publicUrl = (name: string, file: string) => `https://jlsiabmtwkjehvitfzjt.supabase.co/storage/v1/object/public/videos/${STORAGE_PREFIX}/${name}/${file}`;
cli(async (a) => {
  const name = String(a._[0] ?? '').replace(/\.json$/, '').replace(/^.*\//, '');
  const dir = path.join(ROOT, 'out', name), src = path.join(dir, 'final.mp4');
  if (!existsSync(src)) fail('E_ASSET_MISSING', 'publish', `${src} not found`, 'Build the episode first');
  const out = path.join(dir, 'preview.mp4'), poster = path.join(dir, 'poster.jpg');
  // POST_ONLY=1 (the nightly factory): the full post.mp4 doubles as the preview, so skip the small copy
  if (!process.env.POST_ONLY) execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', src, '-vf', 'scale=540:960:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', out]);
  // post.mp4: full 1080x1920 for Instagram slot posts, kept under the 50 MB storage limit
  const post = path.join(dir, 'post.mp4');
  execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', src, '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-maxrate', '1.6M', '-bufsize', '3.2M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', post]);
  execFileSync(ffmpeg(), ['-v', 'error', '-y', '-ss', '1.5', '-i', src, '-frames:v', '1', '-vf', 'scale=360:640', '-q:v', '4', poster]);
  process.stdout.write(JSON.stringify({ preview: path.relative(process.cwd(), out), mb: process.env.POST_ONLY ? 0 : +(statSync(out).size / 1e6).toFixed(1), poster: path.relative(process.cwd(), poster), previewUrl: publicUrl(name, 'preview.mp4'), posterUrl: publicUrl(name, 'poster.jpg'), post: path.relative(process.cwd(), post), postMb: +(statSync(post).size / 1e6).toFixed(1), finalUrl: publicUrl(name, 'post.mp4') }) + '\n');
});
