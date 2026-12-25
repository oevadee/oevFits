import type { CategoryRequest } from '@oevfits/core/profile/requests/rules';
import { render, screen, userEvent } from '@testing-library/react-native';

import { setSync } from '@/sync/ui/testing';
import { ThemeProvider } from '@/theme';

import { SuggestCategory } from '../SuggestCategory';

jest.mock('@/sync', () => jest.requireActual('@/sync/ui/testing').sync);
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemSync: () => null, setItemSync: () => {} } }));

const cloud = { requests: [] as CategoryRequest[] };
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  fetchMyRequests: jest.fn(async () => cloud.requests),
  requestCategory: jest.fn(async (name: string) => {
    if (cloud.requests.filter((request) => request.status === 'pending').length >= 5) return 'too-many';
    cloud.requests.unshift({ id: name, name, status: 'pending', createdAt: '2026-12-20' });
    return 'sent';
  }),
}));

const show = () => render(<SuggestCategory />, { wrapper: ThemeProvider });

beforeEach(() => {
  cloud.requests = [];
  setSync({ configured: true, checked: true, email: 'me@example.com' });
});

test('asks to sign in first', async () => {
  setSync({ email: null });
  await show();
  expect(screen.getByText(/Sign in to suggest/)).toBeOnTheScreen();
});

test('sends a suggestion and lists it as waiting', async () => {
  const user = userEvent.setup();
  cloud.requests = [{ id: 'old', name: 'Kimono', status: 'approved', createdAt: '2026-12-01' }];
  await show();
  expect(await screen.findByText('Coming in an update')).toBeOnTheScreen();
  await user.type(screen.getByLabelText('Category to suggest'), 'Swimwear');
  await user.press(screen.getByText('Send'));
  expect(await screen.findByText(/“Swimwear” is on its way/)).toBeOnTheScreen();
  expect(await screen.findByText('Waiting')).toBeOnTheScreen();
});

test('points to a category the app already has', async () => {
  const user = userEvent.setup();
  await show();
  await user.type(screen.getByLabelText('Category to suggest'), 'hoodies');
  expect(screen.getByText('Hoodie is here already. Switch it on above.')).toBeOnTheScreen();
});

test('says so when five are waiting', async () => {
  const user = userEvent.setup();
  cloud.requests = Array.from({ length: 5 }, (_, index) => ({ id: `${index}`, name: `Thing ${index}`, status: 'pending' as const, createdAt: '' }));
  await show();
  await user.type(screen.getByLabelText('Category to suggest'), 'Swimwear');
  await user.press(screen.getByText('Send'));
  expect(await screen.findByText(/five waiting already/)).toBeOnTheScreen();
});
