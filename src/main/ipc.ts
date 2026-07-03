import { app, BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import { existsSync, rmSync } from 'fs';
import { basename, join, resolve as resolvePath, sep } from 'path';
import * as semver from 'semver';
import * as core from '@tpg/core';
import * as projects from './projects';
import * as desktopExports from './exports';
import { checkAppUpdate } from './appUpdate';

// Namespace import + runtime destructure: @tpg/core is CommonJS, and this avoids
// rollup's static named-export tracing failing on a CJS barrel.
const { api, installer, pack, manifest, config, hash, targets } = core;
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
  ManifestDiff,
  MeInfo,
  RemoteSkill,
  Result,
  SitesInfo,
  TargetsInfo,
  UninstallRequest,
  UpdateGroup,
  UpdateItem,
  UpdateLocation,
  UpdatesReport,
} from '../shared/api';

/* --------------------------------------------------------------- envelope */

function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

function fail(err: unknown): Result<never> {
  const e = err as { message?: string; code?: string; status?: number };
  return {
    ok: false,
    error: {
      message: e?.message || 'Unexpected error',
      code: e?.code,
      status: e?.status,
    },
  };
}

/** Wrap an async handler so it always resolves to a Result envelope. */
function handle<Args extends unknown[], T>(
  channel: string,
  fn: (event: IpcMainInvokeEvent, ...args: Args) => Promise<T> | T
): void {
  ipcMain.handle(channel, async (event, ...args) => {
    try {
      return ok(await fn(event, ...(args as Args)));
    } catch (err) {
      return fail(err);
    }
  });
}

/* ---------------------------------------------------------------- helpers */

/** Resolve a target descriptor to its absolute skills root (via @tpg/core). */
function skillsRootFor(target: InstallTarget): string {
  return targets.resolveSkillsRoot(target);
}

/** Metadata we need per remote skill to judge staleness. */
interface LatestMeta {
  latestVersion?: string;
  isDeprecated?: boolean;
}

/**
 * Best-effort snapshot of the active site's catalogue as name → latest metadata.
 * Returns null when the catalogue can't be read (not logged in / unreachable),
 * so callers can degrade gracefully rather than block on a network error.
 */
async function fetchLatestMap(): Promise<Map<string, LatestMeta> | null> {
  try {
    const { skills } = (await api.listRemote()) as { skills: RemoteSkill[] };
    const map = new Map<string, LatestMeta>();
    for (const s of skills) {
      map.set(s.name, { latestVersion: s.latestVersion, isDeprecated: s.isDeprecated });
    }
    return map;
  } catch {
    return null;
  }
}

/** True when `latest` is a valid semver strictly greater than `installed`. */
function isNewer(installed: string, latest?: string | null): boolean {
  return (
    !!latest &&
    !!semver.valid(installed) &&
    !!semver.valid(latest) &&
    semver.gt(latest, installed)
  );
}

/** Build one update group for a filesystem skills root (user or a project). */
function scanSkillsRoot(location: UpdateLocation, skillsRoot: string, latest: Map<string, LatestMeta> | null): UpdateGroup {
  const entries = manifest.listInstalled(skillsRoot) as Array<[string, any]>;
  const items: UpdateItem[] = entries
    .map(([name, entry]): UpdateItem => {
      const meta = latest?.get(name);
      const latestVersion = meta?.latestVersion ?? null;
      return {
        name,
        installedVersion: entry.version,
        latestVersion,
        updateAvailable: isNewer(entry.version, latestVersion),
        isDeprecated: meta?.isDeprecated,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  return { location, items, updateCount: items.filter((i) => i.updateAvailable).length };
}

function buildSitesInfo(): SitesInfo {
  const cfg = config.load();
  const sites = Object.entries(cfg.sites || {}).map(([site, rec]: [string, any]) => ({
    site,
    username: rec?.username,
    loggedIn: !!rec?.token,
    expiresAt: rec?.expiresAt,
  }));
  return { activeSite: cfg.activeSite || null, sites };
}

function ownerWindow(event: IpcMainInvokeEvent): BrowserWindow | null {
  return BrowserWindow.fromWebContents(event.sender);
}

/* ------------------------------------------------------------ registration */

/**
 * Register every IPC channel. Called once from the main entrypoint after the
 * app is ready. Each handler is a thin wrapper over @tpg/core; all privileged
 * work (fs, network, extraction) happens here in the main process.
 */
export function registerIpc(): void {
  handle('health', async (): Promise<HealthInfo> => api.health());

  /* -- config / sites -- */
  handle('config:sites', (): SitesInfo => buildSitesInfo());
  handle('config:setActiveSite', (_e, site: string): SitesInfo => {
    config.setActiveSite(site);
    return buildSitesInfo();
  });

  /* -- auth -- */
  handle('auth:login', async (_e, site: string, username: string, password: string): Promise<AuthResult> => {
    config.setActiveSite(site);
    const result = await api.login(username, password);
    config.setActiveSiteAuth({
      token: result.token,
      username: result.username,
      expiresAt: result.expiresAt,
    });
    return { username: result.username, expiresAt: result.expiresAt };
  });

  handle('auth:logout', async (): Promise<Record<string, never>> => {
    // Best-effort server revoke; always clear locally.
    try {
      await api.logout();
    } catch {
      /* clear locally regardless */
    }
    config.clearActiveSiteAuth();
    return {};
  });

  handle('auth:me', async (): Promise<MeInfo> => api.me());

  /* -- remote skills -- */
  handle('skills:listRemote', async (): Promise<{ skills: RemoteSkill[] }> => api.listRemote());
  handle('skills:search', async (_e, q: string): Promise<{ skills: RemoteSkill[] }> => api.search(q));
  handle('skills:get', async (_e, slug: string) => api.getSkill(slug));
  handle('resolve', async (_e, slug: string, version: string | null) => api.resolve(slug, version));

  /* -- install (with streamed progress) -- */
  handle('install', async (event, req: InstallRequest): Promise<InstallOutcome> => {
    const results = await runInstall(event, req, false);
    return { results };
  });

  handle('update', async (event, req: InstallRequest): Promise<InstallOutcome> => {
    const skillsRoot = skillsRootFor(req.target);
    const existing = manifest.getInstall(skillsRoot, req.slug);
    if (!existing) {
      throw Object.assign(new Error(`"${req.slug}" is not installed in this project.`), {
        code: 'not_installed',
      });
    }

    const plan = await api.resolve(req.slug, req.version || null);
    const target = (plan.order || []).find((p: any) => p.name === req.slug);
    if (!target) {
      throw new Error(`Could not resolve a target version for "${req.slug}".`);
    }

    const isLatestRequest = !req.version;
    const upToDate =
      isLatestRequest &&
      semver.valid(existing.version) &&
      semver.valid(target.version) &&
      !semver.gt(target.version, existing.version);

    if ((upToDate || existing.version === target.version) && !req.force) {
      // Nothing to do — report the current version as skipped.
      emit(event, { installId: req.installId, type: 'done' });
      return { results: [{ name: req.slug, version: existing.version, status: 'skipped' }] };
    }

    const results = await runInstall(
      event,
      { ...req, version: req.version || target.version },
      false
    );
    return { results };
  });

  /* -- uninstall (local only) -- */
  handle('uninstall', async (_e, req: UninstallRequest): Promise<{ removed: boolean }> => {
    const skillsRoot = skillsRootFor(req.target);
    const entry = manifest.getInstall(skillsRoot, req.slug);
    if (!entry) {
      return { removed: false };
    }
    // Remove only this skill's folder, never siblings.
    const dir = resolvePath(skillsRoot, req.slug);
    const root = resolvePath(skillsRoot);
    if ((dir === root || dir.startsWith(root + sep)) && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
    manifest.removeInstall(skillsRoot, req.slug);
    return { removed: true };
  });

  /* -- install targets (Claude interface detection) -- */
  handle('targets:list', (_e, projectRoot: string | null): TargetsInfo =>
    targets.list(projectRoot)
  );

  /* -- cross-location update scan (user + projects + desktop ledger) -- */
  handle('updates:scan', async (_e, projectRoots: string[]): Promise<UpdatesReport> => {
    const latest = await fetchLatestMap();
    const groups: UpdateGroup[] = [];

    // Claude Code — user-level (~/.claude/skills), read across every project.
    groups.push(
      scanSkillsRoot(
        { kind: 'user', label: 'Claude Code — all projects' },
        targets.userSkillsRoot(),
        latest
      )
    );

    // Each registered project's <root>/.claude/skills.
    for (const root of Array.isArray(projectRoots) ? projectRoots : []) {
      groups.push(
        scanSkillsRoot(
          { kind: 'project', label: basename(root) || root, projectRoot: root },
          targets.projectSkillsRoot(root),
          latest
        )
      );
    }

    // Claude Desktop — best-effort, from what this app exported.
    const desktopItems: UpdateItem[] = desktopExports.list().map((r) => {
      const meta = latest?.get(r.slug);
      const latestVersion = meta?.latestVersion ?? null;
      return {
        name: r.slug,
        installedVersion: r.version,
        latestVersion,
        updateAvailable: isNewer(r.version, latestVersion),
        isDeprecated: meta?.isDeprecated,
        exportedAt: r.exportedAt,
      };
    });
    groups.push({
      location: { kind: 'desktop', label: 'Claude Desktop app' },
      items: desktopItems,
      updateCount: desktopItems.filter((i) => i.updateAvailable).length,
    });

    const totalUpdates = groups.reduce((n, g) => n + g.updateCount, 0);
    return { online: latest !== null, groups, totalUpdates };
  });

  /* -- Claude Desktop: package an upload-ready ZIP onto the Desktop -- */
  handle('desktop:export', async (_e, req: DesktopExportRequest): Promise<DesktopExportResult> => {
    const outDir = app.getPath('desktop');
    const result = await pack.packForUpload(req.slug, req.version, { outDir });
    const detected = targets.detect().claudeDesktop.installed;
    // Remember what we packaged so the UI can later flag it as out of date.
    desktopExports.record(result.name, result.version, config.getActiveSite() || null);
    return { name: result.name, version: result.version, zipPath: result.zipPath, desktopDetected: detected };
  });

  handle('desktop:exportForget', (_e, slug: string): { forgotten: boolean } => ({
    forgotten: desktopExports.forget(slug),
  }));

  handle('desktop:reveal', (_e, filePath: string): { ok: boolean } => {
    shell.showItemInFolder(filePath);
    return { ok: true };
  });

  handle('desktop:open', async (): Promise<{ opened: boolean; error?: string }> => {
    const appPath = targets.detect().claudeDesktop.paths[0];
    if (!appPath) {
      return { opened: false, error: 'Claude Desktop was not found on this machine.' };
    }
    const err = await shell.openPath(appPath);
    return { opened: !err, error: err || undefined };
  });

  /* -- local install listing with change detection -- */
  handle('local:list', (_e, target: InstallTarget): { skills: InstalledSkill[] } => {
    const skillsRoot = skillsRootFor(target);
    const skills: InstalledSkill[] = manifest
      .listInstalled(skillsRoot)
      .map(([name, entry]: [string, any]) => {
        const dir = join(skillsRoot, name);
        let status: InstalledSkill['status'] = 'clean';
        let diff: ManifestDiff | undefined;
        if (!existsSync(dir)) {
          status = 'missing';
        } else {
          const d = hash.diffManifest(dir, entry.fileManifest || {});
          if (d.changed) {
            status = 'modified';
            diff = { modified: d.modified, added: d.added, deleted: d.deleted };
          }
        }
        return {
          name,
          version: entry.version,
          path: entry.path,
          sourceSite: entry.sourceSite,
          installedAt: entry.installedAt,
          status,
          diff,
        };
      });
    return { skills };
  });

  /* -- projects (desktop-only registry) -- */
  handle('projects:list', () => projects.list());
  handle('projects:remove', (_e, path: string) => projects.remove(path));
  handle('projects:setLastActive', (_e, path: string) => projects.setLastActive(path));
  handle('projects:add', async (event) => {
    const picked = await pickFolder(event);
    if (!picked) {
      return projects.list();
    }
    const info = projects.add(picked);
    return { ...info, added: { path: picked, name: basename(picked) } };
  });

  /* -- native folder picker -- */
  handle('dialog:pickFolder', async (event): Promise<{ path: string | null }> => {
    return { path: await pickFolder(event) };
  });

  /* -- app self-update (manifest on Google Drive) -- */
  handle('app:checkUpdate', async (): Promise<AppUpdateInfo> => checkAppUpdate());
  handle('app:download', async (_e, url: string): Promise<{ opened: boolean }> => {
    // Only ever hand off http(s) links to the OS browser.
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
      throw new Error('Invalid download URL.');
    }
    await shell.openExternal(url);
    return { opened: true };
  });
}

/* ------------------------------------------------------------------ install */

/**
 * Drive an install, forwarding core installer events to the renderer as
 * `install:progress` messages tagged with the request's installId.
 */
async function runInstall(event: IpcMainInvokeEvent, req: InstallRequest, _isUpdate: boolean) {
  const skillsRoot = skillsRootFor(req.target);
  try {
    const results = await installer.installWithDependencies(req.slug, req.version, {
      skillsRoot,
      force: !!req.force,
      projectRoot: targets.displayBase(req.target),
      onEvent: (evt: Omit<InstallProgressEvent, 'installId'>) =>
        emit(event, { installId: req.installId, ...evt }),
    });
    emit(event, { installId: req.installId, type: 'done' });
    return results;
  } catch (err) {
    emit(event, {
      installId: req.installId,
      type: 'error',
      message: (err as Error)?.message || 'Install failed',
    });
    throw err;
  }
}

function emit(event: IpcMainInvokeEvent, payload: InstallProgressEvent): void {
  if (!event.sender.isDestroyed()) {
    event.sender.send('install:progress', payload);
  }
}

async function pickFolder(event: IpcMainInvokeEvent): Promise<string | null> {
  const win = ownerWindow(event);
  const opts = { properties: ['openDirectory', 'createDirectory'] as const };
  const result = win
    ? await dialog.showOpenDialog(win, { properties: [...opts.properties] })
    : await dialog.showOpenDialog({ properties: [...opts.properties] });
  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }
  return result.filePaths[0];
}
