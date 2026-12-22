import { act, render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import type { ResetResult, SignInResult } from '../../types';
import { SignInScreen } from '../SignInScreen';
import { OWNER, resetSync, sync } from '../testing';

const mockBack = jest.fn();
jest.mock('../..', () => jest.requireActual('../testing').sync);
jest.mock('expo-router', () => ({ useRouter: () => ({ canGoBack: () => true, back: mockBack }) }));
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
const mockStore = jest.fn();
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: (...args: unknown[]) => mockStore(...args) },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const email = () => screen.getByLabelText('Email');
const password = () => screen.getByLabelText('Password');
const submit = () => screen.getByRole('button', { name: 'Sign in' });

async function open(patch: Parameters<typeof resetSync>[0] = {}) {
  resetSync(patch);
  await render(<SignInScreen />, { wrapper: ThemeProvider });
  return userEvent.setup();
}
async function fill(secret = OWNER.password) {
  const user = await open();
  await user.type(email(), ` ${OWNER.email} `);
  await user.type(password(), secret);
  return user;
}

test('lets the password manager fill in both fields', async () => {
  await open();
  expect(email().props).toMatchObject({
    textContentType: 'username', keyboardType: 'email-address', autoCapitalize: 'none', autoCorrect: false,
  });
  expect(password().props).toMatchObject({ textContentType: 'password', secureTextEntry: true, returnKeyType: 'go' });
  expect(submit()).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Create an account' })).toBeTruthy();
});

test('creates an account, and asks to open the email when the project wants a confirmation', async () => {
  const user = await open();
  await user.press(screen.getByRole('button', { name: 'Create an account' }));
  expect(password().props.textContentType).toBe('newPassword');
  await user.type(email(), 'new@example.com');
  await user.type(password(), 'long enough');
  await user.press(screen.getByRole('button', { name: 'Create account' }));
  expect(sync.signUp).toHaveBeenCalledWith('new@example.com', 'long enough');
  expect(await screen.findByText(/Open the link in the email/)).toBeTruthy();
  // Back to signing in, with the email still there.
  expect(submit()).toBeTruthy();
  expect(email().props.value).toBe('new@example.com');
  expect(password().props.value).toBe('');
});

test('says when the email has an account already', async () => {
  const user = await open();
  await user.press(screen.getByRole('button', { name: 'Create an account' }));
  await user.type(email(), OWNER.email);
  await user.type(password(), 'long enough');
  await user.press(screen.getByRole('button', { name: 'Create account' }));
  expect(await screen.findByText(/Sign in instead/)).toBeTruthy();
});

test('emails a link for a new password, without saying whether the account exists', async () => {
  const user = await open();
  await user.press(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/Type your email first/);
  expect(sync.resetPassword).not.toHaveBeenCalled();
  await user.type(email(), ` ${OWNER.email} `);
  await user.press(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(sync.resetPassword).toHaveBeenCalledWith(OWNER.email);
  expect(screen.getByRole('alert')).toHaveTextContent(/If there is an account with this email/);
  expect(mockBack).not.toHaveBeenCalled();
});

test.each<[ResetResult, RegExp]>([
  ['offline', /No connection/],
  ['too-many', /Wait a while/],
  ['bad-email', /does not look right/],
  ['unavailable', /could not be sent/],
])('says why no link was sent: %s', async (result, words) => {
  const user = await fill();
  sync.resetPassword.mockImplementationOnce(async () => result);
  await user.press(screen.getByRole('button', { name: 'Forgot password?' }));
  expect(screen.getByRole('alert')).toHaveTextContent(words);
});

test('shows and hides the password', async () => {
  const user = await open();
  await user.press(screen.getByRole('button', { name: 'Show password' }));
  expect(password().props.secureTextEntry).toBe(false);
  await user.press(screen.getByRole('button', { name: 'Hide password' }));
  expect(password().props.secureTextEntry).toBe(true);
});

test('signs in from the keyboard and closes, without keeping the password', async () => {
  const logs = (['log', 'info', 'warn', 'error'] as const).map((level) =>
    jest.spyOn(console, level).mockImplementation(() => {}),
  );
  const user = await open();
  await user.type(email(), ` ${OWNER.email} `);
  await user.type(password(), OWNER.password, { submitEditing: true });
  expect(sync.signIn).toHaveBeenCalledTimes(1);
  expect(sync.signIn).toHaveBeenCalledWith(OWNER.email, OWNER.password);
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(password().props.value).toBe('');
  const written = JSON.stringify([...logs.flatMap((log) => log.mock.calls), ...mockStore.mock.calls]);
  expect(written).not.toContain(OWNER.password);
  logs.forEach((log) => log.mockRestore());
});

test('clears the password on cancel', async () => {
  const user = await fill();
  await user.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(password().props.value).toBe('');
  expect(sync.signIn).not.toHaveBeenCalled();
});

test.each<[SignInResult | 'throws', RegExp]>([
  ['wrong-password', /email or password is not right/],
  ['offline', /No connection/],
  ['unavailable', /resume it at supabase\.com/i],
  ['other-account', /account you used before/],
  ['throws', /does not answer/],
])('%s: stays open and says why', async (result, words) => {
  const user = await fill();
  sync.signIn.mockImplementationOnce(async () => {
    if (result === 'throws') throw new Error(OWNER.password);
    return result;
  });
  await user.press(submit());
  expect(screen.getByRole('alert')).toHaveTextContent(words);
  expect(mockBack).not.toHaveBeenCalled();
  await user.press(submit());
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('cannot be changed, sent twice or left while it waits for an answer', async () => {
  const user = await fill();
  let answer = (_: SignInResult) => {};
  sync.signIn.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await user.press(submit());
  expect(screen.getByRole('button', { name: 'Sign in', busy: true })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  expect(password().props.editable).toBe(false);
  await act(async () => answer('offline'));
  expect(submit()).toBeEnabled();
  expect(sync.signIn).toHaveBeenCalledTimes(1);
});

test('knows the email when the sign-in has expired', async () => {
  await open({ email: null, knownEmail: OWNER.email, problem: 'signed-out' });
  expect(email().props.value).toBe(OWNER.email);
});
