import type { Platform } from '../types.ts';
import type { CommentAdapter } from './contract.ts';
import { YouTubeAdapter } from './youtube.ts';
import { InstagramAdapter } from './instagram.ts';
import { TikTokAdapter } from './tiktok.ts';

export * from './contract.ts';
export { YouTubeAdapter, studioCommentsLink } from './youtube.ts';
export { InstagramAdapter } from './instagram.ts';
export { TikTokAdapter } from './tiktok.ts';
export { MockAdapter, MockPlatform } from './mock.ts';

export type Adapters = Record<Platform, CommentAdapter>;
export const realAdapters = (): Adapters => ({ youtube: new YouTubeAdapter(), instagram: new InstagramAdapter(), tiktok: new TikTokAdapter() });
