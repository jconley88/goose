import { app } from 'electron';
import { execFile } from 'child_process';
import { createHash } from 'crypto';
import { createReadStream, watch, type FSWatcher } from 'fs';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import log from './logger';

// On Linux the app updates from the local fork builds that scripts/jc/build-deb.sh publishes,
// not from upstream's GitHub releases (which have no Linux updater assets). Upstream stable
// releases are only announced: they reach the fork by rebasing jc-main.

export interface ForkBuild {
  version: string;
  file: string;
  sha256: string;
}

const LATEST_FILE = 'latest.json';
const UPSTREAM_LATEST_RELEASE = 'https://api.github.com/repos/aaif-goose/goose/releases/latest';
const UPSTREAM_NOTIFIED_FILE = 'upstream-release-notified';

// pkexec exits 126 when the authentication dialog is dismissed and 127 when it isn't authorized.
const PKEXEC_DENIED_CODES = [126, 127];

export function usesForkBuilds(): boolean {
  return process.platform === 'linux';
}

export function forkBuildsDir(): string {
  return (
    process.env.GOOSE_FORK_BUILDS || path.join(os.homedir(), '.local', 'share', 'goose-fork-builds')
  );
}

interface ParsedVersion {
  base: number[];
  stamp: string;
}

function parseVersion(version: string): ParsedVersion | null {
  const match = /^(\d+(?:\.\d+)*)(?:\+jc\.(\d+))?$/.exec(version.trim());
  if (!match) {
    return null;
  }
  return { base: match[1].split('.').map(Number), stamp: match[2] ?? '' };
}

// Upstream version first, then build stamp; an upstream build has no stamp, so any fork build
// of the same upstream version counts as newer.
export function isNewerBuild(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) {
    return false;
  }
  const length = Math.max(a.base.length, b.base.length);
  for (let i = 0; i < length; i++) {
    const diff = (a.base[i] ?? 0) - (b.base[i] ?? 0);
    if (diff !== 0) {
      return diff > 0;
    }
  }
  return a.stamp > b.stamp;
}

export async function readLatestBuild(dir: string): Promise<ForkBuild | null> {
  let raw: string;
  try {
    raw = await fs.readFile(path.join(dir, LATEST_FILE), 'utf8');
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
  const { version, file, sha256 } = JSON.parse(raw) as Partial<ForkBuild>;
  if (!version || !file || !sha256 || path.basename(file) !== file) {
    throw new Error(`${path.join(dir, LATEST_FILE)} is missing version, file or sha256`);
  }
  return { version, file, sha256 };
}

function sha256Of(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    createReadStream(filePath)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

export async function verifyBuild(dir: string, build: ForkBuild): Promise<string> {
  const debPath = path.join(dir, build.file);
  let actual: string;
  try {
    actual = await sha256Of(debPath);
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') {
      throw new Error(`${build.file} is no longer in ${dir}`, { cause: error });
    }
    throw error;
  }
  if (actual !== build.sha256) {
    throw new Error(`${build.file} does not match the checksum in ${LATEST_FILE}`);
  }
  return debPath;
}

export async function installForkBuild(dir: string, build: ForkBuild): Promise<void> {
  const debPath = await verifyBuild(dir, build);
  log.info(`Installing fork build ${build.version} from ${debPath}`);
  try {
    await promisify(execFile)('pkexec', ['dpkg', '-i', debPath]);
  } catch (error) {
    const { code, stderr } = error as { code?: number; stderr?: string };
    if (code !== undefined && PKEXEC_DENIED_CODES.includes(code)) {
      throw new Error('Install cancelled: administrator permission was not given.', {
        cause: error,
      });
    }
    throw new Error(`dpkg could not install ${build.file}: ${stderr?.trim() || String(error)}`, {
      cause: error,
    });
  }
  log.info('Fork build installed; relaunching');
  app.relaunch();
  app.quit();
}

// GitHub's latest release is never a draft or prerelease.
export async function fetchUpstreamStableVersion(): Promise<string> {
  const response = await fetch(UPSTREAM_LATEST_RELEASE, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': `Goose-Desktop/${app.getVersion()}`,
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for the latest upstream release`);
  }
  const { tag_name } = (await response.json()) as { tag_name?: string };
  if (!tag_name) {
    throw new Error('The latest upstream release has no tag');
  }
  return tag_name.replace(/^v/, '');
}

// Returns true the first time it sees a version, so each release is announced once across restarts.
export async function claimUpstreamNotification(version: string): Promise<boolean> {
  const file = path.join(app.getPath('userData'), UPSTREAM_NOTIFIED_FILE);
  const last = await fs.readFile(file, 'utf8').catch(() => '');
  if (last.trim() === version) {
    return false;
  }
  await fs.writeFile(file, version);
  return true;
}

// build-deb.sh writes latest.json last, by rename, so a change to it means a build is complete.
export function watchForBuilds(dir: string, onChange: () => void): FSWatcher | null {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return watch(dir, (_event, filename) => {
      if (filename !== LATEST_FILE) {
        return;
      }
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(onChange, 1000);
    });
  } catch (error) {
    log.warn(`Not watching ${dir} for new fork builds:`, error);
    return null;
  }
}
