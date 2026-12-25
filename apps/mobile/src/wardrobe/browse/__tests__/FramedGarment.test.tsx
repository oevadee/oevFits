import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { placeInFrame } from '@oevfits/core/wardrobe/framing';
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { paletteFor, ThemeProvider } from '@/theme';

import { FramedGarment } from '../../FramedGarment';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

type Node = { props: { style?: unknown }; children?: unknown[] | null };

/** Flattened styles of a node and everything in it, outermost first. */
function stylesIn(node: unknown): Record<string, unknown>[] {
  if (typeof node !== 'object' || node === null) return [];
  const { props, children } = node as Node;
  const style = (StyleSheet.flatten(props.style as never) ?? {}) as Record<string, unknown>;
  return [style, ...(children ?? []).flatMap(stylesIn)];
}

const cutout = { width: 900, height: 500 };

async function styles(tile?: boolean) {
  await render(
    <FramedGarment uri="file:///a.webp" cutout={cutout} category="shoes" width={300} tile={tile} />,
    { wrapper: ThemeProvider },
  );
  return stylesIn(screen.toJSON());
}

test('draws the image exactly at its place in the frame', async () => {
  const all = await styles();
  const at = all.findIndex((style) => style.left !== undefined && style.width !== undefined);
  expect(all[at]).toMatchObject({
    position: 'absolute',
    ...placeInFrame(cutout, CATEGORY_INFO.shoes.frame, 300),
  });
  // Nothing between the box and the image may shrink it.
  for (const style of all.slice(at)) {
    expect(style.margin).toBeUndefined();
    expect(style.padding).toBeUndefined();
  }
});

test('lies on a tile, unless the pager already shows one', async () => {
  const onTile = (style: Record<string, unknown>) => style.backgroundColor === paletteFor('ultraviolet', 'dark').garmentTile;
  expect((await styles()).some(onTile)).toBe(true);
  expect((await styles(false)).some(onTile)).toBe(false);
});
