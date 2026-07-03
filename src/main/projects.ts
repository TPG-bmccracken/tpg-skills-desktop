import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { basename, join } from 'path';
import * as core from '@tpg/core';
import type { Project, ProjectsInfo } from '../shared/api';

// Namespace import + runtime destructure: @tpg/core is CommonJS, and this avoids
// rollup's static named-export tracing failing on a CJS barrel.
const { paths } = core;

/**
 * Desktop-only project registry. Kept in its own file (`projects.json`) in the
 * shared config dir so it never pollutes the CLI's `config.json`. Stores the set
 * of project folders the user has added and which one was last active.
 */

interface ProjectsFile {
  projects: string[];
  lastActive: string | null;
}

function projectsFilePath(): string {
  return join(paths.configDir(), 'projects.json');
}

function read(): ProjectsFile {
  const file = projectsFilePath();
  if (!existsSync(file)) {
    return { projects: [], lastActive: null };
  }
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return {
      projects: Array.isArray(data.projects) ? data.projects : [],
      lastActive: typeof data.lastActive === 'string' ? data.lastActive : null,
    };
  } catch {
    return { projects: [], lastActive: null };
  }
}

function write(data: ProjectsFile): void {
  mkdirSync(paths.configDir(), { recursive: true });
  writeFileSync(projectsFilePath(), JSON.stringify(data, null, 2));
}

function toProject(p: string): Project {
  return { path: p, name: basename(p) || p };
}

function toInfo(data: ProjectsFile): ProjectsInfo {
  return { projects: data.projects.map(toProject), lastActive: data.lastActive };
}

/** List registered projects. */
export function list(): ProjectsInfo {
  return toInfo(read());
}

/** Add a project folder (idempotent) and make it the last-active one. */
export function add(path: string): ProjectsInfo {
  const data = read();
  if (!data.projects.includes(path)) {
    data.projects.push(path);
  }
  data.lastActive = path;
  write(data);
  return toInfo(data);
}

/** Remove a project folder; clears lastActive if it pointed there. */
export function remove(path: string): ProjectsInfo {
  const data = read();
  data.projects = data.projects.filter((p) => p !== path);
  if (data.lastActive === path) {
    data.lastActive = data.projects[0] ?? null;
  }
  write(data);
  return toInfo(data);
}

/** Record the last-active project (must already be registered). */
export function setLastActive(path: string): ProjectsInfo {
  const data = read();
  if (data.projects.includes(path)) {
    data.lastActive = path;
    write(data);
  }
  return toInfo(data);
}
