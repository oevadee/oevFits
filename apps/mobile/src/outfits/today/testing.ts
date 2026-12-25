import type { DayOutfit, OutfitHistory, OutfitPlan } from '@oevfits/core/outfits/types';

// An in-memory stand-in for '@/outfits/storage'. Like the real one it takes a moment, and tells its
// listeners before the caller gets its answer.
let outfits: DayOutfit[] = [];
let history: OutfitHistory = { worn: [], passed: [], rejected: [] };
let nextId = 1;
/** Everything offered since the last reset, also what was replaced. */
let offered: DayOutfit[] = [];
const listeners = new Set<() => void>();

const change = (next: DayOutfit[]) => {
  outfits = next;
  listeners.forEach((listener) => listener());
};

let calls = 0;
const aMoment = () => {
  calls += 1;
  return new Promise<void>((resolve) => setTimeout(resolve, 2));
};

/** Waits until a screen that has just closed is done too, or it would save into the next test. */
export async function settled() {
  let before;
  do {
    before = calls;
    await new Promise((resolve) => setTimeout(resolve, 50));
  } while (calls !== before);
}

export const stored = () => outfits;
export function resetOutfits(past?: Partial<OutfitHistory>) {
  outfits = [];
  offered = [];
  history = { worn: [], passed: [], rejected: [], ...past };
}

export const storage = {
  getDayOutfits: async (date: string) => {
    await aMoment();
    return outfits.filter((o) => o.date === date && o.outcome !== 'rejected');
  },
  getOffered: async (date: string) => {
    const rejected = new Set(outfits.filter(({ outcome }) => outcome === 'rejected').map(({ id }) => id));
    return offered
      .filter((o) => o.date === date && !rejected.has(o.id))
      .map(({ items }) => items.map(({ garmentId }) => garmentId));
  },
  saveDayOutfits: async (date: string, plans: OutfitPlan[], mode: 'replace' | 'append') => {
    await aMoment();
    const kept = mode === 'replace' ? outfits.filter((o) => o.date !== date || o.outcome !== 'shown') : outfits;
    const added = plans.map((plan) => ({ ...plan, id: `o${nextId++}`, date, outcome: 'shown' as const }));
    offered = [...offered, ...added];
    change([...kept, ...added]);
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
