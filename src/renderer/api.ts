import type {
  AppUpdateInfo,
  AuthResult,
  DesktopExportRequest,
  DesktopExportResult,
  HealthInfo,
  InstallOutcome,
  InstallProgressEvent,
  InstallRequest,
  InstalledSkill,
  InstallTarget,
  MeInfo,
  ProjectsInfo,
  RemoteSkill,
  ResolvePlan,
  Result,
  SitesInfo,
  TargetsInfo,
  UninstallRequest,
  UpdatesReport,
} from '@shared/api';

/** Error thrown when an IPC call returns a `{ ok: false }` envelope. */
export class ApiError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function unwrap<T>(p: Promise<Result<T>>): Promise<T> {
  const r = await p;
  if (r.ok) {
    return r.data;
  }
  throw new ApiError(r.error.message, r.error.code, r.error.status);
}

const tpg = window.tpg;

/** Ergonomic client: unwraps envelopes so callers use try/catch. */
export const client = {
  health: (): Promise<HealthInfo> => unwrap(tpg.health()),

  getSites: (): Promise<SitesInfo> => unwrap(tpg.getSites()),
  setActiveSite: (site: string): Promise<SitesInfo> => unwrap(tpg.setActiveSite(site)),

  login: (site: string, username: string, password: string): Promise<AuthResult> =>
    unwrap(tpg.login(site, username, password)),
  logout: (): Promise<Record<string, never>> => unwrap(tpg.logout()),
  me: (): Promise<MeInfo> => unwrap(tpg.me()),

  listRemote: (): Promise<{ skills: RemoteSkill[] }> => unwrap(tpg.listRemote()),
  search: (q: string): Promise<{ skills: RemoteSkill[] }> => unwrap(tpg.search(q)),
  resolve: (slug: string, version: string | null): Promise<ResolvePlan> =>
    unwrap(tpg.resolve(slug, version)),

  install: (req: InstallRequest): Promise<InstallOutcome> => unwrap(tpg.install(req)),
  update: (req: InstallRequest): Promise<InstallOutcome> => unwrap(tpg.update(req)),
  uninstall: (req: UninstallRequest): Promise<{ removed: boolean }> => unwrap(tpg.uninstall(req)),

  listLocal: (target: InstallTarget): Promise<{ skills: InstalledSkill[] }> =>
    unwrap(tpg.listLocal(target)),

  listTargets: (projectRoot: string | null): Promise<TargetsInfo> =>
    unwrap(tpg.listTargets(projectRoot)),

  exportToDesktop: (req: DesktopExportRequest): Promise<DesktopExportResult> =>
    unwrap(tpg.exportToDesktop(req)),
  revealFile: (filePath: string): Promise<{ ok: boolean }> => unwrap(tpg.revealFile(filePath)),
  openClaudeDesktop: (): Promise<{ opened: boolean; error?: string }> =>
    unwrap(tpg.openClaudeDesktop()),

  scanUpdates: (projectRoots: string[]): Promise<UpdatesReport> =>
    unwrap(tpg.scanUpdates(projectRoots)),
  forgetDesktopExport: (slug: string): Promise<{ forgotten: boolean }> =>
    unwrap(tpg.forgetDesktopExport(slug)),

  listProjects: (): Promise<ProjectsInfo> => unwrap(tpg.listProjects()),
  addProject: (): Promise<ProjectsInfo> => unwrap(tpg.addProject()),
  removeProject: (path: string): Promise<ProjectsInfo> => unwrap(tpg.removeProject(path)),
  setLastActiveProject: (path: string): Promise<ProjectsInfo> =>
    unwrap(tpg.setLastActiveProject(path)),

  checkAppUpdate: (): Promise<AppUpdateInfo> => unwrap(tpg.checkAppUpdate()),
  openAppDownload: (url: string): Promise<{ opened: boolean }> =>
    unwrap(tpg.openAppDownload(url)),

  onInstallProgress: (installId: string, cb: (evt: InstallProgressEvent) => void): (() => void) =>
    tpg.onInstallProgress(installId, cb),
};

export function newInstallId(): string {
  return (crypto as Crypto).randomUUID();
}
