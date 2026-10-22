'use client';

import { useRef, useState } from 'react';
import { requestPostNow, setPaused } from '@/app/actions';
import { Icon } from './Icon';
import { useAction } from './useAction';

export const REQUEST_EXPLAINER =
  'The studio checks for requests every hour between 08:00 and 23:00 UK and starts within the hour. A video takes about 20 minutes to write, voice, render and post.';

export function PostNowButton({
  controlUrl,
  pendingSince,
  variant = 'top',
}: {
  controlUrl: string | null;
  pendingSince: string | null;
  variant?: 'top' | 'large';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const { run, pending } = useAction(requestPostNow);
  const open = () => ref.current?.showModal();
  const close = () => ref.current?.close();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run(note)) {
      setNote('');
      close();
    }
  };
  return (
    <>
      <button
        type="button"
        className={`btn btn-primary${variant === 'large' ? ' btn-lg' : ''}`}
        onClick={open}
        aria-haspopup="dialog"
        aria-label={variant === 'top' ? 'Post now' : undefined}
      >
        <Icon name="send" />
        <span className={variant === 'top' ? 'btn-label' : undefined}>{variant === 'large' ? 'Post a video now' : 'Post now'}</span>
      </button>
      <dialog ref={ref} className="modal" aria-labelledby="postnow-title" onClick={(e) => e.target === ref.current && close()}>
        <form onSubmit={submit}>
          <div className="modal-h">
            <div className="stack-sm" style={{ gap: 4 }}>
              <h2 id="postnow-title">Post a video now</h2>
              <p className="muted small">{REQUEST_EXPLAINER}</p>
            </div>
            <button type="button" className="icon-btn sm" onClick={close} aria-label="Close" style={{ marginLeft: 'auto' }}>
              <Icon name="close" />
            </button>
          </div>
          <div className="modal-b">
            {pendingSince && (
              <div className="banner accent">
                <Icon name="clock" />
                <div className="body">A request is already waiting (sent {pendingSince}). Another one will make a second video.</div>
              </div>
            )}
            <div className="field">
              <label htmlFor="postnow-note">Note for this video (optional)</label>
              <textarea
                id="postnow-note"
                className="textarea"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Make it part 2, or start a new story about a lift that skips floors"
                rows={3}
              />
              <span className="hint">{note.length ? `${note.length} / 500` : 'Leave empty to let the studio continue as planned.'}</span>
            </div>
          </div>
          <div className="modal-f">
            {controlUrl && (
              <a className="btn btn-ghost" href={controlUrl} target="_blank" rel="noopener noreferrer" style={{ marginRight: 'auto' }}>
                Start instantly
                <Icon name="external" />
              </a>
            )}
            <button type="button" className="btn" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {pending ? 'Sending…' : 'Request video'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function PauseButton({ paused, variant = 'top' }: { paused: boolean; variant?: 'top' | 'large' }) {
  const { run, pending } = useAction(setPaused);
  return (
    <button
      type="button"
      className={`btn${variant === 'large' ? ' btn-lg' : ''}`}
      onClick={() => run(!paused)}
      disabled={pending}
      aria-label={variant === 'top' ? (paused ? 'Resume automation' : 'Pause automation') : undefined}
    >
      <Icon name={paused ? 'play' : 'pause'} />
      <span className={variant === 'top' ? 'btn-label' : undefined}>{paused ? 'Resume' : 'Pause'}</span>
    </button>
  );
}
