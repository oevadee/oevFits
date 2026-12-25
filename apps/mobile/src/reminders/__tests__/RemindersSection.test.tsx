import { act, fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';

import { ThemeProvider } from '@/theme';

import { RemindersSection } from '../RemindersSection';
import { getReminderSettings, setReminder } from '../settings';
import { phone } from '../testing';

jest.mock('expo-notifications', () => jest.requireActual('../testing').notifications);
jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = jest.requireActual('react-native');
  return { __esModule: true, default: View };
});
jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
  impactAsync: async () => {},
  selectionAsync: async () => {},
  notificationAsync: async () => {},
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));

beforeEach(() => {
  phone.reset();
  setReminder('morning', { on: false, hour: 7, minute: 30 });
  setReminder('evening', { on: false, hour: 20, minute: 0 });
});

const open = async () => {
  await render(<RemindersSection />, { wrapper: ThemeProvider });
  return screen.getByRole('switch', { name: 'Evening reminder' });
};

test('is off and asks for nothing until it is switched on', async () => {
  const toggle = await open();
  expect(toggle.props.value).toBe(false);
  expect(phone.asked.count).toBe(0);
  expect(screen.queryByLabelText('Time of the evening reminder')).toBeNull();
  await fireEvent(toggle, 'valueChange', true);
  expect(phone.asked.count).toBe(1);
  const picker = await screen.findByLabelText('Time of the evening reminder');
  expect(picker.props.value.getHours()).toBe(20);
  await fireEvent(picker, 'valueChange', {}, new Date(2026, 0, 1, 21, 45));
  expect(getReminderSettings().evening).toEqual({ on: true, hour: 21, minute: 45 });
  expect(getReminderSettings().morning.on).toBe(false);
});

test('explains a "no", leads to iPhone Settings, and starts once they allow it', async () => {
  phone.allow(false, false);
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  const listen = jest.spyOn(AppState, 'addEventListener');
  const toggle = await open();
  await fireEvent(toggle, 'valueChange', true);
  expect(await screen.findByText(/does not let oevFits send notifications/)).toBeTruthy();
  expect(screen.getByRole('switch', { name: 'Evening reminder' }).props.value).toBe(false);
  await userEvent.setup().press(screen.getByRole('button', { name: 'Open iPhone Settings' }));
  expect(openSettings).toHaveBeenCalled();
  phone.allow(true);
  await act(async () => listen.mock.calls.forEach(([, listener]) => listener('active')));
  expect(screen.getByRole('switch', { name: 'Evening reminder' }).props.value).toBe(true);
  expect(screen.queryByText(/does not let oevFits/)).toBeNull();
});
