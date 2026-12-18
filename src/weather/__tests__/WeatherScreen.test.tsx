import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { WeatherScreen } from '../WeatherScreen';

const mockRouter = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
const mockLocate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => mockRouter }));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('../locate', () => ({ locate: () => mockLocate() }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

test('the location button stops spinning when finding the place fails unexpectedly', async () => {
  mockLocate.mockRejectedValueOnce(new Error('Native module crashed'));
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await render(<WeatherScreen />, { wrapper: ThemeProvider });
  await userEvent.setup().press(screen.getByRole('button', { name: 'Use my location' }));
  expect(screen.getByRole('button', { name: 'Use my location' })).toBeEnabled();
  expect(screen.getByText(/Your location was not found/)).toBeOnTheScreen();
  expect(warn).toHaveBeenCalledWith('Could not use the location', expect.any(Error));
  expect(mockRouter.back).not.toHaveBeenCalled();
  warn.mockRestore();
});
