import { useEffect, useRef, useState } from 'react';

import { CATEGORY_INFO } from '@/wardrobe/categories';
import { CATEGORIES, type Category } from '@/wardrobe/types';

import { Link } from '../router';
import { Icon } from '../ui/icons';
import { loadPhoto } from './photoFiles';

/**
 * Adding a piece on the web, step by step like the iPhone: pick the category, then take or choose a
 * photo. The tap-to-cut-out and details steps come next (src/lab/models.ts has the cutout).
 */

type Step =
  | { name: 'category' }
  | { name: 'photo'; category: Category }
  | { name: 'loaded'; category: Category; photo: HTMLCanvasElement; preview: string };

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
            const at = step.name === 'category' ? 0 : step.name === 'photo' ? 1 : 2;
            return <li key={label} className={index === at ? 'on' : index < at ? 'done' : ''}>{label}</li>;
          })}
        </ol>
      </header>
      {step.name === 'category' && <CategoryStep onPick={(category) => setStep({ name: 'photo', category })} />}
      {step.name === 'photo' && (
        <PhotoStep
          category={step.category}
          onBack={() => setStep({ name: 'category' })}
          onPhoto={(photo) => setStep({ name: 'loaded', category: step.category, photo, preview: photo.toDataURL('image/jpeg', 0.85) })}
        />
      )}
      {step.name === 'loaded' && (
        <div className="card stack-s add-loaded">
          <img src={step.preview} alt="Your photo" />
          <p className="muted">Cutting out on the web comes in the next update.</p>
          <div className="toolbar">
            <button className="button ghost" onClick={() => setStep({ name: 'photo', category: step.category })}>Retake</button>
          </div>
        </div>
      )}
    </div>
  );
}

function CategoryStep({ onPick }: { onPick: (category: Category) => void }) {
  return (
    <div className="card stack-s">
      <h2 className="title-s">What are you adding?</h2>
      <div className="add-categories">
        {CATEGORIES.map((category) => (
          <button key={category} className="seg" onClick={() => onPick(category)}>{CATEGORY_INFO[category].label}</button>
        ))}
      </div>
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
