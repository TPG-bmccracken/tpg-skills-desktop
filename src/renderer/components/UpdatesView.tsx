import type { UpdateGroup, UpdateItem, UpdateLocation, UpdatesReport } from '@shared/api';

interface Props {
  report: UpdatesReport | null;
  loading: boolean;
  loggedIn: boolean;
  /** Update a filesystem skill in its own location (user or a specific project). */
  onUpdate: (location: UpdateLocation, name: string) => void;
  /** Re-package a skill for Claude Desktop upload. */
  onReexport: (name: string) => void;
  /** Drop a stale Claude Desktop ledger entry. */
  onForget: (name: string) => void;
}

/**
 * A single place to monitor every skill that could be updated — across Claude
 * Code (user dir), each registered project, and skills exported to Claude
 * Desktop. Desktop rows are best-effort (see the note): they reflect what this
 * app last packaged, since Claude Desktop skills can't be read back from disk.
 */
export default function UpdatesView({
  report,
  loading,
  loggedIn,
  onUpdate,
  onReexport,
  onForget,
}: Props): JSX.Element {
  if (!loggedIn) {
    return <p className="notice">Log in to check for skill updates.</p>;
  }
  if (loading && !report) {
    return (
      <section className="panel">
        <p className="muted">Scanning locations for updates…</p>
      </section>
    );
  }
  if (!report) {
    return (
      <section className="panel">
        <p className="muted">No update information yet.</p>
      </section>
    );
  }

  const populated = report.groups.filter((g) => g.items.length > 0);

  return (
    <section className="panel">
      <div className="panel__toolbar panel__toolbar--split">
        <span className="muted">
          {report.totalUpdates > 0
            ? `${report.totalUpdates} update${report.totalUpdates === 1 ? '' : 's'} available across all locations`
            : 'Everything is up to date.'}
        </span>
        {!report.online && (
          <span className="badge badge--warn">catalogue offline — versions unknown</span>
        )}
      </div>

      {populated.length === 0 && (
        <p className="muted">
          No skills are installed or exported yet. Install skills from the Browse tab and they’ll
          show up here when a newer version is published.
        </p>
      )}

      {populated.map((group) => (
        <Group
          key={`${group.location.kind}:${group.location.projectRoot ?? ''}`}
          group={group}
          onUpdate={onUpdate}
          onReexport={onReexport}
          onForget={onForget}
        />
      ))}
    </section>
  );
}

function Group({
  group,
  onUpdate,
  onReexport,
  onForget,
}: {
  group: UpdateGroup;
  onUpdate: (location: UpdateLocation, name: string) => void;
  onReexport: (name: string) => void;
  onForget: (name: string) => void;
}): JSX.Element {
  const { location } = group;
  const isDesktop = location.kind === 'desktop';

  return (
    <div className="updates__group">
      <div className="updates__group-head">
        <span className="updates__group-title">{location.label}</span>
        <KindChip kind={location.kind} />
        {group.updateCount > 0 && (
          <span className="badge badge--update">{group.updateCount} to update</span>
        )}
      </div>

      {isDesktop && (
        <p className="hint muted" style={{ marginTop: 0 }}>
          Best-effort: reflects what this app last packaged for upload. If you removed the skill in
          Claude or uploaded a newer ZIP yourself, use <strong>Forget</strong> to clear the row.
        </p>
      )}

      <ul className="cards">
        {group.items.map((item) => (
          <Row
            key={item.name}
            item={item}
            location={location}
            isDesktop={isDesktop}
            onUpdate={onUpdate}
            onReexport={onReexport}
            onForget={onForget}
          />
        ))}
      </ul>
    </div>
  );
}

function Row({
  item,
  location,
  isDesktop,
  onUpdate,
  onReexport,
  onForget,
}: {
  item: UpdateItem;
  location: UpdateLocation;
  isDesktop: boolean;
  onUpdate: (location: UpdateLocation, name: string) => void;
  onReexport: (name: string) => void;
  onForget: (name: string) => void;
}): JSX.Element {
  return (
    <li className="skill">
      <div className="skill__main">
        <div className="skill__title">
          <span className="skill__name">{item.name}</span>
          <span className="skill__ver">@{item.installedVersion}</span>
          {item.updateAvailable && (
            <span className="badge badge--update">→ {item.latestVersion}</span>
          )}
          {!item.updateAvailable && item.latestVersion && (
            <span className="badge badge--ok">up to date</span>
          )}
          {!item.latestVersion && <span className="badge badge--warn">version unknown</span>}
          {item.isDeprecated && <span className="badge badge--warn">deprecated</span>}
        </div>
        {isDesktop && item.exportedAt && (
          <p className="skill__desc muted">last exported {formatDate(item.exportedAt)}</p>
        )}
      </div>
      <div className="skill__side skill__side--col">
        {item.updateAvailable &&
          (isDesktop ? (
            <button className="btn btn--sm" onClick={() => onReexport(item.name)}>
              Re-send
            </button>
          ) : (
            <button className="btn btn--sm" onClick={() => onUpdate(location, item.name)}>
              Update
            </button>
          ))}
        {isDesktop && (
          <button className="linkbtn" onClick={() => onForget(item.name)} title="Remove this row">
            Forget
          </button>
        )}
      </div>
    </li>
  );
}

function KindChip({ kind }: { kind: UpdateLocation['kind'] }): JSX.Element {
  const label =
    kind === 'user' ? 'Claude Code' : kind === 'project' ? 'project' : 'Claude Desktop';
  return <span className="tag">{label}</span>;
}

function formatDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toLocaleDateString() : iso;
}
