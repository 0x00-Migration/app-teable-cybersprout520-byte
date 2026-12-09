import { promises as fs } from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? '.');
const store = path.join(root, 'node_modules', '.pnpm');
const modules = path.join(root, 'node_modules');
const entries = await fs.readdir(store, { withFileTypes: true });

for (const entry of entries) {
  if (!entry.isDirectory() || !entry.name.includes('@')) continue;
  const encoded = entry.name;
  const packageName = encoded.startsWith('@')
    ? encoded.slice(0, encoded.indexOf('@', 1)).replace('+', '/')
    : encoded.slice(0, encoded.indexOf('@'));
  const source = path.join(store, encoded, 'node_modules', packageName);
  if (!await fs.access(source).then(() => true, () => false)) continue;
  const target = path.join(modules, packageName);
  await fs.mkdir(path.dirname(target), { recursive: true });
  if (await fs.access(target).then(() => true, () => false)) continue;
  const relative = path.relative(path.dirname(target), source);
  await fs.symlink(relative, target, 'dir');
}
