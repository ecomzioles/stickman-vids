'use client';

import { useCallback, useTransition } from 'react';
import type { ActionResult } from '@/app/actions';
import { toast } from './Toaster';

/** Runs a server action inside a transition and reports the result as a toast. */
export function useAction<A extends unknown[]>(action: (...args: A) => Promise<ActionResult>) {
  const [pending, start] = useTransition();
  const run = useCallback(
    (...args: A) =>
      new Promise<boolean>((resolve) => {
        start(async () => {
          try {
            const r = await action(...args);
            if (r.ok) {
              if (r.message) toast(r.message, 'ok');
              resolve(true);
            } else {
              toast(r.error, 'err');
              resolve(false);
            }
          } catch {
            toast('Could not reach the dashboard server. Check your connection.', 'err');
            resolve(false);
          }
        });
      }),
    [action],
  );
  return { run, pending };
}
