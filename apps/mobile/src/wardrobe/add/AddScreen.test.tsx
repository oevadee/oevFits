import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Alert } from 'react-native';

import { ThemeProvider } from '@/theme';

import { analysis, relit, rendered } from '../photo/testFixtures';
import { AddScreen } from './AddScreen';

const mockNative = {
  analyze: jest.fn(), render: jest.fn(), relight: jest.fn(), instanceAt: jest.fn(), release: jest.fn(), extractColors: jest.fn(),
};
const mockAddGarment = jest.fn();
const mockPickPhoto = jest.fn();
const mockRouter = { canGoBack: () => true, back: jest.fn(), replace: jest.fn() };
const mockAllowLeaving = jest.fn();
const mockPreventRemove = jest.fn();
let mockParams: { category?: string } = {};

jest.mock('garment-cutout', () => ({
  analyze: (...args: unknown[]) => mockNative.analyze(...args),
  render: (...args: unknown[]) => mockNative.render(...args),
  relight: (...args: unknown[]) => mockNative.relight(...args),
  instanceAt: (...args: unknown[]) => mockNative.instanceAt(...args),
  release: (...args: unknown[]) => mockNative.release(...args),
  extractColors: (...args: unknown[]) => mockNative.extractColors(...args),
}));
jest.mock('@/camera', () => ({
  GuidedCamera: jest.requireActual('./testMocks').MockCamera,
  GuideOutline: () => null,
}));
jest.mock('../storage', () => ({
  addGarment: (input: unknown) => mockAddGarment(input),
  useCategoryCounts: jest.requireActual('@oevfits/core/wardrobe/storage/rows').emptyCounts,
}));
jest.mock('../photo/convert', () => ({ toWebp: async () => ({ format: 'webp', uri: 'file:///cutout.webp' }) }));
jest.mock('../photo/pickPhoto', () => ({ pickPhoto: () => mockPickPhoto() }));
jest.mock('expo-router', () => ({
  Stack: { Screen: ({ options }: { options: { headerLeft: () => unknown } }) => options.headerLeft() },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePreventRemove: (prevent: boolean, callback: unknown) => {
    mockPreventRemove(prevent, callback);
    return mockAllowLeaving;
  },
}));
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const navy = { hex: '#1B2440', share: 0.8 };
const white = { hex: '#FFFFFF', share: 0.2 };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockNative.analyze.mockResolvedValue(analysis([1]));
  mockNative.render.mockResolvedValue(rendered);
  mockNative.relight.mockResolvedValue(relit);
  mockNative.extractColors.mockResolvedValue([navy, white]);
  mockAddGarment.mockResolvedValue({});
  mockPickPhoto.mockResolvedValue({ uri: 'file:///library.heic' });
});

const button = (name: string) => screen.getByRole('button', { name });
const isProtected = () => mockPreventRemove.mock.lastCall?.[0];

async function open(category?: string) {
  mockParams = { category };
  const view = await render(<AddScreen />, { wrapper: ThemeProvider });
  return { view, user: userEvent.setup() };
}

it('goes from category to saved garment without typing anything', async () => {
  const { user } = await open();
  await user.press(button('Hoodie'));
  await user.press(button('Shutter'));
  await screen.findByRole('button', { name: 'Save and close' });
  expect(screen.queryByText('camera for hoodie')).toBeNull();
  expect(isProtected()).toBe(true);

  await user.press(button('Save and close'));
  await act(async () => {});
  expect(mockAddGarment).toHaveBeenCalledTimes(1);
  expect(mockAddGarment).toHaveBeenCalledWith({
    ...defaultDetails('hoodie'),
    colors: [navy, white],
    photo: expect.objectContaining({ cutoutUri: 'file:///cutout.webp', format: 'webp', width: 900, height: 1200 }),
  });
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockNative.release).toHaveBeenCalledWith('s1');
});

it('skips the grid for a valid category and ignores an unknown one', async () => {
  const { view } = await open('shoes');
  expect(screen.getByText('camera for shoes')).toBeTruthy();
  await view.unmount();
  await open('spaceship');
  expect(button('Shoes')).toBeTruthy();
});

it('returns to the camera for the next garment', async () => {
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Warmth, Warm' }));
  await user.press(button('Save and add another'));
  expect(await screen.findByText('camera for tshirt')).toBeTruthy();
  expect(screen.getByText(/Saved/)).toBeTruthy();
  expect(isProtected()).toBe(false);

  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Save and close' }));
  expect(mockAddGarment.mock.calls.map(([garment]) => garment.warmth)).toEqual([4, 1]);
});

it('keeps touched fields when the category changes', async () => {
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  await user.type(await screen.findByLabelText('Name, optional'), 'Old one');
  await user.press(button('Pattern, Sports jersey'));
  await user.press(button('Remove Navy'));
  await user.press(button('Change category'));
  await user.press(button('Category, Jacket'));
  await user.press(button('Save and close'));
  expect(mockAddGarment).toHaveBeenCalledWith(
    expect.objectContaining({
      category: 'jacket', name: 'Old one', pattern: 'jersey', warmth: 3, seasons: ['spring', 'autumn', 'winter'], colors: [white],
    }),
  );
});

it('asks which objects to keep in a library photo', async () => {
  mockNative.analyze.mockResolvedValue(analysis([1, 2]));
  const { user } = await open('tshirt');
  await user.press(button('Library'));
  expect(mockPickPhoto).toHaveBeenCalledTimes(1);
  await user.press(await screen.findByRole('checkbox', { name: /Object 2/, checked: true }));
  await user.press(button('Continue'));
  expect(mockNative.render).toHaveBeenCalledWith('s1', { instanceIds: [1], padding: 0 });
  expect(await screen.findByRole('button', { name: 'Change objects' })).toBeTruthy();
});

it('asks before discarding, and only when there is something to lose', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const { user } = await open('tshirt');
  expect(isProtected()).toBe(false);
  await user.press(button('Shutter'));
  await screen.findByRole('button', { name: 'Save and close' });

  const repeat = jest.fn();
  await act(async () => mockPreventRemove.mock.lastCall?.[1]({ repeat }));
  expect(repeat).not.toHaveBeenCalled();
  await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());
  expect(repeat).toHaveBeenCalledTimes(1);
  expect(isProtected()).toBe(false);
});

it('goes back to the cutout when a retake is cancelled', async () => {
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Retake' }));
  await user.press(button('Close camera'));
  expect(button('Save and close')).toBeTruthy();
  expect(mockRouter.back).not.toHaveBeenCalled();
});

it('shows an error with a retry', async () => {
  mockNative.analyze.mockRejectedValueOnce({ code: 'ERR_CUTOUT_VISION' });
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  expect(await screen.findByText('Looking for the garment failed. Try again.')).toBeTruthy();
  await user.press(button('Try again'));
  expect(await screen.findByRole('button', { name: 'Save and close' })).toBeTruthy();
});

it('offers the finished cutout when a retake finds nothing', async () => {
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Retake' }));
  mockNative.analyze.mockResolvedValueOnce(analysis([], 's2'));
  await user.press(button('Shutter'));
  await user.press(await screen.findByRole('button', { name: 'Keep the previous cutout' }));
  expect(button('Save and close')).toBeTruthy();
});

it('compares the photo as taken with even light', async () => {
  const { user } = await open('tshirt');
  await user.press(button('Shutter'));
  expect(await screen.findByRole('radio', { name: 'Studio light', checked: true })).toBeTruthy();
  await user.press(screen.getByRole('radio', { name: 'Original' }));
  expect(await screen.findByRole('radio', { name: 'Original', checked: true })).toBeTruthy();
  await user.press(button('Save and close'));
  expect(mockAddGarment).toHaveBeenCalledWith(
    expect.objectContaining({ photo: expect.objectContaining({ thumbnailUri: 'file:///thumb.png' }) }),
  );
});

it('starts trousers with soft light, which keeps the fade of jeans', async () => {
  const { user } = await open('pants');
  await user.press(button('Shutter'));
  expect(await screen.findByRole('radio', { name: 'Soft light', checked: true })).toBeTruthy();
  expect(mockNative.relight).toHaveBeenCalledWith('file:///cutout.png', 0.35);
});
