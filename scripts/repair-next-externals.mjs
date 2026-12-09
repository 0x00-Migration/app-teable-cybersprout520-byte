import { promises as fs } from 'node:fs';
import path from 'node:path';

const appRoot = process.argv[2];
if (!appRoot) throw new Error('Usage: repair-next-externals.mjs <teable-app>');

const nextModules = path.join(appRoot, 'enterprise/app-ee/.next/node_modules');
const pnpmRoot = path.join(appRoot, 'node_modules/.pnpm');
const packageLocations = new Map();

async function registerPackage(name, directory) {
  const locations = packageLocations.get(name) ?? [];
  if (!locations.includes(directory)) locations.push(directory);
  packageLocations.set(name, locations);
}

for (const entry of await fs.readdir(pnpmRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const nodeModules = path.join(pnpmRoot, entry.name, 'node_modules');
  let names;
  try {
    names = await fs.readdir(nodeModules);
  } catch {
    continue;
  }
  for (const name of names) {
    const directory = path.join(nodeModules, name);
    if (name.startsWith('@')) {
      let scoped;
      try {
        scoped = await fs.readdir(directory);
      } catch {
        continue;
      }
      for (const scopedName of scoped) {
        await registerPackage(`${name}/${scopedName}`, path.join(directory, scopedName));
      }
    } else {
      await registerPackage(name, directory);
    }
  }
}

const visited = new Set();
const queue = [];

async function enqueuePackage(name, directory) {
  let real;
  try {
    real = await fs.realpath(directory);
  } catch {
    return;
  }
  if (visited.has(real)) return;
  visited.add(real);
  queue.push({ name, directory: real });
}

async function enqueueExisting(directory) {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const child = path.join(directory, entry.name);
    if (entry.name.startsWith('@')) {
      let scoped;
      try {
        scoped = await fs.readdir(child, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const scopedEntry of scoped) {
        if (scopedEntry.isDirectory()) {
          await enqueuePackage(`${entry.name}/${scopedEntry.name}`, path.join(child, scopedEntry.name));
        }
      }
    } else {
      await enqueuePackage(entry.name, child);
    }
  }
}

await enqueueExisting(nextModules);

while (queue.length > 0) {
  const { name, directory } = queue.shift();
  let manifest;
  try {
    manifest = JSON.parse(await fs.readFile(path.join(directory, 'package.json'), 'utf8'));
  } catch {
    continue;
  }
  const dependencies = {
    ...(manifest.dependencies ?? {}),
    ...(manifest.peerDependencies ?? {}),
  };
  for (const [dependency, range] of Object.entries(dependencies)) {
    if (dependency.startsWith('@types/')) continue;
    const target = path.join(nextModules, dependency);
    try {
      await fs.access(target);
      await enqueuePackage(dependency, target);
      continue;
    } catch {
      // Copy the missing runtime dependency from the pnpm store.
    }
    const candidates = packageLocations.get(dependency) ?? [];
    if (candidates.length === 0) {
      console.warn(`No packaged copy found for ${name} -> ${dependency}@${range}`);
      continue;
    }
    const source = candidates[0];
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.cp(source, target, { recursive: true, dereference: true });
    console.log(`Copied ${dependency}@${range} for ${name}`);
    await enqueuePackage(dependency, target);
  }
}
