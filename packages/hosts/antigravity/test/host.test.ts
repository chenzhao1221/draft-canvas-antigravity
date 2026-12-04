import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyChangelog, DraftSessionController, hashText, parseChangelogFences, parseRewriteFences,
  type HostEvent,
} from '@draft-canvas/core';
import { AntigravityAdapter, CAPABILITIES, type AdapterOptions } from '../src/adapter';
import { McpTransport, type McpBridge } from '../src/mcpTransport';
import { DraftService } from '../src/mcp/service';
import { DEFAULT_SCOPE, HISTORY_PREFIX, STATE_URI, TOOLS, type SentInput } from '../src/protocol';

const input = { id: 'trip', title: 'Trip', body: 'Pack lightly.\nBring water.' };
const edited = 'Pack lightly.\nBring plenty of water.';
let dataDir: string;
let service: DraftService;
const cleanup: Array<() => Promise<void>> = [];

beforeEach(async () => {
  dataDir = mkdtempSync(join(tmpdir(), 'draft-canvas-unit-'));
  service = new DraftService(dataDir);
  await service.start();
});

afterEach(async () => {
  try {
    for (const close of cleanup.splice(0).reverse()) await close();
  } finally {
    rmSync(dataDir, { recursive: true, force: true });
  }
});

function harness(options: AdapterOptions & { allowResources?: boolean } = {}) {
  let inFlight = 0;
  let peak = 0;
  let scope = DEFAULT_SCOPE;
  const sent: string[] = [];
  const calls: string[] = [];
  const faults = { message: '', sent: 0, reads: false };
  const bridge: McpBridge = {
    async connect() {},
    scope: () => scope,
    async readResource(uri) {
      if (faults.reads) throw new Error('resource temporarily unavailable');
      if (options.allowResources === false) throw new Error('resources/read unsupported');
      if (uri === STATE_URI) return JSON.stringify(service.snapshot(scope));
      return JSON.stringify({ versions: service.history(decodeURIComponent(uri.slice(HISTORY_PREFIX.length)), scope) });
    },
    async sendUserMessage(text) {
      if (faults.message) throw new Error(faults.message);
      sent.push(text);
    },
    async callTool(name, args) {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      calls.push(name);
      try {
        await new Promise((resolve) => setTimeout(resolve, 2));
        switch (name) {
          case TOOLS.state:
            if (faults.reads) throw new Error('tool temporarily unavailable');
            return typeof args.historyId === 'string'
              ? { versions: service.history(args.historyId, String(args.scope)) }
              : service.snapshot(String(args.scope));
          case TOOLS.save:
            return await service.save({
              id: String(args.id), baseVersion: Number(args.baseVersion), text: String(args.text), rev: Number(args.rev),
            }, String(args.scope));
          case TOOLS.discard:
            return await service.discard(String(args.id), Number(args.rev), String(args.scope));
          case TOOLS.sent:
            if (faults.sent > 0) {
              faults.sent -= 1;
              throw new Error('journal unavailable');
            }
            const { scope: sentScope, ...record } = args as { scope: string } & SentInput;
            return await service.recordSent(record, sentScope);
          default:
            throw new Error(`Unexpected call: ${name}`);
        }
      } finally {
        inFlight -= 1;
      }
    },
  };
  const adapter = new AntigravityAdapter(new McpTransport(bridge), { pollMs: 8, ...options });
  cleanup.push(() => adapter.dispose());
  return { adapter, sent, calls, faults, peak: () => peak, moveTo: (value: string) => { scope = value; } };
}

describe('host-store', () => {
  it('publishes full versions, deduplicates and projects the latest body', async () => {
    await expect(service.publish(input)).resolves.toEqual({ id: input.id, title: input.title, version: 1, duplicate: false });
    await expect(service.publish({ id: input.id, body: edited })).resolves.toMatchObject({ version: 2, title: input.title });
    await expect(service.publish({ id: input.id, body: edited, title: 'Ignored title' })).resolves.toMatchObject({
      version: 2, duplicate: true, title: input.title,
    });
    expect(service.snapshot().drafts[0]).toMatchObject({ latestVersion: 2, latestHash: hashText(edited) });
    expect(service.history(input.id).map((item) => item.body)).toEqual([input.body, edited]);
    expect(readFileSync(join(dataDir, 'draft-canvas', 'scopes', 'default', 'drafts', 'current', 'trip.md'), 'utf8')).toBe(edited);
  });

  it('validates ids, title characters and byte limits', () => {
    const limited = new DraftService(dataDir, 3);
    for (const id of ['../away', 'x/y', '.', 'nul', 'a'.repeat(65)]) {
      expect(() => limited.publish({ id, body: 'ok' })).toThrow(/id/i);
    }
    expect(() => limited.publish({ id: 'ok', body: '中文' })).toThrow(/3-byte/);
    expect(() => limited.publish({ id: 'ok', body: 'ok', title: 'a'.repeat(201) })).toThrow(/200/);
  });

  it('serializes simultaneous publications across independent services', async () => {
    const other = new DraftService(dataDir);
    const publications = await Promise.all([
      service.publish(input),
      other.publish({ ...input, body: edited }),
      service.publish({ ...input, body: 'Third text.' }),
    ]);
    expect(publications.map((result) => result.version).sort()).toEqual([1, 2, 3]);
    expect(service.history(input.id)).toHaveLength(3);
  });

  it('guards against rev rollback including after discarding, and restores edits on restart', async () => {
    await service.publish(input);
    const change = { id: input.id, baseVersion: 1, text: edited, rev: 5 };
    const stored = await service.save(change);
    await expect(service.save(change)).resolves.toEqual(stored);
    await expect(service.save({ ...change, text: 'Old', rev: 4 })).rejects.toThrow(/Stale/);
    await expect(service.save({ ...change, text: 'Same rev conflict' })).rejects.toThrow(/Stale/);
    await expect(service.save({ ...change, rev: 6, baseVersion: 2 })).rejects.toThrow(/Base version/);
    const restarted = new DraftService(dataDir);
    await restarted.start();
    expect(restarted.snapshot().drafts[0]?.working).toEqual(stored);
    await restarted.discard(input.id, 7);
    await expect(service.save({ ...change, rev: 6 })).rejects.toThrow(/Stale/);
    expect(service.snapshot().drafts[0]).toMatchObject({ working: undefined, workingRev: 7 });
    await expect(service.save({ ...change, rev: 8 })).resolves.toMatchObject({ text: edited });
  });

  it('records a sent fence verbatim and returns the same journal index on retry', async () => {
    await service.publish(input);
    const entry = {
      id: input.id, kind: 'rewrite' as const, baseVersion: 1, text: 'draft text\r\n原样',
      sentAt: '2026-12-01T00:00:00.000Z',
    };
    const result = await service.recordSent(entry);
    expect(result).toEqual({ index: 0, record: { ...entry, textHash: hashText(entry.text) } });
    expect(await new DraftService(dataDir).recordSent(entry)).toEqual(result);
    expect(service.snapshot().sent).toEqual([result.record]);
  });
});

describe('Antigravity adapter', () => {
  it('reports the PRD capability table and rejects composer injection', async () => {
    const { adapter } = harness();
    expect(adapter.info).toMatchObject({ displayName: 'Antigravity', interfaceVersion: '1' });
    await adapter.connect();
    expect(adapter.capabilities).toEqual(CAPABILITIES);
    expect(adapter.sendFidelity).toBe('context-only');
    await expect(adapter.injectNextTurn()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('falls back to app tools and emits each new version exactly once', async () => {
    const { adapter, calls } = harness({ allowResources: false });
    await adapter.connect();
    const events: HostEvent[] = [];
    adapter.subscribe((event) => events.push(event));
    await service.publish(input);
    await service.publish({ ...input, body: edited });
    const versions = () => events.filter((event) => event.type === 'assistant_done');
    await vi.waitFor(() => expect(versions().map((event) => event.message.id)).toEqual(['default:v:trip:1', 'default:v:trip:2']));
    const { adapter: reopened } = harness();
    await reopened.connect();
    const history = await adapter.getHistory(DEFAULT_SCOPE);
    expect(history.completeness).toBe('window');
    expect(history.messages.map((message) => message.id)).toEqual(['default:v:trip:1', 'default:v:trip:2']);
    expect(await reopened.getHistory(DEFAULT_SCOPE)).toEqual(history);
    await vi.waitFor(() => expect(calls.filter((name) => name === TOOLS.state).length).toBeGreaterThan(5));
    expect(versions()).toHaveLength(2);
  });

  it('emits reset on a scope change and on a cleared journal, then recovers from read errors', async () => {
    const scope = `conversation-${'a'.repeat(64)}`;
    await service.publish(input);
    await service.publish({ ...input, id: 'scoped' }, scope);
    const { adapter, moveTo, faults } = harness();
    await adapter.connect();
    const events: HostEvent[] = [];
    adapter.subscribe((event) => events.push(event));
    moveTo(scope);
    await vi.waitFor(() => expect(events).toContainEqual({ type: 'session_changed', session: { sessionId: scope } }));
    expect(events).toContainEqual({ type: 'history_reset', sessionId: DEFAULT_SCOPE });
    expect((await adapter.getHistory(scope)).messages[0].id).toBe(`${scope}:v:scoped:1`);
    rmSync(join(dataDir, 'draft-canvas', 'scopes', scope, 'history.jsonl'));
    await vi.waitFor(() => expect(events).toContainEqual({ type: 'history_reset', sessionId: scope }));
    faults.reads = true;
    await vi.waitFor(() => expect(events).toContainEqual({ type: 'connection', state: 'reconnecting' }));
    faults.reads = false;
    await vi.waitFor(() => expect(events.at(-1)).toEqual({ type: 'connection', state: 'connected' }));
  });

  it('restores hand edits, sends a changelog and rewrite, and retains all published versions', async () => {
    await service.publish(input);
    const first = harness();
    const authoring = new DraftSessionController({ adapter: first.adapter, saveDebounceMs: 5 });
    cleanup.push(() => authoring.dispose());
    await authoring.start();
    expect(authoring.edit(input.id, edited)).toBe(true);
    await authoring.flush();
    await authoring.dispose();

    const { adapter, sent } = harness();
    const controller = new DraftSessionController({ adapter });
    cleanup.push(() => controller.dispose());
    await controller.start();
    const draft = () => controller.getSnapshot().drafts[0];
    expect(draft().workingCopy?.text).toBe(edited);
    expect((await controller.sendAll({ comments: [] })).status).toBe('sent');
    const change = parseChangelogFences(sent[0])[0];
    expect(applyChangelog(input.body, change.blocks)).toBe(edited);
    expect(draft().status).toBe('sent');
    await service.publish({ id: input.id, body: edited });
    await vi.waitFor(() => expect(draft().versions.map(({ body }) => body)).toEqual([input.body, edited]));

    const range = { startLine: 1, startOffset: 0, endLine: 1, endOffset: 13 };
    expect((await controller.sendRewrite({ draftId: input.id, range, instruction: 'Make it specific.' })).status).toBe('sent');
    expect(parseRewriteFences(sent[1])[0]).toMatchObject({ id: input.id, rev: 2, selection: 'Pack lightly.' });
    await service.publish({ id: input.id, body: 'Pack one bag.\nBring plenty of water.' });
    await vi.waitFor(() => expect(draft().versions).toHaveLength(3));
    expect(controller.openReview(input.id)).toBe(true);
    expect(draft().review).toBeDefined();
    const messages = (await adapter.getHistory(DEFAULT_SCOPE)).messages;
    expect(messages.filter((message) => message.role === 'user').map((message) => message.text)).toEqual(sent);
    expect(messages.map((message) => message.createdAt)).toEqual(messages.map((message) => message.createdAt).sort());
  });

  it('surfaces send errors and retries only the journal write after a delivered message', async () => {
    const onSendFailure = vi.fn();
    const onRecordFailure = vi.fn();
    await service.publish(input);
    const { adapter, sent, faults } = harness({ onSendFailure, onRecordFailure });
    await adapter.connect();
    const events: HostEvent[] = [];
    adapter.subscribe((event) => events.push(event));
    const fence = '\x60\x60\x60draft-rewrite id="trip" rev="1" start_line="1" end_line="1" start_offset="0" end_offset="4"\nPack\n\x60\x60\x60\n\nRewrite.';
    faults.message = '429 host rejected message';
    await expect(adapter.sendNow(DEFAULT_SCOPE, fence)).rejects.toThrow(faults.message);
    expect(onSendFailure).toHaveBeenCalledExactlyOnceWith(fence, faults.message);
    expect(sent).toEqual([]);
    expect(service.snapshot().sent).toEqual([]);
    faults.message = '';
    faults.sent = 1;
    await expect(adapter.sendNow(DEFAULT_SCOPE, fence)).resolves.toEqual({ ok: true, fidelity: 'context-only' });
    expect(onRecordFailure).toHaveBeenCalledWith('journal unavailable');
    await vi.waitFor(() => expect(service.snapshot().sent).toHaveLength(1));
    expect(sent).toEqual([fence]);
    expect(events.filter((event) => event.type === 'user_message')).toHaveLength(1);
  });

  it('coalesces rapid editing and keeps poll and save calls at one in flight', async () => {
    await service.publish(input);
    const { adapter, peak } = harness({ allowResources: false });
    const controller = new DraftSessionController({ adapter, saveDebounceMs: 10 });
    cleanup.push(() => controller.dispose());
    await controller.start();
    for (let index = 1; index <= 40; index++) {
      expect(controller.edit(input.id, `Quote ${index}`)).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    await controller.flush();
    await vi.waitFor(() => expect(service.snapshot().drafts[0]?.working?.text).toBe('Quote 40'));
    expect(peak()).toBe(1);
  });
});
