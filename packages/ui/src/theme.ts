/**
 * Three curated Liquid Glass themes matching the approved Draft Canvas Studio design:
 * - `blue`: Pure white canvas + translucent frosted blue-accent Liquid Glass
 * - `paper`: Warm ivory-white canvas + vellum Liquid Glass + terracotta ink accent
 * - `dark`: Obsidian canvas + smoked Liquid Glass + sapphire accent
 */

export type ThemePreset = 'blue' | 'paper' | 'dark';

export const THEME_PRESETS: readonly ThemePreset[] = ['blue', 'paper', 'dark'];

export const DEFAULT_THEME: ThemePreset = 'blue';

export const BLUE_THEME_VARIABLES: Record<string, string> = {
  '--dc-bg': '#FFFFFF',
  '--dc-ambient':
    'radial-gradient(520px 360px at 14% 12%, rgba(56, 189, 248, 0.14), transparent 70%), radial-gradient(560px 420px at 88% 26%, rgba(59, 130, 246, 0.13), transparent 72%), radial-gradient(540px 380px at 32% 82%, rgba(99, 102, 241, 0.10), transparent 72%)',
  '--dc-editor-bg': 'rgba(255, 255, 255, 0.72)',
  '--dc-surface-subtle': 'rgba(238, 243, 250, 0.85)',
  '--dc-surface-hover': 'rgba(224, 233, 246, 0.90)',
  '--dc-glass-bg': 'rgba(255, 255, 255, 0.74)',
  '--dc-glass-border': 'rgba(255, 255, 255, 0.94)',
  '--dc-sheet-border': 'rgba(255, 255, 255, 0.96)',
  '--dc-fg': '#0F172A',
  '--dc-fg-soft': '#334155',
  '--dc-muted': '#64748B',
  '--dc-faint': '#94A3B8',
  '--dc-border': 'rgba(15, 23, 42, 0.10)',
  '--dc-border-strong': 'rgba(15, 23, 42, 0.18)',
  '--dc-accent': '#2563EB',
  '--dc-accent-hover': '#1D4ED8',
  '--dc-accent-fg': '#FFFFFF',
  '--dc-warning': '#B45309',
  '--dc-danger': '#DC2626',
  '--dc-success': '#059669',
  '--dc-info': '#0284C7',
  '--dc-shot-top-bg': 'rgba(248, 250, 253, 0.55)',
  '--dc-cinema-bg': 'rgba(255, 255, 255, 0.45)',
  '--dc-cinema-border': 'rgba(37, 99, 235, 0.14)',
  '--dc-sheet-shadow':
    '0 12px 32px -8px rgba(30, 64, 175, 0.15), 0 3px 10px -2px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0.12)',
  '--dc-dock-shadow':
    '0 18px 42px -10px rgba(15, 23, 42, 0.19), 0 4px 12px -2px rgba(15, 23, 42, 0.08), 0 0 0 1px rgba(15, 23, 42, 0.13), inset 0 2px 0 rgba(255, 255, 255, 1), inset 0 0 0 1px rgba(255, 255, 255, 0.72)',
  '--dc-inset-highlight':
    'inset 0 2px 0 rgba(255, 255, 255, 1), inset 0 0 0 1px rgba(255, 255, 255, 0.75), inset 0 -1.5px 0 rgba(15, 23, 42, 0.06)',
};

export const PAPER_THEME_VARIABLES: Record<string, string> = {
  '--dc-bg': '#FBF8F1',
  '--dc-ambient':
    'radial-gradient(520px 360px at 15% 15%, rgba(217, 169, 104, 0.16), transparent 72%), radial-gradient(540px 400px at 85% 32%, rgba(180, 112, 74, 0.12), transparent 74%), radial-gradient(500px 360px at 38% 85%, rgba(163, 138, 92, 0.11), transparent 74%)',
  '--dc-editor-bg': 'rgba(253, 250, 243, 0.74)',
  '--dc-surface-subtle': 'rgba(235, 227, 211, 0.80)',
  '--dc-surface-hover': 'rgba(224, 213, 192, 0.88)',
  '--dc-glass-bg': 'rgba(253, 250, 243, 0.78)',
  '--dc-glass-border': 'rgba(255, 253, 248, 0.94)',
  '--dc-sheet-border': 'rgba(255, 253, 248, 0.96)',
  '--dc-fg': '#241F19',
  '--dc-fg-soft': '#433A30',
  '--dc-muted': '#766B5E',
  '--dc-faint': '#9E9283',
  '--dc-border': 'rgba(56, 44, 29, 0.11)',
  '--dc-border-strong': 'rgba(56, 44, 29, 0.19)',
  '--dc-accent': '#9E472A',
  '--dc-accent-hover': '#83381F',
  '--dc-accent-fg': '#FDFBF7',
  '--dc-warning': '#A36319',
  '--dc-danger': '#B33E36',
  '--dc-success': '#3B6E52',
  '--dc-info': '#4B6D8A',
  '--dc-shot-top-bg': 'rgba(244, 238, 226, 0.56)',
  '--dc-cinema-bg': 'rgba(255, 253, 248, 0.48)',
  '--dc-cinema-border': 'rgba(158, 71, 42, 0.18)',
  '--dc-sheet-shadow':
    '0 12px 32px -8px rgba(72, 52, 28, 0.16), 0 3px 10px -2px rgba(56, 42, 24, 0.08), 0 0 0 1px rgba(56, 44, 29, 0.13)',
  '--dc-dock-shadow':
    '0 18px 42px -10px rgba(62, 44, 22, 0.21), 0 4px 12px -2px rgba(56, 42, 24, 0.10), 0 0 0 1px rgba(56, 44, 29, 0.14), inset 0 2px 0 rgba(255, 254, 250, 1), inset 0 0 0 1px rgba(255, 253, 248, 0.72)',
  '--dc-inset-highlight':
    'inset 0 2px 0 rgba(255, 254, 250, 1), inset 0 0 0 1px rgba(255, 253, 248, 0.78), inset 0 -1.5px 0 rgba(56, 44, 29, 0.07)',
};

export const DARK_THEME_VARIABLES: Record<string, string> = {
  '--dc-bg': '#0B0E15',
  '--dc-ambient':
    'radial-gradient(540px 380px at 16% 14%, rgba(56, 189, 248, 0.12), transparent 72%), radial-gradient(560px 420px at 86% 28%, rgba(99, 140, 255, 0.15), transparent 72%), radial-gradient(520px 380px at 36% 84%, rgba(139, 92, 246, 0.10), transparent 72%)',
  '--dc-editor-bg': 'rgba(24, 30, 44, 0.68)',
  '--dc-surface-subtle': 'rgba(30, 37, 54, 0.78)',
  '--dc-surface-hover': 'rgba(42, 51, 74, 0.86)',
  '--dc-glass-bg': 'rgba(22, 28, 42, 0.74)',
  '--dc-glass-border': 'rgba(255, 255, 255, 0.20)',
  '--dc-sheet-border': 'rgba(255, 255, 255, 0.22)',
  '--dc-fg': '#EEF2FA',
  '--dc-fg-soft': '#C6CFDF',
  '--dc-muted': '#8E9AB0',
  '--dc-faint': '#5B6478',
  '--dc-border': 'rgba(255, 255, 255, 0.12)',
  '--dc-border-strong': 'rgba(255, 255, 255, 0.22)',
  '--dc-accent': '#638CFF',
  '--dc-accent-hover': '#7EA0FF',
  '--dc-accent-fg': '#091022',
  '--dc-warning': '#F5B942',
  '--dc-danger': '#F87171',
  '--dc-success': '#34D399',
  '--dc-info': '#67A8E8',
  '--dc-shot-top-bg': 'rgba(16, 20, 30, 0.45)',
  '--dc-cinema-bg': 'rgba(30, 38, 56, 0.36)',
  '--dc-cinema-border': 'rgba(99, 140, 255, 0.20)',
  '--dc-sheet-shadow':
    '0 16px 38px -10px rgba(0, 0, 0, 0.72), 0 3px 10px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.14)',
  '--dc-dock-shadow':
    '0 20px 46px -10px rgba(0, 0, 0, 0.82), 0 0 0 1px rgba(255, 255, 255, 0.16), inset 0 1.5px 0 rgba(255, 255, 255, 0.24), inset 0 0 0 1px rgba(255, 255, 255, 0.08)',
  '--dc-inset-highlight':
    'inset 0 1.5px 0 rgba(255, 255, 255, 0.24), inset 0 0 0 1px rgba(255, 255, 255, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.42)',
};

/** Alias preserved for backwards compatibility with existing hosts. */
export const LIGHT_THEME_VARIABLES: Record<string, string> = BLUE_THEME_VARIABLES;

export const THEME_VARIABLES: Record<ThemePreset, Record<string, string>> = {
  blue: BLUE_THEME_VARIABLES,
  paper: PAPER_THEME_VARIABLES,
  dark: DARK_THEME_VARIABLES,
};

/** Reads a stored theme preset; unknown values return `null`. */
export function parseThemePreset(value: unknown): ThemePreset | null {
  return value === 'blue' || value === 'paper' || value === 'dark' ? value : null;
}

/**
 * Infers the starting preset when the user has not explicitly picked one yet.
 * If the host passed dark `--dc-bg` variables (e.g. Kiro Crew dark mode), default to `'dark'`.
 */
export function inferThemeFromHostVariables(cssVariables?: Record<string, string>): ThemePreset {
  const bg = cssVariables?.['--dc-bg']?.trim().toLowerCase();
  if (bg === undefined) return DEFAULT_THEME;
  // A plain `#rrggbb`, or the fallback of a host token such as `var(--host-bg, #0b0e15)`.
  const hex = /^#([0-9a-f]{6})$/.exec(bg)?.[1] ?? /^var\(\s*--[\w-]+\s*,\s*#([0-9a-f]{6})\s*\)$/.exec(bg)?.[1];
  if (hex !== undefined) {
    const r = Number.parseInt(hex.slice(0, 2), 16);
    const g = Number.parseInt(hex.slice(2, 4), 16);
    const b = Number.parseInt(hex.slice(4, 6), 16);
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (luminance < 0.45) return 'dark';
  }
  return DEFAULT_THEME;
}
