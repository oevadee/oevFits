import { examplesOf, type History } from './examples';
import { habitsOf, train } from './model';
import { replay } from './replay';

/** Below this, there is too little to say anything. */
const MIN_ANSWERS = 5;
const MIN_REPLAY_DAYS = 3;

const list = (items: string[]): string =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

export type TasteLine = { text: string; muted: boolean };

/** Your taste, in words for the settings of the phone and the web: what the model learned, and how well it would have picked. */
export function tasteLines(history: History): TasteLine[] {
  const model = train(examplesOf(history));
  if (model.answers < MIN_ANSWERS) {
    return [{
      text: 'oevFits learns your style from what you wear, rate and turn down. It needs a few more days before it has something to say.',
      muted: true,
    }];
  }
  const { likes, dislikes } = habitsOf(model);
  const lines: TasteLine[] = [{ text: `Learned from ${model.answers} outfits you wore, rated or turned down.`, muted: true }];
  if (likes.length > 0) lines.push({ text: `You tend to like ${list(likes)}.`, muted: false });
  if (dislikes.length > 0) lines.push({ text: `You tend to skip ${list(dislikes)}.`, muted: false });
  const check = replay(history);
  if (check.days >= MIN_REPLAY_DAYS) {
    lines.push({
      text: `Replaying your history, what you wore was in the top three on ${check.after} of ${check.days} days with your taste, and on ${check.before} without it.`,
      muted: true,
    });
  }
  return lines;
}
