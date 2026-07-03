import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppUpdateInfo,
  HealthInfo,
  InstalledSkill,
  InstallTarget,
  Project,
  RemoteSkill,
  SiteRecord,
  SkillTarget,
  TargetId,
  UpdateLocation,
  UpdatesReport,
} from '@shared/api';
import { ApiError, client, newInstallId } from './api';
import Sidebar from './components/Sidebar';
import DestinationPicker from './components/DestinationPicker';
import TopBar from './components/TopBar';
import LoginModal from './components/LoginModal';
import RemoteBrowser from './components/RemoteBrowser';
import InstalledView from './components/InstalledView';
import UpdatesView from './components/UpdatesView';
import InstallProgress, { type InstallState } from './components/InstallProgress';
import DesktopExport, { type ExportState } from './components/DesktopExport';

type Tab = 'browse' | 'installed' | 'updates';

function coerceUrl(v: string): string {
  const s = v.trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

function msg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function App(): JSX.Element {
  const [sites, setSites] = useState<SiteRecord[]>([]);
  const [activeSite, setActiveSite] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [appUpdate, setAppUpdate] = useState<AppUpdateInfo | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<string | null>(null);

  const [targets, setTargets] = useState<SkillTarget[]>([]);
  const [destination, setDestination] = useState<TargetId>('user');

  const [tab, setTab] = useState<Tab>('browse');

  const [remote, setRemote] = useState<RemoteSkill[]>([]);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  const [installed, setInstalled] = useState<InstalledSkill[]>([]);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [installedError, setInstalledError] = useState<string | null>(null);

  const [updates, setUpdates] = useState<UpdatesReport | null>(null);
  const [updatesLoading, setUpdatesLoading] = useState(false);

  const [showLogin, setShowLogin] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [addSiteOpen, setAddSiteOpen] = useState(false);
  const [addSiteUrl, setAddSiteUrl] = useState('');

  const [confirmUninstall, setConfirmUninstall] = useState<string | null>(null);

  const [install, setInstall] = useState<InstallState | null>(null);
  const lastInstall = useRef<{
    slug: string;
    version: string | null;
    isUpdate: boolean;
    target: InstallTarget;
  } | null>(null);

  const [exportState, setExportState] = useState<ExportState | null>(null);

  const activeRecord = sites.find((s) => s.site === activeSite) || null;
  const loggedIn = !!activeRecord?.loggedIn;

  // The chosen destination as a target descriptor for IPC.
  const activeTarget = useMemo<InstallTarget>(
    () =>
      destination === 'project'
        ? { id: 'project', projectRoot: activeProject }
        : { id: 'user' },
    [destination, activeProject]
  );

  const activeTargetInfo = targets.find((t) => t.id === destination) || null;

  // A destination is actionable when it's the user dir, the desktop export, or a
  // project is selected. Filesystem *listing* only applies to user/project.
  const targetReady = destination === 'user' || destination === 'desktop' || !!activeProject;
  const listingApplies = destination === 'user' || (destination === 'project' && !!activeProject);

  const installedVersions = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of installed) map[s.name] = s.version;
    return map;
  }, [installed]);

  // The scan group for the destination currently in view (user / project / desktop).
  const activeGroup = useMemo(() => {
    if (!updates) return null;
    return (
      updates.groups.find((g) => {
        if (destination === 'desktop') return g.location.kind === 'desktop';
        if (destination === 'project') {
          return g.location.kind === 'project' && g.location.projectRoot === activeProject;
        }
        return g.location.kind === 'user';
      }) || null
    );
  }, [updates, destination, activeProject]);

  // name → latest version, only for skills with an available update at this destination.
  const activeUpdates = useMemo(() => {
    const map: Record<string, string> = {};
    for (const it of activeGroup?.items || []) {
      if (it.updateAvailable && it.latestVersion) map[it.name] = it.latestVersion;
    }
    return map;
  }, [activeGroup]);

  // What's "present" at this destination for the Browse pill. Desktop has no local
  // manifest, so its versions come from the export ledger (via the scan group).
  const browseInstalledVersions = useMemo(() => {
    if (destination !== 'desktop') return installedVersions;
    const map: Record<string, string> = {};
    for (const it of activeGroup?.items || []) map[it.name] = it.installedVersion;
    return map;
  }, [destination, activeGroup, installedVersions]);

  const counts = useMemo(
    () => (destination === 'project' && activeProject ? { [activeProject]: installed.length } : {}),
    [destination, activeProject, installed.length]
  );

  const blockReason = !activeSite
    ? 'Add a site to get started.'
    : !loggedIn
      ? 'Log in to browse skills.'
      : destination === 'project' && !activeProject
        ? 'Add or select a project to install into.'
        : null;

  /* --------------------------------------------------------- data loaders */

  const refreshSites = useCallback(async () => {
    const info = await client.getSites();
    setSites(info.sites);
    setActiveSite((cur) => cur ?? info.activeSite);
    return info;
  }, []);

  const refreshProjects = useCallback(async () => {
    const info = await client.listProjects();
    setProjects(info.projects);
    setActiveProject((cur) => cur ?? info.lastActive ?? info.projects[0]?.path ?? null);
    return info;
  }, []);

  const refreshTargets = useCallback(async () => {
    try {
      const info = await client.listTargets(activeProject);
      setTargets(info.targets);
    } catch {
      setTargets([]);
    }
  }, [activeProject]);

  const loadRemote = useCallback(async () => {
    if (!activeSite || !loggedIn) {
      setRemote([]);
      return;
    }
    setRemoteLoading(true);
    setRemoteError(null);
    try {
      const data = await client.listRemote();
      setRemote(data.skills);
    } catch (err) {
      setRemoteError(msg(err));
      setRemote([]);
    } finally {
      setRemoteLoading(false);
    }
  }, [activeSite, loggedIn]);

  const loadInstalled = useCallback(async () => {
    if (!listingApplies) {
      setInstalled([]);
      return;
    }
    setInstalledLoading(true);
    setInstalledError(null);
    try {
      const data = await client.listLocal(activeTarget);
      setInstalled(data.skills);
    } catch (err) {
      setInstalledError(msg(err));
      setInstalled([]);
    } finally {
      setInstalledLoading(false);
    }
  }, [activeTarget, listingApplies]);

  const loadUpdates = useCallback(async () => {
    if (!activeSite || !loggedIn) {
      setUpdates(null);
      return;
    }
    setUpdatesLoading(true);
    try {
      const report = await client.scanUpdates(projects.map((p) => p.path));
      setUpdates(report);
    } catch {
      setUpdates(null);
    } finally {
      setUpdatesLoading(false);
    }
  }, [activeSite, loggedIn, projects]);

  const checkHealth = useCallback(async () => {
    if (!activeSite) {
      setHealth(null);
      setHealthError(null);
      return;
    }
    setHealth(null);
    setHealthError(null);
    try {
      setHealth(await client.health());
    } catch (err) {
      setHealthError(msg(err));
    }
  }, [activeSite]);

  /* ------------------------------------------------------------- effects */

  useEffect(() => {
    refreshSites();
    refreshProjects();
  }, [refreshSites, refreshProjects]);

  // Silent app-update check on launch. Failures are swallowed by the client
  // (main resolves to updateAvailable:false), so nothing surfaces unless a
  // strictly-newer version is actually published to Drive.
  useEffect(() => {
    client
      .checkAppUpdate()
      .then(setAppUpdate)
      .catch(() => setAppUpdate(null));
  }, []);

  useEffect(() => {
    refreshTargets();
  }, [refreshTargets]);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  useEffect(() => {
    loadRemote();
  }, [loadRemote]);

  useEffect(() => {
    loadInstalled();
  }, [loadInstalled]);

  useEffect(() => {
    loadUpdates();
  }, [loadUpdates]);

  /* ------------------------------------------------------------ handlers */

  async function handleChangeSite(site: string): Promise<void> {
    try {
      const info = await client.setActiveSite(site);
      setSites(info.sites);
      setActiveSite(site);
    } catch (err) {
      setHealthError(msg(err));
    }
  }

  async function handleAddSite(): Promise<void> {
    const url = coerceUrl(addSiteUrl);
    if (!url) return;
    const info = await client.setActiveSite(url);
    setSites(info.sites);
    setActiveSite(url);
    setAddSiteOpen(false);
    setAddSiteUrl('');
    setShowLogin(true);
  }

  async function handleLogin(username: string, password: string): Promise<void> {
    if (!activeSite) return;
    setLoginBusy(true);
    setLoginError(null);
    try {
      await client.login(activeSite, username, password);
      await refreshSites();
      setShowLogin(false);
    } catch (err) {
      const e = err as ApiError;
      setLoginError(
        e.code === 'invalid_credentials' ? 'Invalid username or password.' : e.message
      );
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout(): Promise<void> {
    await client.logout();
    await refreshSites();
    setRemote([]);
  }

  async function handleSearch(q: string): Promise<void> {
    if (!q) {
      loadRemote();
      return;
    }
    setRemoteLoading(true);
    setRemoteError(null);
    try {
      const data = await client.search(q);
      setRemote(data.skills);
    } catch (err) {
      setRemoteError(msg(err));
    } finally {
      setRemoteLoading(false);
    }
  }

  async function handleAddProject(): Promise<void> {
    const info = await client.addProject();
    setProjects(info.projects);
    if (info.lastActive) setActiveProject(info.lastActive);
  }

  async function handleSelectProject(path: string): Promise<void> {
    setActiveProject(path);
    await client.setLastActiveProject(path);
  }

  async function handleRemoveProject(path: string): Promise<void> {
    const info = await client.removeProject(path);
    setProjects(info.projects);
    if (activeProject === path) {
      setActiveProject(info.lastActive ?? info.projects[0]?.path ?? null);
    }
  }

  const runInstall = useCallback(
    async (
      slug: string,
      version: string | null,
      force: boolean,
      isUpdate: boolean,
      target?: InstallTarget
    ) => {
      // An explicit target (e.g. from the Updates tab) is already concrete; only
      // the current-destination path needs the readiness gate.
      if (!target && !targetReady) return;
      const tgt = target ?? activeTarget;
      lastInstall.current = { slug, version, isUpdate, target: tgt };
      const installId = newInstallId();
      setInstall({ installId, title: slug, events: [], status: 'running' });

      const unsub = client.onInstallProgress(installId, (evt) => {
        setInstall((prev) =>
          prev && prev.installId === installId
            ? {
                ...prev,
                events: [...prev.events, evt],
                blockedDiff: evt.type === 'change-warning' ? evt.diff : prev.blockedDiff,
              }
            : prev
        );
      });

      try {
        const req = { slug, version, target: tgt, force, installId };
        if (isUpdate) await client.update(req);
        else await client.install(req);
        setInstall((prev) => (prev ? { ...prev, status: 'done' } : prev));
        await loadInstalled();
        await loadUpdates();
      } catch (err) {
        const message = msg(err);
        const blocked = /local changes/i.test(message);
        setInstall((prev) =>
          prev ? { ...prev, status: blocked ? 'blocked' : 'error', error: message } : prev
        );
      } finally {
        unsub();
      }
    },
    [activeTarget, targetReady, loadInstalled, loadUpdates]
  );

  function handleForce(): void {
    const last = lastInstall.current;
    if (last) runInstall(last.slug, last.version, true, last.isUpdate, last.target);
  }

  // Update a skill in a specific scanned location (from the Updates tab).
  function handleUpdateAt(location: UpdateLocation, name: string): void {
    const target: InstallTarget =
      location.kind === 'project'
        ? { id: 'project', projectRoot: location.projectRoot ?? null }
        : { id: 'user' };
    runInstall(name, null, false, true, target);
  }

  async function handleForgetExport(name: string): Promise<void> {
    await client.forgetDesktopExport(name);
    await loadUpdates();
  }

  async function handleUninstall(slug: string): Promise<void> {
    setConfirmUninstall(null);
    if (!targetReady) return;
    await client.uninstall({ slug, target: activeTarget });
    await loadInstalled();
    await loadUpdates();
  }

  async function handleExportToDesktop(slug: string): Promise<void> {
    setExportState({ slug, status: 'running' });
    try {
      const result = await client.exportToDesktop({ slug, version: null });
      setExportState({ slug, status: 'done', result });
      await loadUpdates();
    } catch (err) {
      setExportState({ slug, status: 'error', error: msg(err) });
    }
  }

  // Browse-tab primary action, routed by the active destination.
  function handlePrimaryAction(slug: string): void {
    if (destination === 'desktop') {
      handleExportToDesktop(slug);
    } else {
      runInstall(slug, null, false, false);
    }
  }

  /* --------------------------------------------------------------- render */

  return (
    <div className="shell">
      <TopBar
        sites={sites}
        activeSite={activeSite}
        health={health}
        healthError={healthError}
        appUpdate={appUpdate}
        onChangeSite={handleChangeSite}
        onAddSite={() => setAddSiteOpen(true)}
        onLogin={() => {
          setLoginError(null);
          setShowLogin(true);
        }}
        onLogout={handleLogout}
        onDownloadUpdate={(url) => client.openAppDownload(url).catch(() => {})}
      />

      <div className="body">
        <Sidebar
          projects={projects}
          activeProject={activeProject}
          counts={counts}
          onSelect={handleSelectProject}
          onAdd={handleAddProject}
          onRemove={handleRemoveProject}
        />

        <main className="content">
          <DestinationPicker
            targets={targets}
            activeId={destination}
            hasProject={!!activeProject}
            onSelect={setDestination}
          />

          <nav className="tabs">
            <button className={tab === 'browse' ? 'is-active' : ''} onClick={() => setTab('browse')}>
              Browse
            </button>
            <button
              className={tab === 'installed' ? 'is-active' : ''}
              onClick={() => setTab('installed')}
            >
              Installed{installed.length ? ` (${installed.length})` : ''}
            </button>
            <button
              className={tab === 'updates' ? 'is-active' : ''}
              onClick={() => setTab('updates')}
            >
              Updates
              {updates && updates.totalUpdates > 0 && (
                <span className="count">{updates.totalUpdates}</span>
              )}
            </button>
          </nav>

          {tab === 'browse' && (
            <RemoteBrowser
              skills={remote}
              loading={remoteLoading}
              error={remoteError}
              installedVersions={browseInstalledVersions}
              updates={activeUpdates}
              canInstall={targetReady && loggedIn}
              blockReason={blockReason}
              actionLabel={destination === 'desktop' ? 'Send to Claude Desktop' : undefined}
              installedLabel={destination === 'desktop' ? 'exported' : 'installed'}
              reexport={destination === 'desktop'}
              onSearch={handleSearch}
              onRefresh={loadRemote}
              onInstall={handlePrimaryAction}
            />
          )}

          {tab === 'installed' && (
            <InstalledView
              ready={listingApplies}
              location={activeTargetInfo?.skillsRoot ?? null}
              emptyHint={
                destination === 'desktop'
                  ? 'Claude Desktop skills live inside your Claude account, so there’s nothing to list here. Use the Browse tab and “Send to Claude Desktop” to prepare a skill for upload — then track it in the Updates tab.'
                  : destination === 'project'
                    ? 'Select or add a project to see its installed skills.'
                    : 'Loading Claude skills directory…'
              }
              skills={installed}
              updates={activeUpdates}
              loading={installedLoading}
              error={installedError}
              onUpdate={(slug) => runInstall(slug, null, false, true)}
              onUninstall={(slug) => setConfirmUninstall(slug)}
            />
          )}

          {tab === 'updates' && (
            <UpdatesView
              report={updates}
              loading={updatesLoading}
              loggedIn={loggedIn}
              onUpdate={handleUpdateAt}
              onReexport={handleExportToDesktop}
              onForget={handleForgetExport}
            />
          )}
        </main>
      </div>

      {showLogin && activeSite && (
        <LoginModal
          site={activeSite}
          busy={loginBusy}
          error={loginError}
          onSubmit={handleLogin}
          onCancel={() => setShowLogin(false)}
        />
      )}

      {addSiteOpen && (
        <div className="modal__scrim" onClick={() => setAddSiteOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Add a site</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAddSite();
              }}
            >
              <label className="field">
                <span>Site URL</span>
                <input
                  autoFocus
                  placeholder="skills.example.com"
                  value={addSiteUrl}
                  onChange={(e) => setAddSiteUrl(e.target.value)}
                />
              </label>
              <div className="modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => setAddSiteOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn" disabled={!addSiteUrl.trim()}>
                  Add & log in
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmUninstall && (
        <div className="modal__scrim" onClick={() => setConfirmUninstall(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Uninstall {confirmUninstall}?</h2>
            <p className="modal__sub">
              Removes the skill folder from the selected destination. This cannot be undone.
            </p>
            <div className="modal__actions">
              <button className="btn btn--ghost" onClick={() => setConfirmUninstall(null)}>
                Cancel
              </button>
              <button className="btn btn--danger" onClick={() => handleUninstall(confirmUninstall)}>
                Uninstall
              </button>
            </div>
          </div>
        </div>
      )}

      <InstallProgress state={install} onClose={() => setInstall(null)} onForce={handleForce} />

      <DesktopExport
        state={exportState}
        onReveal={(p) => client.revealFile(p)}
        onOpenClaude={() => client.openClaudeDesktop()}
        onClose={() => setExportState(null)}
      />
    </div>
  );
}
