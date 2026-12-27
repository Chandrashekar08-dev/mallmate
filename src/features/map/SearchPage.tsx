import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Accessibility, ChevronRight, Search } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { getPlaceVisual } from '@/features/map/placeIcons';
import { recordEvent } from '@/lib/analytics';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'store', label: 'Stores' },
  { id: 'dining', label: 'Dining' },
  { id: 'washroom', label: 'Washrooms' },
  { id: 'elevator', label: 'Lifts' },
  { id: 'exit', label: 'Exits' },
];

export function SearchPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const initialKind = searchParams.get('kind') || 'all';
  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [kindFilter, setKindFilter] = useState(initialKind);
  const [accessibleOnly, setAccessibleOnly] = useState(false);

  const { data: bundle, isLoading, isError, refetch } = useMallBundle(slug);

  useEffect(() => {
    if (bundle?.mall.id && query.trim().length >= 2) {
      const t = setTimeout(() => {
        void recordEvent(bundle.mall.id, 'search');
      }, 600);
      return () => clearTimeout(t);
    }
  }, [bundle?.mall.id, query]);

  const groupedByFloor = useMemo(() => {
    if (!bundle) return [];
    const q = query.trim().toLowerCase();

    const matchingCategoryIds = new Set(
      bundle.categories
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.slug.toLowerCase().includes(q) ||
            c.keywords.some((k) => k.toLowerCase().includes(q))
        )
        .map((c) => c.id)
    );

    const filtered = bundle.places.filter((p) => {
      if (accessibleOnly && !p.is_accessible) return false;
      if (kindFilter === 'store' && p.kind !== 'store') return false;
      if (kindFilter === 'dining' && p.kind !== 'restaurant' && p.kind !== 'food_court') return false;
      if (kindFilter === 'washroom' && p.kind !== 'washroom') return false;
      if (kindFilter === 'elevator' && p.kind !== 'elevator') return false;
      if (kindFilter === 'exit' && p.kind !== 'exit' && p.kind !== 'entrance') return false;
      if (kindFilter === 'food_court' && p.kind !== 'food_court') return false;

      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description ?? '').toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        (p.category_id ? matchingCategoryIds.has(p.category_id) : false)
      );
    });

    return bundle.floors
      .map((floor) => ({
        floor,
        places: filtered
          .filter((p) => p.floor_id === floor.id)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter((g) => g.places.length > 0);
  }, [bundle, query, kindFilter, accessibleOnly]);

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-12 animate-pulse rounded-[12px] bg-surface" />
        <div className="h-32 animate-pulse rounded-[20px] bg-surface" />
      </div>
    );
  }

  if (isError || !bundle) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6">
        <p className="text-[17px] font-semibold">Could not load directory</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 min-h-[44px] rounded-[12px] bg-primary px-4 text-[15px] font-medium text-primary-fg"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-[22px] font-semibold tracking-tight">Search {bundle.mall.name}</h1>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search stores, shoes, coffee, washrooms..."
          aria-label="Search stores and facilities"
          autoFocus
          className="min-h-[48px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3 text-[15px]"
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const active = kindFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setKindFilter(f.id)}
              className={`min-h-[44px] rounded-[12px] border px-3 text-[13px] font-medium transition-colors duration-150 ${
                active
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-text'
              }`}
            >
              {f.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={accessibleOnly}
          onClick={() => setAccessibleOnly((v) => !v)}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-medium ${
            accessibleOnly
              ? 'border-primary bg-primary text-primary-fg'
              : 'border-border bg-surface text-text'
          }`}
        >
          <Accessibility className="h-4 w-4" aria-hidden="true" />
          <span>Accessible</span>
        </button>
      </div>

      {groupedByFloor.length === 0 ? (
        <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
          <p className="text-[17px] font-medium">No matching places</p>
          <p className="mt-1 text-[15px] text-muted">Try a different keyword or clear your filters.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByFloor.map(({ floor, places }) => (
            <section key={floor.id} aria-label={floor.name}>
              <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-muted">
                {floor.code} · {floor.name}
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-[20px] border border-border bg-surface">
                {places.map((place) => {
                  const { Icon, bgClass, fgClass } = getPlaceVisual(place.kind);
                  return (
                    <li key={place.id}>
                      <Link
                        to={`/m/${bundle.mall.slug}/place/${place.id}`}
                        className="flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-bg"
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border ${bgClass} ${fgClass}`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[15px] font-semibold text-text">
                            {place.name}
                          </div>
                          <div className="truncate text-[13px] text-muted">
                            {place.unit_number ? `Unit ${place.unit_number} · ` : ''}
                            {place.kind.replace('_', ' ')}
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
