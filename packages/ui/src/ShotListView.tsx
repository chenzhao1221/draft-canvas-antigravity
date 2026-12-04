import { useEffect, useMemo, useRef, type CSSProperties, type ReactElement } from 'react';
import {
  isValidRange,
  parseShotList,
  utf16ToCodePoint,
  type SelectionRange,
  type Shot,
  type ShotField,
  type ShotSegment,
} from '@draft-canvas/core';
import { useI18n } from './i18n';
import { color, styles } from './styles';

export interface ShotListViewProps {
  /** Identity of the shown document; a change drops the selection. */
  docKey: string;
  /** The source text: the user's working copy, else the version shown. */
  text: string;
  /** Accessible label of the card list. */
  label?: string;
  /** Called with the selection in source coordinates, or `null` when it collapses. Omit for a read-only view. */
  onSelectionChange?: (range: SelectionRange | null) => void;
  /** Changing this number drops the selection (the panel bumps it after adding a comment). */
  clearSelectionSignal?: number;
}

const HIGHLIGHT = 'dc-shot-selection';

interface Position {
  line: number;
  offset: number;
}

function before(a: Position, b: Position): boolean {
  return a.line < b.line || (a.line === b.line && a.offset < b.offset);
}

/**
 * What a plain click on a cell selects: the field's text for a field cell (its name when the field is
 * empty), the whole shot for the shot number. Null for a click outside any cell or on an absent field.
 */
export function cellTarget(target: Element): Element | null {
  const cell = target.closest('[data-cell]');
  if (cell === null) return null;
  const shot = cell.closest('[data-shot-block]');
  if (cell.getAttribute('data-cell') === 'shot') return shot;
  // An absent field has no source text of its own; the comment then goes on the whole shot.
  return cell.querySelector('[data-cell-value]') ?? cell.querySelector('[data-line]') ?? shot;
}

/** The segment span (`data-line`) that holds `node`, if any. */
function segmentOf(node: Node | null): HTMLElement | null {
  const element = node instanceof HTMLElement ? node : (node?.parentElement ?? null);
  return element?.closest<HTMLElement>('[data-line]') ?? null;
}

function positionIn(span: HTMLElement, utf16: number): Position {
  const text = span.textContent ?? '';
  return {
    line: Number(span.dataset['line']),
    offset: Number(span.dataset['offset']) + utf16ToCodePoint(text, Math.min(utf16, text.length)),
  };
}

/**
 * Maps one boundary of a DOM selection to source coordinates. A boundary inside a segment's text is exact.
 * A boundary elsewhere (a gap between cards, a "missing" placeholder) snaps to the start of the next
 * segment (`side` = start) or the end of the previous one (`side` = end).
 */
function boundaryToPosition(root: HTMLElement, node: Node, offset: number, side: 'start' | 'end'): Position | null {
  const own = segmentOf(node);
  if (own !== null && root.contains(own)) {
    if (node.nodeType === Node.TEXT_NODE) return positionIn(own, offset);
    return positionIn(own, offset === 0 ? 0 : (own.textContent ?? '').length);
  }
  const point = root.ownerDocument.createRange();
  point.setStart(node, offset);
  point.collapse(true);
  const spans = Array.from(root.querySelectorAll<HTMLElement>('[data-line]'));
  if (side === 'start') {
    const next = spans.find((s) => point.comparePoint(s, 0) >= 0);
    return next === undefined ? null : positionIn(next, 0);
  }
  const before = spans.filter((s) => point.comparePoint(s, s.childNodes.length) <= 0);
  const last = before[before.length - 1];
  return last === undefined ? null : positionIn(last, (last.textContent ?? '').length);
}

/**
 * Converts a DOM range inside the card list to a selection of the source text, or `null` when it covers
 * no source text. Exported for tests.
 */
export function domRangeToSelection(root: HTMLElement, range: Range, source: string): SelectionRange | null {
  const first = boundaryToPosition(root, range.startContainer, range.startOffset, 'start');
  const last = boundaryToPosition(root, range.endContainer, range.endOffset, 'end');
  if (first === null || last === null) return null;
  let start: Position = first;
  let end: Position = last;
  // Cells are not in source order (the 画面 cell is last, the shot number sits in a side rail), so widen
  // the range to every segment it covers: the source range runs from the earliest to the latest of them.
  for (const span of Array.from(root.querySelectorAll<HTMLElement>('[data-line]'))) {
    if (!range.intersectsNode(span)) continue;
    const length = (span.textContent ?? '').length;
    const s: Position = span.contains(range.startContainer) ? first : positionIn(span, 0);
    const e: Position = span.contains(range.endContainer) ? last : positionIn(span, length);
    if (!before(s, e)) continue;
    if (before(s, start)) start = s;
    if (before(end, e)) end = e;
  }
  if (end.line < start.line || (end.line === start.line && end.offset <= start.offset)) return null;
  const selection = { startLine: start.line, startOffset: start.offset, endLine: end.line, endOffset: end.offset };
  return isValidRange(source, selection) ? selection : null;
}

interface HighlightRegistry {
  set(name: string, value: unknown): void;
  delete(name: string): void;
}

/** The CSS Custom Highlight registry when the browser has one. It keeps the selection visible after focus moves to the comment box. */
function highlights(): { registry: HighlightRegistry; make: (r: Range) => unknown } | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  const Ctor = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (css?.highlights === undefined || Ctor === undefined) return null;
  return { registry: css.highlights, make: (r) => new Ctor(r) };
}

function Seg({ seg, style }: { seg: ShotSegment; style?: CSSProperties }): ReactElement {
  return (
    <span data-line={seg.line} data-offset={seg.offset} style={style}>
      {seg.text}
    </span>
  );
}

/** Short cells first (in this order), then any other fields, then the tall 画面 cell. */
const SHORT_FIELDS = ['口播', '隐喻'] as const;
const TALL_FIELD = '画面';

const lineBlock: CSSProperties = { display: 'block', whiteSpace: 'pre-wrap', wordBreak: 'break-word' };
const missingMark: CSSProperties = {
  color: color.warning,
  fontSize: 11.5,
  fontWeight: 500,
  padding: '1px 7px',
  borderRadius: 6,
  background: color.warnBg,
};

function hasText(field: ShotField | undefined): field is ShotField {
  return field !== undefined && field.value.some((seg) => seg.text.trim() !== '');
}

function FieldValue({ field }: { field: ShotField | undefined }): ReactElement {
  const { t } = useI18n();
  if (!hasText(field)) {
    return (
      <span style={missingMark} data-testid="shot-missing">
        {t('shots.missing')}
      </span>
    );
  }
  return (
    <div data-cell-value="">
      {field.value.map((seg) => (
        <Seg key={seg.line} seg={seg} style={lineBlock} />
      ))}
    </div>
  );
}

/**
 * Renders one field inside the storyboard card:
 * - `口播`: subdued voiceover reference line with quiet prefix tag
 * - `隐喻` / extra fields: compact pill tag
 * - `画面` (`tall`): dominant 16:9 cinema viewport block
 */
function FieldCell({ name, field, tall }: { name: string; field: ShotField | undefined; tall: boolean }): ReactElement {
  if (tall) {
    const label = field !== undefined ? <Seg seg={field.name} /> : <span>{name}</span>;
    return (
      <div className="dc-shot-visual" data-testid="shot-tall" data-cell="field">
        <div className="dc-shot-visual-label">
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <rect x="2" y="3.5" width="12" height="9" rx="1.5" />
          </svg>
          {label}
        </div>
        <div className="dc-shot-visual-body">
          <FieldValue field={field} />
        </div>
      </div>
    );
  }

  const isVoiceOver = name === '口播';
  const label =
    field !== undefined ? (
      <Seg seg={field.name} style={{ fontSize: 10.5, fontWeight: 600, color: color.faint, flexShrink: 0 }} />
    ) : (
      <span className="dc-shot-field-tag">{name}</span>
    );

  return (
    <div className={isVoiceOver ? 'dc-shot-vo' : 'dc-shot-subrow'} data-testid="shot-short" data-cell="field">
      {label}
      <FieldValue field={field} />
    </div>
  );
}

/** Timeline row: left shot-number rail + right card (compact voiceover/metaphor strip above dominant visual viewport). */
function ShotBlock({ shot }: { shot: Shot }): ReactElement {
  const used = new Set<ShotField>();
  const take = (name: string): ShotField | undefined => {
    const field = shot.fields.find((f) => f.name.text === name && !used.has(f));
    if (field !== undefined) used.add(field);
    return field;
  };
  const short = SHORT_FIELDS.map((name) => ({ name, field: take(name) }));
  const tall = take(TALL_FIELD);
  const extra = shot.fields.filter((f) => !used.has(f));
  return (
    <div className="dc-shot-row" data-shot-block="">
      <div className="dc-shot-rail">
        <div className="dc-shot-node" data-cell="shot" data-testid="shot-node">
          <Seg seg={shot.code} />
        </div>
        <div className="dc-shot-line" aria-hidden="true" />
      </div>
      <section className="dc-shot-card" data-testid="shot-card">
        <div className="dc-shot-top">
          <div className="dc-shot-meta">
            <div className="dc-shot-time">{shot.time !== undefined ? <Seg seg={shot.time} /> : null}</div>
          </div>
          {short.map(({ name, field }) => (
            <FieldCell key={name} name={name} field={field} tall={false} />
          ))}
          {extra.map((field) => (
            <FieldCell key={`${field.name.line}`} name={field.name.text} field={field} tall={false} />
          ))}
          {shot.other.length > 0 ? (
            <div style={{ color: color.muted, fontSize: '0.86em' }}>
              {shot.other.map((seg) => (
                <Seg key={seg.line} seg={seg} style={lineBlock} />
              ))}
            </div>
          ) : null}
        </div>
        <FieldCell name={TALL_FIELD} field={tall} tall />
      </section>
    </div>
  );
}

/**
 * A `type="shot-list"` draft shown as one card per shot. Every visible character of the source is a
 * segment that records its line and code-point offset, so a selection made on the cards maps back to the
 * source text exactly and the usual comment flow works unchanged. The cards are read-only: edits happen in
 * the source view.
 */
export function ShotListView({ docKey, text, label, onSelectionChange, clearSelectionSignal }: ShotListViewProps): ReactElement {
  const { t } = useI18n();
  const root = useRef<HTMLDivElement | null>(null);
  const list = useMemo(() => parseShotList(text), [text]);
  const latest = useRef({ onSelectionChange, text });
  latest.current = { onSelectionChange, text };
  /** true while this view reports a selection (the comment box is open). */
  const open = useRef(false);
  const report = (range: SelectionRange | null): void => {
    open.current = range !== null;
    latest.current.onSelectionChange?.(range);
  };

  useEffect(() => {
    const el = root.current;
    if (el === null || onSelectionChange === undefined) return undefined;
    const doc = el.ownerDocument;
    const hl = highlights();
    const clear = (): void => hl?.registry.delete(HIGHLIGHT);
    const onChange = (): void => {
      const selection = doc.getSelection();
      if (selection === null || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      // Focus moving to the comment box takes the selection away; keep the last range then.
      if (!el.contains(range.commonAncestorContainer)) return;
      if (range.collapsed) {
        clear();
        report(null);
        return;
      }
      const mapped = domRangeToSelection(el, range, latest.current.text);
      if (mapped === null) clear();
      else hl?.registry.set(HIGHLIGHT, hl.make(range.cloneRange()));
      report(mapped);
    };
    // A plain click on a cell (no drag) selects the whole cell, which opens the comment box like a selection.
    const onClick = (e: MouseEvent): void => {
      if (e.button !== 0 || !(e.target instanceof Element)) return;
      const selection = doc.getSelection();
      if (selection === null) return;
      if (!selection.isCollapsed && selection.anchorNode !== null && el.contains(selection.anchorNode)) return;
      const target = cellTarget(e.target);
      if (target === null || !el.contains(target)) return;
      const range = doc.createRange();
      range.selectNodeContents(target);
      selection.removeAllRanges();
      selection.addRange(range);
      onChange();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || !open.current) return;
      const selection = doc.getSelection();
      if (selection !== null && selection.rangeCount > 0 && el.contains(selection.getRangeAt(0).commonAncestorContainer)) {
        selection.removeAllRanges();
      }
      clear();
      report(null);
    };
    doc.addEventListener('selectionchange', onChange);
    doc.addEventListener('keydown', onKey);
    el.addEventListener('mouseup', onChange);
    el.addEventListener('keyup', onChange);
    el.addEventListener('click', onClick);
    return () => {
      doc.removeEventListener('selectionchange', onChange);
      doc.removeEventListener('keydown', onKey);
      el.removeEventListener('mouseup', onChange);
      el.removeEventListener('keyup', onChange);
      el.removeEventListener('click', onClick);
      clear();
      report(null);
    };
  }, [docKey, onSelectionChange === undefined]);

  useEffect(() => {
    if (clearSelectionSignal === undefined || clearSelectionSignal === 0) return;
    const el = root.current;
    const selection = el?.ownerDocument.getSelection();
    if (el !== null && el !== undefined && selection !== null && selection !== undefined && selection.rangeCount > 0) {
      if (el.contains(selection.getRangeAt(0).commonAncestorContainer)) selection.removeAllRanges();
    }
    highlights()?.registry.delete(HIGHLIGHT);
    report(null);
  }, [clearSelectionSignal]);

  return (
    <div
      ref={root}
      className="dc-shot-stage"
      role="region"
      aria-label={label}
      data-testid="shot-list"
      data-clickable={onSelectionChange !== undefined ? '' : undefined}
    >
      <style>{`::highlight(${HIGHLIGHT}) { background-color: color-mix(in srgb, ${color.accent} 24%, transparent); }`}</style>
      {list.intro.length > 0 ? (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            border: `1px dashed ${color.borderStrong}`,
            color: color.muted,
            fontSize: 14,
          }}
        >
          {list.intro.map((seg) => (
            <Seg key={seg.line} seg={seg} style={lineBlock} />
          ))}
        </div>
      ) : null}
      {list.shots.map((shot) => (
        <ShotBlock key={shot.code.line} shot={shot} />
      ))}
      {list.shots.length === 0 && list.intro.length === 0 ? <div style={styles.muted}>{t('shots.empty')}</div> : null}
    </div>
  );
}
