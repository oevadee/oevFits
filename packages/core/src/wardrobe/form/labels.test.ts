import { expect, it } from 'vitest';

import { colorName } from './labels';

it.each([
  ['#0D0D0F', 'Black'],
  ['#3A3A3C', 'Dark grey'],
  ['#8A8B8C', 'Grey'],
  ['#FAFAFA', 'White'],
  ['#1B2440', 'Navy'],
  ['#2F6FDE', 'Blue'],
  ['#D8C8A8', 'Beige'],
  ['#6B4423', 'Brown'],
  ['#C81E1E', 'Red'],
  ['#FF9EC4', 'Light pink'],
  ['#123D1A', 'Dark green'],
  ['nonsense', 'Colour'],
])('calls %s %s', (hex, name) => {
  expect(colorName(hex)).toBe(name);
});
