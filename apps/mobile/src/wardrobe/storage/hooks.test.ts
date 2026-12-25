import { defaultDetails } from '@oevfits/core/wardrobe/categories';
import { emptyCounts } from '@oevfits/core/wardrobe/storage/rows';
import type { Garment } from '@oevfits/core/wardrobe/types';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useCategoryCounts, useGarment, useGarments } from './hooks';

const mockStore = {
  listGarments: jest.fn(),
  getGarment: jest.fn(),
  countGarments: jest.fn(),
  listeners: new Set<() => void>(),
};
jest.mock('./store', () => ({
  listGarments: (filter: unknown) => mockStore.listGarments(filter),
  getGarment: (id: string) => mockStore.getGarment(id),
  countGarments: (filter: unknown) => mockStore.countGarments(filter),
  subscribe: (listener: () => void) => {
    mockStore.listeners.add(listener);
    return () => mockStore.listeners.delete(listener);
  },
}));

const notify = () => act(async () => mockStore.listeners.forEach((listener) => listener()));
const garment = (id: string): Garment => ({
  ...defaultDetails('hat'), id, createdAt: 1, updatedAt: 1,
  photo: { cutoutPath: 'c', thumbnailPath: 't', originalPath: 'o', width: 1, height: 1 },
});

beforeEach(() => {
  mockStore.listGarments.mockReset().mockResolvedValue([garment('a')]);
  mockStore.getGarment.mockReset().mockImplementation(async (id: string) => garment(id));
});

it('loads once for an inline filter, and again when its content or the data changes', async () => {
  const { result, rerender, unmount } = await renderHook(
    ({ search }: { search: string }) => useGarments({ search, seasons: ['winter'] }),
    { initialProps: { search: 'x' } },
  );
  await waitFor(() => expect(result.current.loading).toBe(false));
  const { garments } = result.current;
  await rerender({ search: 'x' });
  await rerender({ search: 'x' });
  expect(mockStore.listGarments).toHaveBeenCalledTimes(1);
  expect(result.current.garments).toBe(garments);

  await rerender({ search: 'y' });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(mockStore.listGarments).toHaveBeenLastCalledWith({ search: 'y', seasons: ['winter'] });
  await notify();
  expect(mockStore.listGarments).toHaveBeenCalledTimes(3);
  await unmount();
  expect(mockStore.listeners.size).toBe(0);
});

it('keeps the list and reports the error when reloading fails', async () => {
  const { result } = await renderHook(() => useGarments());
  await waitFor(() => expect(result.current.garments).toHaveLength(1));
  mockStore.listGarments.mockRejectedValueOnce(new Error('disk full'));
  await notify();
  expect(result.current).toMatchObject({ loading: false, error: 'disk full' });
  expect(result.current.garments).toHaveLength(1);
});

it('never shows the previous garment under a new id', async () => {
  const { result, rerender } = await renderHook(({ id }: { id: string }) => useGarment(id), {
    initialProps: { id: 'a' },
  });
  await waitFor(() => expect(result.current.garment?.id).toBe('a'));
  let answer!: (value: Garment | null) => void;
  mockStore.getGarment.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  await rerender({ id: 'b' });
  expect(result.current).toEqual({ garment: null, loading: true, error: null, retry: expect.any(Function) });
  await act(async () => answer(null));
  expect(result.current).toEqual({ garment: null, loading: false, error: null, retry: expect.any(Function) });
});

it('counts every category', async () => {
  mockStore.countGarments.mockResolvedValue({ ...emptyCounts(), hat: 2 });
  const { result } = await renderHook(() => useCategoryCounts({ seasons: ['winter'] }));
  await waitFor(() => expect(result.current.hat).toBe(2));
  expect(result.current.shoes).toBe(0);
  expect(mockStore.countGarments.mock.calls).toEqual([[{ seasons: ['winter'] }]]);
});
