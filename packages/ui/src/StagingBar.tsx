import { useEffect, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import type { DraftComment, DraftSendResult, DraftSessionController, DraftState, NoticeLevel } from '@draft-canvas/core';
import { useI18n } from './i18n';
import {
  IconCheckList,
  IconChevronDown,
  IconChevronUp,
  IconClose,
  IconComment,
  IconDiff,
  IconSend,
  IconTrash,
} from './icons';
import type { SoundCue } from './sound';
import { bannerStyle, color, styles } from './styles';

export const LABEL_ADD = 'Add changes to my message';
export const LABEL_UPDATE = 'Update changes in my message';
export const LABEL_ALREADY = 'Already in your message';

export type StageButtonState = { label: string; enabled: boolean };

/**
 * Label and enabled state of the staging button (design section 5.4). Staging is explicit and covers every
 * draft that has changes not yet in the message: `dirty` drafts are added, `staged-stale` drafts are updated
 * (the new changelog is appended and the last one wins). A `staged` draft is already in the message.
 */
export function stageButtonState(drafts: readonly DraftState[]): StageButtonState {
  const { kind, enabled } = stageButtonKind(drafts);
  return { label: kind === 'update' ? LABEL_UPDATE : kind === 'already' ? LABEL_ALREADY : LABEL_ADD, enabled };
}

type StageButtonKind = 'add' | 'update' | 'already';

/** The decision behind `stageButtonState`, without the English label, so the panel can translate it. */
function stageButtonKind(drafts: readonly DraftState[]): { kind: StageButtonKind; enabled: boolean } {
  if (drafts.some((d) => d.status === 'dirty')) return { kind: 'add', enabled: true };
  if (drafts.some((d) => d.status === 'staged-stale')) return { kind: 'update', enabled: true };
  if (drafts.some((d) => d.status === 'staged')) return { kind: 'already', enabled: false };
  return { kind: 'add', enabled: false };
}

function resultLevel(result: DraftSendResult): NoticeLevel {
  if (result.status === 'sent' || result.status === 'queued_in_composer' || result.status === 'nothing_to_send') return 'info';
  if (result.status === 'error') return 'error';
  return 'warning';
}

/** Draft statuses with edits that have not reached the agent yet. */
const UNSENT: ReadonlySet<DraftState['status']> = new Set(['dirty', 'staged', 'staged-stale']);

/** Whether the one send button has anything to send. */
export function canSend(drafts: readonly DraftState[], comments: readonly DraftComment[]): boolean {
  return comments.length > 0 || drafts.some((d) => UNSENT.has(d.status));
}

function shorten(text: string, max = 40): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const chars = [...flat];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : flat;
}

export interface StagingBarProps {
  controller: DraftSessionController;
  /** Every draft in the session: the send covers every draft with unsent edits. */
  drafts: readonly DraftState[];
  /** The draft on screen: discard, "show my changes" and the warnings refer to it. */
  selected: DraftState;
  showingChanges: boolean;
  onToggleShowChanges: () => void;
  /** Comments waiting to be sent, across all drafts. */
  comments: readonly DraftComment[];
  onRemoveComment: (index: number) => void;
  /** Called after a successful send so the panel can clear the comment list. */
  onSent: () => void;
  /** Optional sound feedback hook provided by the panel. */
  onSoundCue?: (cue: SoundCue) => void;
  directSendLabel?: boolean;
}

/**
 * Floating frosted-glass command dock anchored at the bottom of the workspace. ONE primary button
 * sends edits and comments together (`DraftSessionController.sendAll`).
 */
export function StagingBar({
  controller,
  drafts,
  selected,
  showingChanges,
  onToggleShowChanges,
  comments,
  onRemoveComment,
  onSent,
  onSoundCue,
  directSendLabel,
}: StagingBarProps): ReactElement {
  const { t, msg } = useI18n();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DraftSendResult | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [commentsCollapsed, setCommentsCollapsed] = useState(false);

  // A send result no longer describes the state once the user edits again or adds a comment.
  const selectedStatus = selected.status;
  useEffect(() => {
    if (selectedStatus === 'dirty' || selectedStatus === 'clean') {
      setResult((current) => (current?.status === 'sent' || current?.status === 'queued_in_composer' ? null : current));
    }
    if (selectedStatus === 'clean') setConfirmingDiscard(false);
  }, [selectedStatus]);
  useEffect(() => {
    if (comments.length > 0) setResult((current) => (current?.status === 'sent' ? null : current));
    if (comments.length === 0) setCommentsCollapsed(false);
  }, [comments.length]);

  const enabled = canSend(drafts, comments) && !busy;
  const hasChanges = selected.workingCopy !== undefined;
  const canReview = selected.versions.length >= 2 && selected.review === undefined;
  const waiting = drafts.some((d) => d.pendingRewrite !== undefined);
  const labelOf = (draftId: string): string => {
    const draft = drafts.find((d) => d.draftId === draftId);
    return draft?.title !== undefined && draft.title !== '' ? draft.title : draftId;
  };

  const onSend = (): void => {
    if (!enabled) return;
    setBusy(true);
    setResult(null);
    controller
      .sendAll({ comments })
      .then((r) => {
        setResult(r);
        if (r.status === 'sent' || r.status === 'queued_in_composer') onSent();
      })
      .catch((err: unknown) =>
        setResult({
          status: 'error',
          draftIds: [],
          message: err instanceof Error ? err.message : t('send.failed'),
        }),
      )
      .finally(() => setBusy(false));
  };

  const onSpotlightMove = (e: PointerEvent<HTMLButtonElement>): void => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const dock = useRef<HTMLDivElement | null>(null);
  const sendRef = useRef(onSend);
  sendRef.current = onSend;
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.defaultPrevented) return;
      if (!(event.target instanceof Element) || event.target.closest('textarea, input, select') !== null) return;
      const panel = dock.current?.closest('.dc-root');
      if (!panel?.contains(event.target)) return;
      event.preventDefault();
      sendRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  const editedDrafts = drafts.filter((draft) => UNSENT.has(draft.status));
  const pendingCount = comments.length + editedDrafts.length;

  return (
    <div className="dc-dock-wrap" data-testid="staging-bar" ref={dock}>
      {selected.changelogError !== undefined ? (
        <div className="dc-banner" style={bannerStyle('warning')} role="alert">
          {msg(selected.changelogError.message)}
        </div>
      ) : null}
      {selected.status === 'sent' && !waiting ? (
        <div className="dc-banner" style={bannerStyle('info')} role="status">
          {t('stage.sent')}
        </div>
      ) : null}
      {waiting ? (
        <div className="dc-banner" style={bannerStyle('info')} role="status">
          {t('rewrite.waiting')}
        </div>
      ) : null}
      {directSendLabel && editedDrafts.length > 0 ? (
        <div style={styles.muted}>
          {t('send.edits', { titles: editedDrafts.map((draft) => labelOf(draft.draftId)).join(', ') })}
        </div>
      ) : null}

      {comments.length > 0 ? (
        <div className="dc-queue-drawer" data-testid="comment-list">
          <div
            className="dc-queue-head"
            style={commentsCollapsed ? { borderBottom: 'none' } : undefined}
          >
            <span style={{ color: color.accent, display: 'inline-flex', alignItems: 'center' }}>
              <IconComment size={12} />
            </span>
            <span>{t('comment.list', { n: comments.length })}</span>
            <span style={styles.spacer} />
            <span style={styles.label}>{t('comment.hint')}</span>
            <button
              type="button"
              className="dc-btn dc-btn-ghost dc-btn-icon"
              aria-expanded={!commentsCollapsed}
              aria-label={commentsCollapsed ? t('comment.expand') : t('comment.collapse')}
              title={commentsCollapsed ? t('comment.expand') : t('comment.collapse')}
              onClick={() => {
                onSoundCue?.('tap');
                setCommentsCollapsed((c) => !c);
              }}
            >
              {commentsCollapsed ? <IconChevronUp size={13} /> : <IconChevronDown size={13} />}
            </button>
          </div>
          {!commentsCollapsed ? (
            <div className="dc-queue-list">
              {comments.map((comment, index) => (
                <div
                  key={`${comment.draftId}:${index}`}
                  className="dc-queue-item"
                  style={result?.commentIndex === index ? { background: color.warnBg } : undefined}
                >
                  <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                    <div style={{ ...styles.quote, flex: 1, minWidth: 0 }}>
                      {drafts.length > 1 ? <span>{labelOf(comment.draftId)} · </span> : null}
                      {shorten(comment.quote, 80)}
                    </div>
                    <button
                      type="button"
                      className="dc-btn dc-btn-ghost dc-btn-icon"
                      aria-label={t('comment.remove')}
                      title={t('comment.remove')}
                      onClick={() => onRemoveComment(index)}
                    >
                      <IconClose size={12} />
                    </button>
                  </div>
                  <div style={{ fontSize: 13, lineHeight: 1.5, paddingLeft: 4 }}>{comment.instruction}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="dc-dock-pill">
        {hasChanges ? (
          <button
            type="button"
            className={`dc-btn dc-btn-sm${showingChanges ? ' dc-btn-active' : ''}`}
            onClick={onToggleShowChanges}
          >
            <IconDiff size={12} />
            {showingChanges ? t('stage.hideChanges') : t('stage.showChanges')}
          </button>
        ) : null}
        {canReview ? (
          <button type="button" className="dc-btn dc-btn-sm" onClick={() => controller.openReview(selected.draftId)}>
            <IconCheckList size={12} />
            {t('stage.review')}
          </button>
        ) : null}
        <span style={styles.spacer} />
        {hasChanges && !confirmingDiscard ? (
          <button
            type="button"
            className="dc-btn dc-btn-danger dc-btn-sm"
            onClick={() => {
              onSoundCue?.('tap');
              setConfirmingDiscard(true);
            }}
          >
            <IconTrash size={12} />
            {t('stage.discard')}
          </button>
        ) : null}
        {hasChanges && confirmingDiscard ? (
          <>
            <span style={{ ...styles.muted, fontSize: 11.5 }}>{t('stage.discardConfirm')}</span>
            <button
              type="button"
              className="dc-btn dc-btn-danger dc-btn-sm"
              onClick={() => {
                onSoundCue?.('discard');
                setConfirmingDiscard(false);
                setResult(null);
                controller.discardChanges(selected.draftId);
              }}
            >
              {t('stage.discardYes')}
            </button>
            <button type="button" className="dc-btn dc-btn-sm" onClick={() => setConfirmingDiscard(false)}>
              {t('stage.keep')}
            </button>
          </>
        ) : null}
        {pendingCount === 0 && !busy ? (
          <span style={styles.label} data-testid="send-nothing">{t('send.nothing')}</span>
        ) : null}
        <button
          type="button"
          className="dc-send-btn"
          disabled={!enabled}
          onClick={onSend}
          onPointerMove={onSpotlightMove}
          data-testid="send-button"
          title={t('send.shortcut')}
        >
          <IconSend size={13} />
          {t(directSendLabel ? 'send.direct' : 'send.button')}
          {pendingCount > 0 ? <span aria-hidden="true" data-testid="send-count">· {pendingCount}</span> : null}
        </button>
      </div>

      {result !== null ? (
        <div
          className="dc-banner"
          style={bannerStyle(resultLevel(result))}
          role={result.status === 'sent' || result.status === 'queued_in_composer' ? 'status' : 'alert'}
        >
          {msg(result.message)}
        </div>
      ) : null}
    </div>
  );
}
