import { nameOf } from '../friends/names';
import type { ActivityItem } from './api';

/** "Maja and 4 others liked your fit". */
export function sentenceOf(item: ActivityItem): string {
  const who = nameOf(item.actor);
  switch (item.kind) {
    case 'request':
      return `${who} wants to be friends`;
    case 'accepted':
      return `${who} accepted your request`;
    case 'hearts':
      return item.others === 0
        ? `${who} liked your fit`
        : `${who} and ${item.others} ${item.others === 1 ? 'other' : 'others'} liked your fit`;
    case 'comment':
      return `${who} commented: ${item.body ?? ''}`;
  }
}

/** "now", "5m", "3h", "2d", "4w", as Instagram says it. */
export function ago(at: string, now: number): string {
  const time = Date.parse(at);
  if (Number.isNaN(time)) return '';
  const minutes = Math.max(0, Math.floor((now - time) / 60_000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}
