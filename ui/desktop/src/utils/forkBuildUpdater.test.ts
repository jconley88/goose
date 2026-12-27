import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'crypto';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';

vi.mock('electron', () => ({ app: { relaunch: vi.fn(), quit: vi.fn() } }));
vi.mock('./logger', () => ({ default: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { isNewerBuild, readLatestBuild, verifyBuild } from './forkBuildUpdater';

describe('isNewerBuild', () => {
  it('orders fork builds of one upstream version by stamp', () => {
    expect(isNewerBuild('1.65.0+jc.20261226203007', '1.65.0+jc.20261226180633')).toBe(true);
    expect(isNewerBuild('1.65.0+jc.20261226180633', '1.65.0+jc.20261226203007')).toBe(false);
    expect(isNewerBuild('1.65.0+jc.20261226203007', '1.65.0+jc.20261226203007')).toBe(false);
  });

  it('treats a fork build as newer than the same upstream release', () => {
    expect(isNewerBuild('1.65.0+jc.20261226203007', '1.65.0')).toBe(true);
  });

  it('compares the upstream version before the stamp', () => {
    expect(isNewerBuild('1.66.0+jc.20260101000000', '1.65.0+jc.20261226203007')).toBe(true);
    expect(isNewerBuild('1.65.0+jc.20261231000000', '1.66.0')).toBe(false);
    expect(isNewerBuild('1.10.0+jc.1', '1.9.0+jc.2')).toBe(true);
  });

  it('never offers a version it cannot parse', () => {
    expect(isNewerBuild('garbage', '1.65.0')).toBe(false);
    expect(isNewerBuild('1.66.0', 'garbage')).toBe(false);
  });
});

describe('latest.json', () => {
  let dir: string;
  const deb = 'goose_1.65.0+jc.1_amd64.deb';
  const contents = 'not really a deb';
  const sha256 = createHash('sha256').update(contents).digest('hex');

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fork-builds-'));
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  const writeLatest = (fields: object) =>
    fs.writeFile(path.join(dir, 'latest.json'), JSON.stringify(fields));

  it('reports no build when the folder has none', async () => {
    expect(await readLatestBuild(dir)).toBeNull();
    expect(await readLatestBuild(path.join(dir, 'missing'))).toBeNull();
  });

  it('reads the fields the build script writes', async () => {
    await writeLatest({ version: '1.65.0+jc.1', file: deb, sha256, commit: 'abc' });
    expect(await readLatestBuild(dir)).toEqual({ version: '1.65.0+jc.1', file: deb, sha256 });
  });

  it('rejects a file name that points outside the folder', async () => {
    await writeLatest({ version: '1.65.0+jc.1', file: '../evil.deb', sha256 });
    await expect(readLatestBuild(dir)).rejects.toThrow(/missing version, file or sha256/);
  });

  it('accepts a .deb that matches its checksum', async () => {
    await fs.writeFile(path.join(dir, deb), contents);
    expect(await verifyBuild(dir, { version: '1.65.0+jc.1', file: deb, sha256 })).toBe(
      path.join(dir, deb)
    );
  });

  it('refuses a .deb that does not match its checksum', async () => {
    await fs.writeFile(path.join(dir, deb), 'tampered');
    await expect(verifyBuild(dir, { version: '1.65.0+jc.1', file: deb, sha256 })).rejects.toThrow(
      /does not match the checksum/
    );
  });

  it('says so when the .deb has been pruned', async () => {
    await expect(verifyBuild(dir, { version: '1.65.0+jc.1', file: deb, sha256 })).rejects.toThrow(
      /no longer in/
    );
  });
});
