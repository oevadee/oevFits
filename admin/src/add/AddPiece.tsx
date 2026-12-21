import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { CATEGORY_INFO, defaultDetails } from '@/wardrobe/categories';
import { LEVELS, SEASON_LABELS, WARMTH_LABELS } from '@/wardrobe/form/labels';
import { OCCASIONS, SEASONS, type Category, type GarmentDetails, type Occasion } from '@/wardrobe/types';

import { useCloset } from '../closet';
import { addPiece } from '../cloud/addPiece';
import { useEnabledCategories, useProfile } from '../profile';
import { cutout as previewOf, loadSegmenter, mediapipeMask, type Mask } from './cutout';
import { Link, navigate } from '../router';
import { Icon } from '../ui/icons';
import { loadPhoto, makePhotoFiles, type PhotoFiles } from './photoFiles';

/**
 * Adding a piece on the web, step by step like the iPhone: pick the category, take or choose a
 * photo, tap the garment to cut it out (MediaPipe, in the browser), fill in the details and save.
 */

type Step =
  | { name: 'category' }
  | { name: 'photo'; category: Category }
  | { name: 'cutout'; category: Category; photo: HTMLCanvasElement; preview: string }
  | { name: 'details'; category: Category; photo: HTMLCanvasElement; preview: string; files: PhotoFiles; image: string };

const OCCASION_LABELS: Record<Occasion, string> = {
  everyday: 'Everyday', work: 'Work', sport: 'Sport', 'going-out': 'Going out', formal: 'Formal',
};

export function AddPiece() {
  const [step, setStep] = useState<Step>({ name: 'category' });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Link href="/wardrobe" className="link small">← Wardrobe</Link>
          <h1>Add a piece</h1>
        </div>
        <ol className="add-steps" aria-label="Steps">
          {['Category', 'Photo', 'Cut out', 'Details'].map((label, index) => {
            const at = ['category', 'photo', 'cutout', 'details'].indexOf(step.name);
            return <li key={label} className={index === at ? 'on' : index < at ? 'done' : ''}>{label}</li>;
          })}
        </ol>
      </header>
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
          onSaved={(another) => (another ? setStep({ name: 'photo', category: step.category }) : navigate('/wardrobe'))}
        />
      )}
    </div>
  );
}

function CategoryStep({ onPick }: { onPick: (category: Category) => void }) {
  const categories = useEnabledCategories();
  return (
    <div className="card stack-s">
      <h2 className="title-s">What are you adding?</h2>
      <div className="add-categories">
        {categories.map((category) => (
          <button key={category} className="seg" onClick={() => onPick(category)}>{CATEGORY_INFO[category].label}</button>
        ))}
      </div>
      <p className="muted small">Missing one? <Link href="/profile" className="link">Switch on more categories</Link></p>
    </div>
  );
}

/** A phone or tablet opens its own camera from the file input; a laptop gets a live webcam view. */
const hasWebcam = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && !matchMedia('(pointer: coarse)').matches;

function PhotoStep({ category, onBack, onPhoto }: { category: Category; onBack: () => void; onPhoto: (photo: HTMLCanvasElement) => void }) {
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
    <div
      className={dragging ? 'card stack-s add-drop on' : 'card stack-s add-drop'}
      onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); void open(event.dataTransfer.files[0]); }}
    >
      <div className="card-head">
        <h2 className="title-s">Photo of your {CATEGORY_INFO[category].label.toLowerCase()}</h2>
        <button className="link" onClick={onBack}>Change category</button>
      </div>
      <p className="muted">{CATEGORY_INFO[category].tip} A plain background works best.</p>
      {webcam ? (
        <Webcam onShot={(blob) => { setWebcam(false); void open(blob); }} onClose={() => setWebcam(false)} onError={setError} />
      ) : (
        <div className="toolbar">
          <label className="button lab-upload">
            Take a photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={(event) => void open(event.target.files?.[0])} />
          </label>
          <label className="button ghost lab-upload">
            Choose a photo
            <input type="file" accept="image/*" hidden onChange={(event) => void open(event.target.files?.[0])} />
          </label>
          {hasWebcam() && <button className="button ghost" onClick={() => setWebcam(true)}>Use webcam</button>}
          <span className="muted small">or drop a photo here</span>
        </div>
      )}
      {busy && <p className="muted small">Opening the photo…</p>}
      {error && <p className="error small">{error}</p>}
    </div>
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
        <button className="button" disabled={!ready} onClick={shoot}><Icon name="check" size={16} /> Take photo</button>
        <button className="button ghost" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

type Point = { x: number; y: number };

/** Tap the garment, like on the phone. More taps add parts; Remove mode takes parts away. */
function CutoutStep({ photo, preview, onRetake, onDone }: {
  photo: HTMLCanvasElement; preview: string; onRetake: () => void; onDone: (files: PhotoFiles, image: string) => void;
}) {
  const [on, setOn] = useState<Point[]>([]);
  const [off, setOff] = useState<Point[]>([]);
  const [removing, setRemoving] = useState(false);
  const [status, setStatus] = useState<string | null>('Getting the cut-out tool ready (about 44 MB the first time)…');
  const [error, setError] = useState<string | null>(null);
  const [mask, setMask] = useState<Mask | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const run = useRef(0);

  useEffect(() => {
    let live = true;
    loadSegmenter().then(
      () => live && setStatus(null),
      () => live && setError('The cut-out tool could not load. Check your connection and try again.'),
    );
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (on.length === 0) {
      setMask(null);
      setImage(null);
      return;
    }
    const id = ++run.current;
    setStatus('Cutting out…');
    setError(null);
    mediapipeMask(photo, on, off).then(
      (result) => {
        if (id !== run.current) return;
        const { url } = previewOf(photo, result);
        setMask(url ? result : null);
        setImage(url || null);
        setStatus(null);
      },
      () => {
        if (id !== run.current) return;
        setStatus(null);
        setError('That did not work. Try tapping the middle of the garment.');
      },
    );
  }, [photo, on, off]);

  const tap = (event: MouseEvent<HTMLImageElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const point = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    if (removing || event.shiftKey) setOff((list) => [...list, point]);
    else setOn((list) => [...list, point]);
  };

  const next = async () => {
    if (!mask || !image) return;
    setStatus('Preparing the photos…');
    try {
      onDone(await makePhotoFiles(photo, mask.alpha), image);
    } catch {
      setStatus(null);
      setError('The cut-out could not be prepared. Try another tap.');
    }
  };

  return (
    <div className="card stack-s">
      <div className="card-head">
        <h2 className="title-s">Tap the garment</h2>
        <span className="row lab-controls">
          <button className={removing ? 'seg active' : 'seg'} onClick={() => setRemoving((value) => !value)}>{removing ? 'Removing parts' : 'Remove a part'}</button>
          <button className="seg" disabled={!on.length && !off.length} onClick={() => { setOn([]); setOff([]); }}>Start over</button>
          <button className="seg" onClick={onRetake}>Retake</button>
        </span>
      </div>
      <p className="muted small">Tap again to add a missed part. Use “Remove a part” (or Shift-click) for anything that should go, like a hanger.</p>
      <div className="lab-grid">
        <div className="lab-photo">
          <img src={preview} alt="Your photo" onClick={tap} />
          {on.map((point, index) => <span key={`on${index}`} className="lab-dot" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
          {off.map((point, index) => <span key={`off${index}`} className="lab-dot off" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
        </div>
        <div className="lab-result">
          {image ? <img src={image} alt="Cut-out" /> : <p className="muted small">{on.length ? 'Nothing found there. Tap the garment itself.' : 'Your cut-out shows here.'}</p>}
        </div>
      </div>
      {status && <p className="muted small">{status}</p>}
      {error && <p className="error small">{error}</p>}
      <div className="toolbar">
        <button className="button" disabled={!mask || !!status} onClick={() => void next()}>Looks good</button>
      </div>
    </div>
  );
}

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((value) => value !== item) : [...list, item];
}

function DetailsStep({ category, files, image, onBack, onSaved }: {
  category: Category; files: PhotoFiles; image: string; onBack: () => void; onSaved: (another: boolean) => void;
}) {
  const { userId, reload } = useCloset();
  const { profile } = useProfile();
  const [details, setDetails] = useState<GarmentDetails>(() => ({ ...defaultDetails(category), colors: files.colors }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (change: Partial<GarmentDetails>) => setDetails((value) => ({ ...value, ...change }));

  const save = async (another: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await addPiece(userId, details, files);
      reload();
      onSaved(another);
    } catch {
      setError('Saving failed. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <div className="card add-details">
      <div className="lab-result add-details-image"><img src={image} alt="Cut-out" /></div>
      <div className="stack-s">
        <label>Name (optional)
          <input value={details.name} placeholder={CATEGORY_INFO[category].label} maxLength={60} onChange={(event) => set({ name: event.target.value })} />
        </label>
        <div className="stack-s">
          <span className="label">Seasons</span>
          <div className="add-categories">
            {SEASONS.map((season) => (
              <button key={season} className={details.seasons.includes(season) ? 'seg active' : 'seg'} onClick={() => set({ seasons: SEASONS.filter((item) => toggle(details.seasons, season).includes(item)) })}>{SEASON_LABELS[season]}</button>
            ))}
          </div>
        </div>
        <div className="stack-s">
          <span className="label">Warmth</span>
          <div className="add-categories">
            {LEVELS.map((level) => (
              <button key={level} className={details.warmth === level ? 'seg active' : 'seg'} onClick={() => set({ warmth: level })}>{WARMTH_LABELS[level]}</button>
            ))}
          </div>
        </div>
        {profile?.occasions_enabled && <div className="stack-s">
          <span className="label">Occasions</span>
          <div className="add-categories">
            {OCCASIONS.map((occasion) => (
              <button key={occasion} className={details.occasions.includes(occasion) ? 'seg active' : 'seg'} onClick={() => set({ occasions: OCCASIONS.filter((item) => toggle(details.occasions, occasion).includes(item)) })}>{OCCASION_LABELS[occasion]}</button>
            ))}
          </div>
        </div>}
        {details.colors.length > 0 && (
          <div className="stack-s">
            <span className="label">Colours</span>
            <div className="add-categories">
              {details.colors.map((color) => (
                <button key={color.hex} className="seg add-color" title="Remove this colour" onClick={() => set({ colors: details.colors.filter((item) => item !== color) })}>
                  <span style={{ background: color.hex }} />{Math.round(color.share * 100)}% ×
                </button>
              ))}
            </div>
          </div>
        )}
        <label>Note (optional)
          <textarea value={details.note} rows={2} maxLength={300} onChange={(event) => set({ note: event.target.value })} />
        </label>
        {error && <p className="error small">{error}</p>}
        <div className="toolbar">
          <button className="button" disabled={saving} onClick={() => void save(false)}>{saving ? 'Saving…' : 'Save'}</button>
          <button className="button ghost" disabled={saving} onClick={() => void save(true)}>Save and add another</button>
          <button className="link" disabled={saving} onClick={onBack}>Back</button>
        </div>
      </div>
    </div>
  );
}
