import { promises as fs } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { run, spawnLogged, stopChild, waitForExit, waitForHttp, waitForPort } from './process.js';

function libraryPath(bundleDir, ...dirs) {
  return [path.join(bundleDir, ...dirs), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
}

async function startPostgres(bundleDir, dataDir, port) {
  const root = path.join(bundleDir, 'postgres');
  const bin = path.join(root, 'bin');
  const pgData = path.join(dataDir, 'postgres-data');
  const socketDir = path.join(dataDir, 'postgres-socket');
  const sharedDir = '/tmp/acde-pg17-share-dir';
  await fs.mkdir(socketDir, { recursive: true });
  await fs.rm(sharedDir, { recursive: true, force: true });
  await fs.symlink(path.join(root, 'share'), sharedDir, 'dir');
  const env = { ...process.env, LD_LIBRARY_PATH: libraryPath(bundleDir, 'runtime', 'lib') };
  if (!await fs.access(path.join(pgData, 'PG_VERSION')).then(() => true, () => false)) {
    await run(path.join(bin, 'initdb'), ['-D', pgData, '-L', path.join(root, 'share'), '--auth=trust', '--username=postgres', '--encoding=UTF8'], { env });
  }
  await run(path.join(bin, 'pg_ctl'), [
    '-D', pgData,
    '-l', path.join(dataDir, 'postgres.log'),
    '-o', `-p ${port} -h 127.0.0.1 -k ${socketDir}`,
    '-w', '-t', '30', 'start',
  ], { env });
  await waitForPort(port);
  return { root, bin, data: pgData, env };
}

async function startRedis(bundleDir, dataDir, port) {
  const root = path.join(bundleDir, 'redis');
  const redisData = path.join(dataDir, 'redis-data');
  await fs.mkdir(redisData, { recursive: true });
  const child = spawnLogged(path.join(root, 'redis-server'), [
    '--bind', '127.0.0.1', '--port', String(port), '--dir', redisData,
    '--save', '', '--appendonly', 'no',
  ], { env: { ...process.env, LD_LIBRARY_PATH: libraryPath(bundleDir, 'runtime', 'lib') } });
  await waitForPort(port);
  return child;
}

function appEnvironment(bundleDir, dataDir, secrets, ports) {
  const databaseUrl = `postgresql://postgres@127.0.0.1:${ports.postgres}/teable`;
  return {
    ...process.env,
    PATH: [path.join(bundleDir, 'runtime', 'bin'), process.env.PATH].filter(Boolean).join(path.delimiter),
    LD_LIBRARY_PATH: libraryPath(bundleDir, 'runtime', 'lib'),
    NODE_ENV: 'production',
    TZ: 'UTC',
    PORT: String(ports.app),
    PUBLIC_ORIGIN: `http://127.0.0.1:${ports.app}`,
    STORAGE_PREFIX: `http://127.0.0.1:${ports.app}`,
    PRISMA_DATABASE_URL: databaseUrl,
    PRISMA_META_DATABASE_URL: databaseUrl,
    DATABASE_URL: databaseUrl,
    BACKEND_CACHE_REDIS_URI: `redis://127.0.0.1:${ports.redis}/0`,
    SECRET_KEY: secrets.secretKey,
    BACKEND_STORAGE_PROVIDER: 'local',
    BACKEND_STORAGE_LOCAL_PATH: path.join(dataDir, 'uploads'),
    NEXTJS_DIR: 'enterprise/app-ee',
    APP_ROOT: path.join(bundleDir, 'teable-app'),
    PLUGIN_SERVER_PORT: String(ports.plugin),
    SANDBOX_URL: 'http://127.0.0.1:9',
    SOCKJS_DISABLE_WEBSOCKET: 'true',
  };
}

export async function startServices(bundleDir, dataDir, secrets, ports) {
  const postgres = await startPostgres(bundleDir, dataDir, ports.postgres);
  const psql = path.join(postgres.bin, 'psql');
  const exists = execFileSync(psql, [
    '-h', '127.0.0.1', '-p', String(ports.postgres), '-U', 'postgres', '-tAc',
    "SELECT 1 FROM pg_database WHERE datname = 'teable'",
  ], { encoding: 'utf8', env: postgres.env }).trim();
  if (!exists) {
    execFileSync(path.join(postgres.bin, 'createdb'), [
      '-h', '127.0.0.1', '-p', String(ports.postgres), '-U', 'postgres', 'teable',
    ], { stdio: 'inherit', env: postgres.env });
  }
  const redis = await startRedis(bundleDir, dataDir, ports.redis);
  const env = appEnvironment(bundleDir, dataDir, secrets, ports);
  const appRoot = path.join(bundleDir, 'teable-app');
  const node = path.join(bundleDir, 'runtime', 'bin', 'node');
  await run(node, ['scripts/run-prisma-command.mjs', 'migrate', 'deploy', '--schema', './prisma/postgres/schema.prisma'], {
    cwd: path.join(appRoot, 'community', 'packages', 'db-main-prisma'),
    env,
  });
  await run(node, ['scripts/run-prisma-command.mjs', 'migrate', 'deploy', '--schema', './prisma/schema.prisma'], {
    cwd: path.join(appRoot, 'community', 'packages', 'db-data-prisma'),
    env,
  });
  await run(node, ['scripts/run-prisma-command.mjs', 'migrate', 'deploy', '--schema', './prisma/postgres/schema.prisma'], {
    cwd: path.join(appRoot, 'packages', 'db-main-prisma'),
    env,
  });
  const plugin = spawnLogged(node, ['community/plugins/server.js'], { cwd: appRoot, env });
  await waitForPort(ports.plugin);
  const app = spawnLogged(node, ['enterprise/backend-ee/dist/index.js'], { cwd: appRoot, env });
  await waitForHttp(`http://127.0.0.1:${ports.app}/`);
  return { postgres, redis, plugin, app };
}

export async function stopServices(state) {
  if (!state) return;
  for (const child of [state.app, state.plugin, state.redis]) stopChild(child);
  for (const child of [state.app, state.plugin, state.redis]) await waitForExit(child);
  if (state.postgres?.bin && state.postgres?.data) {
    await run(path.join(state.postgres.bin, 'pg_ctl'), ['-D', state.postgres.data, '-m', 'fast', '-w', 'stop'], {
      env: state.postgres.env,
    }).catch(() => {});
  }
}
