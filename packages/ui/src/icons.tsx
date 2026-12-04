import type { ReactElement } from 'react';

interface IconProps {
  size?: number;
}

function svg(size: number, children: ReactElement | ReactElement[]): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      {children}
    </svg>
  );
}

export function IconChevronLeft({ size = 14 }: IconProps): ReactElement {
  return svg(size, <path d="M9.75 3.5L5.25 8l4.5 4.5" />);
}

export function IconChevronRight({ size = 14 }: IconProps): ReactElement {
  return svg(size, <path d="M6.25 3.5L10.75 8l-4.5 4.5" />);
}

export function IconChevronDown({ size = 13 }: IconProps): ReactElement {
  return svg(size, <path d="M4 6.25L8 10.25l4-4" />);
}

export function IconChevronUp({ size = 13 }: IconProps): ReactElement {
  return svg(size, <path d="M4 9.75L8 5.75l4 4" />);
}

export function IconCompare({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <rect key="l" x="2" y="2.75" width="5" height="10.5" rx="1.2" />,
    <rect key="r" x="9" y="2.75" width="5" height="10.5" rx="1.2" />,
  ]);
}

export function IconCards({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <rect key="t" x="2.25" y="2.5" width="11.5" height="4.5" rx="1.2" />,
    <rect key="b" x="2.25" y="9" width="11.5" height="4.5" rx="1.2" />,
  ]);
}

export function IconCode({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="l" d="M5.5 4.5L2.25 8 5.5 11.5" />,
    <path key="r" d="M10.5 4.5L13.75 8l-3.25 3.5" />,
  ]);
}

export function IconSend({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="a" d="M13.5 2.5L7.25 8.75" />,
    <path key="b" d="M13.5 2.5L9.5 13.5l-2.25-4.75L2.5 6.5l11-4z" />,
  ]);
}

export function IconDiff({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="p1" d="M5.5 3.5v4" />,
    <path key="p2" d="M3.5 5.5h4" />,
    <path key="m" d="M8.5 10.5h4" />,
  ]);
}

export function IconCheckList({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="c" d="M2.5 5.25l1.5 1.5 2.75-3" />,
    <path key="l1" d="M8.5 5.25h5" />,
    <path key="l2" d="M8.5 10.75h5" />,
    <circle key="d" cx="4.25" cy="10.75" r="1.25" />,
  ]);
}

export function IconTrash({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="t" d="M3 4.5h10" />,
    <path key="h" d="M6 4.5V3.25A1 1 0 017 2.25h2a1 1 0 011 1V4.5" />,
    <path key="b" d="M4.25 4.5l.6 8.25a1.2 1.2 0 001.2 1h3.9a1.2 1.2 0 001.2-1l.6-8.25" />,
  ]);
}

export function IconClose({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="a" d="M4.25 4.25l7.5 7.5" />,
    <path key="b" d="M11.75 4.25l-7.5 7.5" />,
  ]);
}

export function IconSoundOn({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="s" d="M2.5 6.25h2.25L8 3.5v9l-3.25-2.75H2.5z" />,
    <path key="w1" d="M10.5 5.75a3 3 0 010 4.5" />,
    <path key="w2" d="M12.5 4a5.5 5.5 0 010 8" />,
  ]);
}

export function IconSoundOff({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="s" d="M2.5 6.25h2.25L8 3.5v9l-3.25-2.75H2.5z" />,
    <path key="x1" d="M10.5 6l3.25 4" />,
    <path key="x2" d="M13.75 6l-3.25 4" />,
  ]);
}

export function IconTerminal({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="p" d="M3.25 5l3 3-3 3" />,
    <path key="l" d="M8 11h4.75" />,
  ]);
}

export function IconComment({ size = 13 }: IconProps): ReactElement {
  return svg(size, <path d="M3 3.5h10a1 1 0 011 1v6a1 1 0 01-1 1H6.75L3.5 13.75V11.5H3a1 1 0 01-1-1v-6a1 1 0 011-1z" />);
}

export function IconCheck({ size = 13 }: IconProps): ReactElement {
  return svg(size, <path d="M3.25 8.25l3 3 6.5-6.5" />);
}

export function IconCopy({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <rect key="a" x="5.25" y="5.25" width="8" height="8" rx="1.4" />,
    <path key="b" d="M10.75 5.25V3.75a1.2 1.2 0 00-1.2-1.2h-5.8a1.2 1.2 0 00-1.2 1.2v5.8a1.2 1.2 0 001.2 1.2h1.5" />,
  ]);
}

export function IconRefresh({ size = 13 }: IconProps): ReactElement {
  return svg(size, [
    <path key="a" d="M12.75 8a4.75 4.75 0 11-1.35-3.35" />,
    <path key="b" d="M12.75 2.75v2.75H10" />,
  ]);
}

export function IconDocument({ size = 16 }: IconProps): ReactElement {
  return svg(size, [
    <path key="p" d="M4 2.25h5.25L12.5 5.5v8.25a1 1 0 01-1 1H4a1 1 0 01-1-1V3.25a1 1 0 011-1z" />,
    <path key="f" d="M9 2.25V5.75h3.5" />,
    <path key="l1" d="M5.25 8.5h5.5" />,
    <path key="l2" d="M5.25 11.25h3.75" />,
  ]);
}
