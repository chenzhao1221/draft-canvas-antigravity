import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import {
  SHOT_LIST_TYPE,
  parseShotList,
  type DraftComment,
  type DraftSessionController,
  type DraftState,
  type HostAdapter,
  type SelectionRange,
  type SessionSnapshot,
} from '@draft-canvas/core';
import { NoticeList, StatusBanners, parseDismissedBanners, type DismissibleBanner } from './Banners';
import { FloatingCommentPopover } from './CommentPopover';
import { DraftEditor } from './DraftEditor';
import { I18nContext, createI18n, parseLocale, resolveLocale, useI18n, type Locale, type MessageKey } from './i18n';
import {
  IconCards,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCode,
  IconCompare,
  IconCopy,
  IconDocument,
  IconRefresh,
  IconSoundOff,
  IconSoundOn,
  IconTerminal,
} from './icons';
import { MergeCompare } from './MergeCompare';
import { ReviewView } from './ReviewView';
import { ShotListView } from './ShotListView';
import { playUiSound, type SoundCue } from './sound';
import { StagingBar } from './StagingBar';
import { bannerStyle, styles } from './styles';
import { PANEL_STYLESHEET } from './stylesheet';
import {
  EDITOR_FONTS,
  FONT_STACKS,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
  clampFontSize,
  parseTextStyle,
  textStyleVariables,
  type EditorFont,
  type TextStyle,
} from './textStyle';
import {
  THEME_PRESETS,
  THEME_VARIABLES,
  inferThemeFromHostVariables,
  parseThemePreset,
  type ThemePreset,
} from './theme';
import { useDraftSession } from './useDraftSession';

/** Props of the panel (ADAPTER_INTERFACE section 14.1). */
export interface DraftCanvasPanelProps {
  adapter: HostAdapter;
  /** false while the panel is hidden; undefined counts as visible. */
  active?: boolean;
  /**
   * Text for the "how to open this panel" hint on hosts without `canAutoOpenPanel`. Pass a map to give one
   * text per language; the panel shows the one for the language in use.
   */
  openHint?: string | Partial<Record<Locale, string>>;
  /** Draft to focus when the host opens or retargets this view. */
  focusDraft?: { id: string };
  /** Delay before saving a working copy through the host adapter. */
  saveDebounceMs?: number;
  /** Show that the send button posts immediately in this host. */
  directSendLabel?: boolean;
  /**
   * Optional CSS custom properties applied to the panel root, for example `{ '--dc-accent': '#7c3aed' }`.
   * See `theme.ts` / `styles.ts` for the names. The UI package does not read any host theme API.
   */
  cssVariables?: Record<string, string>;
  /**
   * Language the host reports, as a BCP 47 tag, for example `zh-CN`. It ranks below the user's own choice
   * (`storedLocale` and the header toggle) and above the browser language. See `resolveLocale` in `i18n.ts`.
   */
  locale?: string;
  /** The language the user chose earlier with the header toggle; read once, when the panel mounts. */
  storedLocale?: string | null;
  /** Called when the user picks a language with the header toggle, so the host can persist it. */
  onLocaleChange?: (locale: Locale) => void;
  /** The text size and font the user chose earlier (JSON from `serializeTextStyle`); read once, on mount. */
  storedTextStyle?: string | null;
  /** Called when the user changes the text size or font, so the host can persist it. */
  onTextStyleChange?: (style: TextStyle) => void;
  /** The visual theme (`blue` | `paper` | `dark`) the user chose earlier; read once, on mount. */
  storedTheme?: string | null;
  /** Current preset when loaded asynchronously by the host. */
  theme?: ThemePreset;
  /** Called when the user switches the theme preset in the header, so the host can persist it. */
  onThemeChange?: (theme: ThemePreset) => void;
  /** Whether UI sounds were on last time (`'on'` / `'off'`); read once, on mount. Absent or other means off. */
  storedSound?: string | null;
  /** Current sound preference when loaded asynchronously by the host. */
  sound?: boolean;
  /** Called when the user turns UI sounds on or off, so the host can persist it. */
  onSoundChange?: (enabled: boolean) => void;
  /**
   * `false` when the host knows new replies will not reach the panel (for Kiro Crew: the chat events
   * permission is not granted). The panel then shows a warning. `undefined` counts as true.
   */
  liveUpdates?: boolean;
  /** Re-read the current chat this often while visible, in ms (safety net for lost pushes). Off when absent. */
  refreshIntervalMs?: number;
  /** Banners the user closed earlier (JSON array from `onDismissedBannersChange`); read once, on mount. */
  storedDismissedBanners?: string | null;
  /** Called with the JSON array of closed banners, so the host can persist it. */
  onDismissedBannersChange?: (json: string) => void;
  /** Returns the host's diagnostic log; when given, the preferences popover shows a "Diagnostics" button. */
  diagnostics?: () => string;
}

/** What the user is looking at for one draft. Not part of the session, so it lives in the panel. */
interface DraftView {
  /** Version shown read-only; null follows the latest version. */
  version: number | null;
  compare: { a: number; b: number } | null;
  showChanges: boolean;
  previewHidden: boolean;
  /** true shows a `shot-list` draft as source text instead of cards. */
  source: boolean;
}

const DEFAULT_VIEW: DraftView = { version: null, compare: null, showChanges: false, previewHidden: false, source: false };

const STATUS_KEY: Record<DraftState['status'], MessageKey | null> = {
  clean: null,
  dirty: 'status.dirty',
  staged: 'status.staged',
  'staged-stale': 'status.staged-stale',
  sent: 'status.sent',
  'stale-base': 'status.stale-base',
};

const STALE_KEY: Record<NonNullable<DraftState['staleReason']>, MessageKey> = {
  base_missing: 'stale.base_missing',
  base_changed: 'stale.base_changed',
  newer_version: 'stale.newer_version',
};

/** Badge colour per status: edits not yet sent stand out, sent ones stay neutral. */
const STATUS_TONE: Partial<Record<DraftState['status'], CSSProperties>> = {
  dirty: styles.badgeWarning,
  'staged-stale': styles.badgeWarning,
  'stale-base': styles.badgeDanger,
};

function sameRange(a: SelectionRange | null, b: SelectionRange | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.startLine === b.startLine &&
    a.startOffset === b.startOffset &&
    a.endLine === b.endLine &&
    a.endOffset === b.endOffset
  );
}

function draftLabel(draft: DraftState): string {
  return draft.title !== undefined && draft.title !== '' ? draft.title : draft.draftId;
}

function DraftTabLabel({ draft }: { draft: DraftState }): ReactElement {
  const { t } = useI18n();
  const isShotList = draft.type === SHOT_LIST_TYPE;
  const kind = t(isShotList ? 'draft.storyboard' : 'draft.script');
  const title = draft.title?.replace(/(?:\s+-\s+|\s*·\s*)(口播稿|分镜)\s*$/, '').trim() || draft.draftId;

  return (
    <>
      {isShotList ? <IconCards size={12} /> : <IconDocument size={12} />}
      <span>{kind} · </span>
      <span className="dc-draft-tab-title" title={title}>{title}</span>
    </>
  );
}

/** Language names are written in their own language so they stay readable in either table. */
const LANGUAGE_CHOICES: ReadonlyArray<{ locale: Locale; label: string; lang: string }> = [
  { locale: 'en', label: 'English', lang: 'en' },
  { locale: 'zh-CN', label: '中文', lang: 'zh-CN' },
];

const FONT_SAMPLE: Record<EditorFont, string> = {
  hei: '永',
  song: '永',
  kai: '永',
  mono: 'Aa',
};

/** Segmented three-theme switcher (Blue / Paper / Night). */
function ThemeToggle({ current, onChoose }: { current: ThemePreset; onChoose: (theme: ThemePreset) => void }): ReactElement {
  const { t } = useI18n();
  return (
    <div className="dc-seg" role="group" aria-label={t('theme.label')} data-testid="theme-toggle">
      {THEME_PRESETS.map((preset) => (
        <button
          key={preset}
          type="button"
          className="dc-seg-btn"
          aria-pressed={current === preset}
          data-testid={`theme-${preset}`}
          onClick={() => onChoose(preset)}
        >
          <span className={`dc-swatch dc-swatch-${preset}`} aria-hidden="true" />
          {t(`theme.${preset}`)}
        </button>
      ))}
    </div>
  );
}

/** Two-button language switch inside the Aa preferences popover. */
function LanguageToggle({ current, onChoose }: { current: Locale; onChoose: (locale: Locale) => void }): ReactElement {
  const { t } = useI18n();
  return (
    <div className="dc-seg" role="group" aria-label={t('lang.label')} data-testid="language-toggle">
      {LANGUAGE_CHOICES.map((choice) => (
        <button
          key={choice.locale}
          type="button"
          lang={choice.lang}
          className="dc-seg-btn"
          aria-pressed={current === choice.locale}
          onClick={() => onChoose(choice.locale)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

/** Visual 4-card font selector + slider/stepper size control inside the Aa popover. */
function TextStyleControls({ value, onChange }: { value: TextStyle; onChange: (next: TextStyle) => void }): ReactElement {
  const { t } = useI18n();
  const atMin = value.size <= MIN_FONT_SIZE;
  const atMax = value.size >= MAX_FONT_SIZE;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }} role="group" aria-label={t('text.label')} data-testid="text-style">
      <div className="dc-pop-section">
        <div className="dc-pop-label">
          <span>{t('prefs.font')}</span>
          <span>{t(`font.${value.font}`)}</span>
        </div>
        <div className="dc-font-grid">
          {EDITOR_FONTS.map((font) => (
            <button
              key={font}
              type="button"
              className="dc-font-card"
              aria-pressed={value.font === font}
              data-testid={`font-card-${font}`}
              onClick={() => onChange({ ...value, font })}
            >
              <span className="dc-font-card-sample" style={{ fontFamily: FONT_STACKS[font] }}>
                {FONT_SAMPLE[font]}
              </span>
              <span className="dc-font-card-name">{t(`font.${font}`)}</span>
            </button>
          ))}
        </div>
        {/* Accessible select kept visually hidden so keyboard/assistive tech and existing integrations stay seamless */}
        <select
          className="dc-sr-only"
          aria-label={t('text.font')}
          data-testid="text-font"
          value={value.font}
          onChange={(e) => {
            const font = EDITOR_FONTS.find((f) => f === e.target.value);
            if (font !== undefined) onChange({ ...value, font });
          }}
        >
          {EDITOR_FONTS.map((font) => (
            <option key={font} value={font}>
              {t(`font.${font}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="dc-pop-section">
        <div className="dc-pop-label">
          <span>{t('prefs.size')}</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }} data-testid="text-size">
            {t('text.size', { n: value.size })}
          </span>
        </div>
        <div className="dc-size-row">
          <button
            type="button"
            className="dc-btn dc-btn-ghost dc-btn-sm"
            style={{ height: 22, padding: '0 6px', fontSize: 11 }}
            disabled={atMin}
            aria-label={t('text.smaller')}
            title={t('text.smaller')}
            onClick={() => onChange({ ...value, size: clampFontSize(value.size - 1) })}
          >
            A−
          </button>
          <input
            type="range"
            className="dc-size-slider"
            min={MIN_FONT_SIZE}
            max={MAX_FONT_SIZE}
            value={value.size}
            aria-label={t('prefs.size')}
            onChange={(e) => onChange({ ...value, size: clampFontSize(Number(e.target.value)) })}
          />
          <button
            type="button"
            className="dc-btn dc-btn-ghost dc-btn-sm"
            style={{ height: 22, padding: '0 6px', fontSize: 12 }}
            disabled={atMax}
            aria-label={t('text.larger')}
            title={t('text.larger')}
            onClick={() => onChange({ ...value, size: clampFontSize(value.size + 1) })}
          >
            A+
          </button>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ openHint, phase }: { openHint: string | undefined; phase: SessionSnapshot['phase'] }): ReactElement {
  const { t } = useI18n();
  return (
    <div className="dc-empty-card" style={styles.muted} data-testid="empty-state">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--dc-fg, #0F172A)' }}>
        <IconDocument size={16} />
        <span style={styles.title}>{phase === 'ready' ? t('empty.noDrafts') : t('empty.waiting')}</span>
      </div>
      <div style={{ fontSize: 13, lineHeight: 1.65 }}>{t('empty.ask')}</div>
      <div style={{ fontSize: 12.5, lineHeight: 1.65, opacity: 0.9 }}>{t('empty.skill')}</div>
      {openHint !== undefined && openHint !== '' ? (
        <div style={{ fontSize: 12, paddingTop: 4, opacity: 0.85 }}>{openHint}</div>
      ) : null}
    </div>
  );
}

interface DraftBodyProps {
  controller: DraftSessionController;
  snapshot: SessionSnapshot;
  draft: DraftState;
  showInlineTitle: boolean;
  view: DraftView;
  setView: (patch: Partial<DraftView>) => void;
  selection: SelectionRange | null;
  onSelectionChange: (range: SelectionRange | null) => void;
  onAddComment: (comment: DraftComment) => void;
  onSoundCue: (cue: SoundCue) => void;
}

/** Inline document controls, editor, and floating comment box. */
function DraftBody({
  controller,
  snapshot,
  draft,
  showInlineTitle,
  view,
  setView,
  selection,
  onSelectionChange,
  onAddComment,
  onSoundCue,
}: DraftBodyProps): ReactElement {
  const { t } = useI18n();
  const [clearSelectionSignal, setClearSelectionSignal] = useState(0);
  const addComment = useCallback(
    (comment: DraftComment) => {
      onAddComment(comment);
      onSoundCue('add');
      setClearSelectionSignal((n) => n + 1);
    },
    [onAddComment, onSoundCue],
  );
  const total = draft.versions.length;
  const latest = draft.versions[total - 1];
  const shownN = view.version ?? total;
  const olderShown = total > 0 && shownN < total;
  const previewVisible = draft.preview !== undefined && snapshot.active && !view.previewHidden;
  const statusKey = STATUS_KEY[draft.status];
  const statusLabel = statusKey === null ? null : t(statusKey);
  const working = draft.workingCopy;
  const shownType = olderShown ? draft.versions[shownN - 1]?.type : draft.type;
  const isShotList = shownType === SHOT_LIST_TYPE;
  const showCards = isShotList && !view.source;

  const activeText =
    draft.preview !== undefined && previewVisible
      ? draft.preview.body
      : olderShown
        ? (draft.versions[shownN - 1]?.body ?? latest?.body ?? '')
        : (working?.text ?? latest?.body ?? '');

  const telemetry = useMemo(() => {
    if (activeText === '') return null;
    if (isShotList) {
      const count = parseShotList(activeText).shots.length;
      return count > 0 ? t('stats.shots', { n: count }) : null;
    }
    const chars = activeText.replace(/\s+/g, '').length;
    const mins = Math.max(1, Math.round(chars / 280));
    return chars > 0 ? t('stats.chars', { n: chars, m: mins }) : null;
  }, [activeText, isShotList, t]);

  const onEdit = useCallback(
    (text: string) => {
      controller.edit(draft.draftId, text);
    },
    [controller, draft.draftId],
  );

  const goto = (n: number): void => {
    onSoundCue('tap');
    setView({ version: n >= total ? null : Math.max(1, n), compare: null, showChanges: false });
  };
  const compare = view.compare;
  const compareA = compare !== null ? draft.versions[compare.a - 1] : undefined;
  const compareB = compare !== null ? draft.versions[compare.b - 1] : undefined;

  const metaStrip = (
    <div className="dc-meta-strip">
      {showInlineTitle ? <span style={styles.title}>{draftLabel(draft)}</span> : null}
      {total > 0 ? (
        <>
          <div className="dc-version-pill">
            <button
              type="button"
              disabled={shownN <= 1}
              aria-label={t('version.prev')}
              title={t('version.prev')}
              onClick={() => goto(shownN - 1)}
            >
              <IconChevronLeft size={12} />
            </button>
            <span className="dc-version-val" data-testid="version-label">
              {t('version.label', { n: shownN, total })}
            </span>
            <button
              type="button"
              disabled={!olderShown}
              aria-label={t('version.next')}
              title={t('version.next')}
              onClick={() => goto(shownN + 1)}
            >
              <IconChevronRight size={12} />
            </button>
          </div>
          {olderShown ? (
            <button type="button" className="dc-btn dc-btn-sm" onClick={() => goto(total)}>
              {t('version.latest')}
            </button>
          ) : null}
          {total >= 2 ? (
            <button
              type="button"
              className={`dc-btn dc-btn-sm${compare !== null ? ' dc-btn-active' : ''}`}
              aria-pressed={compare !== null}
              onClick={() => {
                onSoundCue('switch');
                setView({
                  compare: compare !== null ? null : { a: Math.max(1, total - 1), b: total },
                  showChanges: false,
                });
              }}
            >
              <IconCompare size={12} />
              {compare !== null ? t('compare.close') : t('compare.open')}
            </button>
          ) : null}
          {isShotList ? (
            <span className="dc-seg" role="group" aria-label={t('shots.toggle')}>
              <button
                type="button"
                className="dc-seg-btn"
                aria-pressed={!view.source}
                onClick={() => {
                  if (view.source) onSoundCue('switch');
                  setView({ source: false });
                }}
              >
                <IconCards size={12} />
                {t('shots.cards')}
              </button>
              <button
                type="button"
                className="dc-seg-btn"
                aria-pressed={view.source}
                onClick={() => {
                  if (!view.source) onSoundCue('switch');
                  setView({ source: true });
                }}
              >
                <IconCode size={12} />
                {t('shots.source')}
              </button>
            </span>
          ) : null}
        </>
      ) : null}
      <span style={styles.spacer} />
      {telemetry !== null ? <span className="dc-telemetry">{telemetry}</span> : null}
      {draft.preview !== undefined && snapshot.active ? (
        <span className="dc-badge" style={styles.badgeStreaming} data-testid="streaming-badge">
          <span
            aria-hidden="true"
            className={`dc-dot${draft.preview.closed ? '' : ' dc-dot-pulse'}`}
          />
          {draft.preview.closed ? t('badge.received') : t('badge.streaming')}
        </span>
      ) : null}
      {statusLabel !== null ? (
        <span className="dc-badge" style={STATUS_TONE[draft.status]} data-testid="status-badge">
          {draft.status === 'dirty' || draft.status === 'staged-stale' ? (
            <span aria-hidden="true" className="dc-dot" />
          ) : null}
          {statusLabel}
        </span>
      ) : null}
    </div>
  );

  const compareControls =
    compare !== null ? (
      <div className="dc-meta-strip">
        <label style={{ ...styles.muted, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          {t('compare.from')}
          <select
            className="dc-select"
            value={compare.a}
            onChange={(e) => setView({ compare: { a: Number(e.target.value), b: compare.b } })}
          >
            {draft.versions.map((v) => (
              <option key={v.n} value={v.n}>
                v{v.n}
              </option>
            ))}
          </select>
        </label>
        <label style={{ ...styles.muted, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          {t('compare.to')}
          <select
            className="dc-select"
            value={compare.b}
            onChange={(e) => setView({ compare: { a: compare.a, b: Number(e.target.value) } })}
          >
            {draft.versions.map((v) => (
              <option key={v.n} value={v.n}>
                v{v.n}
              </option>
            ))}
          </select>
        </label>
      </div>
    ) : null;

  const staleBanner =
    draft.status === 'stale-base' && draft.staleReason !== undefined ? (
      <div className="dc-banner" style={bannerStyle('warning')} role="alert">
        <span style={styles.spacer}>{t(STALE_KEY[draft.staleReason])}</span>
        <button type="button" className="dc-btn dc-btn-sm" onClick={() => controller.openReview(draft.draftId)}>
          {t('stale.reviewLatest')}
        </button>
        <button type="button" className="dc-btn dc-btn-sm dc-btn-danger" onClick={() => controller.discardChanges(draft.draftId)}>
          {t('stale.discard')}
        </button>
      </div>
    ) : null;

  let main: ReactElement;
  let canRewrite = false;
  if (draft.review !== undefined) {
    const review = draft.review;
    main = (
      <ReviewView
        review={review}
        onDecision={(i, d) => controller.setReviewDecision(draft.draftId, i, d)}
        onDecideAll={(d) => controller.setAllReviewDecisions(draft.draftId, d)}
        onDone={() => controller.finishReview(draft.draftId)}
        onCancel={() => controller.cancelReview(draft.draftId)}
      />
    );
  } else if (compare !== null && compareA !== undefined && compareB !== undefined) {
    main = (
      <MergeCompare
        left={compareA.body}
        right={compareB.body}
        leftLabel={`v${compareA.n}`}
        rightLabel={`v${compareB.n}`}
        lang={draft.lang}
      />
    );
  } else if (view.showChanges && working !== undefined && latest !== undefined) {
    const base = draft.versions[working.baseVersion - 1] ?? latest;
    main = (
      <MergeCompare
        left={base.body}
        right={working.text}
        leftLabel={t('view.agentVersion', { n: base.n })}
        rightLabel={t('view.yourChanges')}
        lang={draft.lang}
      />
    );
  } else if (draft.preview !== undefined && previewVisible) {
    main = (
      <DraftEditor
        docKey={`${draft.draftId}:preview:${draft.preview.messageId}`}
        text={draft.preview.body}
        readOnly
        lang={draft.preview.lang}
        label={t('view.streamingPreview')}
      />
    );
  } else if (latest !== undefined && olderShown && showCards) {
    const shown = draft.versions[shownN - 1] ?? latest;
    main = (
      <ShotListView
        docKey={`${draft.draftId}:v${shown.n}:readonly`}
        text={shown.body}
        label={t('view.versionReadOnly', { n: shown.n })}
      />
    );
  } else if (latest !== undefined && !olderShown && showCards) {
    canRewrite = draft.editable;
    main = (
      <ShotListView
        docKey={`${draft.draftId}:v${latest.n}`}
        text={working?.text ?? latest.body}
        label={t('shots.label', { title: draftLabel(draft) })}
        onSelectionChange={onSelectionChange}
        clearSelectionSignal={clearSelectionSignal}
      />
    );
  } else if (latest !== undefined && olderShown) {
    const shown = draft.versions[shownN - 1] ?? latest;
    main = (
      <DraftEditor
        docKey={`${draft.draftId}:v${shown.n}:readonly`}
        text={shown.body}
        readOnly
        lang={shown.lang}
        label={t('view.versionReadOnly', { n: shown.n })}
      />
    );
  } else if (latest !== undefined) {
    canRewrite = draft.editable;
    main = (
      <DraftEditor
        docKey={`${draft.draftId}:v${latest.n}`}
        text={working?.text ?? latest.body}
        readOnly={!draft.editable}
        lang={latest.lang}
        label={t('view.latestVersion', { title: draftLabel(draft) })}
        onChange={onEdit}
        onSelectionChange={onSelectionChange}
        clearSelectionSignal={clearSelectionSignal}
      />
    );
  } else {
    main = <div style={{ ...styles.box, ...styles.muted }}>{t('draft.waitingFinish')}</div>;
  }

  const showSelection = canRewrite && selection !== null && draft.review === undefined;

  return (
    <>
      {metaStrip}
      {compareControls}
      {draft.preview !== undefined && snapshot.active && total > 0 ? (
        <div className="dc-banner" style={bannerStyle('info')} role="status">
          <span style={styles.spacer}>{previewVisible ? t('incoming.showing') : t('incoming.arriving')}</span>
          <button
            type="button"
            className="dc-btn dc-btn-sm"
            onClick={() => setView({ previewHidden: !view.previewHidden })}
          >
            {previewVisible ? t('incoming.showCurrent') : t('incoming.showIncoming')}
          </button>
        </div>
      ) : null}
      {staleBanner}
      {main}
      {showSelection && selection !== null ? (
        <FloatingCommentPopover draft={draft} range={selection} mode={snapshot.rewrite} onAdd={addComment} />
      ) : null}
    </>
  );
}

/**
 * The Draft Canvas side panel (ADAPTER_INTERFACE section 14.1, design section 6). It owns one
 * `DraftSessionController` for `adapter` and renders its snapshots: single 48px frosted header,
 * origin-aware `Aa` preferences popover, elevated manuscript/storyboard canvas, floating comment
 * popover, and frosted-glass command dock.
 */
export function DraftCanvasPanel({
  adapter,
  active,
  openHint: openHintProp,
  focusDraft,
  saveDebounceMs,
  directSendLabel,
  cssVariables,
  locale,
  storedLocale,
  onLocaleChange,
  storedTextStyle,
  onTextStyleChange,
  storedTheme,
  theme,
  onThemeChange,
  storedSound,
  sound,
  onSoundChange,
  liveUpdates,
  refreshIntervalMs,
  storedDismissedBanners,
  onDismissedBannersChange,
  diagnostics,
}: DraftCanvasPanelProps): ReactElement {
  const { controller, snapshot } = useDraftSession(adapter, active, refreshIntervalMs, saveDebounceMs);
  const [dismissedBanners, setDismissedBanners] = useState(() => parseDismissedBanners(storedDismissedBanners));
  const dismissBanner = useCallback(
    (banner: DismissibleBanner) => {
      setDismissedBanners((current) => {
        const next = new Set(current);
        next.add(banner);
        onDismissedBannersChange?.(JSON.stringify([...next]));
        return next;
      });
    },
    [onDismissedBannersChange],
  );
  const [selectedId, setSelectedId] = useState<string | null>(focusDraft?.id ?? null);
  const [views, setViews] = useState<Record<string, DraftView>>({});
  const [selection, setSelection] = useState<SelectionRange | null>(null);
  useEffect(() => {
    if (focusDraft !== undefined) {
      setSelectedId(focusDraft.id);
      setSelection(null);
    }
  }, [focusDraft]);
  const [comments, setComments] = useState<DraftComment[]>([]);
  const [chosenSound, setChosenSound] = useState(() => storedSound === 'on');
  const soundEnabled = sound ?? chosenSound;
  const [prefsOpen, setPrefsOpen] = useState(false);

  const headerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!prefsOpen) return undefined;
    const onDocDown = (e: MouseEvent): void => {
      const target = e.target as Node | null;
      if (target !== null && headerRef.current !== null && !headerRef.current.contains(target)) {
        setPrefsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPrefsOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [prefsOpen]);

  const emitSound = useCallback(
    (cue: SoundCue) => {
      playUiSound(cue, soundEnabled);
    },
    [soundEnabled],
  );

  const addComment = useCallback((comment: DraftComment) => setComments((all) => [...all, comment]), []);
  const removeComment = useCallback((index: number) => setComments((all) => all.filter((_, i) => i !== index)), []);
  const clearComments = useCallback(() => setComments([]), []);

  // Comments belong to one chat's drafts.
  const sessionKey = snapshot?.session?.sessionId ?? null;
  useEffect(() => {
    setComments([]);
  }, [sessionKey]);

  const [chosenLocale, setChosenLocale] = useState<Locale | null>(() => parseLocale(storedLocale));
  const i18n = useMemo(
    () => createI18n(resolveLocale({ stored: chosenLocale, ...(locale !== undefined ? { preferred: locale } : {}) })),
    [chosenLocale, locale],
  );
  const openHint = typeof openHintProp === 'object' ? openHintProp[i18n.locale] : openHintProp;
  const chooseLocale = useCallback(
    (next: Locale) => {
      setChosenLocale(next);
      onLocaleChange?.(next);
      playUiSound('switch', soundEnabled);
    },
    [onLocaleChange, soundEnabled],
  );

  const [chosenTheme, setChosenTheme] = useState<ThemePreset | null>(() => parseThemePreset(storedTheme));
  const preferredTheme = theme ?? chosenTheme;
  const activeTheme: ThemePreset = preferredTheme ?? inferThemeFromHostVariables(cssVariables);
  const chooseTheme = useCallback(
    (next: ThemePreset) => {
      setChosenTheme(next);
      onThemeChange?.(next);
      playUiSound('switch', soundEnabled);
    },
    [onThemeChange, soundEnabled],
  );

  const [textStyle, setTextStyle] = useState<TextStyle>(() => parseTextStyle(storedTextStyle ?? null));
  const changeTextStyle = useCallback(
    (next: TextStyle) => {
      setTextStyle(next);
      onTextStyleChange?.(next);
      playUiSound('tap', soundEnabled);
    },
    [onTextStyleChange, soundEnabled],
  );

  const [diagText, setDiagText] = useState<string | null>(null);

  const rootStyle = useMemo<CSSProperties>(() => {
    const themeVars =
      preferredTheme !== null
        ? THEME_VARIABLES[preferredTheme]
        : { ...THEME_VARIABLES[activeTheme], ...(cssVariables ?? {}) };
    return {
      ...styles.root,
      ...(themeVars as CSSProperties),
      ...(textStyleVariables(textStyle) as CSSProperties),
      ...(active === false ? styles.hidden : {}),
    };
  }, [preferredTheme, activeTheme, cssVariables, active, textStyle]);

  const onSelectionChange = useCallback((range: SelectionRange | null) => {
    setSelection((current) => (sameRange(current, range) ? current : range));
  }, []);

  const { t } = i18n;

  const headerRight = (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
      <ThemeToggle current={activeTheme} onChoose={chooseTheme} />
      <button
        type="button"
        className="dc-icon-btn"
        aria-pressed={soundEnabled}
        aria-label={soundEnabled ? t('sound.on') : t('sound.off')}
        title={soundEnabled ? t('sound.on') : t('sound.off')}
        data-testid="sound-toggle"
        onClick={() => {
          const next = !soundEnabled;
            setChosenSound(next);
          onSoundChange?.(next);
          if (next) playUiSound('switch', true);
        }}
      >
        {soundEnabled ? <IconSoundOn size={14} /> : <IconSoundOff size={14} />}
      </button>
      <button
        type="button"
        className="dc-icon-btn"
        aria-expanded={prefsOpen}
        aria-label={t('prefs.button')}
        title={t('prefs.button')}
        data-testid="prefs-toggle"
        onClick={() => {
          emitSound('tap');
          setPrefsOpen((o) => !o);
        }}
      >
        Aa
      </button>
      <div
        className={`dc-popover${prefsOpen ? ' open' : ''}`}
        role="region"
        aria-label={t('prefs.button')}
        data-testid="prefs-popover"
      >
        <TextStyleControls value={textStyle} onChange={changeTextStyle} />
        <div
          className="dc-pop-section"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 8,
            borderTop: '1px solid var(--dc-border, rgba(15,23,42,0.08))',
          }}
        >
          <span className="dc-pop-label">{t('lang.label')}</span>
          <LanguageToggle current={i18n.locale} onChoose={chooseLocale} />
        </div>
        {diagnostics !== undefined ? (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className={`dc-btn dc-btn-ghost dc-btn-sm${diagText !== null ? ' dc-btn-active' : ''}`}
              data-testid="diagnostics-button"
              onClick={() => {
                setDiagText((open) => (open === null ? diagnostics() : null));
                setPrefsOpen(false);
              }}
            >
              <IconTerminal size={12} />
              {t('diag.button')}
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );

  const diagDrawer =
    diagText !== null && diagnostics !== undefined ? (
      <div style={styles.box} data-testid="diagnostics">
        <div style={styles.row}>
          <span style={styles.sectionTitle}>{t('diag.title')}</span>
          <span style={styles.spacer} />
          <button type="button" className="dc-btn dc-btn-sm" onClick={() => setDiagText(diagnostics())}>
            <IconRefresh size={12} />
            {t('diag.refresh')}
          </button>
          <button
            type="button"
            className="dc-btn dc-btn-sm"
            onClick={() => void navigator.clipboard?.writeText(diagText).catch(() => undefined)}
          >
            <IconCopy size={12} />
            {t('diag.copy')}
          </button>
          <button
            type="button"
            className="dc-btn dc-btn-ghost dc-btn-icon"
            aria-label={t('action.dismiss')}
            onClick={() => setDiagText(null)}
          >
            <IconClose size={13} />
          </button>
        </div>
        <textarea
          readOnly
          className="dc-textarea"
          style={{ minHeight: 180, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 12 }}
          value={diagText}
        />
      </div>
    ) : null;

  if (controller === null || snapshot === null) {
    return (
      <I18nContext.Provider value={i18n}>
        <div
          className="dc-root"
          style={rootStyle}
          data-testid="draft-canvas-panel"
          data-dc-theme={activeTheme}
          lang={i18n.locale}
        >
          <style data-dc-stylesheet="">{PANEL_STYLESHEET}</style>
          <header ref={headerRef} className="dc-header">
            {headerRight}
          </header>
          <div className="dc-scroll">
            {diagDrawer}
            <div style={{ ...styles.muted, margin: 'auto' }}>{t('panel.starting')}</div>
          </div>
        </div>
      </I18nContext.Provider>
    );
  }

  const drafts = snapshot.drafts;
  const selected = drafts.find((d) => d.draftId === selectedId) ?? drafts[drafts.length - 1];
  const view = selected !== undefined ? (views[selected.draftId] ?? DEFAULT_VIEW) : DEFAULT_VIEW;
  const setView = (patch: Partial<DraftView>): void => {
    if (selected === undefined) return;
    const id = selected.draftId;
    setSelection(null);
    setViews((all) => ({ ...all, [id]: { ...(all[id] ?? DEFAULT_VIEW), ...patch } }));
  };

  const mustChoose = snapshot.session === null && snapshot.sessions.length > 0;
  const sessionPicker =
    snapshot.sessions.length > 1 || mustChoose ? (
      <label
        style={
          mustChoose
            ? { ...styles.title, display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }
            : { ...styles.muted, display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }
        }
      >
        {mustChoose ? t('session.choose') : t('session.chat')}
        <select
          className="dc-select"
          aria-label={t('session.chat')}
          data-testid="session-picker"
          value={snapshot.session?.sessionId ?? ''}
          onChange={(e) => {
            const ref = snapshot.sessions.find((s) => s.sessionId === e.target.value);
            if (ref !== undefined) void controller.selectSession(ref);
          }}
        >
          {snapshot.session === null ? <option value="">{t('session.chooseOption')}</option> : null}
          {snapshot.sessions.map((s) => (
            <option key={s.sessionId} value={s.sessionId}>
              {s.title ?? s.sessionId}
            </option>
          ))}
        </select>
      </label>
    ) : null;

  const draftTabs =
    drafts.length > 1 ? (
      <div className="dc-draft-tabs">
        {drafts.map((d) => (
          <button
            key={d.draftId}
            type="button"
            className="dc-draft-tab"
            aria-pressed={selected?.draftId === d.draftId}
            title={d.draftId}
            onClick={() => {
              emitSound('tap');
              setSelection(null);
              setSelectedId(d.draftId);
            }}
          >
            <DraftTabLabel draft={d} />
            {d.preview !== undefined && snapshot.active ? <span>⋯</span> : null}
            {d.status === 'dirty' || d.status === 'staged-stale' ? (
              <span
                aria-hidden="true"
                style={{ width: 5, height: 5, borderRadius: 999, background: 'var(--dc-warning, #B45309)' }}
              />
            ) : null}
          </button>
        ))}
      </div>
    ) : selected !== undefined ? (
      <div className="dc-draft-heading">
        <DraftTabLabel draft={selected} />
      </div>
    ) : null;

  const noSession = snapshot.phase === 'ready' && snapshot.session === null;
  const permissionDenied = drafts.length === 0 && snapshot.notices.some((n) => n.code === 'permission_denied');
  const permissionBox = permissionDenied ? (
    <div className="dc-banner" style={bannerStyle('warning')} role="alert" data-testid="permission-needed">
      <div>
        <div style={styles.title}>{t('permission.title')}</div>
        <div style={{ marginTop: 2 }}>{t('permission.how', { host: snapshot.host.info.displayName })}</div>
      </div>
    </div>
  ) : null;

  return (
    <I18nContext.Provider value={i18n}>
      <div
        className="dc-root"
        style={rootStyle}
        data-testid="draft-canvas-panel"
        data-dc-theme={activeTheme}
        lang={i18n.locale}
        aria-hidden={active === false ? true : undefined}
      >
        <style data-dc-stylesheet="">{PANEL_STYLESHEET}</style>
        <header ref={headerRef} className="dc-header">
          {sessionPicker}
          {draftTabs}
          {headerRight}
        </header>
        <div className="dc-scroll">
          {diagDrawer}
          <StatusBanners snapshot={snapshot} controller={controller} dismissed={dismissedBanners} onDismiss={dismissBanner} />
          <NoticeList notices={snapshot.notices} controller={controller} />
          {liveUpdates === false ? (
            <div className="dc-banner" style={bannerStyle('warning')} role="alert" data-testid="no-live-updates">
              {t('banner.noLiveUpdates', { host: snapshot.host.info.displayName })}
            </div>
          ) : null}

          {permissionBox}

          {noSession && !permissionDenied ? (
            <div className="dc-empty-card" style={styles.muted} data-testid="no-session">
              {snapshot.sessions.length > 0 ? (
                <div>{t('nosession.pick')}</div>
              ) : (
                <>
                  <div>{t('nosession.none')}</div>
                  <div>
                    <button type="button" className="dc-btn dc-btn-sm" onClick={() => void controller.refresh()}>
                      <IconRefresh size={12} />
                      {t('nosession.checkAgain')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : null}

          {selected === undefined ? (
            noSession || permissionDenied ? null : <EmptyState openHint={openHint} phase={snapshot.phase} />
          ) : (
            <DraftBody
              controller={controller}
              snapshot={snapshot}
              draft={selected}
              showInlineTitle={drafts.length > 1}
              view={view}
              setView={setView}
              selection={selection}
              onSelectionChange={onSelectionChange}
              onAddComment={addComment}
              onSoundCue={emitSound}
            />
          )}
        </div>
        {selected !== undefined && selected.versions.length > 0 && selected.review === undefined ? (
          <StagingBar
            controller={controller}
            drafts={drafts}
            selected={selected}
            showingChanges={view.showChanges}
            onToggleShowChanges={() => {
              emitSound('switch');
              setView({ showChanges: !view.showChanges, compare: null });
            }}
            comments={comments}
            onRemoveComment={(idx) => {
              emitSound('tap');
              removeComment(idx);
            }}
            onSent={() => {
              emitSound('send');
              clearComments();
            }}
            onSoundCue={emitSound}
            directSendLabel={directSendLabel}
          />
        ) : null}
      </div>
    </I18nContext.Provider>
  );
}
