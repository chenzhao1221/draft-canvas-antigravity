import { DEFAULT_SCOPE, HISTORY_PREFIX, STATE_URI, TOOLS, type StateSnapshot, type VersionRecord } from './protocol';

export interface McpBridge {
  connect(): Promise<void>;
  readResource(uri: string): Promise<string>;
  callTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  sendUserMessage(text: string): Promise<void>;
  scope?(): string;
}

function rateLimited(error: unknown): boolean {
  return /rate.?limit|too many (concurrent|requests)|\b429\b/i.test(String(error));
}

export class McpTransport {
  private tail = Promise.resolve();

  constructor(private readonly bridge: McpBridge) {}

  connect(): Promise<void> {
    return this.bridge.connect();
  }

  sessionScope(): string {
    return this.bridge.scope?.() ?? DEFAULT_SCOPE;
  }

  async state(scope: string): Promise<StateSnapshot> {
    return this.readJson(STATE_URI, scope, {});
  }

  async history(scope: string, id: string): Promise<VersionRecord[]> {
    const data = await this.readJson<{ versions: VersionRecord[] }>(
      `${HISTORY_PREFIX}${encodeURIComponent(id)}`, scope, { historyId: id },
    );
    return data.versions;
  }

  async tool<T>(name: string, args: Record<string, unknown>): Promise<T> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.bridge.callTool(name, args) as T;
      } catch (error) {
        if (!rateLimited(error) || attempt >= 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 350 * (2 ** attempt)));
      }
    }
  }

  send(text: string): Promise<void> {
    return this.bridge.sendUserMessage(text);
  }

  /** A poll, edit or send gets the bridge to itself, including its follow-up requests. */
  serial<T>(action: () => Promise<T>): Promise<T> {
    const next = this.tail.then(action);
    this.tail = next.then(() => undefined, () => undefined);
    return next;
  }

  // Always through the state tool. Antigravity names the conversation on tool calls from the view, but a
  // `resources/read` can arrive without it, and the server then answers from the shared scope: the panel
  // showed every conversation's drafts (2026-12-01). `uri` is kept for callers and tests.
  private async readJson<T>(_uri: string, scope: string, args: Record<string, unknown>): Promise<T> {
    return this.tool<T>(TOOLS.state, { ...args, scope });
  }
}
