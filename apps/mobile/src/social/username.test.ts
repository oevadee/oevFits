import { cleanUsername, usernameProblem } from './username';

test('stores usernames in lowercase, without spaces or a leading @', () => {
  expect(cleanUsername('  @Maja.K ')).toBe('maja.k');
});

test.each([
  ['ab', 'At least 3 characters.'],
  ['a'.repeat(21), 'At most 20 characters.'],
  ['maja k', 'Only letters a to z, digits, _ and .'],
  ['majá', 'Only letters a to z, digits, _ and .'],
  ['Maja_2', null],
  ['@abc', null],
])('%s', (typed, problem) => {
  expect(usernameProblem(typed)).toBe(problem);
});
