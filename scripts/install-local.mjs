import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../dist/plugin/draft-canvas/', import.meta.url));
const destination = join(homedir(), '.gemini', 'config', 'plugins', 'draft-canvas');
const force = process.argv.slice(2).includes('--force');

function files(root, relative = '') {
  return readdirSync(join(root, relative), { withFileTypes: true }).flatMap((entry) => {
    const path = join(relative, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Linked path cannot be installed: ${join(root, path)}`);
    return entry.isDirectory() ? files(root, path) : [path];
  });
}

function checkDestination(path) {
  try {
    if (lstatSync(path).isSymbolicLink()) throw new Error(`Destination is a link: ${path}`);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

try {
  if (!existsSync(join(source, 'bin', 'server.mjs'))) throw new Error('Run npm run package:agy first.');
  const manifest = files(source);
  console.log(`Install destination: ${destination}`);
  if (existsSync(destination)) {
    for (const relative of manifest.filter((path) => existsSync(join(destination, path)))) {
      console.log(`  overwrite ${join(destination, relative)}`);
    }
    if (!force) throw new Error('Destination already exists. Use npm run install:local -- --force to overwrite these files.');
  }
  for (let folder = destination; folder !== homedir(); folder = dirname(folder)) checkDestination(folder);
  for (const relative of manifest) {
    for (let path = join(destination, relative); path !== destination; path = dirname(path)) checkDestination(path);
  }
  for (const relative of manifest) {
    const target = join(destination, relative);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(source, relative), target, { force, errorOnExist: true });
  }
  console.log(`Installed ${manifest.length} files.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
