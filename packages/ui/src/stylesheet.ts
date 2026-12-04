/**
 * Scoped stylesheet injected inside `.dc-root` delivering the Craft × Linear × Arc × Midori
 * Studio architecture without requiring any external CSS pipeline in host environments.
 */

const PAPER_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.032'/%3E%3C/svg%3E\")";

export const PANEL_STYLESHEET = `
.dc-root {
  --dc-ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --dc-ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --dc-font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  position: relative;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
  background-color: var(--dc-bg, #F3F7FC);
  background-image: var(--dc-ambient, none);
  transition: background-color 220ms var(--dc-ease-out), color 180ms var(--dc-ease-out);
}

.dc-root *,
.dc-root *::before,
.dc-root *::after {
  box-sizing: border-box;
}

.dc-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

/* Thin, unobtrusive scrollbars */
.dc-root *::-webkit-scrollbar { width: 6px; height: 6px; }
.dc-root *::-webkit-scrollbar-track { background: transparent; }
.dc-root *::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--dc-muted, #64748B) 26%, transparent);
  border-radius: 999px;
}
.dc-root *::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--dc-muted, #64748B) 48%, transparent);
}

/* =========================================================================
   1. SINGLE 48PX FROSTED HEADER
   ========================================================================= */
.dc-header {
  position: relative;
  z-index: 20;
  min-height: 48px;
  padding: 6px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--dc-border-strong, rgba(15, 23, 42, 0.18));
  background: var(--dc-glass-bg, rgba(255, 255, 255, 0.74));
  backdrop-filter: blur(18px) saturate(160%);
  -webkit-backdrop-filter: blur(18px) saturate(160%);
  box-shadow: 0 4px 16px -8px rgba(15, 23, 42, 0.10), inset 0 -1px 0 rgba(255, 255, 255, 0.55);
  flex-shrink: 0;
}

.dc-draft-tabs {
  display: flex;
  flex: 1 1 min-content;
  align-items: center;
  gap: 5px;
  padding: 2px;
  min-width: 0;
  overflow-x: auto;
}

.dc-draft-tab {
  position: relative;
  appearance: none;
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.10));
  background: color-mix(in srgb, var(--dc-editor-bg, #FFFFFF) 48%, transparent);
  color: var(--dc-muted, #64748B);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  height: 30px;
  padding: 0 10px;
  border-radius: 9px;
  display: inline-grid;
  /* The icon, type and optional status marks keep their intrinsic widths. */
  grid-template-columns: max-content max-content minmax(0, max-content);
  grid-auto-flow: column;
  grid-auto-columns: max-content;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  flex: 0 1 auto;
  min-width: min-content;
  max-width: 185px;
  transition: color 140ms ease, background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 130ms var(--dc-ease-out);
}
.dc-draft-heading {
  display: flex;
  flex: 1 1 min-content;
  min-width: min-content;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
.dc-draft-heading > :not(.dc-draft-tab-title) {
  flex: none;
}
.dc-draft-tab-title {
  overflow: hidden;
  text-overflow: ellipsis;
}
.dc-draft-heading > .dc-draft-tab-title {
  flex: 1;
  width: 0;
}
.dc-draft-tab[aria-pressed="true"] {
  color: var(--dc-fg, #0F172A);
  font-weight: 600;
  background: color-mix(in srgb, var(--dc-accent, #2563EB) 16%, var(--dc-editor-bg, #FFFFFF));
  border-color: var(--dc-border-strong, rgba(15, 23, 42, 0.18));
  box-shadow: 0 2px 6px -2px rgba(15, 23, 42, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}
.dc-draft-tab:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--dc-accent, #2563EB) 60%, transparent);
  outline-offset: -2px;
}

/* Segmented controls (Theme / Language / Cards-Source) */
.dc-seg {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 9px;
  background: var(--dc-surface-subtle, #EBF1F9);
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
}

.dc-seg-btn {
  position: relative;
  z-index: 1;
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--dc-muted, #64748B);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  height: 24px;
  padding: 0 8px;
  border-radius: 7px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 170ms var(--dc-ease-out), color 140ms ease, box-shadow 170ms var(--dc-ease-out), transform 130ms var(--dc-ease-out);
}
.dc-seg-btn[aria-pressed="true"] {
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-fg, #0F172A);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.10), var(--dc-inset-highlight, none);
}

.dc-swatch {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  border: 1px solid rgba(128, 128, 128, 0.35);
  flex-shrink: 0;
}
.dc-swatch-blue  { background: linear-gradient(135deg, #FFFFFF 45%, #2563EB 55%); }
.dc-swatch-paper { background: linear-gradient(135deg, #FCF9F2 45%, #9E472A 55%); }
.dc-swatch-dark  { background: linear-gradient(135deg, #141821 45%, #638CFF 55%); }

.dc-icon-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--dc-muted, #64748B);
  min-width: 30px;
  height: 30px;
  padding: 0 7px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease, transform 130ms var(--dc-ease-out);
}
.dc-icon-btn[aria-pressed="true"],
.dc-icon-btn[aria-expanded="true"] {
  background: color-mix(in srgb, var(--dc-accent, #2563EB) 12%, transparent);
  color: var(--dc-accent, #2563EB);
  border-color: color-mix(in srgb, var(--dc-accent, #2563EB) 30%, transparent);
}

/* =========================================================================
   2. ORIGIN-AWARE Aa TYPOGRAPHY & PREFERENCES POPOVER
   ========================================================================= */
.dc-popover {
  position: absolute;
  top: 46px;
  right: 14px;
  width: 274px;
  padding: 12px;
  border-radius: 13px;
  border: 1px solid var(--dc-glass-border, rgba(15, 23, 42, 0.09));
  background: var(--dc-glass-bg, rgba(255, 255, 255, 0.90));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--dc-dock-shadow);
  transform-origin: top right;
  opacity: 0;
  transform: translateY(-6px) scale(0.95);
  pointer-events: none;
  transition: opacity 160ms var(--dc-ease-out), transform 180ms var(--dc-ease-out);
  z-index: 40;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dc-popover.open {
  opacity: 1;
  transform: translateY(0) scale(1);
  pointer-events: auto;
}
.dc-pop-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dc-pop-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--dc-muted, #64748B);
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.dc-font-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 5px;
}
.dc-font-card {
  appearance: none;
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-fg-soft, #334155);
  border-radius: 8px;
  padding: 6px 4px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  transition: border-color 140ms ease, background-color 140ms ease, transform 120ms var(--dc-ease-out);
}
.dc-font-card[aria-pressed="true"] {
  border-color: var(--dc-accent, #2563EB);
  background: color-mix(in srgb, var(--dc-accent, #2563EB) 11%, transparent);
  color: var(--dc-accent, #2563EB);
}
.dc-font-card-sample { font-size: 15px; line-height: 1.2; font-weight: 600; }
.dc-font-card-name { font-size: 10.5px; color: var(--dc-muted, #64748B); }
.dc-font-card[aria-pressed="true"] .dc-font-card-name { color: var(--dc-accent, #2563EB); }

.dc-size-row {
  display: flex;
  align-items: center;
  gap: 5px;
  background: var(--dc-surface-subtle, #EBF1F9);
  padding: 4px 6px;
  border-radius: 9px;
}
.dc-size-slider {
  flex: 1;
  min-width: 60px;
  accent-color: var(--dc-accent, #2563EB);
  cursor: pointer;
}

/* =========================================================================
   3. SCROLLABLE STUDIO WORKSPACE & INLINE DOCUMENT META STRIP
   ========================================================================= */
.dc-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: relative;
}

.dc-meta-strip {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.dc-version-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--dc-surface-subtle, #EBF1F9);
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
  color: var(--dc-muted, #64748B);
}
.dc-version-pill button {
  appearance: none;
  border: 0;
  background: transparent;
  color: var(--dc-muted, #64748B);
  width: 20px;
  height: 20px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.dc-version-pill button:disabled { opacity: 0.35; cursor: not-allowed; }
.dc-version-val { padding: 0 5px; font-weight: 500; white-space: nowrap; }

.dc-telemetry {
  font-size: 11.5px;
  color: var(--dc-muted, #64748B);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

/* Reusable pill buttons */
.dc-btn {
  appearance: none;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  height: 26px;
  padding: 0 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 8px;
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-fg-soft, #334155);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, transform 120ms var(--dc-ease-out), opacity 140ms ease;
}
.dc-btn-sm {
  height: 24px;
  font-size: 11.5px;
  padding: 0 8px;
  border-radius: 7px;
}
.dc-btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--dc-muted, #64748B);
  padding: 0 6px;
}
.dc-btn-icon {
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
}
.dc-btn-active {
  background: color-mix(in srgb, var(--dc-accent, #2563EB) 11%, transparent);
  border-color: color-mix(in srgb, var(--dc-accent, #2563EB) 30%, transparent);
  color: var(--dc-accent, #2563EB);
  font-weight: 600;
}
.dc-btn-danger {
  border-color: transparent;
  background: transparent;
  color: var(--dc-danger, #DC2626);
}
.dc-btn-primary {
  border-color: var(--dc-accent, #2563EB);
  background: var(--dc-accent, #2563EB);
  color: var(--dc-accent-fg, #FFFFFF);
  font-weight: 600;
}

.dc-btn:disabled,
.dc-seg-btn:disabled,
.dc-send-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
  transform: none !important;
}

.dc-btn:active:not(:disabled),
.dc-seg-btn:active:not(:disabled),
.dc-draft-tab:active:not(:disabled),
.dc-icon-btn:active:not(:disabled),
.dc-font-card:active:not(:disabled),
.dc-send-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.dc-btn:focus-visible,
.dc-seg-btn:focus-visible,
.dc-draft-tab:focus-visible,
.dc-icon-btn:focus-visible,
.dc-font-card:focus-visible,
.dc-send-btn:focus-visible,
.dc-select:focus-visible,
.dc-textarea:focus-visible {
  outline: 2px solid color-mix(in srgb, var(--dc-accent, #2563EB) 60%, transparent);
  outline-offset: 1px;
}

/* =========================================================================
   4. ELEVATED MANUSCRIPT SHEET (Long-form Editor & Compare)
   ========================================================================= */
.dc-manuscript {
  position: relative;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  flex: 1 0 auto;
  min-height: 280px;
  border-radius: 16px;
  border: 1px solid var(--dc-sheet-border, rgba(255, 255, 255, 0.96));
  background-color: var(--dc-editor-bg, rgba(255, 255, 255, 0.72));
  backdrop-filter: blur(22px) saturate(165%);
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  box-shadow: var(--dc-sheet-shadow), var(--dc-inset-highlight);
  overflow: hidden;
  transition: background-color 220ms var(--dc-ease-out), border-color 180ms ease, box-shadow 220ms ease;
}

.dc-root[data-dc-theme="paper"] .dc-manuscript,
.dc-root[data-dc-theme="paper"] .dc-shot-card {
  background-image: ${PAPER_GRAIN_SVG};
}
.dc-root[data-dc-theme="paper"] .dc-manuscript::before {
  content: "";
  position: absolute;
  top: 12px;
  left: 24px;
  right: 24px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(158, 71, 42, 0.16), transparent);
  pointer-events: none;
  z-index: 1;
}

/* =========================================================================
   5. DIRECTOR TIMELINE STORYBOARD CARDS (ShotListView)
   Lower voiceover weight + Dominant 16:9 visual description frame
   ========================================================================= */
/* A click on a cell opens the comment box for the whole cell (ShotListView). */
.dc-shot-stage[data-clickable] [data-cell] { cursor: pointer; }
.dc-shot-stage {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-family: var(--dc-editor-font, inherit);
  font-size: var(--dc-editor-font-size, 16px);
  line-height: 1.7;
}

.dc-shot-row {
  display: grid;
  grid-template-columns: 36px 1fr;
  gap: 12px;
  align-items: stretch;
}

.dc-shot-rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 14px;
}

.dc-shot-node {
  min-width: 30px;
  height: 22px;
  padding: 0 5px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--dc-accent, #2563EB) 11%, transparent);
  border: 1px solid color-mix(in srgb, var(--dc-accent, #2563EB) 28%, transparent);
  color: var(--dc-accent, #2563EB);
  font-family: var(--dc-font-mono);
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.dc-shot-line {
  flex: 1;
  width: 1.5px;
  margin-top: 6px;
  background: linear-gradient(180deg, var(--dc-border-strong, rgba(15, 23, 42, 0.14)), transparent);
}
.dc-shot-row:last-child .dc-shot-line { display: none; }

.dc-shot-card {
  border-radius: 16px;
  border: 1px solid var(--dc-sheet-border, rgba(255, 255, 255, 0.96));
  background-color: var(--dc-editor-bg, rgba(255, 255, 255, 0.72));
  backdrop-filter: blur(22px) saturate(165%);
  -webkit-backdrop-filter: blur(22px) saturate(165%);
  box-shadow: var(--dc-sheet-shadow), var(--dc-inset-highlight);
  overflow: hidden;
  transition: border-color 160ms ease, transform 180ms var(--dc-ease-out), box-shadow 200ms var(--dc-ease-out);
}

.dc-shot-top {
  padding: 11px 16px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  background: var(--dc-shot-top-bg, rgba(248, 250, 253, 0.55));
  border-bottom: 1px solid var(--dc-border, rgba(15, 23, 42, 0.10));
}

.dc-shot-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
}

.dc-shot-time {
  font-family: var(--dc-font-mono);
  font-size: 11px;
  color: var(--dc-muted, #64748B);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dc-shot-vo {
  display: flex;
  align-items: baseline;
  gap: 7px;
  padding-left: 9px;
  border-left: 2px solid var(--dc-border-strong, rgba(15, 23, 42, 0.15));
  color: var(--dc-muted, #64748B);
  font-size: 0.86em;
  font-weight: 400;
  line-height: 1.55;
}

.dc-shot-subrow {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  align-self: flex-start;
  font-size: 11.5px;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--dc-surface-subtle, #EBF1F9);
  color: var(--dc-fg-soft, #334155);
}

.dc-shot-field-tag {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 10.5px;
  font-weight: 600;
  color: var(--dc-faint, #94A3B8);
  flex-shrink: 0;
}

/* Dominant Liquid Glass Visual Stage (画面) */
.dc-shot-visual {
  position: relative;
  margin: 0;
  padding: 16px 20px 20px 22px;
  min-height: 126px;
  background: var(--dc-cinema-bg, rgba(255, 255, 255, 0.45));
  border: 0;
  border-radius: 0;
}
.dc-shot-visual::before {
  content: "";
  position: absolute;
  left: 0;
  top: 14px;
  bottom: 14px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--dc-accent, #2563EB);
  opacity: 0.82;
}
.dc-shot-visual-label {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--dc-accent, #2563EB);
  margin-bottom: 7px;
  display: flex;
  align-items: center;
  gap: 5px;
}
.dc-shot-visual-body {
  color: var(--dc-fg, #0F172A);
  font-size: 1.03em;
  font-weight: 500;
  line-height: 1.82;
}

/* =========================================================================
   6. FLOATING COMMENT POPOVER & FROSTED COMMAND DOCK
   ========================================================================= */
.dc-float-card {
  width: 100%;
  max-width: 580px;
  margin: 0 auto;
  border: 1px solid color-mix(in srgb, var(--dc-accent, #2563EB) 30%, var(--dc-border, rgba(15, 23, 42, 0.1)));
  border-radius: 14px;
  padding: 11px 13px;
  background: var(--dc-glass-bg, rgba(255, 255, 255, 0.88));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--dc-dock-shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
  transform-origin: bottom center;
  animation: dc-pop-in 180ms var(--dc-ease-out) both;
}
/* Floating over the text (FloatingCommentPopover): grow out of the selection's side. */
.dc-float-anchor .dc-float-card { max-width: none; }
.dc-float-anchor[data-side="below"] .dc-float-card { transform-origin: top center; }
@keyframes dc-pop-in {
  from { opacity: 0; transform: translateY(6px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.dc-textarea {
  font: inherit;
  font-size: 13px;
  line-height: 1.55;
  width: 100%;
  min-height: 52px;
  resize: vertical;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--dc-border-strong, rgba(15, 23, 42, 0.14));
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-fg, #0F172A);
  transition: border-color 140ms ease;
}
.dc-textarea:focus {
  border-color: var(--dc-accent, #2563EB);
  outline: none;
}

.dc-dock-wrap {
  position: relative;
  z-index: 25;
  flex-shrink: 0;
  width: calc(100% - 36px);
  max-width: 580px;
  margin: 0 auto 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dc-queue-drawer {
  border-radius: 14px;
  border: 1px solid var(--dc-glass-border, rgba(15, 23, 42, 0.09));
  background: var(--dc-glass-bg, rgba(255, 255, 255, 0.86));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--dc-dock-shadow);
  overflow: hidden;
}
.dc-queue-head {
  padding: 7px 11px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  border-bottom: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  color: var(--dc-fg-soft, #334155);
}
.dc-queue-list {
  display: flex;
  flex-direction: column;
  max-height: 168px;
  overflow-y: auto;
}
.dc-queue-item {
  padding: 8px 11px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-bottom: 1px solid var(--dc-border, rgba(15, 23, 42, 0.07));
}
.dc-queue-item:last-child { border-bottom: 0; }

.dc-dock-pill {
  width: 100%;
  padding: 6px 8px 6px 10px;
  border-radius: 14px;
  border: 1px solid var(--dc-glass-border, rgba(15, 23, 42, 0.09));
  background: var(--dc-glass-bg, rgba(255, 255, 255, 0.86));
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: var(--dc-dock-shadow);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

/* Spotlight Primary Button */
.dc-send-btn {
  position: relative;
  overflow: hidden;
  appearance: none;
  border: 0;
  height: 31px;
  padding: 0 13px;
  border-radius: 9px;
  background: var(--dc-accent, #2563EB);
  color: var(--dc-accent-fg, #FFFFFF);
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 2px 8px color-mix(in srgb, var(--dc-accent, #2563EB) 38%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.24);
  transition: background-color 140ms ease, transform 130ms var(--dc-ease-out), opacity 140ms ease;
}
.dc-send-btn::after {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(90px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.28), transparent 70%);
  opacity: 0;
  transition: opacity 200ms ease;
  pointer-events: none;
}

/* Badges, banners, review hunks, empty states */
.dc-badge {
  font-size: 11px;
  font-weight: 600;
  height: 22px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-muted, #64748B);
  white-space: nowrap;
}
.dc-dot { width: 6px; height: 6px; border-radius: 999px; background: currentColor; flex-shrink: 0; }
.dc-dot-pulse { animation: dc-pulse 1.5s ease-in-out infinite; }
@keyframes dc-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.35; transform: scale(0.8); }
}

.dc-banner {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 8px 12px;
  border-radius: 10px;
  border: 1px solid;
  border-left-width: 3px;
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12.5px;
  line-height: 1.45;
}

.dc-empty-card {
  width: 100%;
  max-width: 560px;
  margin: auto;
  padding: 28px 24px;
  border: 1px dashed var(--dc-border-strong, rgba(15, 23, 42, 0.16));
  border-radius: 14px;
  background: color-mix(in srgb, var(--dc-editor-bg, #FFFFFF) 76%, transparent);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.dc-review-list {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.dc-hunk {
  border: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  border-radius: 13px;
  overflow: hidden;
  background: var(--dc-editor-bg, #FFFFFF);
  box-shadow: var(--dc-sheet-shadow, 0 1px 2px rgba(0,0,0,0.05));
}
.dc-hunk-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  background: var(--dc-surface-subtle, #EBF1F9);
  border-bottom: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
}

.dc-select {
  appearance: none;
  -webkit-appearance: none;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  height: 30px;
  max-width: 190px;
  padding: 0 26px 0 10px;
  border-radius: 9px;
  border: 1px solid var(--dc-border-strong, rgba(15, 23, 42, 0.18));
  background-color: var(--dc-editor-bg, rgba(255, 255, 255, 0.72));
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 16 16' fill='none' stroke='%2364748B' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4.5 6.5L8 10l3.5-3.5'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 8px center;
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.85);
  color: var(--dc-fg, #0F172A);
  text-overflow: ellipsis;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease;
}
.dc-meta-strip .dc-select {
  height: 26px;
  font-size: 12px;
  padding: 0 22px 0 8px;
}
.dc-select option {
  background: var(--dc-editor-bg, #FFFFFF);
  color: var(--dc-fg, #0F172A);
}

/* CodeMirror MergeView styling */
.dc-root .cm-mergeView { font-family: var(--dc-editor-font, inherit); }
.dc-root .cm-changedLine { background: color-mix(in srgb, var(--dc-accent, #2563EB) 8%, transparent) !important; }
.dc-root .cm-deletedChunk { background: var(--dc-del-bg, color-mix(in srgb, var(--dc-danger, #DC2626) 11%, transparent)) !important; }
.dc-root .cm-insertedLine,
.dc-root .cm-mergeViewEditor:last-child .cm-changedLine {
  background: var(--dc-add-bg, color-mix(in srgb, var(--dc-success, #059669) 12%, transparent)) !important;
}
.dc-root .cm-gutters {
  background: transparent;
  border-right: 1px solid var(--dc-border, rgba(15, 23, 42, 0.08));
  color: var(--dc-muted, #64748B);
}

/* Pointer-only hover polish */
@media (hover: hover) and (pointer: fine) {
  .dc-draft-tab:hover:not([aria-pressed="true"]) {
    color: var(--dc-fg, #0F172A);
    border-color: var(--dc-border-strong, rgba(15, 23, 42, 0.18));
    background: var(--dc-editor-bg, #FFFFFF);
  }
  .dc-select:hover {
    border-color: color-mix(in srgb, var(--dc-accent, #2563EB) 42%, var(--dc-border-strong, rgba(15, 23, 42, 0.18)));
    background-color: var(--dc-glass-bg, rgba(255, 255, 255, 0.85));
  }
  .dc-seg-btn:hover:not([aria-pressed="true"]):not(:disabled) {
    color: var(--dc-fg, #0F172A);
  }
  .dc-icon-btn:hover:not(:disabled) {
    background: var(--dc-surface-subtle, #EBF1F9);
    color: var(--dc-fg, #0F172A);
  }
  .dc-font-card:hover:not([aria-pressed="true"]) {
    border-color: var(--dc-border-strong, rgba(15, 23, 42, 0.16));
  }
  .dc-version-pill button:hover:not(:disabled) {
    background: var(--dc-editor-bg, #FFFFFF);
    color: var(--dc-fg, #0F172A);
  }
  .dc-btn:hover:not(:disabled) {
    background: var(--dc-surface-subtle, #EBF1F9);
    border-color: var(--dc-border-strong, rgba(15, 23, 42, 0.16));
    color: var(--dc-fg, #0F172A);
  }
  .dc-btn-ghost:hover:not(:disabled) {
    background: var(--dc-surface-subtle, #EBF1F9);
    border-color: transparent;
  }
  .dc-btn-danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dc-danger, #DC2626) 10%, transparent);
    border-color: transparent;
  }
  .dc-shot-card:hover {
    border-color: var(--dc-border-strong, rgba(15, 23, 42, 0.16));
  }
  .dc-send-btn:hover:not(:disabled) {
    background: var(--dc-accent-hover, #1D4ED8);
  }
  .dc-send-btn:hover:not(:disabled)::after {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .dc-root,
  .dc-btn,
  .dc-seg-btn,
  .dc-draft-tab,
  .dc-icon-btn,
  .dc-popover,
  .dc-manuscript,
  .dc-send-btn {
    transition-duration: 0.01ms !important;
  }
  .dc-float-card {
    animation-name: dc-fade-only;
    animation-duration: 120ms;
  }
  .dc-dot-pulse { animation: none; }
  @keyframes dc-fade-only {
    from { opacity: 0; }
    to { opacity: 1; }
  }
}
`;
