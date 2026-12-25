import { EmptyState } from 'oev-design-system/web';

export default function NotFound() {
  return <EmptyState title="This page does not exist" body="The link may be old." action={{ label: 'Go to Today', href: '/' }} />;
}
