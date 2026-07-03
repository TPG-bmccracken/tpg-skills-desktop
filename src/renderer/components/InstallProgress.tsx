import type { InstallProgressEvent, ManifestDiff } from '@shared/api';

export interface InstallState {
  installId: string;
  title: string;
  events: InstallProgressEvent[];
  status: 'running' | 'done' | 'error' | 'blocked';
  error?: string;
  blockedDiff?: ManifestDiff;
}

interface Props {
  state: InstallState | null;
  onClose: () => void;
  onForce: () => void;
}

/** Modal that streams install/update progress from the main process. */
export default function InstallProgress({ state, onClose, onForce }: Props): JSX.Element | null {
  if (!state) {
    return null;
  }

  return (
    <div className="modal__scrim">
      <div className="modal modal--wide">
        <h2>
          {state.status === 'running' && 'Installing '}
          {state.status === 'done' && 'Installed '}
          {state.status === 'error' && 'Install failed — '}
          {state.status === 'blocked' && 'Local changes — '}
          <code>{state.title}</code>
        </h2>

        <ul className="log">
          {state.events.map((e, i) => (
            <li key={i} className={`log__line log__line--${e.type}`}>
              {renderEvent(e)}
            </li>
          ))}
          {state.status === 'running' && <li className="log__line muted">working…</li>}
        </ul>

        {state.status === 'blocked' && state.blockedDiff && (
          <div className="blocked">
            <p className="warn">
              This project has local edits to <code>{state.title}</code>. Overwriting will discard
              them:
            </p>
            <div className="diff">
              {state.blockedDiff.modified.map((f) => (
                <div key={`m-${f}`} className="diff__row diff__row--mod">
                  <span>modified</span> {f}
                </div>
              ))}
              {state.blockedDiff.added.map((f) => (
                <div key={`a-${f}`} className="diff__row diff__row--add">
                  <span>added</span> {f}
                </div>
              ))}
              {state.blockedDiff.deleted.map((f) => (
                <div key={`d-${f}`} className="diff__row diff__row--del">
                  <span>deleted</span> {f}
                </div>
              ))}
            </div>
          </div>
        )}

        {state.status === 'error' && state.error && <p className="error">{state.error}</p>}

        <div className="modal__actions">
          {state.status === 'blocked' && (
            <button className="btn btn--danger" onClick={onForce}>
              Overwrite (force)
            </button>
          )}
          <button
            className="btn"
            onClick={onClose}
            disabled={state.status === 'running'}
          >
            {state.status === 'running' ? 'Working…' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}

function renderEvent(e: InstallProgressEvent): string {
  switch (e.type) {
    case 'resolved':
      return `Resolved ${e.deps?.length ?? 0} dependency(ies): ${(e.deps || [])
        .map((d) => `${d.name}@${d.version}`)
        .join(', ')}`;
    case 'deprecated':
      return `⚠ ${e.name}@${e.version} is deprecated`;
    case 'download':
      return `↓ Downloading ${e.name}@${e.version}`;
    case 'installed':
      return `✓ Installed ${e.name}@${e.version} (${e.files} files)`;
    case 'skipped':
      return `• ${e.name}@${e.version} already installed`;
    case 'change-warning':
      return `! Local changes detected in ${e.name}`;
    case 'done':
      return '✓ Done';
    case 'error':
      return `✗ ${e.message || 'Failed'}`;
    default:
      return e.type;
  }
}
