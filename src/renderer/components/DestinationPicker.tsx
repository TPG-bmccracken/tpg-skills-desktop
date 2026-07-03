import type { SkillTarget, TargetId } from '@shared/api';

interface Props {
  targets: SkillTarget[];
  activeId: TargetId;
  /** Whether a project is selected (gates the project target). */
  hasProject: boolean;
  onSelect: (id: TargetId) => void;
}

/**
 * Destination selector: choose whether skills install into the shared
 * user-level Claude directory (available everywhere) or into the active
 * project (portable with the folder). Shown above the Browse/Installed tabs.
 */
export default function DestinationPicker({
  targets,
  activeId,
  hasProject,
  onSelect,
}: Props): JSX.Element {
  return (
    <div className="dest">
      <span className="dest__label">Install to</span>
      <div className="dest__options dest__options--3">
        {targets.map((t) => {
          const disabled = t.id === 'project' && !hasProject;
          return (
            <button
              key={t.id}
              className={`dest__opt ${t.id === activeId ? 'is-active' : ''}`}
              disabled={disabled}
              title={disabled ? 'Select a project first' : t.detail}
              onClick={() => onSelect(t.id)}
            >
              <span className="dest__opt-top">
                <span className="dest__opt-name">{t.label}</span>
                <TargetBadge target={t} />
              </span>
              <span className="dest__opt-detail">{t.detail}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function TargetBadge({ target }: { target: SkillTarget }): JSX.Element {
  if (target.kind === 'project') {
    return <span className="badge badge--ok">portable</span>;
  }
  if (target.kind === 'desktop') {
    return target.detected ? (
      <span className="badge badge--ok">detected</span>
    ) : (
      <span className="badge badge--warn">upload</span>
    );
  }
  if (!target.detected) {
    return <span className="badge badge--warn">not detected</span>;
  }
  const label = target.interfaces.length ? target.interfaces.join(' + ') : 'Claude';
  return <span className="badge badge--ok">{label}</span>;
}
