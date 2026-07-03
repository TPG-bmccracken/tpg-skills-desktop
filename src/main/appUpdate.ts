import { app } from 'electron';
import * as semver from 'semver';
import type { AppUpdateInfo } from '../shared/api';

/**
 * App self-update check (manual "flag" style, hosted on Google Workspace Drive).
 *
 * There is deliberately NO user-facing configuration for this feature. The only
 * knob is the Drive file ID of the manifest, baked in below (or supplied at
 * build time via the TPG_UPDATE_MANIFEST_ID env var). On launch the renderer
 * asks us to check; we fetch a tiny JSON manifest from Drive, compare its
 * version to the running app, and report back. If anything goes wrong
 * (offline, malformed manifest, placeholder not yet filled in) we fail SILENTLY
 * by reporting "no update" — the UI then shows nothing at all.
 *
 * This is intentionally not electron-updater: Drive can't serve the stable
 * file layout auto-update needs, and large installers hit Drive's virus-scan
 * interstitial. For a manual flag that opens the installer in the user's
 * browser, none of that matters.
 */

/**
 * Google Drive file ID of `app-manifest.json` (NOT the installer).
 * Share the file "Anyone with the link → Viewer" and paste its ID here.
 * A build-time env var overrides it if set.
 *
 * Replace this placeholder before shipping a build that should check for
 * updates. While it's left as the placeholder, the check is a silent no-op.
 */
const PLACEHOLDER = 'REPLACE_WITH_DRIVE_MANIFEST_FILE_ID';
const MANIFEST_FILE_ID = process.env['TPG_UPDATE_MANIFEST_ID'] || PLACEHOLDER;

/** Direct-download endpoint for a small, link-shared Drive file. */
function manifestUrl(fileId: string): string {
  return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

/** Shape of the JSON we expect to find on Drive. */
interface RemoteManifest {
  version: string;
  notes?: string;
  downloadUrl?: string;
  publishedAt?: string;
}

/** Abort the fetch if Drive is slow/unreachable so launch never hangs on it. */
const FETCH_TIMEOUT_MS = 6000;

async function fetchManifest(fileId: string): Promise<RemoteManifest | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(manifestUrl(fileId), {
      signal: controller.signal,
      redirect: 'follow',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as unknown;
    if (data && typeof data === 'object' && typeof (data as RemoteManifest).version === 'string') {
      return data as RemoteManifest;
    }
    return null;
  } catch {
    // Offline, aborted, non-JSON body (e.g. a Drive HTML interstitial), etc.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Check Drive for a newer app version. Always resolves (never throws) so the
 * caller can treat a failure as simply "nothing to show".
 */
export async function checkAppUpdate(): Promise<AppUpdateInfo> {
  const currentVersion = app.getVersion();
  const base: AppUpdateInfo = {
    updateAvailable: false,
    currentVersion,
    latestVersion: null,
    notes: null,
    downloadUrl: null,
  };

  if (!MANIFEST_FILE_ID || MANIFEST_FILE_ID === PLACEHOLDER) {
    return base; // Not configured yet — stay invisible.
  }

  const manifest = await fetchManifest(MANIFEST_FILE_ID);
  if (!manifest || !semver.valid(manifest.version) || !semver.valid(currentVersion)) {
    return base;
  }

  const updateAvailable = semver.gt(manifest.version, currentVersion);
  return {
    updateAvailable,
    currentVersion,
    latestVersion: manifest.version,
    notes: updateAvailable ? manifest.notes ?? null : null,
    downloadUrl: updateAvailable ? manifest.downloadUrl ?? null : null,
  };
}
