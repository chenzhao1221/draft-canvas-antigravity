import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { registerAppResource } from '@modelcontextprotocol/ext-apps/server';
import { z } from 'zod';
import { DEFAULT_SCOPE, HISTORY_PREFIX, OPEN_HINT, PANEL_MIME, PANEL_URI, STATE_URI, TOOLS, VERSION } from '../protocol';
import { safeScope } from '../server/paths';
import { DraftService } from './service';

const draftId = z.string();
const versionNumber = z.number().int().positive();
const scopeField = z.string().min(1).max(256).optional();
const appOnly = { ui: { visibility: ['app' as const] } };

function jsonResource(uri: URL, value: unknown) {
  return { contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(value) }] };
}

async function reply(
  handler: () => Promise<CallToolResult> | CallToolResult,
): Promise<CallToolResult> {
  try {
    return await handler();
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error instanceof Error ? error.message : String(error) }] };
  }
}

function result(text: string, data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text }], structuredContent: data };
}

/** Request `_meta` key in which Antigravity names the conversation a call belongs to. */
export const CONVERSATION_META_KEY = 'antigravity.google/conversation_id';

/** The conversation id Antigravity attached to a request, or undefined. */
export function conversationIdOf(meta?: Record<string, unknown>): string | undefined {
  const id = meta?.[CONVERSATION_META_KEY];
  return typeof id === 'string' && id.trim() !== '' && id.length <= 256 ? id : undefined;
}

/** Data fields of a request's `extra` (functions and the abort signal dropped), for the context log. */
function plainFields(extra?: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(extra ?? {})) {
    if (typeof value === 'function' || key === 'signal') continue;
    out[key] = value;
  }
  return out;
}

/**
 * Writer for the conversation-key investigation log (C10). Only used with DRAFT_CANVAS_LOG_CONTEXT=1.
 * `source` is `model` (a tool call from the model) or `panel` (the view's host context).
 */
export type ContextLog = (source: 'model' | 'panel', label: string, data: unknown) => void;

export function createServer(
  service: DraftService,
  panelHtml: string,
  logContext = false,
  contextLog?: ContextLog,
): McpServer {
  const server = new McpServer({ name: 'draft-canvas', title: 'Draft Canvas', version: VERSION });

  // Antigravity puts the conversation id on every request, from the model and from the view alike (C10).
  // That id wins over any scope a caller passes, so a view can never read another conversation.
  // Without it (CLI, tests) the caller's scope or the shared default is used.
  function scopeOf(extra: { _meta?: Record<string, unknown> }, requested?: string, tool?: string): string {
    if (logContext) {
      console.error('Draft Canvas MCP tool metadata keys:', Object.keys(extra._meta ?? {}));
      contextLog?.('model', tool ?? '?', { _meta: extra._meta, extra: plainFields(extra) });
    }
    const conversation = conversationIdOf(extra._meta);
    return safeScope(conversation ?? requested ?? DEFAULT_SCOPE);
  }

  server.registerTool(TOOLS.open, {
    title: '打开草稿面板',
    description: 'Open the Draft Canvas side pane after the first full-draft publication. Pass the draft id to focus it.',
    inputSchema: { id: draftId.optional() },
    _meta: {
      ui: { resourceUri: PANEL_URI },
      'com.google.antigravity/ui': { entrypoints: [{ type: 'aux_pane', title: 'Draft Canvas' }] },
    },
  }, ({ id }, extra) => reply(() => {
    const scope = scopeOf(extra, undefined, TOOLS.open);
    const { drafts } = service.snapshot(scope);
    const pending = service.queueEnabled ? service.pending(scope) : undefined;
    return result(OPEN_HINT, {
      id, scope, openHint: OPEN_HINT,
      drafts: drafts.map(({ id, title, type, latestVersion }) => ({ id, title, type, latestVersion })),
      ...(pending?.length ? { pending } : {}),
    });
  }));

  server.registerTool(TOOLS.publish, {
    title: '发布草稿全文',
    description: 'Publish the full Markdown draft as a new version. Use the same id on revisions and supply the whole document. Pass type="shot-list" on every voice-over shot list revision; body contains the shot headings and fields without the outer draft fence.',
    inputSchema: { id: draftId, body: z.string(), title: z.string().optional(), type: z.string().optional() },
  }, (input, extra) => reply(async () => {
    const published = await service.publish(input, scopeOf(extra, undefined, TOOLS.publish));
    const status = published.duplicate ? '稿件已是' : '已发布';
    return result(`${status} v${published.version}（${published.id}）。${OPEN_HINT}`, published);
  }));

  server.registerTool(TOOLS.state, {
    description: 'Read the Draft Canvas state. With historyId, read that draft’s version history.',
    inputSchema: { scope: scopeField, historyId: draftId.optional() }, _meta: appOnly,
  }, ({ scope: requested, historyId }, extra) => reply(() => {
    const scope = scopeOf(extra, requested);
    return historyId === undefined
      ? result('Draft Canvas state', { ...service.snapshot(scope) })
      : result('Draft Canvas history', { versions: service.history(historyId, scope) });
  }));

  server.registerTool(TOOLS.preferences, {
    description: 'Read or update the local Draft Canvas theme and sound settings.',
    inputSchema: { theme: z.enum(['blue', 'paper', 'dark']).optional(), sound: z.boolean().optional() },
    _meta: appOnly,
  }, (patch) => reply(async () => result('Draft Canvas preferences', { ...await service.preferences(patch) })));

  server.registerTool(TOOLS.save, {
    description: 'Save the full working copy against a published base version.',
    inputSchema: { id: draftId, baseVersion: versionNumber, text: z.string(), rev: versionNumber, scope: scopeField },
    _meta: appOnly,
  }, ({ scope, ...input }, extra) => reply(async () =>
    result('Working copy saved', { ...await service.save(input, scopeOf(extra, scope)) })));

  server.registerTool(TOOLS.discard, {
    description: 'Discard the working copy and display the latest published version.',
    inputSchema: { id: draftId, rev: versionNumber.optional(), scope: scopeField }, _meta: appOnly,
  }, ({ id, rev, scope }, extra) => reply(async () =>
    result('Working copy discarded', await service.discard(id, rev, scopeOf(extra, scope)))));

  server.registerTool(TOOLS.sent, {
    description: 'Record a changelog or selection rewrite that the host already sent as a user message.',
    inputSchema: {
      id: draftId, kind: z.enum(['changelog', 'rewrite']), text: z.string(),
      baseVersion: versionNumber, sentAt: z.string(), scope: scopeField,
    },
    _meta: appOnly,
  }, ({ scope, ...input }, extra) => reply(async () =>
    result('Sent message recorded', await service.recordSent(input, scopeOf(extra, scope)))));

  if (logContext && contextLog !== undefined) {
    // The view reports its host context here, so model calls and view context land in one file.
    server.registerTool(TOOLS.logContext, {
      description: 'Record the panel host context for the conversation-key investigation.',
      inputSchema: { label: z.string().max(64), context: z.unknown() },
      _meta: appOnly,
    }, ({ label, context }, extra) => reply(() => {
      contextLog('panel', label, { context, _meta: extra._meta, extra: plainFields(extra) });
      return result('Logged', {});
    }));
  }

  if (service.queueEnabled) {
    server.registerTool(TOOLS.queue, {
      description: 'Queue a Draft Canvas message for the next explicit draft_canvas_open call.',
      inputSchema: { session_id: z.string().min(1).max(256), text: z.string().min(1) }, _meta: appOnly,
    }, ({ session_id, text }, extra) => reply(async () =>
      result('Draft Canvas message queued', await service.queue(scopeOf(extra, session_id), text))));
  }

  const ui = { prefersBorder: false, csp: { resourceDomains: [], connectDomains: [] } };
  registerAppResource(server, 'Draft Canvas panel', PANEL_URI, { _meta: { ui } }, async (uri) => ({
    contents: [{ uri: uri.href, mimeType: PANEL_MIME, text: panelHtml, _meta: { ui } }],
  }));

  server.registerResource('Draft Canvas state', STATE_URI, { mimeType: 'application/json' },
    (uri, extra) => jsonResource(uri, service.snapshot(scopeOf(extra))));
  server.registerResource('Draft Canvas history', new ResourceTemplate(`${HISTORY_PREFIX}{id}`, { list: undefined }),
    { mimeType: 'application/json' },
    (uri, { id }, extra) => jsonResource(uri, { versions: service.history(String(id), scopeOf(extra)) }));
  return server;
}
