import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CONTEXT_LOG_FILE, DEFAULT_BODY_BYTES } from '../protocol';
import { createServer, type ContextLog } from '../mcp/server';
import { DraftService } from '../mcp/service';
import { parseDataDir } from './paths';

async function main(): Promise<void> {
  const dataDir = parseDataDir(process.argv.slice(2), process.env);
  const maxBytes = Number(process.env.DRAFT_CANVAS_BODY_BYTES ?? DEFAULT_BODY_BYTES);
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new Error('DRAFT_CANVAS_BODY_BYTES must be a positive integer.');
  const service = new DraftService(dataDir, maxBytes, process.env.DRAFT_CANVAS_ENABLE_QUEUE === '1');
  await service.start();
  const panel = readFileSync(new URL('../ui/app.html', import.meta.url), 'utf8');
  const logContext = process.env.DRAFT_CANVAS_LOG_CONTEXT === '1';
  const logPath = join(dataDir, CONTEXT_LOG_FILE);
  const contextLog: ContextLog | undefined = logContext
    ? (source, label, data) => {
      try {
        mkdirSync(dirname(logPath), { recursive: true });
        appendFileSync(logPath, `${JSON.stringify({ at: new Date().toISOString(), pid: process.pid, source, label, data })}\n`, 'utf8');
      } catch (error) {
        console.error('Draft Canvas context log failed:', error instanceof Error ? error.message : String(error));
      }
    }
    : undefined;
  contextLog?.('model', 'server-start', { argv: process.argv.slice(2), cwd: process.cwd() });
  const server = createServer(service, panel, logContext, contextLog);
  await server.connect(new StdioServerTransport());
}

try {
  await main();
} catch (error) {
  console.error('Draft Canvas failed to start:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
