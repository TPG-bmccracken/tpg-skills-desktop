/**
 * Shared type surface for the main ⇄ preload ⇄ renderer boundary.
 * These types are the contract for the `window.tpg` bridge.
 */

/** Structured result envelope so errors cross IPC as data, not exceptions. */
export type Ok<T> = { ok: true; data: T };
export type Err = { ok: false; error: { message: string; code?: string; status?: number } };
export type Result<T> = Ok<T> | Err;

export interface HealthInfo {
  service: string;
  version: string;
  provider: string;
  gdrive: boolean;
}

export interface SiteRecord {
  site: string;
  username?: string;
  loggedIn: boolean;
  expiresAt?: string;
}

export interface SitesInfo {
  activeSite: string | null;
  sites: SiteRecord[];
}

export interface AuthResult {
  username: string;
  expiresAt: string;
}

export interface MeInfo {
  username?: string;
  expiresAt?: string;
  [key: string]: unknown;
}

export interface RemoteSkill {
  name: string;
  latestVersion?: string;
  description?: string;
  tags?: string[];
  isDeprecated?: boolean;
}

export interface ResolveEntry {
  name: string;
  version: string;
  checksum?: string;
  sizeBytes?: number;
  directAccess?: boolean;
  isDeprecated?: boolean;
}

export interface ResolvePlan {
  order: ResolveEntry[];
}

export type SkillStatus = 'clean' | 'modified' | 'missing';

export interface ManifestDiff {
  modified: string[];
  added: string[];
  deleted: string[];
}

export interface InstalledSkill {
  name: string;
  version: string;
  path: string;
  sourceSite?: string | null;
  installedAt?: string;
  status: SkillStatus;
  diff?: ManifestDiff;
}

export interface Project {
  path: string;
  name: string;
}

export interface ProjectsInfo {
  projects: Project[];
  lastActive: string | null;
}

/* ------------------------------------------------------------ install targets */

/**
 * Where a skill goes.
 *  - `user`    → ~/.claude/skills            (Claude Code, all projects)
 *  - `project` → <root>/.claude/skills       (Claude Code, this project)
 *  - `desktop` → ZIP on Desktop for upload   (Claude Desktop app; not a filesystem install)
 */
export type TargetId = 'user' | 'project' | 'desktop';

/** A target descriptor sent with install/uninstall/list requests. */
export interface InstallTarget {
  id: TargetId;
  /** Required when id === 'project'. */
  projectRoot?: string | null;
}

/** Detection of Claude interfaces present on this machine. */
export interface TargetDetection {
  claudeCode: { installed: boolean; paths: string[] };
  claudeDesktop: { installed: boolean; paths: string[] };
  configDirExists: boolean;
}

/** A selectable install target, resolved for the UI. */
export interface SkillTarget {
  id: TargetId;
  kind: 'user' | 'project' | 'desktop';
  label: string;
  /** Absolute skills dir for filesystem targets; null for the desktop (upload) target. */
  skillsRoot: string | null;
  scope: 'user' | 'project' | 'desktop';
  /** Whether the interface(s) backing this target were detected. */
  detected: boolean;
  /** Human names of Claude interfaces that read this target's directory. */
  interfaces: string[];
  detail: string;
  evidence?: string[];
}

export interface TargetsInfo {
  targets: SkillTarget[];
  detection: TargetDetection;
}

export interface PackageResult {
  name: string;
  version: string;
  status: 'installed' | 'skipped';
}

export interface InstallOutcome {
  results: PackageResult[];
}

/** Live install/update progress, forwarded from the core installer's onEvent. */
export interface InstallProgressEvent {
  installId: string;
  type: 'resolved' | 'deprecated' | 'skipped' | 'download' | 'installed' | 'change-warning' | 'done' | 'error';
  name?: string;
  version?: string;
  files?: number;
  deps?: Array<{ name: string; version: string }>;
  diff?: ManifestDiff;
  message?: string;
}

export interface InstallRequest {
  slug: string;
  version: string | null;
  target: InstallTarget;
  force?: boolean;
  installId: string;
}

export interface UninstallRequest {
  slug: string;
  target: InstallTarget;
}

/* -------------------------------------------------- Claude Desktop export */

export interface DesktopExportRequest {
  slug: string;
  version: string | null;
}

export interface DesktopExportResult {
  name: string;
  version: string;
  /** Absolute path to the ZIP written to the user's Desktop. */
  zipPath: string;
  /** Whether the Claude Desktop app was detected (so we can offer to open it). */
  desktopDetected: boolean;
}

/* ------------------------------------------------------- update monitoring */

/** The three places a skill can live, mirrored by the install targets. */
export type UpdateLocationKind = 'user' | 'project' | 'desktop';

/** A scanned location: the user dir, one project, or the Claude Desktop ledger. */
export interface UpdateLocation {
  kind: UpdateLocationKind;
  label: string;
  /** Project root for project locations; null/undefined otherwise. */
  projectRoot?: string | null;
}

/**
 * One installed (or, for desktop, last-exported) skill compared against the
 * active site's latest version.
 */
export interface UpdateItem {
  name: string;
  installedVersion: string;
  /** Latest version on the active site, or null when the catalogue is unknown. */
  latestVersion: string | null;
  /** True when latestVersion is semver-greater than installedVersion. */
  updateAvailable: boolean;
  isDeprecated?: boolean;
  /** For desktop entries: when this skill was last packaged for upload. */
  exportedAt?: string;
}

export interface UpdateGroup {
  location: UpdateLocation;
  items: UpdateItem[];
  /** Count of items in this group with updateAvailable === true. */
  updateCount: number;
}

/** Result of a cross-location update scan. */
export interface UpdatesReport {
  /** Whether the remote catalogue could be read (needs login + connectivity). */
  online: boolean;
  groups: UpdateGroup[];
  /** Total items across all groups with an update available. */
  totalUpdates: number;
}

/* -------------------------------------------------------- app self-update */

/**
 * Result of the app self-update check (manifest hosted on Google Drive).
 * Always well-formed: when the check can't run (offline, not configured), it
 * reports `updateAvailable: false` and null fields, and the UI shows nothing.
 */
export interface AppUpdateInfo {
  /** True only when a strictly-newer semver is published. */
  updateAvailable: boolean;
  /** The running app's version. */
  currentVersion: string;
  /** Latest published version, or null when unknown/unreachable. */
  latestVersion: string | null;
  /** Release notes for the available update, or null. */
  notes: string | null;
  /** Where to download the installer (opened in the user's browser), or null. */
  downloadUrl: string | null;
}

/** The full bridge surface exposed on `window.tpg`. */
export interface TpgApi {
  health(): Promise<Result<HealthInfo>>;

  getSites(): Promise<Result<SitesInfo>>;
  setActiveSite(site: string): Promise<Result<SitesInfo>>;

  login(site: string, username: string, password: string): Promise<Result<AuthResult>>;
  logout(): Promise<Result<Record<string, never>>>;
  me(): Promise<Result<MeInfo>>;

  listRemote(): Promise<Result<{ skills: RemoteSkill[] }>>;
  search(q: string): Promise<Result<{ skills: RemoteSkill[] }>>;
  getSkill(slug: string): Promise<Result<RemoteSkill & { latestVersion?: string }>>;
  resolve(slug: string, version: string | null): Promise<Result<ResolvePlan>>;

  install(req: InstallRequest): Promise<Result<InstallOutcome>>;
  update(req: InstallRequest): Promise<Result<InstallOutcome>>;
  uninstall(req: UninstallRequest): Promise<Result<{ removed: boolean }>>;

  listLocal(target: InstallTarget): Promise<Result<{ skills: InstalledSkill[] }>>;

  listTargets(projectRoot: string | null): Promise<Result<TargetsInfo>>;

  /** Package a skill into an upload-ready ZIP on the Desktop (Claude Desktop app). */
  exportToDesktop(req: DesktopExportRequest): Promise<Result<DesktopExportResult>>;
  /** Reveal a file in the OS file manager (Explorer/Finder). */
  revealFile(filePath: string): Promise<Result<{ ok: boolean }>>;
  /** Launch the Claude Desktop app if it was detected. */
  openClaudeDesktop(): Promise<Result<{ opened: boolean; error?: string }>>;

  /**
   * Scan every location — the user dir, each given project, and the Claude
   * Desktop export ledger — and report which installed skills have a newer
   * version on the active site.
   */
  scanUpdates(projectRoots: string[]): Promise<Result<UpdatesReport>>;
  /**
   * Forget a Claude Desktop export ledger entry (e.g. the skill was removed in
   * Claude, or a newer version was uploaded there by hand).
   */
  forgetDesktopExport(slug: string): Promise<Result<{ forgotten: boolean }>>;

  listProjects(): Promise<Result<ProjectsInfo>>;
  addProject(): Promise<Result<ProjectsInfo & { added?: Project }>>;
  removeProject(path: string): Promise<Result<ProjectsInfo>>;
  setLastActiveProject(path: string): Promise<Result<ProjectsInfo>>;
  pickFolder(): Promise<Result<{ path: string | null }>>;

  /** Check Google Drive for a newer app version. Never rejects. */
  checkAppUpdate(): Promise<Result<AppUpdateInfo>>;
  /** Open the app installer download link in the user's default browser. */
  openAppDownload(url: string): Promise<Result<{ opened: boolean }>>;

  /** Subscribe to progress for a given installId. Returns an unsubscribe fn. */
  onInstallProgress(installId: string, cb: (evt: InstallProgressEvent) => void): () => void;
}
