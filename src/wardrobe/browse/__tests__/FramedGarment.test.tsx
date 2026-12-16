import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { ThemeProvider } from '@/theme';

import { CATEGORY_INFO } from '../../categories';
import { FramedGarment } from '../../FramedGarment';
import { placeInFrame } from '../../framing';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const { default: processBackgroundImage } = jest.requireActual<{
  default: (gradient: unknown) => unknown[];
}>('react-native/Libraries/StyleSheet/processBackgroundImage');

type Node = { props: { style?: unknown }; children?: unknown[] | null };

/** Flattened styles of a node and everything in it, outermost first. */
function stylesIn(node: unknown): Record<string, unknown>[] {
  if (typeof node !== 'object' || node === null) return [];
  const { props, children } = node as Node;
  const style = (StyleSheet.flatten(props.style as never) ?? {}) as Record<string, unknown>;
  return [style, ...(children ?? []).flatMap(stylesIn)];
}

const cutout = { width: 900, height: 500 };

async function styles(halo?: 'full' | 'backdrop' | 'glow') {
  await render(
    <FramedGarment uri="file:///a.webp" cutout={cutout} category="shoes" width={300} halo={halo} />,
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

test('grids get the backdrop without the slow glow', async () => {
  const grid = await styles('backdrop');
  expect(grid.some((style) => style.shadowRadius)).toBe(false);
  const gradient = grid.find((style) => style.backgroundImage)?.backgroundImage;
  // React Native drops a gradient that it cannot parse without any warning.
  expect(processBackgroundImage(gradient)).toHaveLength(1);
});

test('pager pages glow over a backdrop that does not move', async () => {
  const page = await styles('glow');
  expect(page.some((style) => style.shadowRadius)).toBe(true);
  expect(page.some((style) => style.backgroundImage)).toBe(false);
});
