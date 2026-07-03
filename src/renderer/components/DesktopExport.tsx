import type { DesktopExportResult } from '@shared/api';

export interface ExportState {
  slug: string;
  status: 'running' | 'done' | 'error';
  result?: DesktopExportResult;
  error?: string;
}

interface Props {
  state: ExportState | null;
  onReveal: (path: string) => void;
  onOpenClaude: () => void;
  onClose: () => void;
}

/**
 * Walkthrough shown after preparing a skill for the Claude Desktop app. The app
 * does everything technical (download, normalize, ZIP, save to Desktop, launch
 * Claude); the user only performs the final upload click inside Claude, which no
 * app can automate.
 */
export default function DesktopExport({
  state,
  onReveal,
  onOpenClaude,
  onClose,
}: Props): JSX.Element | null {
  if (!state) return null;

  const { status, result, slug, error } = state;

  return (
    <div className="modal__scrim" onClick={status === 'running' ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>Send “{result?.name || slug}” to Claude Desktop</h2>

        {status === 'running' && <p className="muted">Preparing the skill…</p>}

        {status === 'error' && <p className="error">{error || 'Could not prepare the skill.'}</p>}

        {status === 'done' && result && (
          <>
            <ul className="checklist">
              <li>✅ Downloaded and validated the skill</li>
              <li>✅ Packaged it in the format Claude Desktop expects</li>
              <li>
                ✅ Saved <code className="code-inline">{result.name}.zip</code> to your Desktop
              </li>
            </ul>

            <p className="modal__sub" style={{ marginTop: 14 }}>
              Two quick steps left inside Claude:
            </p>
            <ol className="steps">
              <li>
                In Claude, open <strong>Customize → Skills</strong>
              </li>
              <li>
                Click <strong>“+” → Upload ZIP</strong> and choose{' '}
                <code className="code-inline">{result.name}.zip</code> from your Desktop
              </li>
            </ol>
            <p className="hint muted">
              First time only: turn on <strong>Settings → Capabilities → Code Execution</strong> so
              skills are enabled.
            </p>
          </>
        )}

        <div className="modal__actions">
          {status === 'done' && result && (
            <>
              <button className="btn btn--ghost" onClick={() => onReveal(result.zipPath)}>
                Show file
              </button>
              {result.desktopDetected && (
                <button className="btn btn--ghost" onClick={onOpenClaude}>
                  Open Claude Desktop
                </button>
              )}
            </>
          )}
          <button className="btn" disabled={status === 'running'} onClick={onClose}>
            {status === 'done' ? 'Done' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
}
