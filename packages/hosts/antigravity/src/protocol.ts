import type { ThemePreset } from '@draft-canvas/ui';

export const VERSION = '0.1.20';
export const PANEL_URI = 'ui://draft-canvas/panel';
export const STATE_URI = 'ui://draft-canvas/state';
export const HISTORY_PREFIX = 'ui://draft-canvas/history/';
export const PANEL_MIME = 'text/html;profile=mcp-app';
export const DEFAULT_SCOPE = 'default';
export const DEFAULT_BODY_BYTES = 2 * 1024 * 1024;

export const TOOLS = {
  open: 'draft_canvas_open',
  publish: 'draft_canvas_publish',
  preferences: 'draft_canvas_preferences',
  state: 'draft_canvas_state',
  save: 'draft_canvas_working_save',
  discard: 'draft_canvas_working_discard',
  sent: 'draft_canvas_record_sent',
  queue: 'draft_canvas_queue',
  /** Only registered with DRAFT_CANVAS_LOG_CONTEXT=1. */
  logContext: 'draft_canvas_log_context',
} as const;

/** File under `${PLUGIN_DATA}` that DRAFT_CANVAS_LOG_CONTEXT=1 appends to. */
export const CONTEXT_LOG_FILE = 'draft-canvas/context-log.jsonl';

export interface PanelPreferences {
  theme?: ThemePreset;
  sound?: boolean;
}

export const OPEN_HINT = '在 draft_canvas_open 工具卡片点 Open in side pane，或从 Overview > Plugins、侧栏 + 菜单、More actions > Plugins 选择 Draft Canvas。';
export const OPEN_HINT_EN = 'Choose Open in side pane on the draft_canvas_open tool card, or choose Draft Canvas from Overview > Plugins, the side pane + menu, or More actions > Plugins.';

export interface VersionRecord {
  id: string;
  version: number;
  title?: string;
  type?: string;
  hash: string;
  body: string;
  publishedAt: string;
}

export interface WorkingRecord {
  baseVersion: number;
  text: string;
  rev: number;
  savedAt: string;
}

export interface SentRecord {
  id: string;
  kind: 'changelog' | 'rewrite';
  baseVersion: number;
  text: string;
  textHash: string;
  sentAt: string;
}

export type SentInput = Omit<SentRecord, 'textHash'>;

export interface StateDraft {
  id: string;
  title?: string;
  type?: string;
  latestVersion: number;
  latestHash: string;
  publishedAt: string;
  working?: WorkingRecord;
  lastSent?: Omit<SentRecord, 'id' | 'text'>;
  /** Also set after discard, so edits queued by another view cannot resurrect it. */
  workingRev?: number;
}

export interface StateSnapshot {
  schema: 1;
  scope: string;
  serverVersion: string;
  updatedAt: string;
  drafts: StateDraft[];
  sent: SentRecord[];
  queueEnabled: boolean;
}
