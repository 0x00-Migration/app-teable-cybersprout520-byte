import { execFileSync } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import * as tar from 'tar';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, '.build', 'teable-bundle');
const assets = path.join(root, 'assets');
const archive = path.join(assets, 'teable-bundle.tar.gz');
const chunkSize = 50 * 1024 * 1024;
const images = {
  app: 'ghcr.io/teableio/teable:latest',
  postgres: 'postgres:15.4',
  redis: 'redis:7.2.4',
};

function docker(...args) {
  const output = execFileSync('docker', args, { encoding: 'utf8' });
  if (output) process.stdout.write(output);
  return output.trim();
}

await fs.rm(source, { recursive: true, force: true });
await fs.mkdir(path.join(source, 'runtime', 'bin'), { recursive: true });
const containers = [];
try {
  for (const image of Object.values(images)) containers.push(docker('create', '--platform', 'linux/amd64', image));
  const [app, postgres, redis] = containers;
  docker('cp', `${app}:/app`, path.join(source, 'teable-app'));
  docker('cp', `${app}:/usr/local/bin/node`, path.join(source, 'runtime', 'bin', 'node'));
  docker('cp', `${postgres}:/usr/lib/postgresql/15`, path.join(source, 'postgres'));
  docker('cp', `${postgres}:/usr/share/postgresql/15`, path.join(source, 'postgres', 'share'));
  docker('cp', `${postgres}:/usr/share/postgresql/postgresql.conf.sample`, path.join(source, 'postgres', 'postgresql.conf.sample'));
  docker('cp', `${postgres}:/lib/x86_64-linux-gnu`, path.join(source, 'runtime', 'lib'));
  docker('cp', `${redis}:/usr/local/bin/redis-server`, path.join(source, 'redis', 'redis-server'));
} finally {
  for (const id of containers) docker('rm', id);
}

await fs.chmod(path.join(source, 'runtime', 'bin', 'node'), 0o755);
await fs.chmod(path.join(source, 'redis', 'redis-server'), 0o755);
for (const entry of await fs.readdir(path.join(source, 'postgres', 'bin'))) {
  await fs.chmod(path.join(source, 'postgres', 'bin', entry), 0o755);
}

await fs.mkdir(assets, { recursive: true });
await fs.rm(archive, { force: true });
await tar.c({ cwd: source, file: archive, gzip: true, portable: true }, ['.']);
const entries = (await fs.readdir(assets)).filter((name) => name.startsWith('teable-bundle.tar.gz.part'));
await Promise.all(entries.map((name) => fs.rm(path.join(assets, name), { force: true })));
const stat = await fs.stat(archive);
let partIndex = 0;
for (let offset = 0; offset < stat.size; offset += chunkSize) {
  const part = `${archive}.part${String(partIndex++).padStart(3, '0')}`;
  await pipeline(
    createReadStream(archive, { start: offset, end: Math.min(offset + chunkSize, stat.size) - 1 }),
    createWriteStream(part),
  );
}
await fs.rm(archive, { force: true });
console.log(JSON.stringify({ chunks: partIndex, bytes: stat.size, chunkSize }, null, 2));
