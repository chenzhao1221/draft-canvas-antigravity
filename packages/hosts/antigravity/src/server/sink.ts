import { randomUUID } from 'node:crypto';
import {
  closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { lock } from 'proper-lockfile';
import type { PanelPreferences, SentRecord, VersionRecord, WorkingRecord } from '../protocol';
import { safeScope } from './paths';

type WorkingFile = WorkingRecord | { rev: number; savedAt: string };

function absent(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export function readText(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (!absent(error)) throw error;
  }
}

function atomicWrite(path: string, text: string): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    const file = openSync(temporary, 'wx', 0o600);
    try {
      writeFileSync(file, text, 'utf8');
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    renameSync(temporary, path);
    if (process.platform !== 'win32') {
      const directory = openSync(dirname(path), 'r');
      try {
        fsyncSync(directory);
      } finally {
        closeSync(directory);
      }
    }
  } finally {
    try {
      unlinkSync(temporary);
    } catch (error) {
      if (!absent(error)) throw error;
    }
  }
}

function readJournal<T>(path: string): T[] {
  return (readText(path) ?? '').split('\n').filter(Boolean).map((line) => JSON.parse(line) as T);
}

function append<T>(path: string, record: T): void {
  atomicWrite(path, `${readText(path) ?? ''}${JSON.stringify(record)}\n`);
}

export class DraftSink {
  private readonly root: string;

  constructor(dataDir: string, scope?: string) {
    this.root = join(dataDir, 'draft-canvas', 'scopes', safeScope(scope));
  }

  async write<T>(update: () => T): Promise<T> {
    mkdirSync(join(this.root, 'drafts', 'current'), { recursive: true, mode: 0o700 });
    mkdirSync(join(this.root, 'working'), { recursive: true, mode: 0o700 });
    const release = await lock(this.root, {
      retries: { retries: 25, minTimeout: 25, maxTimeout: 500, factor: 1.7 },
    });
    try {
      return update();
    } finally {
      await release();
    }
  }

  versions(): VersionRecord[] {
    return readJournal(join(this.root, 'history.jsonl'));
  }

  appendVersion(record: VersionRecord): void {
    append(join(this.root, 'history.jsonl'), record);
    this.projectCurrent(record);
  }

  projectCurrent(record: VersionRecord): void {
    const path = join(this.root, 'drafts', 'current', `${record.id}.md`);
    if (readText(path) !== record.body) atomicWrite(path, record.body);
  }

  working(id: string): WorkingFile | undefined {
    const data = readText(join(this.root, 'working', `${id}.json`));
    return data === undefined ? undefined : JSON.parse(data) as WorkingFile;
  }

  putWorking(id: string, record: WorkingFile): void {
    atomicWrite(join(this.root, 'working', `${id}.json`), JSON.stringify(record));
  }

  preferences(): PanelPreferences {
    const data = readText(join(this.root, 'preferences.json'));
    return data === undefined ? {} : JSON.parse(data) as PanelPreferences;
  }

  putPreferences(preferences: PanelPreferences): void {
    atomicWrite(join(this.root, 'preferences.json'), JSON.stringify(preferences));
  }

  sent(): SentRecord[] {
    return readJournal(join(this.root, 'sent.jsonl'));
  }

  appendSent(record: SentRecord): void {
    append(join(this.root, 'sent.jsonl'), record);
  }

  pending(): Array<{ text: string; queuedAt: string }> {
    return readJournal(join(this.root, 'pending.jsonl'));
  }

  enqueue(text: string, queuedAt: string): number {
    const path = join(this.root, 'pending.jsonl');
    append(path, { text, queuedAt });
    return this.pending().length;
  }
}
