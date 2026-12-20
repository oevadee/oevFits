import { fireEvent, render, screen } from '@testing-library/react-native';
import { Appearance } from 'react-native';

import { AccentThemePicker } from './AccentThemePicker';
import { accentThemeIds } from './colors';
import { ThemeProvider } from './ThemeProvider';

const mockStore = new Map<string, string>();

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: {
    getItemSync: (key: string) => mockStore.get(key) ?? null,
    setItemSync: (key: string, value: string) => void mockStore.set(key, value),
  },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: jest.fn(async () => {}) }));
jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => {});

beforeEach(() => mockStore.clear());

test('offers every theme and saves the one picked', async () => {
  await render(
    <ThemeProvider>
      <AccentThemePicker />
    </ThemeProvider>,
  );
  expect(screen.getAllByRole('radio')).toHaveLength(accentThemeIds.length);
  expect(screen.getByRole('radio', { name: 'Ultraviolet' })).toBeChecked();

  await fireEvent.press(screen.getByRole('radio', { name: 'Hot Pink' }));
  expect(screen.getByRole('radio', { name: 'Hot Pink' })).toBeChecked();
  expect(screen.getByText('Hot Pink')).toBeTruthy();
  expect(mockStore.get('theme.accent')).toBe('hotPink');
});
