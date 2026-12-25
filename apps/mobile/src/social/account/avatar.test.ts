import { pickAndSetAvatar, removeAvatar } from './avatar';

const mockCloud = {
  current: null as string | null,
  calls: [] as unknown[],
  fail: false,
};
const mockUploads: string[] = [];
const mockRemoved: string[][] = [];
let mockPicked: { uri: string; width: number; height: number } | null = { uri: 'file:///pick.jpg', width: 1200, height: 1000 };
const mockActions: unknown[] = [];

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  launchImageLibraryAsync: async () => (mockPicked ? { canceled: false, assets: [mockPicked] } : { canceled: true, assets: null }),
  launchCameraAsync: async () => ({ canceled: true, assets: null }),
}));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      const context = {
        crop: (rect: unknown) => (mockActions.push({ crop: rect }), context),
        resize: (size: unknown) => (mockActions.push({ resize: size }), context),
        renderAsync: async () => ({
          saveAsync: async (options: unknown) => (mockActions.push({ save: options }), { uri: 'file:///square.jpg', width: 512, height: 512 }),
          release: () => {},
        }),
        release: () => {},
      };
      return context;
    },
  },
}));
jest.mock('expo-file-system', () => ({
  File: function File() {
    return { delete: () => {} };
  },
}));
jest.mock('@/sync', () => {
  class CloudCallError extends Error {
    problem: string;
    constructor(problem: string) {
      super(problem);
      this.problem = problem;
      this.name = 'CloudCallError';
    }
  }
  return {
    CloudCallError,
    getSyncStatus: () => ({ userId: 'me' }),
    avatarFiles: {
      upload: async (path: string) => {
        const full = `me/${path}`;
        mockUploads.push(full);
        return full;
      },
      remove: async (paths: string[]) => {
        mockRemoved.push(paths);
      },
    },
    callCloud: async (name: string, args: { p_path: string | null }) => {
      mockCloud.calls.push([name, args]);
      if (mockCloud.fail) throw new CloudCallError('offline');
      const old = mockCloud.current;
      mockCloud.current = args.p_path;
      return old;
    },
  };
});
const mockChanged = jest.fn();
jest.mock('./profile', () => ({ avatarChanged: (...args: unknown[]) => mockChanged(...args) }));

beforeEach(() => {
  mockCloud.current = 'me/old.jpg';
  mockCloud.calls = [];
  mockCloud.fail = false;
  mockChanged.mockClear();
  mockUploads.length = 0;
  mockRemoved.length = 0;
  mockActions.length = 0;
  mockPicked = { uri: 'file:///pick.jpg', width: 1200, height: 1000 };
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

test('mockUploads a 512 px square JPEG under a new name, and deletes the old picture', async () => {
  expect(await pickAndSetAvatar()).toBe('ok');
  expect(mockActions).toEqual([
    { crop: { originX: 100, originY: 0, width: 1000, height: 1000 } },
    { resize: { width: 512, height: 512 } },
    { save: { format: 'jpeg', compress: 0.8 } },
  ]);
  expect(mockUploads).toHaveLength(1);
  expect(mockUploads[0]).toMatch(/^me\/[A-Za-z0-9_-]{8,64}\.jpg$/);
  expect(mockCloud.current).toBe(mockUploads[0]);
  expect(mockChanged).toHaveBeenCalledWith('me', mockUploads[0]);
  await settle();
  expect(mockRemoved).toEqual([['me/old.jpg']]);
});

test('does nothing when the owner cancels', async () => {
  mockPicked = null;
  expect(await pickAndSetAvatar()).toBe('cancelled');
  expect(mockUploads).toHaveLength(0);
  expect(mockCloud.calls).toHaveLength(0);
});

test('takes the uploaded file away again when the picture could not be set', async () => {
  mockCloud.fail = true;
  expect(await pickAndSetAvatar()).toBe('offline');
  expect(mockChanged).not.toHaveBeenCalled();
  await settle();
  expect(mockRemoved).toEqual([mockUploads]);
  expect(mockCloud.current).toBe('me/old.jpg');
});

test('removing goes back to no picture and deletes the file', async () => {
  expect(await removeAvatar()).toBe('ok');
  expect(mockCloud.current).toBeNull();
  expect(mockChanged).toHaveBeenCalledWith('me', null);
  await settle();
  expect(mockRemoved).toEqual([['me/old.jpg']]);
});
