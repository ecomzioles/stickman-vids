'use client';

import { useEffect, useState } from 'react';
import { Icon } from './Icon';

type Theme = 'system' | 'light' | 'dark';
const ORDER: Theme[] = ['system', 'light', 'dark'];
const LABEL: Record<Theme, string> = { system: 'Theme: match system', light: 'Theme: light', dark: 'Theme: dark' };

function current(): Theme {
  const t = document.documentElement.getAttribute('data-theme');
  return t === 'light' || t === 'dark' ? t : 'system';
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>('system');
  useEffect(() => setTheme(current()), []);
  const next = () => {
    const t = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    if (t === 'system') {
      document.documentElement.removeAttribute('data-theme');
      document.cookie = 'theme=; Path=/; Max-Age=0; SameSite=Lax';
    } else {
      document.documentElement.setAttribute('data-theme', t);
      document.cookie = `theme=${t}; Path=/; Max-Age=31536000; SameSite=Lax`;
    }
    setTheme(t);
  };
  return (
    <button type="button" className="icon-btn" onClick={next} aria-label={`${LABEL[theme]}. Change theme`} title={LABEL[theme]}>
      <Icon name={theme === 'light' ? 'sun' : theme === 'dark' ? 'moon' : 'system'} />
    </button>
  );
}
