import type { Project } from '@shared/api';

interface Props {
  projects: Project[];
  activeProject: string | null;
  counts: Record<string, number>;
  onSelect: (path: string) => void;
  onAdd: () => void;
  onRemove: (path: string) => void;
}

/** Left rail: the set of project folders skills install into. */
export default function Sidebar({
  projects,
  activeProject,
  counts,
  onSelect,
  onAdd,
  onRemove,
}: Props): JSX.Element {
  return (
    <aside className="sidebar">
      <div className="sidebar__head">
        <span>Projects</span>
        <button className="btn btn--sm" onClick={onAdd} title="Add a project folder">
          + Add
        </button>
      </div>

      {projects.length === 0 ? (
        <p className="sidebar__empty">
          No projects yet. Add a folder to install skills into its{' '}
          <code>.claude/skills/</code> directory.
        </p>
      ) : (
        <ul className="sidebar__list">
          {projects.map((p) => (
            <li
              key={p.path}
              className={`sidebar__item ${p.path === activeProject ? 'is-active' : ''}`}
              onClick={() => onSelect(p.path)}
              title={p.path}
            >
              <div className="sidebar__item-main">
                <span className="sidebar__name">{p.name}</span>
                <span className="sidebar__path">{p.path}</span>
              </div>
              <div className="sidebar__item-side">
                {counts[p.path] != null && <span className="pill">{counts[p.path]}</span>}
                <button
                  className="linkbtn"
                  title="Remove from list"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(p.path);
                  }}
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
