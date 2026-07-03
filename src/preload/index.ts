import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { InstallProgressEvent, TpgApi } from '../shared/api';

/**
 * Preload bridge. Runs in an isolated, sandboxed world and is the ONLY surface
 * the renderer can use to reach the main process. Every method is a thin
 * `ipcRenderer.invoke` over a channel registered in ../main/ipc.ts, plus a
 * push subscription for streamed install progress.
 */
const invoke = ipcRenderer.invoke.bind(ipcRenderer);

const api: TpgApi = {
  health: () => invoke('health'),

  getSites: () => invoke('config:sites'),
  setActiveSite: (site) => invoke('config:setActiveSite', site),

  login: (site, username, password) => invoke('auth:login', site, username, password),
  logout: () => invoke('auth:logout'),
  me: () => invoke('auth:me'),

  listRemote: () => invoke('skills:listRemote'),
  search: (q) => invoke('skills:search', q),
  getSkill: (slug) => invoke('skills:get', slug),
  resolve: (slug, version) => invoke('resolve', slug, version),

  install: (req) => invoke('install', req),
  update: (req) => invoke('update', req),
  uninstall: (req) => invoke('uninstall', req),

  listLocal: (target) => invoke('local:list', target),

  listTargets: (projectRoot) => invoke('targets:list', projectRoot),

  exportToDesktop: (req) => invoke('desktop:export', req),
  revealFile: (filePath) => invoke('desktop:reveal', filePath),
  openClaudeDesktop: () => invoke('desktop:open'),

  scanUpdates: (projectRoots) => invoke('updates:scan', projectRoots),
  forgetDesktopExport: (slug) => invoke('desktop:exportForget', slug),

  listProjects: () => invoke('projects:list'),
  addProject: () => invoke('projects:add'),
  removeProject: (path) => invoke('projects:remove', path),
  setLastActiveProject: (path) => invoke('projects:setLastActive', path),
  pickFolder: () => invoke('dialog:pickFolder'),

  checkAppUpdate: () => invoke('app:checkUpdate'),
  openAppDownload: (url) => invoke('app:download', url),

  onInstallProgress: (installId, cb) => {
    const listener = (_e: IpcRendererEvent, payload: InstallProgressEvent): void => {
      if (payload && payload.installId === installId) {
        cb(payload);
      }
    };
    ipcRenderer.on('install:progress', listener);
    return () => ipcRenderer.removeListener('install:progress', listener);
  },
};

contextBridge.exposeInMainWorld('tpg', api);
