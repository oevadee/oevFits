'use client';

import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { draftDetails, newDetails, withoutEdit, type Edits } from '@oevfits/core/wardrobe/form/details';
import { LOOK_OPTIONS, lookFor, type Look } from '@oevfits/core/wardrobe/photo/looks';
import { type Category } from '@oevfits/core/wardrobe/types';
import { Button, Card, Chip, Loading, Page, Segmented } from 'oev-design-system/web';
import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { useCloset } from '../closet';
import { addPiece } from '../cloud/addPiece';
import { useEnabledCategories } from '../profile';
import { loadSegmenter, mediapipeMask } from './cutout';
import { PieceForm } from '../pieces/PieceForm';
import { Link, useLeaveGuard, useNavigate } from '../router';
import { FileButton } from '../ui/FileButton';
import { Icon } from '../ui/icons';
import { Problem } from '../ui/Problem';
import { frameCutout, loadPhoto, makePhotoFiles, withLook, type PhotoFiles } from './photoFiles';

/**
 * Adding a piece on the web, step by step like the iPhone: pick the category, take or choose a
 * photo, tap the garment to cut it out (MediaPipe, in the browser), fill in the details and save.
 */

type Step =
  | { name: 'category' }
  | { name: 'photo'; category: Category }
  | { name: 'cutout'; category: Category; photo: HTMLCanvasElement; preview: string }
  | { name: 'details'; category: Category; photo: HTMLCanvasElement; preview: string; files: PhotoFiles; image: string };

export function AddPiece() {
  const [step, setStep] = useState<Step>({ name: 'category' });
  const navigate = useNavigate();
  // From the photo on there is work to lose.
  const release = useLeaveGuard(step.name === 'cutout' || step.name === 'details');

  return (
    <Page
      title="Add a piece"
      back={{ href: '/wardrobe', label: 'Wardrobe' }}
      actions={(
        <ol className="add-steps" aria-label="Steps">
          {['Category', 'Photo', 'Cut out', 'Details'].map((label, index) => {
            const at = ['category', 'photo', 'cutout', 'details'].indexOf(step.name);
            return <li key={label} className={index === at ? 'on' : index < at ? 'done' : ''}>{label}</li>;
          })}
        </ol>
      )}
    >
      {step.name === 'category' && <CategoryStep onPick={(category) => setStep({ name: 'photo', category })} />}
      {step.name === 'photo' && (
        <PhotoStep
          category={step.category}
          onBack={() => setStep({ name: 'category' })}
          onPhoto={(photo) => setStep({ name: 'cutout', category: step.category, photo, preview: photo.toDataURL('image/jpeg', 0.85) })}
        />
      )}
      {step.name === 'cutout' && (
        <CutoutStep
          category={step.category}
          photo={step.photo}
          preview={step.preview}
          onRetake={() => setStep({ name: 'photo', category: step.category })}
          onDone={(files, image) => setStep({ ...step, name: 'details', files, image })}
        />
      )}
      {step.name === 'details' && (
        <DetailsStep
          category={step.category}
          files={step.files}
          image={step.image}
          onBack={() => setStep({ name: 'cutout', category: step.category, photo: step.photo, preview: step.preview })}
          onSaved={(another) => {
            if (another) return setStep({ name: 'photo', category: step.category });
            release();
            navigate('/wardrobe');
          }}
        />
      )}
    </Page>
  );
}

function CategoryStep({ onPick }: { onPick: (category: Category) => void }) {
  const categories = useEnabledCategories();
  return (
    <Card title="What are you adding?">
      <div className="chips">
        {categories.map((category) => (
          <Chip key={category} label={CATEGORY_INFO[category].label} onPress={() => onPick(category)} />
        ))}
      </div>
      <p className="muted small">Missing one? <Link href="/profile" className="link">Switch on more categories</Link></p>
    </Card>
  );
}

/** A phone or tablet opens its own camera from the file input; a laptop gets a live webcam view. */
const hasWebcam = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !matchMedia('(pointer: coarse)').matches;

export function PhotoStep({ category, backLabel = 'Change category', onBack, onPhoto }: { category: Category; backLabel?: string; onBack: () => void; onPhoto: (photo: HTMLCanvasElement) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [webcam, setWebcam] = useState(false);
  const [dragging, setDragging] = useState(false);

  const open = async (file: File | Blob | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      onPhoto(await loadPhoto(file));
    } catch {
      setError('That photo could not be opened. Try a JPEG or PNG; HEIC photos open in Safari only.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title={`Photo of your ${CATEGORY_INFO[category].label.toLowerCase()}`}
      action={<Button variant="quiet" small label={backLabel} onPress={onBack} />}
      className={dragging ? 'add-drop on' : 'add-drop'}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void open(event.dataTransfer.files[0]); }}
    >
      <p className="muted">{CATEGORY_INFO[category].tip} A plain background works best.</p>
      {webcam ? (
        <Webcam onShot={(blob) => { setWebcam(false); void open(blob); }} onClose={() => setWebcam(false)} onError={setError} />
      ) : (
        <div className="toolbar">
          <FileButton label="Take a photo" capture="environment" disabled={busy} onFile={(file) => void open(file)} />
          <FileButton variant="secondary" label="Choose a photo" disabled={busy} onFile={(file) => void open(file)} />
          {hasWebcam() && <Button variant="secondary" label="Use webcam" disabled={busy} onPress={() => setWebcam(true)} />}
          <span className="muted small">or drop a photo here</span>
        </div>
      )}
      {busy && <Loading label="Opening the photo…" />}
      {error && <Problem text={error} />}
    </Card>
  );
}

function Webcam({ onShot, onClose, onError }: { onShot: (blob: Blob) => void; onClose: () => void; onError: (message: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 } } }).then(
      (media) => {
        if (stopped) return media.getTracks().forEach((track) => track.stop());
        stream = media;
        if (video.current) video.current.srcObject = media;
      },
      () => { onError('The webcam could not be opened. Check that the browser may use it.'); onClose(); },
    );
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onClose, onError]);

  const shoot = () => {
    const element = video.current;
    if (!element?.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext('2d')!.drawImage(element, 0, 0);
    canvas.toBlob((blob) => blob && onShot(blob), 'image/jpeg', 0.95);
  };

  return (
    <div className="stack-s">
      <video ref={video} className="add-webcam" autoPlay playsInline muted onLoadedData={() => setReady(true)} />
      <div className="toolbar">
        <Button icon={<Icon name="check" size={16} />} label="Take photo" disabled={!ready} onPress={shoot} />
        <Button variant="secondary" label="Cancel" onPress={onClose} />
      </div>
    </div>
  );
}

type Point = { x: number; y: number };
const CUTTING = 'Cutting out…';
const GETTING_READY = 'Getting the cut-out tool ready (about 44 MB the first time)…';

/** Tap the garment, like on the phone. More taps add parts; Remove mode takes parts away. */
export function CutoutStep({ category, photo, preview, onRetake, onDone }: {
  category: Category; photo: HTMLCanvasElement; preview: string; onRetake: () => void; onDone: (files: PhotoFiles, image: string) => void;
}) {
  const [on, setOn] = useState<Point[]>([]);
  const [off, setOff] = useState<Point[]>([]);
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState<string | null>(GETTING_READY);
  /** The tool did not load. Another attempt may. */
  const [hasNoTool, setHasNoTool] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  /** The cut-out in the light of the photo, which every look starts from. */
  const [base, setBase] = useState<HTMLCanvasElement | null>(null);
  const [look, setLook] = useState<Look>(() => lookFor(category));
  const [shown, setShown] = useState<{ canvas: HTMLCanvasElement; image: string } | null>(null);
  const looks = useRef(new Map<Look, { canvas: HTMLCanvasElement; image: string }>());
  const [lighting, setLighting] = useState(false);
  const run = useRef(0);

  useEffect(() => {
    let live = true;
    setHasNoTool(false);
    setStatus(GETTING_READY);
    loadSegmenter().then(
      () => live && setStatus((current) => (current === GETTING_READY ? null : current)),
      () => {
        if (!live) return;
        setStatus(null);
        setHasNoTool(true);
      },
    );
    return () => { live = false; };
  }, [attempt]);

  useEffect(() => {
    if (on.length === 0) {
      run.current++;
      setBase(null);
      setShown(null);
      setStatus((current) => (current === CUTTING ? null : current));
      return;
    }
    const id = ++run.current;
    setStatus(CUTTING);
    setError(null);
    mediapipeMask(photo, on, off).then(
      (result) => {
        if (id !== run.current) return;
        looks.current.clear();
        setStatus(null);
        setShown(null);
        setBase(result.alpha.some((value) => value > 127) ? frameCutout(photo, result.alpha) : null);
      },
      () => {
        if (id !== run.current) return;
        setStatus(null);
        setError('That did not work. Try tapping the middle of the garment.');
      },
    );
  }, [photo, on, off]);

  useEffect(() => {
    if (!base) {
      setLighting(false);
      return;
    }
    const known = looks.current.get(look);
    if (known) {
      setShown(known);
      setLighting(false);
      return;
    }
    let live = true;
    setLighting(true);
    withLook(base, look).then(
      (canvas) => {
        if (!live) return;
        const made = { canvas, image: canvas.toDataURL('image/png') };
        looks.current.set(look, made);
        setShown(made);
        setLighting(false);
      },
      () => {
        if (!live) return;
        setLighting(false);
        setError('The light could not be evened out, so this is the photo as you took it.');
        setLook('original');
      },
    );
    return () => { live = false; };
  }, [base, look]);

  const tap = (event: MouseEvent<HTMLImageElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const point = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    if (removing || event.shiftKey) setOff((list) => [...list, point]);
    else setOn((list) => [...list, point]);
  };

  const next = async () => {
    if (!shown) return;
    setStatus('Preparing the photos…');
    try {
      onDone(await makePhotoFiles(photo, shown.canvas), shown.image);
    } catch {
      setStatus(null);
      setError('The cut-out could not be prepared. Try another tap.');
    }
  };

  return (
    <Card title="Tap the garment">
      <div className="chips">
        <Chip label={removing ? 'Removing parts' : 'Remove a part'} selected={removing} onPress={() => setRemoving((value) => !value)} />
        <Button variant="secondary" small label="Start over" disabled={!on.length && !off.length} onPress={() => { setOn([]); setOff([]); }} />
        <Button variant="secondary" small label="Retake" onPress={onRetake} />
      </div>
      <p className="muted small">Tap again to add a missed part. Use “Remove a part” (or Shift-click) for anything that should go, like a hanger.</p>
      <div className="lab-grid">
        <div className="lab-photo">
          <img src={preview} alt="Your photo" onClick={tap} />
          {on.map((point, index) => <span key={`on${index}`} className="lab-dot" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
          {off.map((point, index) => <span key={`off${index}`} className="lab-dot off" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
        </div>
        <div className="lab-result">
          {shown ? <img src={shown.image} alt="Cut-out" /> : <p className="muted small">{status === CUTTING || lighting ? 'One moment…' : on.length ? 'Nothing found there. Tap the garment itself.' : 'Your cut-out shows here.'}</p>}
        </div>
      </div>
      {base && (
        <div className="stack-s">
          <Segmented label="Light" options={LOOK_OPTIONS} value={look} onChange={(value) => { setError(null); setLook(value); }} />
          <p className="muted small">
            {lighting ? 'Evening out the light…' : 'Evens out shadows. Prints and wear stay as they are. Pick a softer light if a fade in the fabric gets lost.'}
          </p>
        </div>
      )}
      {status && <Loading label={status} />}
      {hasNoTool && <Problem text="The cut-out tool could not be loaded. Check your connection." onRetry={() => setAttempt((value) => value + 1)} />}
      {error && <Problem text={error} />}
      <div className="toolbar">
        <Button label="Use this cut-out" disabled={!shown || lighting || !!status} onPress={() => void next()} />
      </div>
    </Card>
  );
}

function DetailsStep({ category, files, image, onBack, onSaved }: {
  category: Category; files: PhotoFiles; image: string; onBack: () => void; onSaved: (another: boolean) => void;
}) {
  const { userId, reload } = useCloset();
  const [edits, setEdits] = useState<Edits>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (another: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await addPiece(userId, newDetails(edits.category ?? category, files.colors, edits), files);
      reload();
      onSaved(another);
    } catch {
      setError('Saving failed. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <Card className="add-details">
      <div className="lab-result add-details-image"><img src={image} alt="Cut-out" /></div>
      <div className="stack-s">
        <PieceForm
          value={draftDetails(edits.category ?? category, files.colors, edits)}
          onChange={(change) => setEdits((current) => ({ ...current, ...change }))}
          onResetColors={edits.colors ? () => setEdits((current) => withoutEdit(current, 'colors')) : undefined}
          disabled={saving}
        />
        {error && <Problem text={error} />}
        <div className="toolbar">
          <Button label="Save" loading={saving} onPress={() => void save(false)} />
          <Button variant="secondary" label="Save and add another" disabled={saving} onPress={() => void save(true)} />
          <Button variant="quiet" label="Back" disabled={saving} onPress={onBack} />
        </div>
      </div>
    </Card>
  );
}
