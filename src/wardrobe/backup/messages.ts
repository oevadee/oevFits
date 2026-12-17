import { BackupError, type BackupPreview, type RestoreResult } from '../storage';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** False when the phone already has everything in the backup. */
export function changesAnything(preview: BackupPreview): boolean {
  const { added, updated, repaired, labItems, outfits } = preview;
  return added + updated + repaired + labItems + outfits > 0;
}

function madeOn({ exportedAt }: BackupPreview): string[] {
  if (exportedAt === null) return [];
  return [`Backup of ${new Date(exportedAt).toLocaleDateString()}.`];
}

/** What a restore will do, in whole sentences. */
export function describePreview(preview: BackupPreview): string {
  const { added, updated, repaired, unchanged, older, unreadable, labItems, outfits } = preview;
  if (!changesAnything(preview)) {
    const nothing = unreadable > 0
      ? 'There is nothing in it that can be restored.'
      : 'There is nothing to restore: this iPhone is already up to date.';
    return [...madeOn(preview), nothing].join(' ');
  }
  const parts: string[] = [];
  // Only the first part names the garments: "12 garments will be added, 3 updated".
  const amount = (n: number) => (parts.length > 0 ? String(n) : count(n, 'garment'));
  if (added > 0) parts.push(`${amount(added)} will be added`);
  if (updated > 0) parts.push(`${amount(updated)} ${parts.length > 0 ? 'updated' : 'will be updated'}`);
  if (repaired > 0) parts.push(`${amount(repaired)} will get lost photos back`);
  if (unchanged > 0) parts.push(`${amount(unchanged)} ${unchanged === 1 ? 'is' : 'are'} already here`);

  const sentences = [...madeOn(preview)];
  if (parts.length > 0) sentences.push(`${parts.join(', ')}.`);
  if (older > 0) {
    const stay = older === 1 ? 'stays' : 'stay';
    sentences.push(`${count(older, 'garment')} changed or deleted here since then ${stay} that way.`);
  }
  if (outfits > 0) sentences.push(`${count(outfits, 'outfit')} from your history will be restored.`);
  if (labItems > 0) sentences.push(`${count(labItems, 'lab item')} will be added.`);
  sentences.push('Nothing on this iPhone is deleted.');
  return sentences.join(' ');
}

/** What the backup cannot bring back. Null when it is complete. */
export function describeGaps({ unreadable, missingPhotos }: BackupPreview): string | null {
  const sentences: string[] = [];
  if (unreadable > 0) sentences.push(`${count(unreadable, 'garment')} in the backup cannot be read.`);
  if (missingPhotos > 0) {
    sentences.push(`${count(missingPhotos, 'photo')} will still be missing afterwards.`);
  }
  return sentences.length > 0 ? `${sentences.join(' ')} Keep your older backups.` : null;
}

export function describeResult({ added, updated, repaired, labItems, outfits }: RestoreResult): string {
  const parts = [
    added > 0 && `${count(added, 'garment')} added`,
    updated > 0 && `${count(updated, 'garment')} updated`,
    repaired > 0 && `${count(repaired, 'garment')} got lost photos back`,
    outfits > 0 && `${count(outfits, 'outfit')} restored`,
    labItems > 0 && `${count(labItems, 'lab item')} added`,
  ].filter((part) => part !== false);
  return parts.length > 0 ? `Restore finished: ${parts.join(', ')}.` : 'Restore finished. Nothing was changed.';
}

export function describeFailures({ failed }: RestoreResult): string | null {
  if (failed === 0) return null;
  return `${count(failed, 'item')} could not be restored. Check that your iPhone has free space, then restore the same backup again. What is already here is kept.`;
}

export function describeReadError(error: unknown): string {
  if (error instanceof BackupError) {
    switch (error.problem) {
      case 'not-a-backup':
        return 'This file is not an oevFits backup. Pick the file that starts with “oevfits-backup”.';
      case 'newer-app':
        return 'This backup was made by a newer version of the app. Update the app, then try again.';
      case 'damaged':
        return 'This file is damaged or incomplete. Copy it to your iPhone again, or try another backup.';
    }
  }
  return 'The backup could not be opened. Check that your iPhone has free space and try again.';
}
