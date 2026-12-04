import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { extractSelection, type DraftComment, type DraftState, type RewriteMode, type SelectionRange } from '@draft-canvas/core';
import { useI18n, type I18n } from './i18n';
import { IconComment } from './icons';
import { bannerStyle, color, styles } from './styles';

export interface CommentPopoverProps {
  draft: DraftState;
  /** Non-empty selection in the editor text (code-point coordinates). */
  range: SelectionRange;
  mode: RewriteMode;
  onAdd: (comment: DraftComment) => void;
}

function describeRange(range: SelectionRange, t: I18n['t']): string {
  return range.startLine === range.endLine
    ? t('rewrite.line', { n: range.startLine })
    : t('rewrite.lines', { a: range.startLine, b: range.endLine });
}

function previewQuote(text: string, max = 72): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const chars = [...flat];
  return chars.length > max ? `${chars.slice(0, max).join('')}…` : flat;
}

/** The text the editor shows for `draft`: the user's working copy, else the latest version. */
export function editorText(draft: DraftState): string | undefined {
  return draft.workingCopy?.text ?? draft.versions[draft.versions.length - 1]?.body;
}

/**
 * A floating frosted comment card for the selected passage. Nothing is sent here: the comment joins
 * the queue that the "Send to the agent" dock button sends together with the user's edits.
 */
export function CommentPopover({ draft, range, mode, onAdd }: CommentPopoverProps): ReactElement | null {
  const { t } = useI18n();
  const [instruction, setInstruction] = useState('');
  const [added, setAdded] = useState(false);

  const rangeKey = `${range.startLine}:${range.startOffset}-${range.endLine}:${range.endOffset}`;
  useEffect(() => {
    setAdded(false);
  }, [rangeKey, draft.draftId]);

  if (mode === 'unavailable') return null;
  const text = editorText(draft);
  const quote = text === undefined ? null : extractSelection(text, range);
  const blocked = quote === null || quote === '' || instruction.trim() === '';

  const onAddClick = (): void => {
    if (blocked || quote === null) return;
    onAdd({ draftId: draft.draftId, range, quote, instruction: instruction.trim() });
    setInstruction('');
    setAdded(true);
  };

  return (
    <div className="dc-float-card" data-testid="comment-popover">
      <div style={styles.row}>
        <span style={{ color: color.accent, display: 'inline-flex', alignItems: 'center' }}>
          <IconComment size={13} />
        </span>
        <span style={styles.sectionTitle}>{t('comment.title')}</span>
        <span className="dc-badge" style={{ fontVariantNumeric: 'tabular-nums' }}>
          {describeRange(range, t)}
        </span>
      </div>
      {quote !== null && quote.trim() !== '' ? (
        <div style={styles.quote}>{previewQuote(quote)}</div>
      ) : null}
      <textarea
        className="dc-textarea"
        value={instruction}
        placeholder={t('rewrite.placeholder')}
        aria-label={t('rewrite.instructionLabel')}
        onChange={(e) => {
          setInstruction(e.target.value);
          setAdded(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onAddClick();
          }
        }}
      />
      {added ? (
        <div className="dc-banner" style={bannerStyle('info')} role="status">
          {t('comment.added')}
        </div>
      ) : null}
      <div style={styles.row}>
        <span style={styles.label}>{t('comment.shortcut')}</span>
        <span style={styles.spacer} />
        <button
          type="button"
          className="dc-send-btn"
          style={{ height: 26, padding: '0 10px', fontSize: 12 }}
          disabled={blocked}
          onClick={onAddClick}
        >
          {t('comment.add')}
        </button>
      </div>
    </div>
  );
}

/** Space between the selection and the card, and between the card and the edges of the visible area. */
const GAP = 8;
const EDGE = 8;
/** Used until the card has been measured once. */
const FALLBACK_HEIGHT = 200;
const MAX_WIDTH = 580;
const SIDE_PADDING = 16;

interface Placement {
  top: number;
  left: number;
  width: number;
  side: 'above' | 'below';
}

/** Vertical extent of a selection in the coordinates of the card's offset parent. */
interface Anchor {
  top: number;
  bottom: number;
}

/** The non-empty DOM selection inside `scroller`, as a viewport rectangle; null when there is none. */
function selectionRect(scroller: HTMLElement, card: HTMLElement): DOMRect | null {
  const selection = scroller.ownerDocument.getSelection();
  if (selection === null || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  const inside = range.commonAncestorContainer;
  // Text selected inside the card itself (its quote, its text box) is not the passage being commented on.
  if (range.collapsed || !scroller.contains(inside) || card.contains(inside)) return null;
  const rect = range.getBoundingClientRect();
  return rect.width === 0 && rect.height === 0 ? null : rect;
}

/**
 * `CommentPopover` floating over the document, just above or below the selected text, so opening it never
 * moves anything in the panel. It goes on the side with more room inside the visible part of the scroll
 * area above the send bar and is clamped into that area. While the user drags a selection it is
 * hidden, so it never covers the text being selected; it stays mounted, so a half-written comment survives.
 * Must render inside `.dc-scroll`.
 */
export function FloatingCommentPopover(props: CommentPopoverProps): ReactElement {
  const wrap = useRef<HTMLDivElement | null>(null);
  const anchor = useRef<Anchor | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [dragging, setDragging] = useState(false);
  const { range } = props;
  const rangeKey = `${range.startLine}:${range.startOffset}-${range.endLine}:${range.endOffset}`;

  const place = useCallback((): void => {
    const el = wrap.current;
    const scroller = el?.closest<HTMLElement>('.dc-scroll') ?? null;
    if (el === null || el === undefined || scroller === null) return;
    // No layout (a test DOM, a hidden panel) gives no offset parent; the scroll area is the intended one.
    const parent = el.offsetParent instanceof HTMLElement ? el.offsetParent : scroller;
    const view = scroller.getBoundingClientRect();
    const box = parent.getBoundingClientRect();
    // Viewport -> offset-parent coordinates. A scrolling offset parent moves its content, not its box.
    const dy = -box.top - parent.clientTop + (parent === scroller ? scroller.scrollTop : 0);
    const dx = -box.left - parent.clientLeft + (parent === scroller ? scroller.scrollLeft : 0);
    const fresh = selectionRect(scroller, el);
    if (fresh !== null) anchor.current = { top: fresh.top + dy, bottom: fresh.bottom + dy };
    const viewTop = view.top + EDGE;
    const viewBottom = view.bottom - EDGE;
    const height = el.offsetHeight > 0 ? el.offsetHeight : FALLBACK_HEIGHT;
    const width = Math.max(0, Math.min(MAX_WIDTH, scroller.clientWidth - 2 * SIDE_PADDING));
    const left = view.left + (scroller.clientWidth - width) / 2 + dx;
    let top: number;
    let side: Placement['side'] = 'below';
    if (anchor.current === null) {
      top = viewBottom - height;
    } else {
      const selTop = anchor.current.top - dy;
      const selBottom = anchor.current.bottom - dy;
      const below = viewBottom - (selBottom + GAP);
      const above = selTop - GAP - viewTop;
      side = below >= height || below >= above ? 'below' : 'above';
      top = side === 'below' ? selBottom + GAP : selTop - GAP - height;
    }
    top = Math.min(Math.max(top, viewTop), Math.max(viewTop, viewBottom - height));
    setPlacement((current) => {
      const next = { top: top + dy, left, width, side };
      return current !== null &&
        current.top === next.top &&
        current.left === next.left &&
        current.width === next.width &&
        current.side === next.side
        ? current
        : next;
    });
  }, []);

  // A new selection: forget the old anchor and measure the new one before the browser paints.
  useLayoutEffect(() => {
    anchor.current = null;
    place();
  }, [rangeKey, place]);

  useEffect(() => {
    const el = wrap.current;
    const scroller = el?.closest<HTMLElement>('.dc-scroll') ?? null;
    if (el === null || scroller === null) return undefined;
    const doc = el.ownerDocument;
    const onDown = (e: PointerEvent): void => {
      const target = e.target instanceof Node ? e.target : null;
      if (target !== null && scroller.contains(target) && !el.contains(target)) setDragging(true);
    };
    const onUp = (): void => {
      setDragging(false);
      place();
    };
    doc.addEventListener('pointerdown', onDown, true);
    doc.addEventListener('pointerup', onUp, true);
    doc.addEventListener('pointercancel', onUp, true);
    const win = doc.defaultView;
    win?.addEventListener('resize', place);
    // The card grows (a notice appears, the text box is resized): keep its edge next to the selection.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => place());
    observer?.observe(el);
    observer?.observe(scroller);
    return () => {
      doc.removeEventListener('pointerdown', onDown, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', onUp, true);
      win?.removeEventListener('resize', place);
      observer?.disconnect();
    };
  }, [place]);

  const hidden = dragging || placement === null;
  const style: CSSProperties = {
    position: 'absolute',
    zIndex: 30,
    top: placement?.top ?? 0,
    left: placement?.left ?? 0,
    width: placement?.width ?? MAX_WIDTH,
    visibility: hidden ? 'hidden' : 'visible',
    pointerEvents: hidden ? 'none' : 'auto',
  };
  return (
    <div ref={wrap} className="dc-float-anchor" data-side={placement?.side ?? 'below'} style={style} data-testid="comment-float">
      <CommentPopover {...props} />
    </div>
  );
}
