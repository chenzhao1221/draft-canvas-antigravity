import { codePointLength, normalizeEol, splitLines } from '../text';

/** The `type` value of a `draft` fence whose body is a voice-over shot list. */
export const SHOT_LIST_TYPE = 'shot-list';

/** The fields every shot is expected to have, in display order. */
export const SHOT_LIST_FIELDS = ['口播', '隐喻', '画面'] as const;

/**
 * A piece of the source text shown as is. `line` is 1-based and `offset` counts Unicode code points from
 * the start of that line, the same coordinates as a selection (ADAPTER_INTERFACE section 12.1). A view that
 * shows `text` verbatim can map a position inside it back to the source by adding `offset`.
 */
export interface ShotSegment {
  line: number;
  offset: number;
  text: string;
}

/** One `- name：value` line, plus its indented continuation lines. */
export interface ShotField {
  name: ShotSegment;
  /** The value on the field line (may be empty), then one segment per continuation line. */
  value: ShotSegment[];
}

/** One `## code · start-end` section. */
export interface Shot {
  /** The shot number, for example `SO01`. */
  code: ShotSegment;
  /** The text after the separator, for example `00:00-00:22`; absent when the heading has none. */
  time?: ShotSegment;
  /** `start` and `end` when `time` reads as `m:ss-m:ss`. */
  start?: string;
  end?: string;
  fields: ShotField[];
  /** Expected fields (`SHOT_LIST_FIELDS`) that are absent or empty. */
  missing: string[];
  /** Non-blank lines of the section that are neither a field nor a continuation, in order. */
  other: ShotSegment[];
}

export interface ShotList {
  /** Non-blank lines before the first shot heading. */
  intro: ShotSegment[];
  shots: Shot[];
}

const HEADING = /^(##[ \t]+)([^·•|]*[^\s·•|])(?:([ \t]*[·•|][ \t]*)(.*?))?[ \t]*$/;
/** `- 口播：…` or `口播：…`; the bullet is optional. */
const FIELD = /^((?:[-*][ \t]+)?)([^：:\s\-*#][^：:\s]{0,7})([ \t]*[：:][ \t]*)(.*?)[ \t]*$/;
const LEADING = /^([ \t]*)(\S.*?)[ \t]*$/;
/** `00:00-00:22`, `0:22–0:40`, `0–5s`, `27-69秒`. */
const TIME_POINT = String.raw`(\d+(?::\d{2})?(?:\.\d+)?)`;
const TIME = new RegExp(String.raw`^${TIME_POINT}(?:s|秒)?[ \t]*[-–—~][ \t]*${TIME_POINT}[ \t]*(?:s|秒)?$`);

function segment(line: number, before: string, text: string): ShotSegment {
  return { line, offset: codePointLength(before), text };
}

function finish(shot: Shot): Shot {
  const filled = new Set(
    shot.fields.filter((f) => f.value.some((v) => v.text.trim() !== '')).map((f) => f.name.text),
  );
  shot.missing = SHOT_LIST_FIELDS.filter((name) => !filled.has(name));
  return shot;
}

/**
 * Reads a shot list body (the format of the `shot-list` skill). Never fails: lines it does not recognise
 * are kept in `intro` or `other`, so a view built from the result hides no text.
 */
export function parseShotList(text: string): ShotList {
  const lines = splitLines(normalizeEol(text));
  const intro: ShotSegment[] = [];
  const shots: Shot[] = [];
  let shot: Shot | null = null;
  let field: ShotField | null = null;

  lines.forEach((raw, index) => {
    const line = index + 1;
    const heading = HEADING.exec(raw);
    if (heading !== null) {
      if (shot !== null) shots.push(finish(shot));
      const [, hashes = '', code = '', sep, rest] = heading;
      const next: Shot = { code: segment(line, hashes, code), fields: [], missing: [], other: [] };
      if (sep !== undefined && rest !== undefined && rest !== '') {
        next.time = segment(line, hashes + code + sep, rest);
        const time = TIME.exec(rest);
        if (time !== null) {
          next.start = time[1] as string;
          next.end = time[2] as string;
        }
      }
      shot = next;
      field = null;
      return;
    }
    if (raw.trim() === '') {
      // A blank line ends the field: the next plain line is not its continuation.
      field = null;
      return;
    }
    if (shot === null) {
      const lead = raw.length - raw.trimStart().length;
      intro.push(segment(line, raw.slice(0, lead), raw.slice(lead).trimEnd()));
      return;
    }
    const f = FIELD.exec(raw);
    if (f !== null) {
      const [, bullet = '', name = '', colon = '', value = ''] = f;
      field = { name: segment(line, bullet, name), value: [segment(line, bullet + name + colon, value)] };
      shot.fields.push(field);
      return;
    }
    // Any non-field line right after a field (indented or not) continues it.
    const c = LEADING.exec(raw);
    if (c !== null && field !== null) {
      field.value.push(segment(line, c[1] as string, c[2] as string));
      return;
    }
    const lead = raw.length - raw.trimStart().length;
    shot.other.push(segment(line, raw.slice(0, lead), raw.slice(lead).trimEnd()));
    field = null;
  });
  if (shot !== null) shots.push(finish(shot));
  return { intro, shots };
}
