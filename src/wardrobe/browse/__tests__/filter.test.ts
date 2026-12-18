import { activeFilters, fromParams, NO_FILTER, toggleSeason, toggleStatus, toParams, toQuery } from '../filter';

test('seasons switch on and off and keep their natural order', () => {
  const both = toggleSeason(toggleSeason(NO_FILTER, 'winter'), 'spring');
  expect(both.seasons).toEqual(['spring', 'winter']);
  expect(toggleSeason(both, 'spring').seasons).toEqual(['winter']);
});

test('switching off the last status goes back to what is in use', () => {
  const laundry = toggleStatus(NO_FILTER, 'available');
  expect(laundry.statuses).toEqual(['laundry']);
  expect(toggleStatus(laundry, 'laundry').statuses).toEqual(['available', 'laundry']);
});

test('counts season and status, but not the category', () => {
  expect(activeFilters({ ...NO_FILTER, category: 'shoes' })).toBe(0);
  expect(activeFilters({ ...NO_FILTER, seasons: ['summer', 'winter'] })).toBe(1);
  expect(activeFilters({ category: null, seasons: ['summer'], statuses: ['archived'], occasion: null })).toBe(2);
  expect(activeFilters({ ...NO_FILTER, occasion: 'untagged' })).toBe(1);
});

test('survives the trip through a route', () => {
  expect(toParams(NO_FILTER)).toEqual({});
  expect(fromParams({})).toEqual(NO_FILTER);
  const filter = { category: 'shoes', seasons: ['spring', 'autumn'], statuses: ['laundry', 'archived'], occasion: 'work' } as const;
  expect(fromParams(toParams({
    category: filter.category, seasons: [...filter.seasons], statuses: [...filter.statuses], occasion: filter.occasion,
  }))).toEqual(filter);
  expect(fromParams({ occasion: 'untagged' }).occasion).toBe('untagged');
  expect(fromParams({ occasion: 'party' }).occasion).toBeNull();
});

test('ignores unknown text in a link', () => {
  expect(fromParams({ category: 'boat', seasons: 'monsoon,winter', statuses: 'lost' })).toEqual({
    ...NO_FILTER,
    seasons: ['winter'],
  });
});

test('asks storage for every category when none is chosen', () => {
  expect(toQuery(NO_FILTER)).toEqual({ category: undefined, seasons: [], statuses: ['available', 'laundry'] });
});
