import type { DayOutfit, OutfitHistory, OutfitPlan } from '../types';

// An in-memory stand-in for '@/outfits/storage'. Like the real one it takes a moment, and tells its
// listeners before the caller gets its answer.
let outfits: DayOutfit[] = [];
let history: OutfitHistory = { worn: [], passed: [], rejected: [] };
let nextId = 1;
const listeners = new Set<() => void>();

const change = (next: DayOutfit[]) => {
  outfits = next;
  listeners.forEach((listener) => listener());
};

const aMoment = () => new Promise<void>((resolve) => setTimeout(resolve, 2));

export const stored = () => outfits;
export function resetOutfits(past?: Partial<OutfitHistory>) {
  outfits = [];
  history = { worn: [], passed: [], rejected: [], ...past };
}

export const storage = {
  getDayOutfits: async (date: string) => {
    await aMoment();
    return outfits.filter((o) => o.date === date && o.outcome !== 'rejected');
  },
  saveDayOutfits: async (date: string, plans: OutfitPlan[], mode: 'replace' | 'append') => {
    await aMoment();
    const kept = mode === 'replace' ? outfits.filter((o) => o.date !== date || o.outcome !== 'shown') : outfits;
    change([...kept, ...plans.map((plan) => ({ ...plan, id: `o${nextId++}`, date, outcome: 'shown' as const }))]);
    return storage.getDayOutfits(date);
  },
  chooseOutfit: async (id: string) => {
    await aMoment();
    change(outfits.map((o) => (o.id === id ? { ...o, outcome: 'chosen' } : o)));
    return true;
  },
  undoChoice: async () => change(outfits.map((o) => (o.outcome === 'chosen' ? { ...o, outcome: 'shown' } : o))),
  rejectOutfit: async (id: string) => {
    await aMoment();
    change(outfits.map((o) => (o.id === id ? { ...o, outcome: 'rejected' } : o)));
    return true;
  },
  countRejected: async () => outfits.filter(({ outcome }) => outcome === 'rejected').length,
  restoreRejected: async () => {
    await aMoment();
    change(outfits.map((o) => (o.outcome === 'rejected' ? { ...o, outcome: 'shown' } : o)));
  },
  getHistory: async (): Promise<OutfitHistory> => ({
    ...history,
    rejected: [
      ...history.rejected,
      ...outfits
        .filter(({ outcome }) => outcome === 'rejected')
        .map(({ date, items }) => ({ date, garmentIds: items.map(({ garmentId }) => garmentId) })),
    ],
  }),
  subscribeOutfits: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
