import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import * as core from '@tpg/core';

// Namespace import + runtime destructure: @tpg/core is CommonJS, and this avoids
// rollup's static named-export tracing failing on a CJS barrel.
const { paths } = core;

/**
 * Claude Desktop export ledger. Desktop skills live server-side inside the
 * user's Claude account and cannot be read back from disk, so the only thing we
 * can track is what THIS app packaged for upload. We remember each export so the
 * UI can flag "you exported v1.1.0 but v1.3.0 is now available — re-send".
 *
 * This is best-effort by nature: if the user uploaded a newer ZIP by hand, or
 * deleted the skill inside Claude, the ledger can drift. The UI labels entries
 * as "last exported" (not "installed") and offers a Forget action to reconcile.
 *
 * Stored in its own file in the shared config dir so it never pollutes the CLI's
 * config.json or the desktop project registry.
 */

interface ExportEntry {
  version: string;
  sourceSite: string | null;
  exportedAt: string;
}

interface ExportsFile {
  exports: Record<string, ExportEntry>;
}

/** A ledger row surfaced to callers (slug folded in from the map key). */
export interface DesktopExportRecord {
  slug: string;
  version: string;
  sourceSite: string | null;
  exportedAt: string;
}

function exportsFilePath(): string {
  return join(paths.configDir(), 'desktop-exports.json');
}

function read(): ExportsFile {
  const file = exportsFilePath();
  if (!existsSync(file)) {
    return { exports: {} };
  }
  try {
    const data = JSON.parse(readFileSync(file, 'utf8'));
    return { exports: data && typeof data.exports === 'object' ? data.exports : {} };
  } catch {
    return { exports: {} };
  }
}

function write(data: ExportsFile): void {
  mkdirSync(paths.configDir(), { recursive: true });
  writeFileSync(exportsFilePath(), JSON.stringify(data, null, 2));
}

/** All ledger rows, sorted by slug for stable UI ordering. */
export function list(): DesktopExportRecord[] {
  const { exports } = read();
  return Object.entries(exports)
    .map(([slug, e]) => ({
      slug,
      version: e.version,
      sourceSite: e.sourceSite ?? null,
      exportedAt: e.exportedAt,
    }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

/** Record (or overwrite) an export for a skill slug. */
export function record(slug: string, version: string, sourceSite: string | null): void {
  const data = read();
  data.exports[slug] = { version, sourceSite: sourceSite ?? null, exportedAt: new Date().toISOString() };
  write(data);
}

/** Forget a ledger entry. Returns whether one existed. */
export function forget(slug: string): boolean {
  const data = read();
  if (!data.exports[slug]) {
    return false;
  }
  delete data.exports[slug];
  write(data);
  return true;
}
