import { useState } from 'react';

interface Props {
  site: string;
  busy: boolean;
  error: string | null;
  onSubmit: (username: string, password: string) => void;
  onCancel: () => void;
}

/** Modal credential form for `POST /auth/login` on the active site. */
export default function LoginModal({ site, busy, error, onSubmit, onCancel }: Props): JSX.Element {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const canSubmit = username.trim() !== '' && password !== '' && !busy;

  return (
    <div className="modal__scrim" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Log in</h2>
        <p className="modal__sub">{site}</p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSubmit) {
              onSubmit(username.trim(), password);
            }
          }}
        >
          <label className="field">
            <span>Username</span>
            <input
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>

          {error && <p className="error">{error}</p>}

          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={!canSubmit}>
              {busy ? 'Logging in…' : 'Log in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
