import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const moduleDir = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = [
  path.join(moduleDir, 'assets'),
  path.join(moduleDir, '..', 'assets'),
  path.join(moduleDir, '..', 'backend', 'assets'),
].find((candidate) => existsSync(candidate)) ?? path.join(moduleDir, 'assets');

export const dataDir = process.env.ACDE_APP_DATA || path.join(os.homedir(), '.local', 'share', 'acde', 'apps', 'teable');
export const bundleDir = path.join(dataDir, 'runtime', 'teable');
export const secretsFile = path.join(dataDir, 'secrets.json');

async function* concatFiles(files) {
  for (const file of files) {
    for await (const chunk of createReadStream(file)) yield chunk;
  }
}

async function bundleFingerprint(files, extraFiles = []) {
  const hash = crypto.createHash('sha256');
  for (const file of [...files, ...extraFiles]) {
    const stat = await fs.stat(file);
    hash.update(path.basename(file));
    hash.update(String(stat.size));
    hash.update(String(stat.mtimeMs));
  }
  return hash.digest('hex');
}

export async function extractBundle() {
  const marker = path.join(bundleDir, '.extracted');
  const entries = await fs.readdir(assetsDir);
  const parts = entries.filter((name) => name.startsWith('teable-bundle.tar.gz.part')).sort();
  const files = parts.length > 0
    ? parts.map((name) => path.join(assetsDir, name))
    : entries.includes('teable-bundle.tar.gz')
      ? [path.join(assetsDir, 'teable-bundle.tar.gz')]
      : [];
  if (files.length === 0) throw new Error('Missing bundled asset: teable-bundle');
  const overlay = path.join(assetsDir, 'teable-overlay.tar.gz');
  const extraFiles = existsSync(overlay) ? [overlay] : [];
  const fingerprint = await bundleFingerprint(files, extraFiles);
  if (await fs.readFile(marker, 'utf8').then((value) => value.trim() === fingerprint, () => false)) return;
  await fs.rm(bundleDir, { recursive: true, force: true });
  await fs.mkdir(bundleDir, { recursive: true });
  await new Promise((resolve, reject) => {
    const child = spawn('tar', ['-xzf', '-', '-C', bundleDir], { stdio: ['pipe', 'inherit', 'inherit'] });
    child.on('error', reject);
    child.on('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`tar exited with code ${code ?? signal}`));
    });
    pipeline(Readable.from(concatFiles(files)), child.stdin).catch(reject);
  });
  if (extraFiles.length > 0) {
    await new Promise((resolve, reject) => {
      const child = spawn('tar', ['-xzf', overlay, '-C', bundleDir], { stdio: 'inherit' });
      child.on('error', reject);
      child.on('exit', (code, signal) => {
        if (code === 0) resolve();
        else reject(new Error(`overlay tar exited with code ${code ?? signal}`));
      });
    });
  }
  for (const relative of ['runtime/bin/node', 'redis/redis-server']) {
    await fs.chmod(path.join(bundleDir, relative), 0o755);
  }
  const postgresBin = path.join(bundleDir, 'postgres', 'bin');
  for (const entry of await fs.readdir(postgresBin)) await fs.chmod(path.join(postgresBin, entry), 0o755);
  for (const pkg of ['community/packages/db-main-prisma', 'community/packages/db-data-prisma', 'enterprise/backend-ee']) {
    const engines = path.join(bundleDir, 'teable-app', pkg, 'node_modules', '@prisma', 'engines');
    for (const entry of await fs.readdir(engines)) await fs.chmod(path.join(engines, entry), 0o755);
  }
  await fs.writeFile(marker, `${fingerprint}\n`);
}

export async function ensureSecrets() {
  try {
    return JSON.parse(await fs.readFile(secretsFile, 'utf8'));
  } catch (error) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error;
  }
  const secrets = { secretKey: crypto.randomBytes(32).toString('base64') };
  await fs.writeFile(secretsFile, JSON.stringify(secrets, null, 2), { mode: 0o600 });
  return secrets;
}
