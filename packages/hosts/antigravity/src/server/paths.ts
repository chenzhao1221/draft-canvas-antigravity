import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { DEFAULT_SCOPE } from '../protocol';

export function parseDataDir(args: string[], env: NodeJS.ProcessEnv): string {
  const [flag, value] = args;
  const path = args.length === 0 ? env.DRAFT_CANVAS_DATA_DIR : value;
  if (!path?.trim() || path.startsWith('--') || (args.length !== 0 && (flag !== '--data-dir' || args.length !== 2))) {
    throw new Error('Usage: node bin/server.mjs --data-dir <path to PLUGIN_DATA>');
  }
  return resolve(path);
}

export function safeScope(scope = DEFAULT_SCOPE): string {
  if (scope === DEFAULT_SCOPE || /^conversation-[a-f0-9]{64}$/.test(scope)) return scope;
  return `conversation-${createHash('sha256').update(scope).digest('hex')}`;
}

