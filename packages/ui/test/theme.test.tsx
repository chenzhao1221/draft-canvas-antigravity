import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DARK_THEME_VARIABLES,
  DraftCanvasPanel,
  PAPER_THEME_VARIABLES,
  inferThemeFromHostVariables,
  parseThemePreset,
} from '../src/index';
import { UiFakeHost } from './support/fake-host';

afterEach(cleanup);

describe('themes and sound toggle', () => {
  it('defaults to blue-white and lets the user switch between blue, paper and dark themes', async () => {
    const onThemeChange = vi.fn();
    render(<DraftCanvasPanel adapter={new UiFakeHost()} locale="zh-CN" onThemeChange={onThemeChange} />);
    await waitFor(() => expect(screen.getByTestId('theme-toggle')).toBeDefined());

    const root = screen.getByTestId('draft-canvas-panel');
    expect(root.getAttribute('data-dc-theme')).toBe('blue');
    expect(screen.getByTestId('theme-blue').getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: '纸质' }));
    expect(onThemeChange).toHaveBeenLastCalledWith('paper');
    expect(root.getAttribute('data-dc-theme')).toBe('paper');
    expect(root.style.getPropertyValue('--dc-editor-bg')).toBe(PAPER_THEME_VARIABLES['--dc-editor-bg']);

    fireEvent.click(screen.getByRole('button', { name: '夜间' }));
    expect(onThemeChange).toHaveBeenLastCalledWith('dark');
    expect(root.getAttribute('data-dc-theme')).toBe('dark');
    expect(root.style.getPropertyValue('--dc-bg')).toBe(DARK_THEME_VARIABLES['--dc-bg']);
  });

  it('infers dark theme from dark host cssVariables when no stored theme is set', async () => {
    render(<DraftCanvasPanel adapter={new UiFakeHost()} cssVariables={DARK_THEME_VARIABLES} />);
    await waitFor(() => expect(screen.getByTestId('theme-toggle')).toBeDefined());
    expect(screen.getByTestId('draft-canvas-panel').getAttribute('data-dc-theme')).toBe('dark');
    expect(screen.getByTestId('theme-dark').getAttribute('aria-pressed')).toBe('true');
  });

  it('restores a valid storedTheme over host defaults and ignores unknown values', async () => {
    expect(parseThemePreset('paper')).toBe('paper');
    expect(parseThemePreset('neon')).toBeNull();
    expect(inferThemeFromHostVariables(DARK_THEME_VARIABLES)).toBe('dark');

    render(<DraftCanvasPanel adapter={new UiFakeHost()} cssVariables={DARK_THEME_VARIABLES} storedTheme="paper" />);
    await waitFor(() => expect(screen.getByTestId('theme-toggle')).toBeDefined());
    expect(screen.getByTestId('draft-canvas-panel').getAttribute('data-dc-theme')).toBe('paper');
  });

  it('starts muted and toggles the tactile sound switch', async () => {
    render(<DraftCanvasPanel adapter={new UiFakeHost()} locale="zh-CN" />);
    await waitFor(() => expect(screen.getByTestId('sound-toggle')).toBeDefined());
    const toggle = screen.getByTestId('sound-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('opens the Aa preferences popover and switches font via visual font cards', async () => {
    render(<DraftCanvasPanel adapter={new UiFakeHost()} locale="zh-CN" />);
    await waitFor(() => expect(screen.getByTestId('prefs-toggle')).toBeDefined());

    const prefsBtn = screen.getByTestId('prefs-toggle');
    expect(prefsBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(prefsBtn);
    expect(prefsBtn.getAttribute('aria-expanded')).toBe('true');

    fireEvent.click(screen.getByTestId('font-card-song'));
    expect(screen.getByTestId('font-card-song').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('draft-canvas-panel').style.getPropertyValue('--dc-editor-font')).toContain('SimSun');
  });
});

describe('sound toggle memory', () => {
  it('starts from the stored choice and reports each change to the host', async () => {
    const onSoundChange = vi.fn();
    render(<DraftCanvasPanel adapter={new UiFakeHost()} storedSound="on" onSoundChange={onSoundChange} />);
    const toggle = await screen.findByTestId('sound-toggle');
    expect(toggle.getAttribute('aria-label')).toBe('Sound on');
    fireEvent.click(toggle);
    expect(onSoundChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByTestId('sound-toggle').getAttribute('aria-label')).toBe('Sound off');
  });

  it('is off when nothing or something unknown was stored', async () => {
    render(<DraftCanvasPanel adapter={new UiFakeHost()} storedSound="maybe" />);
    expect((await screen.findByTestId('sound-toggle')).getAttribute('aria-label')).toBe('Sound off');
  });
});