'use client';

import { useRef, useState } from 'react';
import { vaultAction } from '@/app/actions';
import { Icon, type IconName } from './Icon';
import { useAction } from './useAction';

type Kind = 'hold' | 'unhold' | 'regenerate' | 'swap' | 'revoice' | 'publish_now';

const COPY: Record<Kind, { title: string; body: string; cta: string; icon: IconName }> = {
  hold: { title: 'Hold this story?', body: 'It will not post until you unhold it. Its slot goes to the next ready story.', cta: 'Hold story', icon: 'pause' },
  unhold: { title: 'Unhold this story?', body: 'It goes back into the schedule at its slot, or the next free one.', cta: 'Unhold', icon: 'play' },
  regenerate: { title: 'Regenerate this story', body: 'The studio rewrites it from the outline with your note, runs the critic and reader test again, then re-voices and re-renders.', cta: 'Regenerate', icon: 'refresh' },
  swap: { title: 'Swap order', body: 'The two stories trade slots. Continuing stories keep their part order.', cta: 'Swap slots', icon: 'swap' },
  revoice: { title: 'Edit narration, then re-voice', body: 'Change the words the narrator says. The scene timings are re-fitted to the new audio.', cta: 'Re-voice', icon: 'pencil' },
  publish_now: { title: 'Publish this story now?', body: 'It posts at the next hourly check (08:00 to 23:00 UK) instead of at its slot. The rest of the schedule moves up.', cta: 'Publish now', icon: 'send' },
};

export function VaultActions({
  storyId,
  status,
  narration,
  others,
}: {
  storyId: string;
  status: string;
  narration: string;
  others: { id: string; label: string }[];
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [note, setNote] = useState('');
  const [swapWith, setSwapWith] = useState(others[0]?.id ?? '');
  const [text, setText] = useState(narration);
  const { run, pending } = useAction(vaultAction);
  const published = status === 'published';
  const held = status === 'held';

  const open = (k: Kind) => {
    setKind(k);
    if (k === 'revoice') setText(narration);
    ref.current?.showModal();
  };
  const close = () => ref.current?.close();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind) return;
    const ok = await run(storyId, kind, kind === 'regenerate' ? { note } : kind === 'swap' ? { withStoryId: swapWith } : kind === 'revoice' ? { narration: text } : undefined);
    if (ok) {
      setNote('');
      close();
    }
  };
  const c = kind ? COPY[kind] : null;
  const changed = text.trim() !== narration.trim();

  if (published) {
    return <p className="hint">This story has been published. Changes now happen on the platforms, not here.</p>;
  }
  return (
    <>
      <div className="vault-actions">
        <button type="button" className="btn btn-primary" onClick={() => open('publish_now')}>
          <Icon name="send" />
          Publish now
        </button>
        <button type="button" className="btn" onClick={() => open(held ? 'unhold' : 'hold')}>
          <Icon name={held ? 'play' : 'pause'} />
          {held ? 'Unhold' : 'Hold'}
        </button>
        <button type="button" className="btn" onClick={() => open('regenerate')}>
          <Icon name="refresh" />
          Regenerate
        </button>
        <button type="button" className="btn" onClick={() => open('swap')} disabled={!others.length} title={others.length ? undefined : 'No other upcoming story to swap with'}>
          <Icon name="swap" />
          Swap order
        </button>
        <button type="button" className="btn" onClick={() => open('revoice')} disabled={!narration}>
          <Icon name="pencil" />
          Edit narration
        </button>
      </div>
      <dialog ref={ref} className="modal" aria-labelledby="va-title" onClick={(e) => e.target === ref.current && close()} onClose={() => setKind(null)}>
        {c && (
          <form onSubmit={submit}>
            <div className="modal-h">
              <div className="stack-sm" style={{ gap: 4 }}>
                <h2 id="va-title">{c.title}</h2>
                <p className="muted small">{c.body}</p>
              </div>
              <button type="button" className="icon-btn sm" onClick={close} aria-label="Close" style={{ marginLeft: 'auto' }}>
                <Icon name="close" />
              </button>
            </div>
            <div className="modal-b">
              {kind === 'regenerate' && (
                <div className="field">
                  <label htmlFor="va-note">What should change?</label>
                  <textarea id="va-note" className="textarea" rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The reveal comes too late; make Dennis's badge appear before the knocks." />
                  <span className="hint">{note.length} / 2000</span>
                </div>
              )}
              {kind === 'swap' && (
                <div className="field">
                  <label htmlFor="va-swap">Swap with</label>
                  <select id="va-swap" className="select" value={swapWith} onChange={(e) => setSwapWith(e.target.value)}>
                    {others.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {kind === 'revoice' && (
                <>
                  <div className="banner warn">
                    <Icon name="alert" />
                    <div className="body small">
                      <strong>Costs one voice request.</strong> The whole episode is voiced again in a single request so the narrator stays consistent.
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="va-text">Narration</label>
                    <textarea id="va-text" className="textarea mono" style={{ fontSize: 'var(--fs-sm)', minHeight: 240 }} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
                    <span className={text.length > 2000 ? 'error-text' : 'hint'}>
                      {text.trim().split(/\s+/).filter(Boolean).length} words &middot; {text.length} / 2000 characters
                    </span>
                  </div>
                </>
              )}
              <p className="hint">This sends a request to the studio. It is listed under Schedule &rarr; Requests, where you can cancel it before it runs.</p>
            </div>
            <div className="modal-f">
              <button type="button" className="btn" onClick={close}>
                Cancel
              </button>
              <button type="submit" className={`btn ${kind === 'publish_now' ? 'btn-primary' : ''}`} disabled={pending || (kind === 'revoice' && (!changed || !text.trim())) || (kind === 'swap' && !swapWith)}>
                {pending ? 'Sending…' : c.cta}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
