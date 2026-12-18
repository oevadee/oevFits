/** Pure parts only. Storage lives in `@/taste/load`, which tests mock like `@/ratings/learn`. */
export { featuresOf, describe, type Feature } from './features';
export { EMPTY_MODEL, habitsOf, predict, styleOf, train, whyOf, type TasteModel } from './model';
export { examplesOf, type History, type Offer } from './examples';
export { replay, type Replay } from './replay';
