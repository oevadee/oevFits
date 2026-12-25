import { Button, EmptyState } from 'oev-design-system/web';

/** What went wrong, inside a card that has more to show. With `onRetry` it also offers another try. */
export function Problem({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <div className="problem" role="alert">
      <p className="oev-error">{text}</p>
      {onRetry && <Button variant="quiet" small label="Try again" onPress={onRetry} />}
    </div>
  );
}

/** In place of a page or list that could not be loaded. */
export function Failed({ title, onRetry }: { title: string; onRetry: () => void }) {
  return <EmptyState title={title} body="Check your connection and try again." action={{ label: 'Try again', onPress: onRetry }} />;
}
