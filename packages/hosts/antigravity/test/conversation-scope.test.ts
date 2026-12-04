import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { CONVERSATION_META_KEY, conversationIdOf, createServer } from '../src/mcp/server';
import { DraftService } from '../src/mcp/service';
import { DEFAULT_SCOPE, STATE_URI, TOOLS, type StateSnapshot } from '../src/protocol';
import { safeScope } from '../src/server/paths';

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function connect(): Promise<{ client: Client; service: DraftService }> {
  const dataDir = mkdtempSync(join(tmpdir(), 'dc-scope-'));
  dirs.push(dataDir);
  const service = new DraftService(dataDir);
  await service.start();
  const server = createServer(service, '<html></html>');
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '1' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return { client, service };
}

const meta = (conversation: string) => ({ [CONVERSATION_META_KEY]: conversation });

async function state(client: Client, conversation?: string, scope?: string): Promise<StateSnapshot> {
  const result = await client.callTool({
    name: TOOLS.state,
    arguments: scope === undefined ? {} : { scope },
    ...(conversation === undefined ? {} : { _meta: meta(conversation) }),
  });
  return result.structuredContent as unknown as StateSnapshot;
}

describe('conversation scope from the Antigravity request metadata', () => {
  it('reads the conversation id only from a non-empty string', () => {
    expect(conversationIdOf(meta('abc'))).toBe('abc');
    expect(conversationIdOf({ [CONVERSATION_META_KEY]: '' })).toBeUndefined();
    expect(conversationIdOf({ [CONVERSATION_META_KEY]: 7 })).toBeUndefined();
    expect(conversationIdOf(undefined)).toBeUndefined();
  });

  it('keeps the drafts of two conversations apart', async () => {
    const { client } = await connect();
    await client.callTool({ name: TOOLS.publish, arguments: { id: 'a-draft', body: 'A' }, _meta: meta('conv-a') });
    await client.callTool({ name: TOOLS.publish, arguments: { id: 'b-draft', body: 'B' }, _meta: meta('conv-b') });

    const a = await state(client, 'conv-a');
    const b = await state(client, 'conv-b');
    expect(a.scope).toBe(safeScope('conv-a'));
    expect(b.scope).toBe(safeScope('conv-b'));
    expect(a.drafts.map((d) => d.id)).toEqual(['a-draft']);
    expect(b.drafts.map((d) => d.id)).toEqual(['b-draft']);
    // Nothing lands in the shared scope while the host names the conversation.
    expect((await state(client)).drafts).toEqual([]);
  });

  it('lets the host conversation win over a scope the view asks for', async () => {
    const { client } = await connect();
    await client.callTool({ name: TOOLS.publish, arguments: { id: 'b-draft', body: 'B' }, _meta: meta('conv-b') });
    const asked = await state(client, 'conv-a', safeScope('conv-b'));
    expect(asked.scope).toBe(safeScope('conv-a'));
    expect(asked.drafts).toEqual([]);
  });

  it('scopes the open tool result and the state resource by conversation', async () => {
    const { client } = await connect();
    await client.callTool({ name: TOOLS.publish, arguments: { id: 'a-draft', body: 'A' }, _meta: meta('conv-a') });
    const opened = await client.callTool({ name: TOOLS.open, arguments: {}, _meta: meta('conv-a') });
    const data = opened.structuredContent as { scope: string; drafts: Array<{ id: string }> };
    expect(data.scope).toBe(safeScope('conv-a'));
    expect(data.drafts.map((d) => d.id)).toEqual(['a-draft']);

    const read = await client.readResource({ uri: STATE_URI, _meta: meta('conv-b') });
    const snapshot = JSON.parse((read.contents[0] as { text: string }).text) as StateSnapshot;
    expect(snapshot.scope).toBe(safeScope('conv-b'));
    expect(snapshot.drafts).toEqual([]);
  });

  it('falls back to the shared scope when the host names no conversation', async () => {
    const { client } = await connect();
    await client.callTool({ name: TOOLS.publish, arguments: { id: 'plain', body: 'P' } });
    const shared = await state(client);
    expect(shared.scope).toBe(DEFAULT_SCOPE);
    expect(shared.drafts.map((d) => d.id)).toEqual(['plain']);
  });
});
