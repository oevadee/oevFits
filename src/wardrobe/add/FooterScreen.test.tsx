import { render, screen } from '@testing-library/react-native';

import { ThemeProvider } from '@/theme';

import { FooterScreen } from './FooterScreen';

let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: mockFontScale }),
}));
jest.mock('expo-haptics', () => ({ ImpactFeedbackStyle: { Light: 'light' }, impactAsync: async () => {} }));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

async function labelsAt(fontScale: number) {
  mockFontScale = fontScale;
  await render(
    <FooterScreen
      actions={[{ label: 'Save and close', onPress: () => {} }, { label: 'Save and add another', primary: true, onPress: () => {} }]}
    >
      {null}
    </FooterScreen>,
    { wrapper: ThemeProvider },
  );
  return screen.getAllByRole('button').map((button) => button.props.accessibilityLabel);
}

it('puts the buttons side by side at normal text sizes', async () => {
  expect(await labelsAt(1.3)).toEqual(['Save and close', 'Save and add another']);
  expect(screen.getByTestId('footer-actions')).toHaveStyle({ flexDirection: 'row' });
});

it('stacks them at large text sizes, with the main one first and limited labels', async () => {
  expect(await labelsAt(1.4)).toEqual(['Save and add another', 'Save and close']);
  expect(screen.getByTestId('footer-actions')).toHaveStyle({ flexDirection: 'column' });
  expect(screen.getByText('Save and close').props.maxFontSizeMultiplier).toBe(1.5);
});
