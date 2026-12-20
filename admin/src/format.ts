const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

export const formatDate = (value: string | null): string => (value ? dateFormat.format(new Date(value)) : '-');
export const formatWeek = (value: string): string => shortDate.format(new Date(`${value}T00:00:00`));

/** "3 days ago", "today", or a date when it was long ago. */
export function ago(value: string | null): string {
  if (!value) return 'never';
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return formatDate(value);
}

/** Category ids such as "tshirt" read better as "T-shirt". */
const NAMES: Record<string, string> = { tshirt: 'T-shirt', bag: 'Bag' };
export const categoryName = (id: string): string => NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
