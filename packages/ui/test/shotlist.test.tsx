import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { extractSelection, type SelectionRange } from '@draft-canvas/core';
import { DraftCanvasPanel } from '../src/index';
// ShotListView is not part of the package's public API; the test uses the component module directly.
import { ShotListView, domRangeToSelection } from '../src/ShotListView';
import { assistantMessage } from './support/dom';
import { UiFakeHost } from './support/fake-host';

afterEach(cleanup);

const BODY = [
  '## S01 · 00:00-00:22',
  '- 口播：网上经常争论 🚀 这件事',
  '- 隐喻：同源时间表',
  '- 画面：暖纸中央落下',
  '',
  '## S02 · 00:22-00:30',
  '- 口播：第二句',
].join('\n');

function reply(type: string): string {
  return ['```draft id="shots" title="分镜"' + type, BODY, '```'].join('\n');
}

function textNode(el: Element): Text {
  const node = el.firstChild;
  if (!(node instanceof Text)) throw new Error('no text node');
  return node;
}

describe('ShotListView', () => {
  it('shows one card per shot and marks missing fields', () => {
    render(<ShotListView docKey="k" text={BODY} />);
    expect(screen.getAllByTestId('shot-card')).toHaveLength(2);
    // S02 has no 隐喻 and no 画面.
    expect(screen.getAllByTestId('shot-missing')).toHaveLength(2);
    expect(screen.getByText('网上经常争论 🚀 这件事')).toBeDefined();
  });

  it('lays out each shot as short rows for 口播 and 隐喻 and one tall 画面 cell last', () => {
    render(<ShotListView docKey="k" text={BODY} />);
    const [first, second] = screen.getAllByTestId('shot-card') as HTMLElement[];
    for (const shot of [first, second]) {
      const short = shot?.querySelectorAll('[data-testid="shot-short"]') ?? [];
      const tall = shot?.querySelectorAll('[data-testid="shot-tall"]') ?? [];
      expect(short).toHaveLength(2);
      expect(tall).toHaveLength(1);
      expect(shot?.lastElementChild).toBe(tall[0]);
    }
    expect(first?.querySelector('[data-testid="shot-tall"]')?.textContent).toBe('画面暖纸中央落下');
  });

  it('maps a selection inside a field to code-point source coordinates', () => {
    render(<ShotListView docKey="k" text={BODY} />);
    const root = screen.getByTestId('shot-list');
    const node = textNode(screen.getByText('网上经常争论 🚀 这件事'));
    const range = document.createRange();
    // UTF-16 7..12 is "🚀 这件" (the rocket takes two code units).
    range.setStart(node, 7);
    range.setEnd(node, 12);
    const selection = domRangeToSelection(root, range, BODY);
    expect(selection).toEqual({ startLine: 2, startOffset: 12, endLine: 2, endOffset: 16 });
    expect(extractSelection(BODY, selection!)).toBe('🚀 这件');
  });

  it('maps a selection across fields and snaps boundaries outside text', () => {
    render(<ShotListView docKey="k" text={BODY} />);
    const root = screen.getByTestId('shot-list');
    const range = document.createRange();
    range.setStart(textNode(screen.getByText('同源时间表')), 2);
    range.setEnd(screen.getAllByTestId('shot-card')[0] as HTMLElement, (screen.getAllByTestId('shot-card')[0] as HTMLElement).childNodes.length);
    const selection = domRangeToSelection(root, range, BODY);
    expect(extractSelection(BODY, selection!)).toBe('时间表\n- 画面：暖纸中央落下');
  });
});

describe('ShotListView click on a cell', () => {
  it('selects the whole field of the clicked cell', () => {
    const seen: (SelectionRange | null)[] = [];
    render(<ShotListView docKey="k" text={BODY} onSelectionChange={(r) => seen.push(r)} />);
    fireEvent.click(screen.getByText('同源时间表'));
    const last = seen[seen.length - 1];
    expect(last).not.toBeNull();
    expect(extractSelection(BODY, last!)).toBe('同源时间表');
  });

  it('selects the whole shot when its number is clicked', () => {
    const seen: (SelectionRange | null)[] = [];
    render(<ShotListView docKey="k" text={BODY} onSelectionChange={(r) => seen.push(r)} />);
    fireEvent.click(screen.getAllByTestId('shot-node')[0] as HTMLElement);
    const last = seen[seen.length - 1];
    expect(extractSelection(BODY, last!)).toBe(BODY.split('\n').slice(0, 4).join('\n').slice(3));
  });

  it('puts a click on an absent field on the whole shot', () => {
    const seen: (SelectionRange | null)[] = [];
    render(<ShotListView docKey="k" text={BODY} onSelectionChange={(r) => seen.push(r)} />);
    const second = screen.getAllByTestId('shot-card')[1] as HTMLElement;
    fireEvent.click(second.querySelector('[data-testid="shot-missing"]') as HTMLElement);
    const last = seen[seen.length - 1];
    expect(extractSelection(BODY, last!)).toBe('S02 · 00:22-00:30\n- 口播：第二句');
  });
});

describe('panel with a shot-list draft', () => {
  it('shows cards by default and the source editor after switching', async () => {
    const host = new UiFakeHost({ messages: [assistantMessage('a1', reply(' type="shot-list"'))] });
    render(<DraftCanvasPanel adapter={host} />);
    await waitFor(() => expect(screen.getByTestId('shot-list')).toBeDefined());
    expect(screen.queryByTestId('draft-editor')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Source' }));
    await waitFor(() => expect(screen.getByTestId('draft-editor')).toBeDefined());
    expect(screen.queryByTestId('shot-list')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cards' }));
    await waitFor(() => expect(screen.getByTestId('shot-list')).toBeDefined());
  });

  it('keeps a draft without the type as source text, even with the same body', async () => {
    const host = new UiFakeHost({ messages: [assistantMessage('a1', reply(''))] });
    render(<DraftCanvasPanel adapter={host} />);
    await waitFor(() => expect(screen.getByTestId('draft-editor')).toBeDefined());
    expect(screen.queryByTestId('shot-list')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cards' })).toBeNull();
  });
});
