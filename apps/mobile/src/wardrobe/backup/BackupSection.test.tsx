import { render, screen, userEvent } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { ThemeProvider } from '@/theme';

import { BackupError, type BackupPreview } from '../storage';
import { BackupSection } from './BackupSection';

const mockPick = jest.fn();
const mockInspect = jest.fn();
const mockRestore = jest.fn();
const mockDiscard = jest.fn();
const mockDiscardFiles = jest.fn();
const mockExport = jest.fn();
const mockShare = jest.fn(async () => {});
jest.mock('expo-document-picker', () => ({ getDocumentAsync: () => mockPick() }));
jest.mock('expo-sharing', () => ({ shareAsync: () => mockShare() }));
jest.mock('@/db/files', () => ({ discardCacheFiles: (uris: string[]) => mockDiscardFiles(uris) }));
jest.mock('../storage', () => {
  class BackupError extends Error {
    problem: string;
    constructor(mockProblem: string) {
      super(mockProblem);
      this.problem = mockProblem;
    }
  }
  return {
    BackupError,
    exportBackup: () => mockExport(),
    inspectBackup: (uri: string) => mockInspect(uri),
    restoreBackup: (preview: unknown, onProgress: unknown) => mockRestore(preview, onProgress),
    discardBackup: (preview: unknown) => mockDiscard(preview),
  };
});
jest.mock('expo-sqlite/kv-store', () => ({
  __esModule: true,
  default: { getItemSync: () => null, setItemSync: () => {} },
}));
jest.mock('expo-system-ui', () => ({ setBackgroundColorAsync: async () => {} }));

const preview = {
  exportedAt: null, added: 12, updated: 3, repaired: 0, unchanged: 40, older: 0, unreadable: 0, missingPhotos: 0,
  outfits: 0, ratings: 0, source: {},
} as unknown as BackupPreview;
const result = {
  added: 12, updated: 3, repaired: 0, skipped: 40, failed: 0, missingPhotos: 0, outfits: 0, ratings: 0,
};
const press = (name: string) => userEvent.setup().press(screen.getByRole('button', { name }));

async function open(shown: Partial<BackupPreview> | Error = {}) {
  if (shown instanceof Error) mockInspect.mockRejectedValue(shown);
  else mockInspect.mockResolvedValue({ ...preview, ...shown });
  await render(<BackupSection />, { wrapper: ThemeProvider });
  await press('Restore from backup');
}

beforeEach(() => {
  jest.resetAllMocks();
  // The app icon in ThemeProvider listens to it.
  jest.mocked(AppState.addEventListener).mockReturnValue({ remove: () => {} } as never);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/b.zip' }] });
  mockRestore.mockResolvedValue(result);
});

test('explains, asks, shows progress and reports the result', async () => {
  let finish!: (value: typeof result) => void;
  mockRestore.mockImplementation((_, onProgress: (done: number, total: number) => void) => {
    onProgress(5, 15);
    return new Promise((resolve) => (finish = resolve));
  });
  await open();
  expect(
    screen.getByText('12 garments will be added, 3 updated, 40 are already here. Nothing on this iPhone is deleted.'),
  ).toBeTruthy();
  expect(mockInspect).toHaveBeenCalledWith('file:///cache/b.zip');
  expect(mockDiscardFiles).toHaveBeenCalledWith(['file:///cache/b.zip']);
  expect(mockRestore).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Export backup' })).toBeDisabled();

  await press('Restore');
  expect(screen.getByRole('progressbar', { name: 'Restoring 5 of 15. Keep the app open.' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Restore from backup' })).toBeBusy();
  expect(mockDiscard).not.toHaveBeenCalled();
  finish(result);
  expect(await screen.findByText('Restore finished: 12 garments added, 3 garments updated.')).toBeTruthy();
  expect(mockDiscard).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Export backup' })).toBeEnabled();
});

test('cancelling or leaving changes nothing and cleans up', async () => {
  await open();
  await press('Cancel');
  expect(mockDiscard).toHaveBeenCalledTimes(1);
  await press('Restore from backup');
  await screen.unmount();
  expect(mockDiscard).toHaveBeenCalledTimes(2);
  expect(mockRestore).not.toHaveBeenCalled();
});

test('does nothing when no file was picked', async () => {
  mockPick.mockResolvedValue({ canceled: true, assets: null });
  await open();
  expect(mockInspect).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Restore from backup' })).toBeEnabled();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('offers no restore when there is nothing to do, and warns about gaps', async () => {
  await open({ added: 0, updated: 0, missingPhotos: 1 });
  expect(screen.getByText(/nothing to restore/)).toBeTruthy();
  expect(screen.getByRole('alert')).toHaveTextContent('1 photo will still be missing afterwards. Keep your older backups.');
  expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();
  await press('Close');
  expect(mockDiscard).toHaveBeenCalledTimes(1);
});

test.each([
  ['not-a-backup', /not an oevFits backup/],
  ['damaged', /damaged or incomplete/],
  ['newer-app', /newer version of the app/],
] as const)('explains a file that is %s', async (problem, message) => {
  await open(new BackupError(problem));
  expect(screen.getByRole('alert')).toHaveTextContent(message);
  expect(mockDiscardFiles).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Export backup' })).toBeEnabled();
});

test('reports what failed, and a restore that stopped', async () => {
  mockRestore.mockResolvedValueOnce({ ...result, failed: 2 });
  await open();
  await press('Restore');
  expect(screen.getByRole('alert')).toHaveTextContent(/2 items could not be restored/);
  mockRestore.mockRejectedValueOnce(new Error('gone'));
  await press('Restore from backup');
  await press('Restore');
  expect(screen.getByRole('alert')).toHaveTextContent(/stopped early/);
  expect(mockDiscard).toHaveBeenCalledTimes(2);
});

test('exports, with a warning only when photos are missing', async () => {
  const backup = { uri: 'file:///b.zip', bytes: 5_000_000, garments: 2, missingPhotos: 0 };
  mockExport.mockResolvedValueOnce(backup).mockResolvedValueOnce({ ...backup, missingPhotos: 4 });
  await render(<BackupSection />, { wrapper: ThemeProvider });
  expect(screen.getByText(/never delete it/)).toBeTruthy();
  await press('Export backup');
  expect(mockShare).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Backup ready: 2 garments, 5.0 MB.')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  await press('Export backup');
  expect(screen.getByRole('alert')).toHaveTextContent(/4 photos are missing/);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  mockExport.mockRejectedValueOnce(new Error('disk full'));
  await press('Export backup');
  expect(screen.getByRole('alert')).toHaveTextContent(/was not exported/);
});
