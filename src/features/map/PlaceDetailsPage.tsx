import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Accessibility, Clock, Crosshair, Map, Navigation } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { getPlaceVisual } from '@/features/map/placeIcons';
import { usePositionStore } from '@/features/position/positionStore';
import { recordEvent } from '@/lib/analytics';

export function PlaceDetailsPage() {
  const { slug, id } = useParams<{ slug: string; id: string }>();
  const navigate = useNavigate();
  const { data: bundle, isLoading, isError } = useMallBundle(slug);
  const setFix = usePositionStore((s) => s.setFix);

  const place = bundle?.places.find((p) => p.id === id);
  const floor = bundle?.floors.find((f) => f.id === place?.floor_id);
  const category = bundle?.categories.find((c) => c.id === place?.category_id);

  useEffect(() => {
    if (bundle?.mall.id && place?.id) {
      void recordEvent(bundle.mall.id, 'place_view', place.id);
    }
  }, [bundle?.mall.id, place?.id]);

  if (isLoading) {
    return <div className="h-48 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  if (isError || !bundle || !place || !floor) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6">
        <h1 className="text-[22px] font-semibold">Place not found</h1>
        <Link
          to={`/m/${slug}/search`}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-[15px] font-medium text-primary-fg"
        >
          Back to search
        </Link>
      </div>
    );
  }

  const { Icon, bgClass, fgClass } = getPlaceVisual(place.kind);
  const hours = place.opening_hours?.daily || bundle.mall.opening_hours?.mon_sun || '10:00 - 22:00';

  const handleSetLocation = () => {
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
    navigate(`/m/${bundle.mall.slug}/map?floor=${floor.code}&place=${place.id}`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-border bg-surface p-6">
        <div className="flex items-start gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 ${bgClass} ${fgClass}`}
          >
            <Icon className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] font-semibold tracking-tight">{place.name}</h1>
            <p className="mt-0.5 text-[15px] text-muted">
              {floor.name}
              {place.unit_number ? ` · Unit ${place.unit_number}` : ''}
              {category ? ` · ${category.name}` : ''}
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 text-[13px]">
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-border bg-bg px-2.5 py-1 text-text">
            <Clock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
            <span>{hours}</span>
          </span>
          {place.is_accessible && (
            <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-primary bg-bg px-2.5 py-1 text-primary">
              <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Step-free access</span>
            </span>
          )}
        </div>

        {place.description && (
          <p className="mt-4 text-[15px] text-text">{place.description}</p>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            to={`/m/${bundle.mall.slug}/route?to=${place.id}`}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
          >
            <Navigation className="h-4 w-4" aria-hidden="true" />
            <span>Directions</span>
          </Link>
          <button
            type="button"
            onClick={handleSetLocation}
            disabled={!place.node_id}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text disabled:opacity-50"
          >
            <Crosshair className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Set as my location</span>
          </button>
          <Link
            to={`/m/${bundle.mall.slug}/map?floor=${floor.code}&place=${place.id}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-surface px-4 text-[15px] font-medium text-text"
          >
            <Map className="h-4 w-4" aria-hidden="true" />
            <span>Show on map</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
