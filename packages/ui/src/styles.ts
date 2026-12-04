import type { CSSProperties } from 'react';
import {
  BLUE_THEME_VARIABLES,
  DARK_THEME_VARIABLES,
  LIGHT_THEME_VARIABLES,
  PAPER_THEME_VARIABLES,
} from './theme';

export { BLUE_THEME_VARIABLES, DARK_THEME_VARIABLES, LIGHT_THEME_VARIABLES, PAPER_THEME_VARIABLES };

const v = (name: string, fallback: string): string => `var(--dc-${name}, ${fallback})`;
/** A tint of a theme colour over the current background. */
const tint = (colour: string, percent: number): string => `color-mix(in srgb, ${colour} ${percent}%, transparent)`;

export const color = {
  fg: v('fg', '#0F172A'),
  fgSoft: v('fg-soft', '#334155'),
  bg: v('bg', '#F3F7FC'),
  editorBg: v('editor-bg', '#FFFFFF'),
  surfaceSubtle: v('surface-subtle', '#EBF1F9'),
  muted: v('muted', '#64748B'),
  faint: v('faint', '#94A3B8'),
  border: v('border', 'rgba(15, 23, 42, 0.08)'),
  borderStrong: v('border-strong', 'rgba(15, 23, 42, 0.15)'),
  accent: v('accent', '#2563EB'),
  accentFg: v('accent-fg', '#FFFFFF'),
  warning: v('warning', '#B45309'),
  danger: v('danger', '#DC2626'),
  success: v('success', '#059669'),
  info: v('info', '#0284C7'),
  warnBg: v('warn-bg', tint(v('warning', '#B45309'), 11)),
  warnBorder: v('warn-border', tint(v('warning', '#B45309'), 36)),
  dangerBg: v('danger-bg', tint(v('danger', '#DC2626'), 10)),
  dangerBorder: v('danger-border', tint(v('danger', '#DC2626'), 36)),
  infoBg: v('info-bg', tint(v('info', '#0284C7'), 10)),
  infoBorder: v('info-border', tint(v('info', '#0284C7'), 36)),
  addBg: v('add-bg', tint(v('success', '#059669'), 14)),
  delBg: v('del-bg', tint(v('danger', '#DC2626'), 12)),
};

export const styles = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    minHeight: 0,
    boxSizing: 'border-box',
    fontSize: 13,
    lineHeight: 1.5,
    color: color.fg,
    overflow: 'hidden',
  } satisfies CSSProperties,
  hidden: { display: 'none' } satisfies CSSProperties,
  row: { display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' } satisfies CSSProperties,
  spacer: { flex: 1 } satisfies CSSProperties,
  muted: { color: color.muted } satisfies CSSProperties,
  label: { color: color.muted, fontSize: 11.5 } satisfies CSSProperties,
  title: { fontWeight: 600, fontSize: 14, letterSpacing: '-0.01em' } satisfies CSSProperties,
  sectionTitle: { fontWeight: 600, fontSize: 12.5 } satisfies CSSProperties,
  badgeStreaming: {
    borderColor: tint(v('accent', '#2563EB'), 32),
    background: tint(v('accent', '#2563EB'), 10),
    color: color.accent,
  } satisfies CSSProperties,
  badgeWarning: {
    borderColor: color.warnBorder,
    color: color.warning,
    background: color.warnBg,
  } satisfies CSSProperties,
  badgeDanger: {
    borderColor: color.dangerBorder,
    color: color.danger,
    background: color.dangerBg,
  } satisfies CSSProperties,
  badgeSuccess: {
    borderColor: tint(v('success', '#059669'), 36),
    color: color.success,
    background: tint(v('success', '#059669'), 10),
  } satisfies CSSProperties,
  bannerInfo: { background: color.infoBg, borderColor: color.infoBorder, borderLeftColor: color.info } satisfies CSSProperties,
  bannerWarning: {
    background: color.warnBg,
    borderColor: color.warnBorder,
    borderLeftColor: color.warning,
  } satisfies CSSProperties,
  bannerError: { background: color.dangerBg, borderColor: color.dangerBorder, borderLeftColor: color.danger } satisfies CSSProperties,
  quote: {
    borderLeft: `2px solid ${color.accent}`,
    background: tint(v('accent', '#2563EB'), 7),
    borderRadius: '0 6px 6px 0',
    padding: '4px 8px',
    color: color.muted,
    fontSize: 12,
    lineHeight: 1.5,
  } satisfies CSSProperties,
  pre: {
    margin: 0,
    padding: '8px 12px',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    fontFamily: 'var(--dc-editor-font, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)',
    fontSize: 'var(--dc-editor-font-size, 16px)',
    lineHeight: 1.72,
  } satisfies CSSProperties,
  preAdd: { background: color.addBg } satisfies CSSProperties,
  preDel: { background: color.delBg } satisfies CSSProperties,
  list: { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 } satisfies CSSProperties,
  box: {
    width: '100%',
    maxWidth: 720,
    margin: '0 auto',
    border: `1px solid ${color.border}`,
    borderRadius: 12,
    padding: 12,
    background: color.editorBg,
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
  } satisfies CSSProperties,
};

export function bannerStyle(level: 'info' | 'warning' | 'error'): CSSProperties {
  if (level === 'error') return styles.bannerError;
  if (level === 'warning') return styles.bannerWarning;
  return styles.bannerInfo;
}
