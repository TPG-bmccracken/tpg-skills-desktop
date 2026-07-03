import { useState } from 'react';
import type { AppUpdateInfo, HealthInfo, SiteRecord } from '@shared/api';

interface Props {
  sites: SiteRecord[];
  activeSite: string | null;
  health: HealthInfo | null;
  healthError: string | null;
  appUpdate: AppUpdateInfo | null;
  onChangeSite: (site: string) => void;
  onAddSite: () => void;
  onLogin: () => void;
  onLogout: () => void;
  onDownloadUpdate: (url: string) => void;
}

/** Top bar: active-site selector, connectivity, and auth status. */
export default function TopBar({
  sites,
  activeSite,
  health,
  healthError,
  appUpdate,
  onChangeSite,
  onAddSite,
  onLogin,
  onLogout,
  onDownloadUpdate,
}: Props): JSX.Element {
  const active = sites.find((s) => s.site === activeSite) || null;
  const loggedIn = !!active?.loggedIn;
  const expired = isExpired(active?.expiresAt);
  const [showUpdate, setShowUpdate] = useState(false);

  // The flag only exists when Drive reports a strictly-newer version; otherwise
  // this whole branch is absent from the DOM — nothing to configure or notice.
  const hasUpdate = !!appUpdate?.updateAvailable;

  return (
    <header className="topbar">
      <div className="topbar__left">
        <strong className="topbar__brand">TPG&nbsp;Skills</strong>
        {hasUpdate && (
          <button
            className="badge badge--update appupdate__pill"
            title={`Version ${appUpdate!.latestVersion} is available`}
            onClick={() => setShowUpdate(true)}
          >
            Update available
          </button>
        )}
        <div className="site-select">
          <select
            value={activeSite ?? ''}
            onChange={(e) => onChangeSite(e.target.value)}
            disabled={sites.length === 0}
          >
            {sites.length === 0 && <option value="">No sites configured</option>}
            {sites.map((s) => (
              <option key={s.site} value={s.site}>
                {s.site}
              </option>
            ))}
          </select>
          <button className="btn btn--sm btn--ghost" onClick={onAddSite}>
            + Site
          </button>
        </div>
      </div>

      <div className="topbar__right">
        {activeSite && (
          <span className={`dot ${health ? 'dot--ok' : healthError ? 'dot--bad' : 'dot--idle'}`}>
            {health
              ? `${health.service} v${health.version} · ${health.provider}`
              : healthError
                ? 'unreachable'
                : 'checking…'}
          </span>
        )}

        {loggedIn ? (
          <>
            <span className={`auth ${expired ? 'auth--warn' : ''}`}>
              {expired ? '⚠ token expired · ' : '● '}
              {active?.username}
            </span>
            <button className="btn btn--sm" onClick={onLogout}>
              Log out
            </button>
          </>
        ) : (
          <button className="btn btn--sm" onClick={onLogin} disabled={!activeSite}>
            Log in
          </button>
        )}
      </div>

      {showUpdate && hasUpdate && (
        <div className="modal__scrim" onClick={() => setShowUpdate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Update available</h2>
            <p className="modal__sub">
              A newer version of TPG Skills is ready. You’re on{' '}
              <strong>v{appUpdate!.currentVersion}</strong>; the latest is{' '}
              <strong>v{appUpdate!.latestVersion}</strong>.
            </p>
            {appUpdate!.notes && <p className="appupdate__notes">{appUpdate!.notes}</p>}
            <p className="hint muted appupdate__hint">
              The installer opens in your browser. Close TPG Skills before running it, then reopen
              once it finishes.
            </p>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={() => setShowUpdate(false)}>
                Later
              </button>
              <button
                className="btn"
                disabled={!appUpdate!.downloadUrl}
                onClick={() => {
                  if (appUpdate!.downloadUrl) {
                    onDownloadUpdate(appUpdate!.downloadUrl);
                  }
                  setShowUpdate(false);
                }}
              >
                Download update
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

function isExpired(expiresAt?: string): boolean {
  if (!expiresAt) {
    return false;
  }
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t < Date.now();
}
