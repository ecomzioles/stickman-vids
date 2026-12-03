import { test, expect } from 'vitest';
import { captionSampleFrame } from '../../src/qa/qa.ts';

test('caption QA samples stay inside one-frame chunks', () => {
  expect(captionSampleFrame(168, 169)).toBe(168);
});

test('caption QA samples the middle of longer chunks', () => {
  expect(captionSampleFrame(10, 18)).toBe(14);
});
