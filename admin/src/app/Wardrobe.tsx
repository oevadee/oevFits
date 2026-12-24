import { buttonClass, Card, Chip, EmptyState, TextField } from 'oev-design-system/web';
import { useEffect, useMemo, useRef, useState } from 'react';

import { CATEGORY_INFO, displayName } from '@/wardrobe/categories';
import { CATEGORIES, type Category, type Status } from '@/wardrobe/types';

import { dayOf as today } from '../cloud/closet';
import { useCloset } from '../closet';
import { GarmentImage } from '../ui/GarmentImage';
import { EditPiece } from '../pieces/EditPiece';
import { PieceActions } from '../pieces/PieceActions';
import { PieceFacts } from '../pieces/PieceFacts';
import { Link, navigate } from '../router';
import { Icon } from '../ui/icons';
import { ClosetLoading } from '../ui/ClosetLoading';
import { shortAgo, shortDate, stars, statsOf } from './days';

const SHOW: { status: Status; label: string }[] = [
  { status: 'available', label: 'Ready to wear' },
  { status: 'laundry', label: 'In laundry' },
  { status: 'archived', label: 'Archived' },
];
const NOTHING: Record<Status, string> = { available: 'Nothing ready to wear', laundry: 'Nothing in the laundry', archived: 'Nothing archived' };
const SEASON_NAMES = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' } as const;

/** Editing is part of this page, so that the filters and the selected piece are still there afterwards. */
export function Wardrobe({ editingId }: { editingId: string | null }) {
  const { closet } = useCloset();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [status, setStatus] = useState<Status>('available');
  const [selected, setSelected] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box, as on most sites.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === '/' && target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const garments = useMemo(() => (closet ? [...closet.garments.values()] : []), [closet]);
  const ofStatus = useMemo(() => garments.filter((garment) => garment.status === status), [garments, status]);
  const counts = useMemo(() => {
    const result = new Map<Category, number>();
    for (const garment of ofStatus) result.set(garment.category, (result.get(garment.category) ?? 0) + 1);
    return result;
  }, [ofStatus]);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return ofStatus
      .filter((garment) => category === 'all' || garment.category === category)
      .filter((garment) => {
        const haystack = `${displayName(garment)} ${CATEGORY_INFO[garment.category].label} ${garment.note}`.toLowerCase();
        return words.every((word) => haystack.includes(word));
      })
      .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || b.createdAt - a.createdAt);
  }, [ofStatus, category, query]);

  if (editingId) return <EditPiece id={editingId} />;
  if (!closet) return <ClosetLoading />;
  const laundry = garments.filter((garment) => garment.status === 'laundry').length;
  const current = (selected && closet.garments.get(selected)) || shown[0];
  const stats = current ? statsOf(closet, current.id) : null;
  const now = today(new Date());

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{garments.filter((g) => g.status !== 'archived').length} pieces{laundry ? ` · ${laundry} in the laundry` : ''}</span>
          <h1>Wardrobe</h1>
        </div>
        <div className="page-actions">
          <div className="searchbox">
            <Icon name="search" size={18} />
            <TextField ref={search} type="search" aria-label="Search wardrobe" placeholder="Search, try “black” or “jacket”" value={query} onChangeText={setQuery} />
            <kbd>/</kbd>
          </div>
          {garments.length > 0 && <Link href="/wardrobe/add" className={buttonClass()}>Add a piece</Link>}
        </div>
      </header>

      {garments.length === 0 ? (
        <Card>
          <EmptyState title="Your wardrobe is empty" body="Add your first piece here, or with the iPhone app."
            action={{ label: 'Add a piece', onPress: () => navigate('/wardrobe/add') }} />
        </Card>
      ) : (
        <div className="row">
          <aside className="filters" aria-label="Filters">
            <h2 className="label">Show</h2>
            <div className="chips">
              {SHOW.map((item) => (
                <Chip key={item.status} label={item.label} selected={status === item.status}
                  onPress={() => { setStatus(item.status); setCategory('all'); }} />
              ))}
            </div>
            <h2 className="label">Category</h2>
            <div className="catlist">
              <button type="button" className={category === 'all' ? 'cat active' : 'cat'} aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
                <span>All</span><span className="muted">{ofStatus.length}</span>
              </button>
              {CATEGORIES.filter((id) => counts.has(id)).map((id) => (
                <button key={id} type="button" className={category === id ? 'cat active' : 'cat'} aria-pressed={category === id} onClick={() => setCategory(id)}>
                  <span>{CATEGORY_INFO[id].plural}</span><span className="muted">{counts.get(id)}</span>
                </button>
              ))}
            </div>
          </aside>

          <section className="grid-pieces" aria-label="Pieces">
            {shown.length === 0 && (query || category !== 'all' ? (
              <EmptyState className="wide" title="Nothing matches" body="No piece here has those words in its name, category or note."
                action={{ label: 'Clear the search', onPress: () => { setQuery(''); setCategory('all'); } }} />
            ) : <EmptyState className="wide" title={NOTHING[status]} />)}
            {shown.map((garment) => (
              <button key={garment.id} className={garment.id === current?.id ? 'piece selected' : 'piece'} onClick={() => setSelected(garment.id)}
                aria-pressed={garment.id === current?.id}>
                <GarmentImage garment={garment} />
                <span className="piece-name">{displayName(garment)}</span>
              </button>
            ))}
          </section>

          {current && stats && (
            <Card className="detail" aria-label="Selected piece">
              <GarmentImage garment={current} large className="detail-image" />
              <div>
                <h2 className="title">{displayName(current)}</h2>
                <p className="muted small">
                  {CATEGORY_INFO[current.category].label}
                  {current.seasons.length > 0 && ` · ${current.seasons.map((season) => SEASON_NAMES[season]).join(', ')}`}
                  {current.createdAt > 0 && ` · Added ${shortDate(today(new Date(current.createdAt)))}`}
                </p>
              </div>
              <div className="stats3">
                <div className="stat"><strong>{stats.worn}×</strong><span>Worn</span></div>
                <div className="stat"><strong>{stats.lastWorn ? shortAgo(stats.lastWorn, now) : 'Never'}</strong><span>Last worn</span></div>
                <div className="stat"><strong>{stats.rating === null ? '-' : stars(stats.rating)}</strong><span>Avg rating</span></div>
              </div>
              {/* Stays selected when it moves to another list, so that a slip can be put right. */}
              <PieceActions key={current.id} garment={current} onChanged={(isThere) => setSelected(isThere ? current.id : null)} />
              <PieceFacts garment={current} />
              {current.note && <p className="note">{current.note}</p>}
              {stats.partners.length > 0 && (
                <div className="stack-s">
                  <h3 className="label">Worn most with</h3>
                  <div className="partners">
                    {stats.partners.map((garment) => (
                      <button key={garment.id} className="partner" onClick={() => setSelected(garment.id)} aria-label={displayName(garment)}>
                        <GarmentImage garment={garment} />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
