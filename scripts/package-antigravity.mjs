import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = join(root, 'packages', 'hosts', 'antigravity');
const out = join(root, 'dist', 'plugin', 'draft-canvas');
const shared = { bundle: true, legalComments: 'inline', sourcemap: false };

execFileSync(process.execPath, [join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '-b'], {
  cwd: root, stdio: 'inherit', windowsHide: true,
});

const [server, panel] = await Promise.all([
  build({
    ...shared,
    entryPoints: [join(host, 'src', 'server', 'main.ts')],
    platform: 'node',
    format: 'esm',
    target: 'node20',
    write: false,
    banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
  }),
  build({
    ...shared,
    entryPoints: [join(host, 'src', 'mcpPanel.tsx')],
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    jsx: 'automatic',
    minify: true,
    write: false,
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
]);

const script = panel.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const template = readFileSync(join(host, 'panel', 'index.html'), 'utf8');
const html = template.replace('<!-- PANEL_SCRIPT -->', () => `<script>${script}</script>`);
const bytes = Buffer.byteLength(html);
console.log(`ui/app.html: ${bytes} bytes`);
if (bytes >= 10 * 1024 * 1024) throw new Error('Panel HTML must be smaller than 10 MiB.');
if (bytes > 256 * 1024) console.warn('Panel HTML exceeds 256 KiB. Check loading in Antigravity (C6).');

mkdirSync(join(out, 'bin'), { recursive: true });
mkdirSync(join(out, 'ui'), { recursive: true });
mkdirSync(join(out, 'skills'), { recursive: true });
writeFileSync(join(out, 'bin', 'server.mjs'), server.outputFiles[0].contents);
writeFileSync(join(out, 'ui', 'app.html'), html, 'utf8');
for (const name of ['plugin.json', 'mcp_config.json']) cpSync(join(host, 'plugin', name), join(out, name));
for (const name of ['draft-fence', 'shot-list']) {
  cpSync(join(host, 'skill', name), join(out, 'skills', name), { recursive: true });
}
for (const name of ['LICENSE', 'NOTICE']) cpSync(join(root, name), join(out, name));
console.log('Built dist/plugin/draft-canvas/');
