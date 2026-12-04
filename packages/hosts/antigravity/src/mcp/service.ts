import { formatChangelogFence, hashText, isValidDraftId, isValidDraftType, parseChangelogFences, parseRewriteFences } from '@draft-canvas/core';
import {
  DEFAULT_BODY_BYTES, DEFAULT_SCOPE, VERSION,
  type PanelPreferences, type SentInput, type SentRecord, type StateSnapshot, type VersionRecord, type WorkingRecord,
} from '../protocol';
import { safeScope } from '../server/paths';
import { DraftSink } from '../server/sink';

const UNIX_EPOCH = '1970-01-01T00:00:00.000Z';

export function validateId(id: string): string {
  if (!isValidDraftId(id) || id.length > 64) {
    throw new Error('Draft id must be 1–64 ASCII letters, digits, dots, underscores or hyphens, starting with a letter or digit.');
  }
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)/i.test(id)) {
    throw new Error(`Draft id "${id}" is a reserved Windows filename.`);
  }
  return id;
}

export function latestVersions(records: VersionRecord[]): Map<string, VersionRecord> {
  return new Map(records.map((record) => [record.id, record]));
}

function sentByDraft(sent: SentRecord[]): Map<string, StateSnapshot['drafts'][number]['lastSent']> {
  const result = new Map<string, StateSnapshot['drafts'][number]['lastSent']>();
  for (const entry of sent) {
    const { kind, baseVersion, textHash, sentAt } = entry;
    result.set(entry.id, { kind, baseVersion, textHash, sentAt });
    for (const change of parseChangelogFences(entry.text)) {
      result.set(change.id, {
        kind: 'changelog', baseVersion: change.from, textHash: hashText(formatChangelogFence(change)), sentAt,
      });
    }
    for (const rewrite of parseRewriteFences(entry.text)) {
      result.set(rewrite.id, { kind: 'rewrite', baseVersion: rewrite.rev, textHash, sentAt });
    }
  }
  return result;
}

export class DraftService {
  constructor(
    private readonly dataDir: string,
    private readonly maxBytes = DEFAULT_BODY_BYTES,
    readonly queueEnabled = false,
  ) {}

  async start(): Promise<void> {
    const sink = this.sink();
    await sink.write(() => {
      for (const record of latestVersions(sink.versions()).values()) sink.projectCurrent(record);
    });
  }

  publish(input: Pick<VersionRecord, 'id' | 'body' | 'title' | 'type'>, scope?: string): Promise<{
    id: string; version: number; duplicate: boolean; title?: string; type?: string;
  }> {
    const id = validateId(input.id);
    this.checkBytes(input.body, 'Draft body');
    if (input.title !== undefined && Array.from(input.title).length > 200) {
      throw new Error('Title must be at most 200 characters.');
    }
    const { body, type } = input;
    if (type !== undefined && !isValidDraftType(type)) throw new Error('Invalid draft type.');
    const hash = hashText(body);
    const sink = this.sink(scope);
    return sink.write(() => {
      const latest = latestVersions(sink.versions());
      const previous = latest.get(id);
      if (previous === undefined && [...latest.keys()].some((key) => key.toLowerCase() === id.toLowerCase())) {
        throw new Error(`A draft with the same id ignoring case already exists: ${id}`);
      }
      if (previous?.hash === hash && previous.body === body && previous.type === type) {
        sink.projectCurrent(previous);
        return { id, version: previous.version, duplicate: true, title: previous.title, type };
      }
      const version = (previous?.version ?? 0) + 1;
      const title = input.title ?? previous?.title;
      sink.appendVersion({ id, version, title, type, hash, body, publishedAt: new Date().toISOString() });
      return { id, version, duplicate: false, title, type };
    });
  }

  snapshot(scope = DEFAULT_SCOPE): StateSnapshot {
    scope = safeScope(scope);
    const sink = this.sink(scope);
    const sent = sink.sent();
    const lastSent = sentByDraft(sent);
    let updatedAt = sent.at(-1)?.sentAt ?? UNIX_EPOCH;
    const drafts = [...latestVersions(sink.versions()).values()].map((record) => {
      const working = sink.working(record.id);
      for (const time of [record.publishedAt, working?.savedAt]) {
        if (time !== undefined && time > updatedAt) updatedAt = time;
      }
      return {
        id: record.id,
        title: record.title,
        type: record.type,
        latestVersion: record.version,
        latestHash: record.hash,
        publishedAt: record.publishedAt,
        working: working && 'text' in working ? working : undefined,
        workingRev: working?.rev,
        lastSent: lastSent.get(record.id),
      };
    });
    return { schema: 1, scope, serverVersion: VERSION, updatedAt, drafts, sent, queueEnabled: this.queueEnabled };
  }

  history(id: string, scope?: string): VersionRecord[] {
    validateId(id);
    return this.sink(scope).versions().filter((record) => record.id === id);
  }

  async preferences(patch: PanelPreferences): Promise<PanelPreferences> {
    const sink = this.sink();
    if (patch.theme === undefined && patch.sound === undefined) return sink.preferences();
    return sink.write(() => {
      const preferences = { ...sink.preferences(), ...patch };
      sink.putPreferences(preferences);
      return preferences;
    });
  }

  save(input: Omit<WorkingRecord, 'savedAt'> & { id: string }, scope?: string): Promise<WorkingRecord> {
    const { id, baseVersion, text, rev } = input;
    validateId(id);
    this.checkBytes(text, 'Working copy');
    this.checkRevision(rev);
    const sink = this.sink(scope);
    return sink.write(() => {
      if (!sink.versions().some((item) => item.id === id && item.version === baseVersion)) {
        throw new Error(`Base version ${baseVersion} of draft "${id}" does not exist.`);
      }
      const previous = sink.working(id);
      if (previous && 'text' in previous && previous.rev === rev && previous.text === text && previous.baseVersion === baseVersion) {
        return previous;
      }
      if (previous && previous.rev >= rev) throw new Error(`Stale working copy revision ${rev}. Reload the draft before editing again.`);
      const working = { baseVersion, text, rev, savedAt: new Date().toISOString() };
      sink.putWorking(id, working);
      return working;
    });
  }

  discard(id: string, rev?: number, scope?: string): Promise<{ rev: number }> {
    validateId(id);
    if (rev !== undefined) this.checkRevision(rev);
    const sink = this.sink(scope);
    return sink.write(() => {
      const previous = sink.working(id);
      if (previous === undefined && !sink.versions().some((item) => item.id === id)) return { rev: 0 };
      if (previous && rev === previous.rev && !('text' in previous)) return { rev };
      if (previous && rev !== undefined && rev <= previous.rev) {
        throw new Error(`Stale discard revision ${rev}. Reload the draft first.`);
      }
      const next = rev ?? Math.max((previous?.rev ?? 0) + 1, Date.now());
      sink.putWorking(id, { rev: next, savedAt: new Date().toISOString() });
      return { rev: next };
    });
  }

  recordSent(input: SentInput, scope?: string): Promise<{ index: number; record: SentRecord }> {
    validateId(input.id);
    this.checkBytes(input.text, 'Sent message', this.maxBytes * 4);
    if (!Number.isSafeInteger(input.baseVersion) || input.baseVersion < 1 || !Number.isFinite(Date.parse(input.sentAt))) {
      throw new Error('A valid baseVersion and sentAt are required.');
    }
    const sink = this.sink(scope);
    return sink.write(() => {
      const history = sink.sent();
      const record = { ...input, textHash: hashText(input.text) };
      const existing = history.findIndex((sent) =>
        sent.id === input.id && sent.sentAt === input.sentAt && sent.text === input.text);
      if (existing !== -1) return { index: existing, record: history[existing] };
      sink.appendSent(record);
      return { index: history.length, record };
    });
  }

  queue(scope: string, text: string): Promise<{ queuedAt: string; pending: number }> {
    this.checkBytes(text, 'Queued message', this.maxBytes * 4);
    const sink = this.sink(scope);
    return sink.write(() => {
      const queuedAt = new Date().toISOString();
      return { queuedAt, pending: sink.enqueue(text, queuedAt) };
    });
  }

  pending(scope?: string): Array<{ text: string; queuedAt: string }> {
    return this.sink(scope).pending();
  }

  private sink(scope?: string): DraftSink {
    return new DraftSink(this.dataDir, scope);
  }

  private checkBytes(text: string, label: string, limit = this.maxBytes): void {
    if (Buffer.byteLength(text, 'utf8') > limit) throw new Error(`${label} exceeds the ${limit}-byte limit (UTF-8).`);
  }

  private checkRevision(rev: number): void {
    if (!Number.isSafeInteger(rev) || rev < 1 || rev >= Number.MAX_SAFE_INTEGER) {
      throw new Error('Working copy rev must be a positive safe integer.');
    }
  }
}
