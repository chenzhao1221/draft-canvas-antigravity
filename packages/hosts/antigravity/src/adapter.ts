import {
  formatDraftFence, hashText, HostAdapterError, normalizeEol, parseChangelogFences, parseRewriteFences,
  type HostAdapter, type HostCapabilities, type HostEvent, type Message,
  type SendResult, type SessionRef, type TranscriptFidelity, type WorkingCopy,
} from '@draft-canvas/core';
import { McpTransport } from './mcpTransport';
import { TOOLS, VERSION, type SentInput, type SentRecord, type StateSnapshot, type VersionRecord, type WorkingRecord } from './protocol';

export const CAPABILITIES: Readonly<HostCapabilities> = Object.freeze({
  canReadFullHistory: false,
  canStreamTokens: false,
  canSendNow: true,
  canRewritePersistedUserMessage: false,
  canAppendToComposer: false,
  canAutoOpenPanel: false,
  hasHostStorage: true,
});

type Listener = (event: HostEvent) => void;
type Connection = Extract<HostEvent, { type: 'connection' }>['state'];
const snapshotChanged = Symbol('Draft Canvas state changed while reading versions');

export interface AdapterOptions {
  visible?: () => boolean;
  pollMs?: number;
  onSendFailure?: (text: string, error: string) => void;
  onRecordFailure?: (error: string | null) => void;
}

function versionMessage(scope: string, record: VersionRecord): Message {
  return {
    id: `${scope}:v:${record.id}:${record.version}`,
    sessionId: scope, role: 'assistant', complete: true, createdAt: record.publishedAt,
    text: formatDraftFence(record),
  };
}

function sentMessage(scope: string, record: SentRecord, index: number): Message {
  return {
    id: `${scope}:s:${index}`,
    sessionId: scope, role: 'user', complete: true, createdAt: record.sentAt, text: record.text,
  };
}

export class AntigravityAdapter implements HostAdapter {
  readonly info = { id: 'antigravity', displayName: 'Antigravity', adapterVersion: VERSION, interfaceVersion: '1' as const };
  readonly sendFidelity: TranscriptFidelity = 'context-only';
  private caps = CAPABILITIES;
  private disposed = false;
  private ready = false;
  private connection: Connection = 'disconnected';
  private connecting: Promise<void> | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private polling = false;
  private readonly listeners = new Set<Listener>();
  private readonly workingRevs = new Map<string, number>();
  private readonly pendingRecords: Array<{ scope: string; input: SentInput }> = [];
  private snapshot: StateSnapshot | undefined;
  private versions = new Map<string, VersionRecord[]>();
  private messages: Message[] = [];
  private failures = 0;
  private lastSentTime = 0;

  constructor(private readonly transport: McpTransport, private readonly options: AdapterOptions = {}) {}

  get capabilities(): Readonly<HostCapabilities> {
    return this.caps;
  }

  readonly storage = {
    load: async (sessionId: string, id: string): Promise<WorkingCopy | null> =>
      (await this.loadWorking(sessionId)).find((copy) => copy.draftId === id) ?? null,
    list: async (sessionId: string): Promise<WorkingCopy[]> => this.loadWorking(sessionId),
    save: async (copy: WorkingCopy): Promise<void> => {
      this.assertReady();
      const rev = this.nextRev(copy.sessionId, copy.draftId);
      await this.transport.serial(async () => {
        const working = await this.transport.tool<WorkingRecord>(TOOLS.save, {
          id: copy.draftId, scope: copy.sessionId, baseVersion: copy.baseVersion, text: copy.text, rev,
        });
        this.updateWorking(copy.sessionId, copy.draftId, working.rev, working);
      });
    },
    remove: async (sessionId: string, id: string): Promise<void> => {
      this.assertReady();
      const rev = this.nextRev(sessionId, id);
      await this.transport.serial(async () => {
        const discarded = await this.transport.tool<{ rev: number }>(TOOLS.discard, { id, scope: sessionId, rev });
        this.updateWorking(sessionId, id, discarded.rev);
      });
    },
  };

  async connect(): Promise<void> {
    if (this.disposed) throw new HostAdapterError('not_connected', 'Draft Canvas was closed.');
    if (this.ready) return;
    if (this.connecting === undefined) {
      this.connecting = this.start().finally(() => { this.connecting = undefined; });
    }
    await this.connecting;
  }

  private async start(): Promise<void> {
    await this.transport.connect();
    try {
      await this.transport.serial(() => this.refresh());
      if (this.snapshot?.queueEnabled) this.caps = Object.freeze({ ...CAPABILITIES, canSendNow: false });
    } catch {
      // The handshake succeeded. Keep polling while the server becomes available.
      this.failures = 1;
    }
    if (this.disposed) throw new HostAdapterError('not_connected', 'Draft Canvas was closed.');
    this.ready = true;
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.listeners.clear();
    await this.transport.serial(async () => {});
  }

  async getActiveSession(): Promise<SessionRef | null> {
    this.assertReady();
    return this.snapshot === undefined ? null : { sessionId: this.snapshot.scope, title: 'Draft Canvas' };
  }

  async listSessions(): Promise<SessionRef[]> {
    const session = await this.getActiveSession();
    return session === null ? [] : [session];
  }

  async getHistory(sessionId: string): Promise<{ messages: Message[]; completeness: 'window' }> {
    this.assertReady();
    this.assertSession(sessionId);
    return { messages: [...this.messages], completeness: 'window' };
  }

  subscribe(listener: Listener): () => void {
    this.assertReady();
    this.listeners.add(listener);
    this.schedule(this.failures ? 0 : undefined);
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        clearTimeout(this.timer);
        this.timer = undefined;
      }
    };
  }

  async injectNextTurn(): Promise<never> {
    this.assertReady();
    throw new HostAdapterError('unsupported', 'Antigravity does not support writing to the composer.');
  }

  async sendNow(sessionId: string, text: string): Promise<SendResult & { fidelity: TranscriptFidelity }> {
    this.assertReady();
    if (!this.capabilities.canSendNow) throw new HostAdapterError('unsupported', 'Direct sending is disabled.');
    const rewrite = parseRewriteFences(text)[0];
    const change = parseChangelogFences(text)[0];
    const id = rewrite?.id ?? change?.id;
    const baseVersion = rewrite?.rev ?? change?.from;
    return this.transport.serial(async () => {
      this.assertReady();
      this.assertSession(sessionId);
      if (sessionId !== this.snapshot?.scope) {
        throw new HostAdapterError('session_not_found', 'The conversation changed. Reopen Draft Canvas in the target conversation.');
      }
      if (id === undefined || baseVersion === undefined) {
        throw new HostAdapterError('host_error', 'Draft Canvas sends draft-changelog or draft-rewrite messages.');
      }
      try {
        await this.transport.send(text);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.options.onSendFailure?.(text, message);
        // Core retries rate_limited errors. Delivery can be ambiguous, so surface the original error once.
        throw new HostAdapterError('host_error', message, { cause: error });
      }
      const timestamp = Math.max(Date.now(), this.lastSentTime + 1);
      this.lastSentTime = timestamp;
      this.pendingRecords.push({
        scope: sessionId,
        input: { id, kind: rewrite === undefined ? 'changelog' : 'rewrite', text, baseVersion, sentAt: new Date(timestamp).toISOString() },
      });
      await this.flushSent();
      return { ok: true, fidelity: this.sendFidelity };
    });
  }

  private async flushSent(): Promise<void> {
    while (this.pendingRecords.length > 0) {
      const { scope, input } = this.pendingRecords[0];
      try {
        const { index, record } = await this.transport.tool<{ index: number; record: SentRecord }>(TOOLS.sent, { scope, ...input });
        this.pendingRecords.shift();
        const message = sentMessage(scope, record, index);
        if (this.snapshot?.scope === scope && !this.messages.some((item) => item.id === message.id)) {
          this.messages = [...this.messages, message].sort(byTime);
          this.emit({ type: 'user_message', sessionId: scope, message });
        }
        this.options.onRecordFailure?.(null);
      } catch (error) {
        this.options.onRecordFailure?.(error instanceof Error ? error.message : String(error));
        return;
      }
    }
  }

  private async loadWorking(sessionId: string): Promise<WorkingCopy[]> {
    this.assertReady();
    this.assertSession(sessionId);
    return (this.snapshot?.drafts ?? []).flatMap(({ id, working }) => {
      if (working === undefined) return [];
      const base = this.versions.get(id)?.find((item) => item.version === working.baseVersion);
      if (base === undefined) return [];
      return [{
        sessionId, draftId: id, text: working.text, baseVersion: working.baseVersion,
        baseHash: hashText(normalizeEol(base.body)), updatedAt: working.savedAt,
      }];
    });
  }

  private nextRev(scope: string, id: string): number {
    const key = `${scope}:${id}`;
    const rev = Math.max(Date.now(), (this.workingRevs.get(key) ?? 0) + 1);
    this.workingRevs.set(key, rev);
    return rev;
  }

  private updateWorking(scope: string, id: string, rev: number, working?: WorkingRecord): void {
    if (this.snapshot?.scope !== scope) return;
    const draft = this.snapshot.drafts.find((item) => item.id === id);
    if (draft !== undefined) {
      draft.working = working;
      draft.workingRev = rev;
    }
  }

  private schedule(delay?: number): void {
    if (this.disposed || this.polling || this.timer !== undefined || this.listeners.size === 0) return;
    const interval = this.options.visible?.() === false ? 5_000 : (this.options.pollMs ?? 1_500);
    const backoff = Math.min(interval * 2 ** this.failures, 15_000);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.polling = true;
      void this.transport.serial(async () => {
        if (this.disposed || this.listeners.size === 0) return;
        await this.flushSent();
        await this.refresh();
      }).then(() => { this.failures = 0; }, (error: unknown) => {
        if (error === snapshotChanged) return;
        this.failures = Math.min(this.failures + 1, 5);
        this.setConnection('reconnecting');
      }).finally(() => {
        this.polling = false;
        this.schedule();
      });
    }, delay ?? backoff);
  }

  private async refresh(): Promise<void> {
    // The server decides the scope: in Antigravity it is the conversation the host names on each request,
    // whatever the view asked for. The view follows the scope the server reports.
    const snapshot = await this.transport.state(this.transport.sessionScope());
    if (snapshot.schema !== 1 || typeof snapshot.scope !== 'string' || snapshot.scope === '') {
      throw new Error('Unexpected Draft Canvas state scope or schema.');
    }
    const scope = snapshot.scope;
    const previous = this.snapshot;
    const sameScope = previous?.scope === scope;
    const draftsBefore = new Map(sameScope ? previous.drafts.map((draft) => [draft.id, draft]) : []);
    const versions = new Map<string, VersionRecord[]>();
    for (const draft of snapshot.drafts) {
      const before = draftsBefore.get(draft.id);
      const cached = this.versions.get(draft.id);
      const unchanged = before?.latestVersion === draft.latestVersion
        && before.latestHash === draft.latestHash && before.publishedAt === draft.publishedAt;
      const history = unchanged && cached !== undefined ? cached : await this.transport.history(scope, draft.id);
      const tail = history.at(-1);
      if (tail?.version !== draft.latestVersion || tail.hash !== draft.latestHash
        || tail.type !== draft.type || tail.publishedAt !== draft.publishedAt) {
        // A publish raced these reads. Keep the previous snapshot and retry the full read.
        throw snapshotChanged;
      }
      versions.set(draft.id, history);
      const key = `${scope}:${draft.id}`;
      this.workingRevs.set(key, Math.max(draft.workingRev ?? 0, this.workingRevs.get(key) ?? 0));
    }
    const next = [
      ...[...versions.values()].flat().map((record) => versionMessage(scope, record)),
      ...snapshot.sent.map((record, index) => sentMessage(scope, record, index)),
    ].sort(byTime);
    const known = new Map(this.messages.map((message) => [message.id, message]));
    const current = new Map(next.map((message) => [message.id, message]));
    const reset = [...known.values()].some((message) => {
      const after = current.get(message.id);
      return after === undefined || after.text !== message.text || after.createdAt !== message.createdAt;
    });
    this.snapshot = snapshot;
    this.versions = versions;
    this.messages = next;
    this.setConnection('connected');

    if (!sameScope) {
      if (previous !== undefined) this.emit({ type: 'history_reset', sessionId: previous.scope });
      this.emit({ type: 'session_changed', session: { sessionId: scope } });
    } else if (reset) {
      this.emit({ type: 'history_reset', sessionId: scope });
    } else {
      for (const message of next) {
        if (known.has(message.id)) continue;
        this.emit({ type: message.role === 'assistant' ? 'assistant_done' : 'user_message', sessionId: scope, message });
      }
    }
  }

  private setConnection(state: Connection): void {
    if (state === this.connection) return;
    this.connection = state;
    this.emit({ type: 'connection', state });
  }

  private emit(event: HostEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Draft Canvas event listener failed:', error);
      }
    }
  }

  private assertReady(): void {
    if (!this.ready || this.disposed) throw new HostAdapterError('not_connected', 'Draft Canvas is not connected.');
  }

  private assertSession(sessionId: string): void {
    if (this.snapshot?.scope !== sessionId) {
      throw new HostAdapterError('session_not_found', 'Draft Canvas could not find this session.');
    }
  }
}

function byTime(a: Message, b: Message): number {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt);
}
