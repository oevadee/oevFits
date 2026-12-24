import { Button, Card, EmptyState } from 'oev-design-system/web';
import { useEffect, useRef, useState } from 'react';

import { displayName } from '@/wardrobe/categories';
import { changedFields, editedDetails, withoutEdit, type Edits } from '@/wardrobe/form/details';
import type { GarmentDetails } from '@/wardrobe/types';

import { CutoutStep, PhotoStep } from '../add/AddPiece';
import { loadPhoto, type PhotoFiles } from '../add/photoFiles';
import { useCloset } from '../closet';
import type { Garment } from '../cloud/closet';
import { downloadOriginal, updatePiece, updatePieceAndPhoto } from '../cloud/editPiece';
import { guardLeaving, navigate } from '../router';
import { GarmentImage } from '../ui/GarmentImage';
import { BackLink } from '../ui/BackLink';
import { ClosetLoading } from '../ui/ClosetLoading';
import { Problem } from '../ui/Problem';
import { PieceForm } from './PieceForm';

type Shot = { photo: HTMLCanvasElement; preview: string };

/** /wardrobe/edit/<id>: the details and the photo of a piece. */
export function EditPiece({ id }: { id: string }) {
  const { closet } = useCloset();
  if (!closet) return <ClosetLoading />;
  const garment = closet.garments.get(id);
  if (garment) return <Editor key={id} garment={garment} />;
  return (
    <div className="page">
      <Card>
        <EmptyState title="This piece is gone" body="It was deleted from your wardrobe."
          action={{ label: 'Go to your wardrobe', onPress: () => navigate('/wardrobe') }} />
      </Card>
    </div>
  );
}

const detailsOf = ({ name, category, seasons, warmth, pattern, colors, rainOk, occasions, status, note }: Garment): GarmentDetails =>
  ({ name, category, seasons, warmth, pattern, colors, rainOk, occasions, status, note });

/** Nothing is saved before Save, the new photo included. */
function Editor({ garment }: { garment: Garment }) {
  const { userId, reload } = useCloset();
  const saved = detailsOf(garment);
  const [edits, setEdits] = useState<Edits>({});
  const [photo, setPhoto] = useState<{ files: PhotoFiles; image: string } | null>(null);
  const [replacing, setReplacing] = useState<'photo' | Shot | null>(null);
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = changedFields(saved, edits);
  const changed = Object.keys(changes).length > 0 || photo !== null;

  const release = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!changed) return;
    release.current = guardLeaving('Discard your changes? They have not been saved.');
    return () => release.current();
  }, [changed]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const found = photo
        ? await updatePieceAndPhoto(userId, garment.id, changes, photo.files)
        : await updatePiece(garment.id, changes);
      if (found) {
        release.current();
        reload();
        navigate('/wardrobe');
        return;
      }
      setError('This piece no longer exists.');
    } catch {
      setError('Your changes were not saved. Check your connection and try again.');
    }
    setSaving(false);
  };

  /** Cuts the piece out of its stored photo again, which is where the light can be changed. */
  const improveLight = async () => {
    if (!garment.original) return;
    setOpening(true);
    setError(null);
    try {
      const shot = await loadPhoto(await downloadOriginal(userId, garment.original));
      setReplacing({ photo: shot, preview: shot.toDataURL('image/jpeg', 0.85) });
    } catch {
      setError('The original photo could not be opened. Check your connection and try again.');
    }
    setOpening(false);
  };

  const category = edits.category ?? garment.category;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <BackLink href="/wardrobe" label="Wardrobe" />
          <h1>Edit {displayName(garment)}</h1>
        </div>
      </header>
      {replacing === 'photo' && (
        <PhotoStep
          category={category}
          backLabel="Keep the old photo"
          onBack={() => setReplacing(null)}
          onPhoto={(shot) => setReplacing({ photo: shot, preview: shot.toDataURL('image/jpeg', 0.85) })}
        />
      )}
      {replacing !== null && replacing !== 'photo' && (
        <CutoutStep
          category={category}
          photo={replacing.photo}
          preview={replacing.preview}
          onRetake={() => setReplacing('photo')}
          onDone={(files, image) => {
            setPhoto({ files, image });
            // Shown as a change that can be undone: the stored colours may have been corrected by hand.
            if (files.colors.length > 0) setEdits((current) => ({ ...current, colors: files.colors }));
            setReplacing(null);
          }}
        />
      )}
      {replacing === null && (
        <Card className="add-details">
          <div className="stack-s">
            {photo
              ? <div className="garment detail-image"><img src={photo.image} alt="New photo" /></div>
              : <GarmentImage garment={garment} large className="detail-image" />}
            <div className="toolbar">
              <Button variant="secondary" small label="Replace photo" disabled={saving} onPress={() => setReplacing('photo')} />
              {garment.original && (
                <Button variant="secondary" small label="Improve light" loading={opening} disabled={saving} onPress={() => void improveLight()} />
              )}
              {photo && (
                <Button variant="quiet" small label="Keep the old photo" disabled={saving}
                  onPress={() => { setPhoto(null); setEdits((current) => withoutEdit(current, 'colors')); }} />
              )}
            </div>
          </div>
          <div className="stack-s">
            <PieceForm
              value={editedDetails(saved, edits)}
              onChange={(change) => setEdits((current) => ({ ...current, ...change }))}
              onResetColors={changes.colors ? () => setEdits((current) => withoutEdit(current, 'colors')) : undefined}
              disabled={saving}
            />
            {error && <Problem text={error} />}
            <div className="toolbar">
              <Button label="Save" loading={saving} disabled={!changed} onPress={() => void save()} />
              <Button variant="secondary" label="Cancel" disabled={saving} onPress={() => navigate('/wardrobe')} />
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
