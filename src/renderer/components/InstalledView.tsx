import type { InstalledSkill } from '@shared/api';

interface Props {
  ready: boolean;
  location: string | null;
  emptyHint: string;
  skills: InstalledSkill[];
  /** name → latest version, present only for skills with an available update. */
  updates: Record<string, string>;
  loading: boolean;
  error: string | null;
  onUpdate: (slug: string) => void;
  onUninstall: (slug: string) => void;
}

/** Installed skills for the active destination, with change-detection status. */
export default function InstalledView({
  ready,
  location,
  emptyHint,
  skills,
  updates,
  loading,
  error,
  onUpdate,
  onUninstall,
}: Props): JSX.Element {
  if (!ready) {
    return <p className="notice">{emptyHint}</p>;
  }

  const updateCount = skills.reduce((n, s) => (updates[s.name] ? n + 1 : n), 0);

  return (
    <section className="panel">
      <div className="panel__toolbar panel__toolbar--split">
        <span className="muted">
          <code className="code-inline">{location}</code>
        </span>
        {updateCount > 0 && (
          <span className="badge badge--update">
            {updateCount} update{updateCount === 1 ? '' : 's'} available
          </span>
        )}
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Loading…</p>}
      {!loading && skills.length === 0 && !error && (
        <p className="muted">No skills installed at this destination yet.</p>
      )}

      <ul className="cards">
        {skills.map((s) => {
          const updateTo = updates[s.name];
          return (
            <li className="skill" key={s.name}>
              <div className="skill__main">
                <div className="skill__title">
                  <span className="skill__name">{s.name}</span>
                  <span className="skill__ver">@{s.version}</span>
                  <StatusBadge status={s.status} />
                  {updateTo && <span className="badge badge--update">update → {updateTo}</span>}
                </div>
                <p className="skill__desc muted">{s.path}</p>
                {s.status === 'modified' && s.diff && <Diff diff={s.diff} />}
              </div>
              <div className="skill__side skill__side--col">
                <button
                  className={`btn btn--sm ${updateTo ? '' : 'btn--ghost'}`}
                  onClick={() => onUpdate(s.name)}
                  title={updateTo ? `Update to ${updateTo}` : 'Reinstall the recorded version'}
                >
                  {updateTo ? 'Update' : 'Reinstall'}
                </button>
                <button className="btn btn--sm btn--danger" onClick={() => onUninstall(s.name)}>
                  Uninstall
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function StatusBadge({ status }: { status: InstalledSkill['status'] }): JSX.Element {
  const map = {
    clean: { cls: 'badge--ok', label: 'clean' },
    modified: { cls: 'badge--warn', label: 'modified' },
    missing: { cls: 'badge--bad', label: 'missing' },
  } as const;
  const m = map[status];
  return <span className={`badge ${m.cls}`}>{m.label}</span>;
}

function Diff({ diff }: { diff: NonNullable<InstalledSkill['diff']> }): JSX.Element {
  return (
    <div className="diff">
      {diff.modified.map((f) => (
        <div key={`m-${f}`} className="diff__row diff__row--mod">
          <span>modified</span> {f}
        </div>
      ))}
      {diff.added.map((f) => (
        <div key={`a-${f}`} className="diff__row diff__row--add">
          <span>added</span> {f}
        </div>
      ))}
      {diff.deleted.map((f) => (
        <div key={`d-${f}`} className="diff__row diff__row--del">
          <span>deleted</span> {f}
        </div>
      ))}
    </div>
  );
}
