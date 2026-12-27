import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Accessibility, Crosshair, Navigation, Search, X } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import type { Place } from '@/features/malls/types';
import { FloorMapCanvas } from '@/features/map/FloorMapCanvas';
import { usePositionStore } from '@/features/position/positionStore';
import { usePreferencesStore } from '@/features/settings/preferencesStore';

export function MapPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: bundle, isLoading, isError, refetch } = useMallBundle(slug);

  const [selectedFloorId, setSelectedFloorId] = useState<string | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<Place | null>(null);
  const [filterQuery, setFilterQuery] = useState('');

  const { fix: positionFix, setFix } = usePositionStore();
  const { accessibleRoutes, setAccessibleRoutes } = usePreferencesStore();

  // Initialize floor from query param (?floor=L1&place=...) or Ground Floor ('G')
  useEffect(() => {
    if (!bundle) return;
    const placeParam = searchParams.get('place');
    if (placeParam) {
      const target = bundle.places.find((p) => p.id === placeParam);
      if (target) {
        setSelectedFloorId(target.floor_id);
        setSelectedPlace(target);
        return;
      }
    }
    const floorParam = searchParams.get('floor');
    if (floorParam) {
      const f = bundle.floors.find((fl) => fl.code === floorParam || fl.id === floorParam);
      if (f) {
        setSelectedFloorId(f.id);
        return;
      }
    }
    if (!selectedFloorId) {
      const ground = bundle.floors.find((f) => f.code === 'G') ?? bundle.floors[0];
      if (ground) setSelectedFloorId(ground.id);
    }
  }, [bundle, searchParams, selectedFloorId]);

  const currentFloor = useMemo(
    () => bundle?.floors.find((f) => f.id === selectedFloorId) ?? bundle?.floors[0],
    [bundle, selectedFloorId]
  );

  const currentFloorMap = useMemo(
    () => bundle?.floorMaps.find((fm) => fm.floor_id === currentFloor?.id),
    [bundle, currentFloor]
  );

  const floorPlaces = useMemo(() => {
    if (!bundle || !currentFloor) return [];
    const q = filterQuery.trim().toLowerCase();
    return bundle.places.filter((p) => {
      if (p.floor_id !== currentFloor.id) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.kind.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [bundle, currentFloor, filterQuery]);

  if (isLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="h-11 animate-pulse rounded-[12px] bg-surface" />
        <div className="h-[420px] animate-pulse rounded-[20px] border border-border bg-surface" />
      </div>
    );
  }

  if (isError || !bundle || !currentFloor) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6">
        <p className="text-[17px] font-semibold">Could not load floor map</p>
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

  const handleSetMyLocation = (place: Place) => {
    if (!place.node_id) return;
    setFix({
      mallId: bundle.mall.id,
      floorId: place.floor_id,
      nodeId: place.node_id,
      label: place.name,
      x: place.x,
      y: place.y,
      source: 'manual',
    });
  };

  return (
    <div className="space-y-3">
      {/* Top search & accessibility toggle */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={`Filter ${currentFloor.code} places...`}
            aria-label="Filter places on this floor"
            className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3 text-[15px]"
          />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={accessibleRoutes}
          onClick={() => setAccessibleRoutes(!accessibleRoutes)}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-medium transition-colors duration-150 ${
            accessibleRoutes
              ? 'border-primary bg-primary text-primary-fg'
              : 'border-border bg-surface text-text'
          }`}
        >
          <Accessibility className="h-4 w-4" aria-hidden="true" />
          <span>Accessible</span>
        </button>
      </div>

      {/* Floor switcher */}
      <div role="tablist" aria-label="Mall floors" className="flex gap-1.5 overflow-x-auto pb-1">
        {bundle.floors.map((f) => {
          const active = f.id === currentFloor.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setSelectedFloorId(f.id);
                setSelectedPlace(null);
              }}
              className={`min-h-[44px] min-w-[52px] rounded-[12px] border px-3 text-[15px] font-semibold transition-colors duration-150 ${
                active
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-text hover:bg-bg'
              }`}
            >
              {f.code}
            </button>
          );
        })}
      </div>

      {/* Position indicator pill if set */}
      {positionFix && positionFix.mallId === bundle.mall.id && (
        <div className="flex items-center justify-between rounded-[12px] border border-border bg-surface px-3 py-2 text-[13px]">
          <span>
            Your position: <strong>{positionFix.label}</strong> ({positionFix.source})
          </span>
          <button
            type="button"
            onClick={() => setSelectedFloorId(positionFix.floorId)}
            className="font-medium text-primary hover:underline"
          >
            Jump to floor
          </button>
        </div>
      )}

      {/* Interactive SVG Map */}
      <FloorMapCanvas
        floorMap={currentFloorMap}
        places={floorPlaces}
        selectedPlaceId={selectedPlace?.id}
        onSelectPlace={setSelectedPlace}
        positionFix={positionFix}
        currentFloorId={currentFloor.id}
      />

      {/* Place Bottom Sheet */}
      {selectedPlace && (
        <section
          aria-label="Selected place"
          className="rounded-[20px] border border-border bg-surface p-5 shadow-sheet"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold">{selectedPlace.name}</h2>
              <p className="text-[13px] text-muted">
                {currentFloor.name}
                {selectedPlace.unit_number ? ` · Unit ${selectedPlace.unit_number}` : ''}
                {selectedPlace.is_accessible ? ' · Step-free' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedPlace(null)}
              aria-label="Close place sheet"
              className="flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:bg-bg hover:text-text"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {selectedPlace.description && (
            <p className="mt-2 text-[15px] text-muted">{selectedPlace.description}</p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate(`/m/${bundle.mall.slug}/route?to=${selectedPlace.id}`)}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>Directions</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetMyLocation(selectedPlace)}
              disabled={!selectedPlace.node_id}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-border bg-bg px-3 text-[13px] font-medium text-text disabled:opacity-50"
            >
              <Crosshair className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>I&apos;m here</span>
            </button>
            <Link
              to={`/m/${bundle.mall.slug}/place/${selectedPlace.id}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-text"
            >
              Details
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
