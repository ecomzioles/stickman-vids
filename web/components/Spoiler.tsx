'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

const Ctx = createContext<{ on: boolean; setOn: (v: boolean) => void }>({ on: true, setOn: () => {} });

/** Spoiler shield: on by default for every visit. Nothing is remembered, so the next visit is shielded again. */
export function SpoilerProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(true);
  return <Ctx.Provider value={{ on, setOn }}>{children}</Ctx.Provider>;
}

export function SpoilerToggle() {
  const { on, setOn } = useContext(Ctx);
  return (
    <div className="row" style={{ gap: 8 }}>
      <Icon name={on ? 'eyeOff' : 'eye'} style={{ color: on ? 'var(--accent-text)' : 'var(--text-3)' }} />
      <label htmlFor="spoiler-shield" className="small" style={{ fontWeight: 500 }}>
        Spoiler shield
      </label>
      <button id="spoiler-shield" type="button" role="switch" aria-checked={on} className="switch" onClick={() => setOn(!on)}>
        <span className="sr-only">{on ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

export function Spoiler({ children, label = 'Spoiler' }: { children: ReactNode; label?: string }) {
  const { on } = useContext(Ctx);
  const [revealed, setRevealed] = useState(false);
  const hidden = on && !revealed;
  return (
    <div className={`spoiler${hidden ? ' is-hidden' : ''}`}>
      <div className="spoiler-content" aria-hidden={hidden || undefined} inert={hidden || undefined}>
        {children}
      </div>
      {hidden && (
        <button type="button" className="spoiler-cover" onClick={() => setRevealed(true)}>
          <Icon name="eyeOff" />
          <span>
            <strong>{label}</strong>
            <span className="faint small"> Click to reveal</span>
          </span>
        </button>
      )}
    </div>
  );
}
