import { describe, expect, test } from 'vitest';

import { accentThemeIds, paletteFor, palettes } from './colors';
import type { Colors } from './types';

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** A #RRGGBBAA colour laid over an opaque one, as the screen shows it. */
function over(top: string, below: string): string {
  const alpha = parseInt(top.slice(7, 9), 16) / 255;
  const mix = (start: number) =>
    Math.round(parseInt(top.slice(start, start + 2), 16) * alpha + parseInt(below.slice(start, start + 2), 16) * (1 - alpha))
      .toString(16)
      .padStart(2, '0');
  return `#${mix(1)}${mix(3)}${mix(5)}`;
}

const pairs: [keyof Colors, keyof Colors][] = [
  ['text', 'background'],
  ['text', 'surface'],
  ['textMuted', 'background'],
  ['textMuted', 'surface'],
  ['accentText', 'background'],
  ['accentText', 'surface'],
  ['danger', 'background'],
  ['danger', 'surface'],
  ['onAccent', 'accent'],
];

test('contrast helper matches the known black on white ratio', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
});

const schemes = ['dark', 'light'] as const;
const themed = accentThemeIds.flatMap((id) => schemes.map((scheme) => [id, scheme] as const));

describe.each(themed)('%s %s theme', (id, scheme) => {
  test.each(pairs)('%s on %s is at least 4.5:1', (foreground, background) => {
    const colors = paletteFor(id, scheme);
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(4.5);
  });

  test('accent words on a soft chip in a card are at least 4.5:1', () => {
    const colors = paletteFor(id, scheme);
    expect(contrast(colors.accentText, over(colors.accentSoft, colors.surface))).toBeGreaterThanOrEqual(4.5);
  });

  test('soft and glass have an alpha channel', () => {
    const colors = paletteFor(id, scheme);
    expect(colors.accentSoft).toMatch(/^#[0-9A-F]{8}$/i);
    expect(colors.glass).toMatch(/^#[0-9A-F]{8}$/i);
  });

  test.each([['black', '#1A1A1C', 4], ['white', '#F5F3EE', 2.2]] as const)(
    '%s clothes stand out on the tile',
    (_, garment, ratio) => {
      expect(contrast(garment, paletteFor(id, scheme).garmentTile)).toBeGreaterThanOrEqual(ratio);
    },
  );
});

describe.each(schemes)('%s camera palette', (scheme) => {
  test.each(pairs)('%s on %s is at least 4.5:1', (foreground, background) => {
    const colors = palettes[scheme];
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(4.5);
  });

  test.each([['black', '#1A1A1C'], ['white', '#F5F3EE']])('%s clothes stand out on the tile', (_, garment) => {
    expect(contrast(garment, palettes[scheme].garmentTile)).toBeGreaterThanOrEqual(1.6);
  });

  test('halo has an alpha channel to fade', () => {
    expect(palettes[scheme].cutoutHalo).toMatch(/^#[0-9A-F]{8}$/i);
  });
});
