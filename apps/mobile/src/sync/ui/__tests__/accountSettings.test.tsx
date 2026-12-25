import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { Settings } from '@/components';
import { ThemeProvider } from '@/theme';

import type { SyncProblem } from '../../types';
import { useAccountSettings } from '../accountSettings';
import { OWNER, resetSync, setSync, sync } from '../testing';

const mockNavigate = jest.fn();
jest.mock('../..', () => jest.requireActual('../testing').sync);
jest.mock('expo-router', () => ({ useRouter: () => ({ navigate: mockNavigate }) }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const signedIn = { email: OWNER.email, lastSyncedAt: Date.now() - 5 * 60_000 };
const Section = () => <Settings account={useAccountSettings()} />;
async function open(patch: Parameters<typeof resetSync>[0] = {}) {
  resetSync(patch);
  await render(<Section />, { wrapper: ThemeProvider });
  return userEvent.setup();
}
const button = (name: string) => screen.queryByRole('button', { name });

test('is not there in a build without cloud settings', async () => {
  await open({ configured: false });
  expect(screen.queryByText('Account')).toBeNull();
});

test('signed out: says what it does and opens the sign-in', async () => {
  const user = await open();
  expect(screen.getByText(/so a new phone gets everything back/)).toBeTruthy();
  expect(button('Sync now')).toBeNull();
  await user.press(button('Sign in')!);
  expect(mockNavigate).toHaveBeenCalledWith('/sign-in');
});

test('signed in: shows who, what is saved and when, and syncs on request', async () => {
  const user = await open(signedIn);
  expect(screen.getByText(OWNER.email)).toBeTruthy();
  expect(screen.getByText('Everything is saved in the cloud')).toBeTruthy();
  expect(screen.getByText('Last synced 5 minutes ago')).toBeTruthy();
  await user.press(button('Sync now')!);
  expect(sync.syncNow).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Sync now', busy: true })).toBeDisabled();
});

test.each<[SyncProblem, RegExp]>([
  ['offline', /No connection/],
  ['unavailable', /resume it at supabase\.com/],
  ['refused', /did not accept some changes/],
  ['full', /no room left for photos/],
])('%s: says what to do, and not as an alarm', async (problem, words) => {
  await open({ ...signedIn, problem, waiting: 3 });
  expect(screen.getByText(words)).toBeTruthy();
  expect(screen.getByText('3 changes waiting')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  await act(async () => setSync({ running: true }));
  expect(screen.queryByText(words)).toBeNull();
});

test('an expired sign-in offers to sign in again', async () => {
  await open({ ...signedIn, problem: 'signed-out' });
  expect(screen.getByText(/You were signed out/)).toBeTruthy();
  expect(button('Sign in')).toBeTruthy();
  expect(button('Sync now')).toBeNull();
});

test('signs out only after explaining what happens', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const user = await open(signedIn);
  await user.press(button('Sign out')!);
  expect(sync.signOut).not.toHaveBeenCalled();
  const [, message, choices] = alert.mock.calls[0]!;
  expect(message).toMatch(/stay on this phone.*not uploaded until you sign in again/);
  await act(async () => choices!.find(({ text }) => text === 'Sign out')!.onPress!());
  expect(button('Sign in')).toBeTruthy();

  await act(async () => setSync(signedIn));
  sync.signOut.mockRejectedValueOnce(new Error('no'));
  await act(async () => choices!.find(({ text }) => text === 'Sign out')!.onPress!());
  expect(screen.getByText('Everything is saved in the cloud')).toBeTruthy();
  alert.mockRestore();
});

test('deletes the account only after asking, and says when it could not', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const user = await open(signedIn);
  await user.press(button('Delete account')!);
  expect(sync.deleteAccount).not.toHaveBeenCalled();
  const [title, , choices] = alert.mock.lastCall!;
  expect(title).toBe('Delete your account?');

  sync.deleteAccount.mockResolvedValueOnce('offline');
  await act(async () => choices?.find(({ style }) => style === 'destructive')?.onPress?.());
  expect(sync.deleteAccount).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent(/Your account was not deleted/);

  await user.press(button('Delete account')!);
  await act(async () => alert.mock.lastCall![2]!.find(({ style }) => style === 'destructive')!.onPress!());
  expect(sync.deleteAccount).toHaveBeenCalledTimes(2);
  // Signed out now: the welcome screen takes over from here.
  expect(button('Sign in')).toBeTruthy();
  expect(sync.deleteAccount).toHaveBeenLastCalledWith(false);
});

test('a login that other apps use can stay for them, or go everywhere', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const user = await open(signedIn);
  sync.otherApps.mockResolvedValue(['oevBody', 'oevPets']);
  await user.press(button('Delete account')!);
  const [, message, choices] = alert.mock.lastCall!;
  expect(message).toMatch(/for oevBody and oevPets too/);
  sync.deleteAccount.mockResolvedValue('offline');
  await act(async () => choices!.find(({ text }) => text === 'Delete only oevFits')!.onPress!());
  expect(sync.deleteAccount).toHaveBeenLastCalledWith(false);
  await user.press(button('Delete account')!);
  await act(async () => alert.mock.lastCall![2]!.find(({ text }) => text === 'Delete oevBody and oevPets too')!.onPress!());
  expect(sync.deleteAccount).toHaveBeenLastCalledWith(true);
  sync.otherApps.mockResolvedValue([]);
});

test('without an answer about other apps, it deletes only oevFits', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const user = await open(signedIn);
  sync.otherApps.mockResolvedValueOnce(null);
  await user.press(button('Delete account')!);
  const [, , choices] = alert.mock.lastCall!;
  await act(async () => choices!.find(({ style }) => style === 'destructive')!.onPress!());
  expect(sync.deleteAccount).toHaveBeenLastCalledWith(false);
});
