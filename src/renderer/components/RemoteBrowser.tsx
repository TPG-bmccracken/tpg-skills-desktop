import { useState } from 'react';
import type { RemoteSkill } from '@shared/api';

interface Props {
  skills: RemoteSkill[];
  loading: boolean;
  error: string | null;
  installedVersions: Record<string, string>;
  /** name → latest version, present only for skills with an available update. */
  updates: Record<string, string>;
  canInstall: boolean;
  blockReason: string | null;
  /** When set, overrides the button label (e.g. "Send to Claude Desktop"). */
  actionLabel?: string;
  /** Word for the "present at this destination" badge (default "installed"). */
  installedLabel?: string;
  /** Whether this destination re-sends (desktop) rather than updates in place. */
  reexport?: boolean;
  onSearch: (q: string) => void;
  onRefresh: () => void;
  onInstall: (slug: string) => void;
}

/** Remote skill catalogue for the active site (list + search + install). */
export default function RemoteBrowser({
  skills,
  loading,
  error,
  installedVersions,
  updates,
  canInstall,
  blockReason,
  actionLabel,
  installedLabel = 'installed',
  reexport = false,
  onSearch,
  onRefresh,
  onInstall,
}: Props): JSX.Element {
  const [q, setQ] = useState('');

  return (
    <section className="panel">
      <div className="panel__toolbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSearch(q.trim());
          }}
        >
          <input
            placeholder="Search skills (name, description, tags)…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button className="btn btn--sm" type="submit">
            Search
          </button>
          <button
            className="btn btn--sm btn--ghost"
            type="button"
            onClick={() => {
              setQ('');
              onRefresh();
            }}
          >
            All
          </button>
        </form>
      </div>

      {blockReason && <p className="notice">{blockReason}</p>}
      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading…</p>}

      {!loading && skills.length === 0 && !error && (
        <p className="muted">No skills to show.</p>
      )}

      <ul className="cards">
        {skills.map((s) => {
          const installed = installedVersions[s.name];
          // Prefer the semver-accurate scan result; fall back to any version
          // mismatch against the catalogue's latest so a newer release is always
          // flagged, even for non-semver version strings the scan can't compare.
          const updateTo =
            updates[s.name] ||
            (installed && s.latestVersion && installed !== s.latestVersion
              ? s.latestVersion
              : undefined);
          return (
            <li className="skill" key={s.name}>
              <div className="skill__main">
                <div className="skill__title">
                  <span className="skill__name">{s.name}</span>
                  <span className="skill__ver">@{s.latestVersion || '?'}</span>
                  {s.isDeprecated && <span className="badge badge--warn">deprecated</span>}
                  {updateTo ? (
                    <span
                      className="badge badge--update"
                      title={
                        reexport
                          ? `Exported ${installed} · ${updateTo} available`
                          : `Installed ${installed} · ${updateTo} available`
                      }
                    >
                      UPDATE AVAILABLE!
                    </span>
                  ) : (
                    installed && <span className="badge badge--ok">{installedLabel}</span>
                  )}
                </div>
                {s.description && <p className="skill__desc">{s.description}</p>}
                {s.tags && s.tags.length > 0 && (
                  <div className="tags">
                    {s.tags.map((t) => (
                      <span className="tag" key={t}>
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="skill__side">
                <button
                  className="btn btn--sm"
                  disabled={!canInstall}
                  title={canInstall ? '' : blockReason || ''}
                  onClick={() => onInstall(s.name)}
                >
                  {updateTo
                    ? reexport
                      ? 'Re-send'
                      : 'Update'
                    : actionLabel || (installed ? 'Reinstall' : 'Install')}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
