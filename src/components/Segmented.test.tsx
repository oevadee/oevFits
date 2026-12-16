import { render, screen, userEvent } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { Segmented } from './Segmented';

jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const options = [
  { value: 'keep', label: 'Keep' },
  { value: 'reject', label: 'Reject' },
] as const;

async function setup(props: { disabled?: boolean } = {}) {
  const onChange = jest.fn();
  await render(
    <Segmented label="Verdict" options={options} value="keep" onChange={onChange} {...props} />,
    { wrapper: ThemeProvider },
  );
  return { onChange, user: userEvent.setup() };
}

test('tells VoiceOver which option is chosen', async () => {
  await setup();
  expect(screen.getByLabelText('Verdict')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Keep', checked: true })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Reject', checked: false })).toBeTruthy();
});

test('reports a new choice, but not the current one', async () => {
  const { onChange, user } = await setup();
  await user.press(screen.getByRole('radio', { name: 'Keep' }));
  expect(onChange).not.toHaveBeenCalled();
  await user.press(screen.getByRole('radio', { name: 'Reject' }));
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith('reject');
});

test('ignores presses while disabled', async () => {
  const { onChange, user } = await setup({ disabled: true });
  await user.press(screen.getByRole('radio', { name: 'Reject', disabled: true }));
  expect(onChange).not.toHaveBeenCalled();
});
