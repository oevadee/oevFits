import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { BACKDROPS, type Backdrop } from './backdrop';
import { BackdropPicker } from './BackdropPicker';
import { SCENES } from './scenes';

const mockValues = new Map<string, string>();
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockValues.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockValues.set(key, value),
  },
}));

test('starts with the default, and remembers another one', async () => {
  await render(<BackdropPicker />, { wrapper: ThemeProvider });
  const option = (name: string) => screen.getByRole('radio', { name });
  expect(option('Default')).toBeChecked();
  await userEvent.setup().press(option('Park'));
  expect(option('Park')).toBeChecked();
  expect(option('Default')).not.toBeChecked();
  expect(mockValues.get('today.backdrop')).toBe('park');
});

test('every scene is offered once, and every colour lets black and white stand out', () => {
  const list: readonly Backdrop[] = BACKDROPS;
  expect(list.flatMap(({ scene }) => scene ?? []).sort()).toEqual(Object.keys(SCENES).sort());
  for (const { color } of list) {
    if (!color) continue;
    const [r, g, b] = [1, 3, 5].map((at) => {
      const part = parseInt(color.slice(at, at + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    const light = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    expect((light + 0.05) / 0.05).toBeGreaterThan(4.5);
    expect(1.05 / (light + 0.05)).toBeGreaterThan(2);
  }
});
