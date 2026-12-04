import { formatDraftFence, hashText, parseDraftFences, type Message } from '@draft-canvas/core';
import {
  runConformanceSuite, type ConformanceDriver, type ConformanceSetup,
} from '../../../core/test/conformance/harness';
import { loadChangelogCases, loadRewriteCases } from '../../../core/test/support/fixtures';
import { AntigravityAdapter } from '../src/adapter';
import { McpTransport } from '../src/mcpTransport';
import { TOOLS, VERSION, type SentRecord, type StateSnapshot, type VersionRecord } from '../src/protocol';

const date = '2026-01-01T00:00:00.000Z';
const fixtureScope = 'conformance-session';
const fixtureBody = 'A published draft.';
const fixtureMessage: Message = {
  id: `${fixtureScope}:v:fixture:1`, sessionId: fixtureScope, role: 'assistant', createdAt: date, complete: true,
  text: formatDraftFence({ id: 'fixture', body: fixtureBody }),
};

runConformanceSuite({
  name: 'Antigravity host-store',
  transcripts: [{
    name: 'one publication',
    sessionId: fixtureScope,
    messages: [fixtureMessage],
    completeness: 'window',
    expectedDraftOrder: ['fixture'],
    expectedUnclosed: [],
    expectedVersions: [{
      draftId: 'fixture',
      versions: [{ n: 1, sourceMessageId: fixtureMessage.id, body: fixtureBody, fenceIndex: 0, lang: 'markdown' }],
    }],
  }],
  changelogCases: loadChangelogCases(),
  rewriteCases: loadRewriteCases(),
  create(setup: ConformanceSetup = {}) {
    const scope = setup.sessionId ?? fixtureScope;
    const versions = new Map<string, VersionRecord[]>();
    const sent: SentRecord[] = [];
    const sourceIds = new Set<string>();
    let dropNextRead = false;
    function publish(message: Message): void {
      if (sourceIds.has(message.id)) return;
      sourceIds.add(message.id);
      for (const { id, body, title, closed } of parseDraftFences(message.text)) {
        if (!closed) continue;
        const list = versions.get(id) ?? [];
        list.push({ id, title, body, version: list.length + 1, publishedAt: message.createdAt, hash: hashText(body) });
        versions.set(id, list);
      }
    }
    function snapshot(): StateSnapshot {
      if (dropNextRead) {
        dropNextRead = false;
        throw new Error('Simulated host disconnect');
      }
      return {
        schema: 1, scope, serverVersion: VERSION, updatedAt: date, sent: [...sent],
        queueEnabled: setup.capabilities?.canSendNow === false,
        drafts: [...versions.values()].map((list) => {
          const last = list[list.length - 1];
          return { id: last.id, title: last.title, latestVersion: last.version, latestHash: last.hash, publishedAt: last.publishedAt };
        }),
      };
    }
    for (const message of setup.messages ?? []) publish(message);
    const transport = new McpTransport({
      scope: () => scope,
      async connect() {},
      async readResource() { throw new Error('resources unsupported'); },
      async sendUserMessage() {},
      async callTool(name, args) {
        if (name === TOOLS.state) {
          return typeof args.historyId === 'string' ? { versions: versions.get(args.historyId) ?? [] } : snapshot();
        }
        if (name === TOOLS.sent) {
          const { scope: _scope, ...entry } = args;
          const record = { ...entry, textHash: hashText(String(args.text)) } as SentRecord;
          sent.push(record);
          return { index: sent.length - 1, record };
        }
        return {};
      },
    });
    const driver: ConformanceDriver = {
      assistantChunks() {},
      assistantDone: publish,
      userMessage() {},
      connection(state) { if (state === 'reconnecting') dropNextRead = true; },
      historyReset() { versions.clear(); },
      setHistory(_, messages) {
        versions.clear();
        sourceIds.clear();
        messages.forEach(publish);
      },
    };
    return { adapter: new AntigravityAdapter(transport, { pollMs: 6 }), driver };
  },
});
