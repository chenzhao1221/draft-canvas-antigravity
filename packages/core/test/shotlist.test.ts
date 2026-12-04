import { describe, expect, it } from 'vitest';
import { extractSelection, parseDraftFences, parseShotList, type ShotSegment } from '../src';

const BODY = [
  '# 爱要充盈 · 分镜',
  '',
  '## SO01 · 00:00-00:22',
  '- 口播：网上经常争论 🚀 这件事',
  '- 隐喻：同源时间表',
  '- 画面：开篇 1.5s 暖纸中央落下',
  '  然后墨线展开',
  '',
  '## SO02·0:22–0:40',
  '- 口播：第二句',
  '- 画面：',
  '',
  '随手写的一行',
].join('\n');

/** The source text a segment points at must be the segment's own text. */
function expectExact(seg: ShotSegment): void {
  const end = seg.offset + Array.from(seg.text).length;
  expect(extractSelection(BODY, { startLine: seg.line, startOffset: seg.offset, endLine: seg.line, endOffset: end })).toBe(
    seg.text,
  );
}

describe('parseShotList', () => {
  const list = parseShotList(BODY);

  it('splits shots and reads code, time and fields', () => {
    expect(list.intro.map((s) => s.text)).toEqual(['# 爱要充盈 · 分镜']);
    expect(list.shots).toHaveLength(2);
    const [a, b] = list.shots;
    expect(a?.code.text).toBe('SO01');
    expect(a?.time?.text).toBe('00:00-00:22');
    expect([a?.start, a?.end]).toEqual(['00:00', '00:22']);
    expect(a?.fields.map((f) => f.name.text)).toEqual(['口播', '隐喻', '画面']);
    expect(a?.fields[2]?.value.map((v) => v.text)).toEqual(['开篇 1.5s 暖纸中央落下', '然后墨线展开']);
    expect(a?.missing).toEqual([]);
    expect(b?.code.text).toBe('SO02');
    expect([b?.start, b?.end]).toEqual(['0:22', '0:40']);
  });

  it('lists absent and empty fields as missing and keeps stray lines', () => {
    const b = list.shots[1];
    expect(b?.missing).toEqual(['隐喻', '画面']);
    expect(b?.other.map((s) => s.text)).toEqual(['随手写的一行']);
  });

  it('records exact source coordinates in code points', () => {
    const a = list.shots[0];
    if (a === undefined) throw new Error('no shot');
    for (const seg of [a.code, a.time as ShotSegment, ...a.fields.flatMap((f) => [f.name, ...f.value])]) expectExact(seg);
    expect(a.fields[0]?.value[0]).toEqual({ line: 4, offset: 5, text: '网上经常争论 🚀 这件事' });
    expect(a.fields[2]?.value[1]).toEqual({ line: 7, offset: 2, text: '然后墨线展开' });
  });

  it('reads the loose style: no bullets, spaced shot number, seconds, unindented continuation', () => {
    const loose = parseShotList(
      [
        '## 镜 1 · 0–5s',
        '口播：网上经常争论一个问题。',
        '画面：两个大气泡对撞。',
        '0.5 秒内就有动作。',
        '',
        '## 镜 2 · 5–27s',
        '口播：两拨人吵来吵去。',
      ].join('\n'),
    );
    const [a, b] = loose.shots;
    expect(a?.code.text).toBe('镜 1');
    expect([a?.start, a?.end]).toEqual(['0', '5']);
    expect(a?.fields.map((f) => f.name.text)).toEqual(['口播', '画面']);
    expect(a?.fields[1]?.value.map((v) => v.text)).toEqual(['两个大气泡对撞。', '0.5 秒内就有动作。']);
    expect(a?.fields[0]?.value[0]).toEqual({ line: 2, offset: 3, text: '网上经常争论一个问题。' });
    expect(a?.missing).toEqual(['隐喻']);
    expect(b?.time?.text).toBe('5–27s');
    expect(b?.missing).toEqual(['隐喻', '画面']);
  });

  it('keeps a body without headings as intro', () => {
    expect(parseShotList('just text\n\nmore')).toEqual({
      intro: [
        { line: 1, offset: 0, text: 'just text' },
        { line: 3, offset: 0, text: 'more' },
      ],
      shots: [],
    });
  });
});

describe('draft fence type attribute', () => {
  it('reads a valid type and ignores an invalid one', () => {
    const text = ['```draft id="a" type="shot-list"', 'x', '```', '', '```draft id="b" type="Bad Type"', 'y', '```'].join('\n');
    const fences = parseDraftFences(text);
    expect(fences[0]?.type).toBe('shot-list');
    expect(fences[1]?.type).toBeUndefined();
  });
});
