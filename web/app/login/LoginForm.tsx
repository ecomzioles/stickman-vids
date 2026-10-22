'use client';

import { useActionState } from 'react';
import { login, type LoginState } from './actions';

export function LoginForm({ next, hint }: { next: string; hint: string | null }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, { error: null });
  return (
    <form action={action} noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          className="input"
          autoComplete="current-password"
          required
          autoFocus
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? 'login-error' : hint ? 'login-hint' : undefined}
        />
      </div>
      {state.error && (
        <p id="login-error" className="error-text" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-primary btn-lg" disabled={pending}>
        {pending ? 'Checking…' : 'Sign in'}
      </button>
      {hint && (
        <p id="login-hint" className="hint">
          {hint}
        </p>
      )}
    </form>
  );
}
