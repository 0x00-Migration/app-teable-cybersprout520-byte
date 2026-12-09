import { promises as fs } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const template = path.resolve(process.argv[3] ?? 'scripts/pnpm-workspace.yaml');
const files = [];

async function walk(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.name === 'package.json') files.push(file);
  }
}

await walk(root);
const names = new Set();
for (const file of files) {
  const manifest = JSON.parse(await fs.readFile(file, 'utf8'));
  if (manifest.name) names.add(manifest.name);
}

for (const file of files) {
  const manifest = JSON.parse(await fs.readFile(file, 'utf8'));
  delete manifest.packageManager;
  delete manifest.devDependencies;
  for (const key of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    if (!manifest[key]) continue;
    for (const [name, version] of Object.entries(manifest[key])) {
      if (version.startsWith('workspace:') && !names.has(name)) delete manifest[key][name];
    }
  }
  await fs.writeFile(file, `${JSON.stringify(manifest, null, 2)}\n`);
}

const rootManifest = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
const workspace = await fs.readFile(template, 'utf8');
const settings = workspace.slice(workspace.indexOf('engineStrict:')).split('patchedDependencies:')[0];
const packages = rootManifest.workspaces
  .filter((entry) => entry !== '!community/packages/db-main-prisma')
  .map((entry) => `  - ${JSON.stringify(entry)}`)
  .join('\n');
await fs.writeFile(path.join(root, 'pnpm-workspace.yaml'), `packages:\n${packages}\n${settings}`);
