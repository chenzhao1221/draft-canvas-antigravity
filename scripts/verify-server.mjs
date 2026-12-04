import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { JSDOM, requestInterceptor, VirtualConsole } from 'jsdom';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { EditorView } from '@codemirror/view';
import { HISTORY_PREFIX, OPEN_HINT, PANEL_MIME, PANEL_URI, STATE_URI, TOOLS, VERSION } from '../packages/hosts/antigravity/dist/protocol.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const core = await build({
  entryPoints: [join(root, 'packages', 'core', 'src', 'index.ts')],
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const { applyChangelog, hashText, parseChangelogFences, parseDraftFences, parseRewriteFences } =
  await import(`data:text/javascript;base64,${Buffer.from(core.outputFiles[0].contents).toString('base64')}`);
const plugin = join(root, 'dist', 'plugin', 'draft-canvas');
const server = join(plugin, 'bin', 'server.mjs');
const data = mkdtempSync(join(tmpdir(), 'draft-canvas-verify-'));
const shotId = 'verify-shots';
const shotValue = '看 🚀 飞起来';
const shotBody = [
  '## S01 · 00:00-00:10',
  '- 口播：第一句',
  '- 隐喻：发射台',
  '- 画面：' + shotValue,
  '',
  '## S02 · 00:10-00:20',
  '- 口播：第二句',
].join('\n');
const cleanEnv = { ...process.env };
for (const name of ['DRAFT_CANVAS_DATA_DIR', 'DRAFT_CANVAS_BODY_BYTES', 'DRAFT_CANVAS_ENABLE_QUEUE']) delete cleanEnv[name];

async function withServer(run) {
  const transport = new StdioClientTransport({
    command: process.execPath, args: [server, '--data-dir', data],
    cwd: data, env: cleanEnv, stderr: 'pipe',
  });
  const client = new Client({ name: 'draft-canvas-verify', version: '1.0.0' });
  let stderr = '';
  transport.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
  try {
    await client.connect(transport, { timeout: 10_000 });
    assert.equal(client.getServerVersion()?.name, 'draft-canvas');
    assert.equal(client.getServerVersion()?.version, VERSION);
    await run(client);
  } catch (error) {
    if (stderr) console.error(stderr);
    throw error;
  } finally {
    const pid = transport.pid;
    await client.close();
    if (pid !== null) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
  }
}

async function call(client, name, args) {
  const result = await client.callTool({ name, arguments: args });
  assert.equal(result.isError, undefined, JSON.stringify(result.content));
  assert.ok(result.content.some((item) => item.type === 'text'));
  return result.structuredContent;
}

async function read(client, uri) {
  return (await client.readResource({ uri })).contents[0];
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

async function checkPanel(html, client, { reopen = false } = {}) {
  const requests = [];
  const errors = [];
  const chat = [];
  let rejectMessage = true;
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error.message));
  const dom = new JSDOM(html, {
    url: 'https://draft-canvas.invalid/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    resources: {
      interceptors: [requestInterceptor((request) => {
        requests.push(request.url);
        return new Response(null, { status: 403 });
      })],
    },
    virtualConsole,
    beforeParse(window) {
      window.fetch = async (url) => {
        requests.push(String(url));
        throw new Error('Unexpected fetch');
      };
      window.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
      window.Range.prototype.getClientRects = () => [];
      window.Range.prototype.getBoundingClientRect = () => new window.DOMRect();
      window.postMessage = ({ method, id, params }) => {
        if (id === undefined) return;
        const request = async () => {
          if (method === 'ui/initialize') {
            return {
              protocolVersion: params.protocolVersion,
              hostInfo: { name: 'Draft Canvas test host', version: '1.0.0' },
              hostCapabilities: { serverTools: {}, serverResources: {}, message: { text: {} } },
              hostContext: { locale: 'zh-CN', theme: 'light' },
            };
          }
          if (method === 'resources/read') return client.readResource(params);
          if (method === 'tools/call') return client.callTool(params);
          if (method === 'ui/message') {
            assert.equal(params.role, 'user');
            const text = params.content[0].text;
            if (rejectMessage) return { isError: true, message: 'Simulated host refusal' };
            chat.push(text);
            const change = parseChangelogFences(text)[0];
            const rewrite = parseRewriteFences(text)[0];
            const id = (change ?? rewrite).id;
            const { versions } = JSON.parse((await read(client, `${HISTORY_PREFIX}${id}`)).text);
            const latest = versions.at(-1);
            const body = change
              ? applyChangelog(latest.body, change.blocks)
              : latest.body.replace(rewrite.selection, '这里改写了');
            await call(client, TOOLS.publish, { id, body, type: latest.type });
            return {};
          }
          throw new Error(`Unexpected app request: ${method}`);
        };
        function respond(response) {
          window.dispatchEvent(new window.MessageEvent('message', {
            data: { jsonrpc: '2.0', id, ...response }, source: window,
          }));
        }
        void request().then((result) => respond({ result }), (error) => respond({
          error: { code: -32603, message: error.message },
        }));
      };
    },
  });
  try {
    const window = dom.window;
    const document = window.document;
    const element = (id) => document.querySelector(`[data-testid="${id}"]`);
    const button = (label) => [...document.querySelectorAll('button')].find((item) => item.textContent === label);
    async function waitFor(predicate, description) {
      const end = Date.now() + 5_000;
      while (!(await predicate())) {
        assert.ok(Date.now() < end, `${description}\n${document.querySelector('.dc-scroll')?.textContent.slice(0, 350)}`);
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
    const readState = async () => JSON.parse((await read(client, STATE_URI)).text);
    const editor = () => EditorView.findFromDOM(document.querySelector('.cm-editor'));
    const panel = () => element('draft-canvas-panel');
    const sound = () => element('sound-toggle');
    function focusDraft(id) {
      window.dispatchEvent(new window.MessageEvent('message', {
        source: window,
        data: { jsonrpc: '2.0', method: 'ui/notifications/tool-input', params: { arguments: { id } } },
      }));
    }
    async function addComment(instruction) {
      await waitFor(() => element('comment-float'), 'Floating comment popover');
      const comment = element('comment-popover').querySelector('textarea');
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(comment, instruction);
      comment.dispatchEvent(new window.Event('input', { bubbles: true }));
      const add = element('comment-popover').querySelector('button');
      await waitFor(() => !add.disabled, 'Rewrite instruction entry');
      add.click();
      await waitFor(() => element('comment-list'), 'Selection added to send summary');
    }
    assert.equal(document.querySelectorAll('script[src], link[href], img[src], iframe[src]').length, 0);
    if (reopen) {
      await waitFor(() => element('shot-list'), 'Shot panel after server restart');
      assert.equal(panel().dataset.dcTheme, 'paper');
      assert.equal(sound().getAttribute('aria-pressed'), 'true');
      assert.match(element('shot-list').textContent, /这里改写了/);
      assert.deepEqual(requests, []);
      assert.deepEqual(errors, []);
      return;
    }
    await waitFor(() => element('version-label') && document.querySelector('.cm-editor'), 'Panel mounting');
    assert.equal(editor().state.doc.toString(), '我的第二版');
    document.querySelector('button[aria-label="上一个版本"]').click();
    await waitFor(() => element('version-label').textContent.startsWith('第 1'), 'Previous version');
    document.querySelector('button[aria-label="下一个版本"]').click();
    await waitFor(() => element('version-label').textContent.startsWith('第 2'), 'Latest version');
    button('对比').click();
    await waitFor(() => element('merge-compare'), 'Version comparison');
    button('关闭对比').click();
    await waitFor(() => !element('merge-compare'), 'Close comparison');

    const edited = '我的第二版\n加了一行';
    const view = editor();
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: edited } });
    await waitFor(async () => (await readState()).drafts[0].working?.text === edited, 'Debounced save');

    const sendButton = () => element('send-button');
    assert.match(sendButton().textContent, /直接发给 AI/);
    sendButton().click();
    await waitFor(() => button('复制围栏到剪贴板'), 'Copy fallback after send refusal');
    button('复制围栏到剪贴板').click();
    await waitFor(() => document.querySelector('.send-error textarea'), 'Copy fallback with no clipboard');
    const fallbackText = document.querySelector('.send-error textarea').value;
    assert.equal(parseChangelogFences(fallbackText).length, 1);
    assert.equal((await readState()).drafts[0].working.text, edited);
    assert.equal((await readState()).sent.length, 1);
    rejectMessage = false;
    await waitFor(() => !sendButton().disabled, 'Send enabled after refusal');
    sendButton().click();
    await waitFor(() => element('version-label').textContent.startsWith('第 3'), 'Published changelog as v3');
    assert.equal(chat[0], fallbackText);
    assert.equal(editor().state.doc.toString(), edited);

    const current = editor();
    current.dispatch({ selection: { anchor: 0, head: 5 } });
    current.contentDOM.dispatchEvent(new window.MouseEvent('mouseup', { bubbles: true }));
    await addComment('换一个说法。');
    await waitFor(() => !sendButton().disabled, 'Selection added to send summary');
    sendButton().click();
    await waitFor(() => element('version-label').textContent.startsWith('第 4'), 'Published rewrite as v4');
    assert.equal(parseRewriteFences(chat[1])[0].instruction, '换一个说法。');
    assert.equal(editor().state.doc.toString(), '这里改写了\n加了一行');
    const last = await readState();
    assert.deepEqual(last.sent.slice(1).map((entry) => entry.text), chat);
    await waitFor(() => button('审阅修改'), 'Review control');
    button('审阅修改').click();
    await waitFor(() => element('review-view'), 'Review hunks');
    button('取消').click();
    await waitFor(() => !element('review-view'), 'Close review');

    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log('B9: bundled panel passed edit, direct send, copy fallback, rewrite, pager, compare and review over a simulated App host, with zero network requests.');

    assert.equal(panel().dataset.dcTheme, 'blue');
    assert.equal(sound().getAttribute('aria-pressed'), 'false');
    element('theme-paper').click();
    sound().click();
    await waitFor(async () => {
      const preferences = await call(client, TOOLS.preferences, {});
      return preferences.theme === 'paper' && preferences.sound === true;
    }, 'Theme and sound saved by panel');

    const shots = { id: shotId, body: shotBody, title: '验证分镜' };
    assert.equal((await call(client, TOOLS.publish, shots)).version, 1);
    const typedShots = { ...shots, type: 'shot-list' };
    assert.equal((await call(client, TOOLS.publish, typedShots)).version, 2);
    assert.deepEqual(await call(client, TOOLS.publish, typedShots), {
      id: shotId, title: shots.title, type: 'shot-list', version: 2, duplicate: true,
    });
    await waitFor(() => element('shot-list'), 'New shot draft visible');
    focusDraft('verify');
    await waitFor(() => document.querySelector('.cm-editor') && element('version-label').textContent.startsWith('第 4'), 'Earlier draft focused through MCP App tool input');
    focusDraft(shotId);
    await waitFor(() => element('shot-list'), 'Typed draft focused through MCP App tool input');
    assert.equal(document.querySelectorAll('[data-testid="shot-card"]').length, 2);
    assert.equal(document.querySelectorAll('[data-testid="shot-missing"]').length, 2);

    document.querySelector('button[aria-label="上一个版本"]').click();
    await waitFor(() => element('version-label').textContent.startsWith('第 1') && document.querySelector('.cm-editor'), 'Untyped version stays in source');
    assert.equal(editor().state.doc.toString(), shotBody);
    assert.equal(element('shot-list'), null);
    document.querySelector('button[aria-label="下一个版本"]').click();
    await waitFor(() => element('shot-list'), 'Typed version restored');
    button('源码').click();
    await waitFor(() => document.querySelector('.cm-editor'), 'Switch to shot-list source');
    assert.equal(editor().state.doc.toString(), shotBody);
    button('卡片').click();
    await waitFor(() => element('shot-list'), 'Switch back to cards');
    const visual = element('shot-tall');
    visual.querySelector('[data-cell-value]').click();
    await addComment('换一个画面。');
    await waitFor(() => !sendButton().disabled, 'Shot comment ready to send');
    sendButton().click();
    await waitFor(() => element('version-label').textContent.startsWith('第 3') && element('shot-list')?.textContent.includes('这里改写了'), 'Shot-list rewrite published as cards');
    const shotRewrite = parseRewriteFences(chat[2])[0];
    assert.deepEqual(shotRewrite, {
      ...shotRewrite, id: shotId, rev: 2, startLine: 4, endLine: 4, startOffset: 5,
      endOffset: 5 + Array.from(shotValue).length, selection: shotValue, instruction: '换一个画面。',
    });
    const invalidType = await client.callTool({ name: TOOLS.publish, arguments: { ...shots, type: 'SHOT LIST' } });
    assert.equal(invalidType.isError, true);
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    console.log('B10: typed publications, source toggle, cell comment with code-point coordinates, send and panel settings passed.');
  } finally {
    dom.window.close();
  }
}

try {
  let snapshot;
  await withServer(async (client) => {
    const tools = (await client.listTools()).tools;
    assert.equal(tools.length, 7);
    const open = tools.find((item) => item.name === TOOLS.open);
    assert.equal(open._meta.ui.resourceUri, PANEL_URI);
    assert.deepEqual(open._meta['com.google.antigravity/ui'].entrypoints, [{ type: 'aux_pane', title: 'Draft Canvas' }]);
    assert.equal(tools.find((item) => item.name === TOOLS.publish)._meta?.ui, undefined);
    for (const name of [TOOLS.state, TOOLS.save, TOOLS.discard, TOOLS.sent, TOOLS.preferences]) {
      assert.deepEqual(tools.find((item) => item.name === name)._meta.ui.visibility, ['app']);
    }
    const resources = (await client.listResources()).resources;
    assert.equal(resources.find((item) => item.uri === PANEL_URI).mimeType, PANEL_MIME);
    const panel = await read(client, PANEL_URI);
    const html = readFileSync(join(plugin, 'ui', 'app.html'), 'utf8');
    assert.equal(panel.mimeType, PANEL_MIME);
    assert.equal(panel.text, html);
    const args = { id: 'verify', title: '验证稿' };
    assert.equal((await call(client, TOOLS.publish, { ...args, body: '第一版' })).version, 1);
    assert.equal((await call(client, TOOLS.publish, { ...args, body: '第二版' })).version, 2);
    assert.deepEqual(await call(client, TOOLS.publish, { ...args, body: '第二版' }), { ...args, version: 2, duplicate: true });
    const invalid = await client.callTool({ name: TOOLS.publish, arguments: { ...args, id: '../outside', body: 'x' } });
    assert.equal(invalid.isError, true);
    const missing = await client.callTool({ name: TOOLS.publish, arguments: { id: 'verify' } });
    assert.equal(missing.isError, true);
    const opened = await call(client, TOOLS.open, { id: args.id });
    assert.equal(opened.id, args.id);
    assert.equal(opened.openHint, OPEN_HINT);
    await call(client, TOOLS.save, { id: args.id, baseVersion: 2, rev: 1, text: '我的第二版' });
    const sent = await call(client, TOOLS.sent, {
      id: args.id, kind: 'changelog', baseVersion: 2, text: '记录测试', sentAt: new Date().toISOString(),
    });
    assert.equal(sent.record.textHash, hashText('记录测试'));
    snapshot = JSON.parse((await read(client, STATE_URI)).text);
    assert.equal(snapshot.drafts[0].latestVersion, 2);
    assert.equal(snapshot.drafts[0].latestHash, hashText('第二版'));
    assert.equal(snapshot.drafts[0].working.text, '我的第二版');
    assert.deepEqual(await call(client, TOOLS.state, {}), snapshot);
    const historyUri = `${HISTORY_PREFIX}${args.id}`;
    const history = JSON.parse((await read(client, historyUri)).text);
    assert.deepEqual(history.versions.map((item) => item.body), ['第一版', '第二版']);
    assert.deepEqual(await call(client, TOOLS.state, { historyId: args.id }), history);
    const scope = join(data, 'draft-canvas', 'scopes', 'default');
    assert.equal(readFileSync(join(scope, 'drafts', 'current', 'verify.md'), 'utf8'), '第二版');
    await checkPanel(html, client);
    const latest = JSON.parse((await read(client, STATE_URI)).text).drafts[0];
    await call(client, TOOLS.save, { id: args.id, baseVersion: 4, rev: (latest.workingRev ?? 0) + 1, text: '重启前手改' });
    snapshot = JSON.parse((await read(client, STATE_URI)).text);
    assert.equal(snapshot.drafts[0].working.text, '重启前手改');
  });
  await withServer(async (client) => {
    assert.deepEqual(JSON.parse((await read(client, STATE_URI)).text), snapshot);
    const persisted = JSON.parse((await read(client, `${HISTORY_PREFIX}${shotId}`)).text);
    assert.deepEqual(persisted.versions.map((record) => record.type), [undefined, 'shot-list', 'shot-list']);
    assert.deepEqual(await call(client, TOOLS.preferences, {}), { theme: 'paper', sound: true });
    await checkPanel((await read(client, PANEL_URI)).text, client, { reopen: true });
  });
  console.log('B5: tools, resources, publication, duplicate detection, working and sent reload, and restored shot cards and preferences passed.');

  const missing = spawnSync(process.execPath, [server], { cwd: data, env: cleanEnv, encoding: 'utf8', windowsHide: true });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--data-dir/);
  const unwritable = spawnSync(process.execPath, [server, '--data-dir', server], {
    cwd: data, env: cleanEnv, encoding: 'utf8', windowsHide: true,
  });
  assert.equal(unwritable.status, 1);
  assert.match(unwritable.stderr, /failed to start/);
  console.log('B6: absent and unwritable data directories fail at startup.');

  const manifest = JSON.parse(readFileSync(join(plugin, 'plugin.json'), 'utf8'));
  assert.equal(manifest.name, 'draft-canvas');
  assert.equal(manifest.displayName, 'Draft Canvas');
  assert.equal(manifest.version, VERSION);
  const mcp = JSON.parse(readFileSync(join(plugin, 'mcp_config.json'), 'utf8'));
  assert.deepEqual(mcp, { mcpServers: { 'draft-canvas': { command: 'node', args: ['${PLUGIN_ROOT}/bin/server.mjs', '--data-dir', '${PLUGIN_DATA}'] } } });
  for (const path of files(plugin)) assert.doesNotMatch(readFileSync(path, 'utf8'), /[A-Z]:\\+Users\\|\/Users\/|\.workbuddy/i, path);
  const source = files(join(root, 'packages', 'ui', 'src')).concat(files(join(root, 'packages', 'hosts', 'antigravity', 'src')));
  for (const path of source) assert.doesNotMatch(readFileSync(path, 'utf8'), /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bdocument\.cookie\b/, path);
  const bytes = readFileSync(join(plugin, 'ui', 'app.html')).byteLength;
  assert.ok(bytes < 10 * 1024 * 1024);
  console.log(`B7–B9: manifest, scope of paths, storage API lint and single-file HTML (${bytes} bytes) passed.`);
  if (bytes > 256 * 1024) console.warn('Panel HTML exceeds 256 KiB. Desktop mounting remains a separate check.');

  const skill = readFileSync(join(plugin, 'skills', 'draft-fence', 'SKILL.md'), 'utf8');
  for (const word of ['draft_canvas_publish', 'draft_canvas_open', 'Open in side pane', '全文']) assert.ok(skill.includes(word));
  assert.equal(parseDraftFences(skill).length, 1);
  assert.equal(parseChangelogFences(skill).length, 1);
  assert.equal(parseRewriteFences(skill).length, 1);
  const shotSkill = readFileSync(join(plugin, 'skills', 'shot-list', 'SKILL.md'), 'utf8');
  for (const word of ['draft_canvas_publish', 'draft_canvas_open', 'vibe-knowledge-film']) assert.ok(shotSkill.includes(word));
  const shotCodeBlock = /^````text\r?\n([\s\S]*?)\r?\n````$/m.exec(shotSkill)?.[1];
  assert.ok(shotCodeBlock, 'Shot-list skill contains a fenced source example');
  const shotExample = parseDraftFences(shotCodeBlock).find((fence) => fence.type === 'shot-list');
  assert.match(shotExample?.body, /^## S01/);
  console.log('B11: packaged draft-fence and shot-list skills and fence examples passed.');
} finally {
  rmSync(data, { recursive: true, force: true });
}
