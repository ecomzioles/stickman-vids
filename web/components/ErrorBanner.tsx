'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from './Icon';

export function ErrorBanner({ message }: { message: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="banner bad" role="alert">
      <Icon name="alert" />
      <div className="body">
        <strong>Could not load the latest data.</strong> <span className="muted">{message}. The studio keeps running; this only affects the dashboard.</span>
      </div>
      <button type="button" className="btn btn-sm" onClick={() => start(() => router.refresh())} disabled={pending}>
        {pending ? 'Retrying…' : 'Retry'}
      </button>
    </div>
  );
}
