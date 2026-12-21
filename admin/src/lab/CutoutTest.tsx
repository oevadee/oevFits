import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { birefnetMask, cutout, hasWebGpu, loadSegmenter, mediapipeMask } from './models';

/**
 * Admin-only test bench: the same photo through MediaPipe (tap the garment) and BiRefNet (automatic),
 * side by side, to pick the cutout for adding pieces on the web. Nothing leaves the browser.
 */

const MAX_SIDE = 2048; // the phone's Vision request works at this size too
type Point = { x: number; y: number };
type Result = { url: string; ms: number; coverage: number; note?: string };

type Photo = { id: string; name: string; canvas: HTMLCanvasElement; preview: string };

let nextId = 1;

async function loadPhoto(file: File): Promise<Photo> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { id: String(nextId++), name: file.name, canvas, preview: canvas.toDataURL('image/jpeg', 0.85) };
}

export function CutoutTest() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    try {
      const loaded = await Promise.all([...files].filter((file) => file.type.startsWith('image/')).map(loadPhoto));
      setPhotos((list) => [...loaded, ...list]);
    } catch {
      setError('One of those photos could not be opened. HEIC works in Safari only; try a JPEG or PNG.');
    }
  };

  return (
    <div className="stack">
      <div className="card stack-s">
        <h2 className="title-s">Cutout test</h2>
        <p className="muted">
          Pick a few garment photos, ideally the same ones you added on the phone, and compare. <b>MediaPipe</b> works like the phone:
          tap the garment (Shift-click or the “Remove” toggle marks what should go). <b>BiRefNet</b> finds the main subject on its own.
          Everything runs in this browser. Nothing is uploaded or saved.
        </p>
        <p className="muted small">
          First run downloads the model: about 44 MB for MediaPipe, about 115–220 MB for BiRefNet. This browser {hasWebGpu() ? 'has WebGPU, so BiRefNet runs on the graphics chip' : 'has no WebGPU, so BiRefNet runs on the CPU and will be slow'}.
        </p>
        <div className="toolbar">
          <label className="button lab-upload">
            Choose photos
            <input type="file" accept="image/*" multiple hidden onChange={(event) => { void add(event.target.files); event.target.value = ''; }} />
          </label>
          <label className="button ghost lab-upload">
            Take a photo
            <input type="file" accept="image/*" capture="environment" hidden onChange={(event) => { void add(event.target.files); event.target.value = ''; }} />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
      </div>
      {photos.map((photo) => (
        <PhotoRow key={photo.id} photo={photo} onRemove={() => setPhotos((list) => list.filter((item) => item.id !== photo.id))} />
      ))}
    </div>
  );
}

function PhotoRow({ photo, onRemove }: { photo: Photo; onRemove: () => void }) {
  return (
    <div className="card stack-s">
      <div className="card-head">
        <span className="title-s">{photo.name} <span className="muted small">{photo.canvas.width} × {photo.canvas.height}</span></span>
        <button className="link" onClick={onRemove}>Remove</button>
      </div>
      <div className="lab-grid">
        <MediaPipeColumn photo={photo} />
        <BiRefNetColumn photo={photo} />
      </div>
    </div>
  );
}

function MediaPipeColumn({ photo }: { photo: Photo }) {
  const [on, setOn] = useState<Point[]>([]);
  const [off, setOff] = useState<Point[]>([]);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef(0);

  useEffect(() => {
    if (on.length === 0) {
      setResult(null);
      return;
    }
    const id = ++run.current;
    setBusy('Loading MediaPipe…');
    setError(null);
    void (async () => {
      try {
        await loadSegmenter();
        if (id === run.current) setBusy('Cutting out…');
        const started = performance.now();
        const mask = await mediapipeMask(photo.canvas, on, off);
        const ms = performance.now() - started;
        if (id !== run.current) return;
        setResult({ ...cutout(photo.canvas, mask), ms });
      } catch (caught) {
        if (id === run.current) setError(caught instanceof Error ? caught.message : String(caught));
      } finally {
        if (id === run.current) setBusy(null);
      }
    })();
  }, [photo, on, off]);

  const tap = (event: MouseEvent<HTMLImageElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const point = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    if (removing || event.shiftKey) setOff((list) => [...list, point]);
    else setOn((list) => [...list, point]);
  };

  return (
    <div className="stack-s">
      <div className="card-head">
        <span className="label">MediaPipe · tap to pick</span>
        <span className="row lab-controls">
          <button className={removing ? 'seg active' : 'seg'} onClick={() => setRemoving((value) => !value)}>{removing ? 'Removing' : 'Remove'}</button>
          <button className="seg" disabled={!on.length && !off.length} onClick={() => { setOn([]); setOff([]); }}>Clear</button>
        </span>
      </div>
      <div className="lab-photo">
        <img src={photo.preview} alt="" onClick={tap} />
        {on.map((point, index) => <span key={`on${index}`} className="lab-dot" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
        {off.map((point, index) => <span key={`off${index}`} className="lab-dot off" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}
      </div>
      <Outcome busy={busy} error={error} result={result} empty="Tap the garment in the photo." name={`${photo.name}-mediapipe.png`} />
    </div>
  );
}

function BiRefNetColumn({ photo }: { photo: Photo }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async () => {
    setBusy('Loading BiRefNet…');
    setError(null);
    try {
      let started = 0;
      const { mask, device, file } = await birefnetMask(photo.canvas, (text) => {
        if (text.startsWith('Cutting')) started = performance.now();
        setBusy(text);
      });
      const ms = performance.now() - started;
      setResult({ ...cutout(photo.canvas, mask), ms, note: `${device}, ${file}` });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="stack-s">
      <div className="card-head">
        <span className="label">BiRefNet · automatic</span>
        <button className="seg" disabled={!!busy} onClick={() => void go()}>{result ? 'Run again' : 'Run'}</button>
      </div>
      <Outcome busy={busy} error={error} result={result} empty="Press Run. The first run downloads the model." name={`${photo.name}-birefnet.png`} />
    </div>
  );
}

function Outcome({ busy, error, result, empty, name }: { busy: string | null; error: string | null; result: Result | null; empty: string; name: string }) {
  return (
    <div className="lab-result">
      {result?.url ? <img src={result.url} alt="Cutout" /> : <p className="muted small">{result ? 'Nothing was kept. Try another tap.' : empty}</p>}
      <div className="lab-meta">
        {busy && <span className="muted small">{busy}</span>}
        {error && <span className="error small">{error}</span>}
        {result && !busy && (
          <>
            <span className="muted small">{Math.round(result.ms)} ms · keeps {Math.round(result.coverage * 100)}% of the photo{result.note ? ` · ${result.note}` : ''}</span>
            {result.url && <a className="link small" href={result.url} download={name}>Download PNG</a>}
          </>
        )}
      </div>
    </div>
  );
}
