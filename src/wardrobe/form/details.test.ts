import { defaultDetails } from '../categories';
import { changedFields, draftDetails, hasEdits, makeMain, newDetails, toggled, withoutEdit } from './details';

const navy = { hex: '#1A2233', share: 0.7 };
const white = { hex: '#FFFFFF', share: 0.3 };

describe('newDetails', () => {
  it('uses category defaults and detected colours', () => {
    expect(newDetails('jacket', [navy], {})).toEqual({ ...defaultDetails('jacket'), colors: [navy] });
  });

  it('updates only untouched fields when the category changes', () => {
    const edits = { warmth: 2, name: ' Blue one ' } as const;
    expect(newDetails('tshirt', [navy], edits)).toMatchObject({ warmth: 2, formality: 2, seasons: ['spring', 'summer', 'autumn'] });
    expect(newDetails('jacket', [navy], edits)).toMatchObject({
      name: 'Blue one', warmth: 2, formality: 3, seasons: ['spring', 'autumn', 'winter'], colors: [navy], category: 'jacket',
    });
  });

  it('trims text when saving, but not while typing', () => {
    expect(draftDetails('jacket', [], { name: 'Blue ' }).name).toBe('Blue ');
    expect(newDetails('jacket', [], { name: 'Blue ' }).name).toBe('Blue');
  });

  it('keeps a touched field even when it equals the old default', () => {
    expect(newDetails('jacket', [], { warmth: 1 }).warmth).toBe(1);
  });

  it('keeps colours the user removed out, also after a new detection', () => {
    expect(newDetails('jacket', [navy, white], { colors: [] }).colors).toEqual([]);
    expect(newDetails('jacket', [navy, white], withoutEdit({ colors: [] }, 'colors')).colors).toEqual([navy, white]);
  });
});

describe('changedFields', () => {
  const saved = { ...defaultDetails('hoodie'), name: 'Grey', colors: [navy, white] };

  it('returns only what differs', () => {
    expect(changedFields(saved, { warmth: 5, formality: saved.formality, note: 'x ' })).toEqual({ warmth: 5, note: 'x' });
  });

  it('ignores changes that were undone', () => {
    expect(
      changedFields(saved, {
        name: 'Grey ', note: '  ', rainOk: false, colors: [{ ...navy, hex: '#1a2233' }, white],
        seasons: [...saved.seasons].reverse(),
      }),
    ).toEqual({});
  });

  it('notices removed and reordered colours', () => {
    expect(changedFields(saved, { colors: [white, navy] })).toEqual({ colors: [white, navy] });
    expect(changedFields(saved, { colors: [navy] })).toEqual({ colors: [navy] });
  });
});

it('does not count blank text as work to lose', () => {
  expect(hasEdits({})).toBe(false);
  expect(hasEdits({ name: ' ' })).toBe(false);
  expect(hasEdits({ rainOk: false })).toBe(true);
});

it('moves a colour to the front', () => {
  expect(makeMain([navy, white], 1)).toEqual([white, navy]);
  expect(makeMain([navy, white], 5)).toEqual([navy, white]);
});

it('toggles values in a fixed order', () => {
  expect(toggled(['a', 'b', 'c'], ['c'], 'a')).toEqual(['a', 'c']);
  expect(toggled(['a', 'b', 'c'], ['a', 'c'], 'a')).toEqual(['c']);
});
