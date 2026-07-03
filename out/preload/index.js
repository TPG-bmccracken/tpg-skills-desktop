"use strict";
const electron = require("electron");
const invoke = electron.ipcRenderer.invoke.bind(electron.ipcRenderer);
const api = {
  health: () => invoke("health"),
  getSites: () => invoke("config:sites"),
  setActiveSite: (site) => invoke("config:setActiveSite", site),
  login: (site, username, password) => invoke("auth:login", site, username, password),
  logout: () => invoke("auth:logout"),
  me: () => invoke("auth:me"),
  listRemote: () => invoke("skills:listRemote"),
  search: (q) => invoke("skills:search", q),
  getSkill: (slug) => invoke("skills:get", slug),
  resolve: (slug, version) => invoke("resolve", slug, version),
  install: (req) => invoke("install", req),
  update: (req) => invoke("update", req),
  uninstall: (req) => invoke("uninstall", req),
  listLocal: (target) => invoke("local:list", target),
  listTargets: (projectRoot) => invoke("targets:list", projectRoot),
  exportToDesktop: (req) => invoke("desktop:export", req),
  revealFile: (filePath) => invoke("desktop:reveal", filePath),
  openClaudeDesktop: () => invoke("desktop:open"),
  scanUpdates: (projectRoots) => invoke("updates:scan", projectRoots),
  forgetDesktopExport: (slug) => invoke("desktop:exportForget", slug),
  listProjects: () => invoke("projects:list"),
  addProject: () => invoke("projects:add"),
  removeProject: (path) => invoke("projects:remove", path),
  setLastActiveProject: (path) => invoke("projects:setLastActive", path),
  pickFolder: () => invoke("dialog:pickFolder"),
  checkAppUpdate: () => invoke("app:checkUpdate"),
  openAppDownload: (url) => invoke("app:download", url),
  onInstallProgress: (installId, cb) => {
    const listener = (_e, payload) => {
      if (payload && payload.installId === installId) {
        cb(payload);
      }
    };
    electron.ipcRenderer.on("install:progress", listener);
    return () => electron.ipcRenderer.removeListener("install:progress", listener);
  }
};
electron.contextBridge.exposeInMainWorld("tpg", api);
