import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowUpDown, Car, Check, Clock, Navigation, Pencil } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { useAuthStore } from '@/features/auth/authStore';
import { formatParkingCode, useParkingStore } from '@/features/parking/parkingStore';
import { FloorMapCanvas } from '@/features/map/FloorMapCanvas';
import { supabase } from '@/lib/supabase';
import { recordEvent } from '@/lib/analytics';

export function FindMyCarPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: bundle } = useMallBundle(slug);
  const user = useAuthStore((s) => s.user);
  const { activeSession, endParking } = useParkingStore();
  const [signedPhotoUrl, setSignedPhotoUrl] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    if (bundle?.mall.id && activeSession) {
      void recordEvent(bundle.mall.id, 'find_car');
    }
  }, [bundle?.mall.id, activeSession]);

  useEffect(() => {
    let active = true;
    if (!activeSession?.photoPath || activeSession.localPhotoDataUrl) {
      setSignedPhotoUrl(null);
      return;
    }
    supabase.storage
      .from('parking-photos')
      .createSignedUrl(activeSession.photoPath, 300)
      .then(({ data }) => {
        if (active && data?.signedUrl) setSignedPhotoUrl(data.signedUrl);
      });
    return () => {
      active = false;
    };
  }, [activeSession?.photoPath, activeSession?.localPhotoDataUrl]);

  if (!activeSession) {
    return (
      <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
        <Car className="mx-auto h-10 w-10 text-muted" aria-hidden="true" />
        <h1 className="mt-3 text-[22px] font-semibold">No saved parking</h1>
        <p className="mt-1 text-[15px] text-muted">
          Save your floor, zone, and slot when you park so MallMate can guide you back.
        </p>
        <Link
          to={`/m/${slug}/parking/save`}
          className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] bg-parking px-5 text-[15px] font-semibold text-parking-fg"
        >
          <Car className="h-4 w-4" aria-hidden="true" />
          <span>Save my parking</span>
        </Link>
      </div>
    );
  }

  const zone = bundle?.parkingZones.find((z) => z.id === activeSession.zoneId);
  const nearestLift = zone?.nearest_connector_place_id
    ? bundle?.places.find((p) => p.id === zone.nearest_connector_place_id)
    : undefined;
  const floorMap = bundle?.floorMaps.find((fm) => fm.floor_id === activeSession.floorId);
  const floorPlaces = (bundle?.places ?? []).filter((p) => p.floor_id === activeSession.floorId);
  const photoSrc = activeSession.localPhotoDataUrl || signedPhotoUrl;

  const handleFoundCar = async () => {
    setEnding(true);
    await endParking(user?.id ?? null);
    setEnding(false);
    navigate(`/m/${slug}`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center justify-between text-[13px] text-muted">
          <span className="font-semibold uppercase tracking-wide">Your parked vehicle</span>
          <span>
            {activeSession.syncStatus === 'synced'
              ? 'Synced'
              : activeSession.syncStatus === 'pending'
                ? 'Pending sync'
                : 'Saved on device'}
          </span>
        </div>

        <h1 className="mt-2 text-[40px] font-bold leading-tight tracking-tight tabular-nums">
          {formatParkingCode(activeSession.floorCode, activeSession.zoneCode, activeSession.slotLabel)}
        </h1>

        <div className="mt-3 flex flex-wrap gap-3 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1 capitalize">
            <Car className="h-4 w-4" aria-hidden="true" />
            {activeSession.vehicleType}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-4 w-4" aria-hidden="true" />
            Parked at {new Date(activeSession.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {nearestLift && (
            <span className="inline-flex items-center gap-1 text-text">
              <ArrowUpDown className="h-4 w-4 text-primary" aria-hidden="true" />
              Nearest lift: <strong>{nearestLift.name}</strong>
            </span>
          )}
        </div>

        {activeSession.note && (
          <p className="mt-3 rounded-[12px] border border-border bg-bg px-3 py-2 text-[15px]">
            {activeSession.note}
          </p>
        )}

        {photoSrc && (
          <img
            src={photoSrc}
            alt="Saved parking spot"
            className="mt-3 max-h-56 w-full rounded-[12px] border border-border object-cover"
          />
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {zone?.node_id && (
            <Link
              to={`/m/${slug}/route?toNode=${zone.node_id}`}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>Directions to car</span>
            </Link>
          )}
          <Link
            to={`/m/${slug}/parking/save?floor=${activeSession.floorCode}&zone=${activeSession.zoneCode}&slot=${activeSession.slotLabel}`}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            <span>Edit</span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => void handleFoundCar()}
          disabled={ending}
          className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-primary bg-surface px-4 text-[15px] font-semibold text-primary hover:bg-bg disabled:opacity-60"
        >
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{ending ? 'Ending session...' : "I've found my car"}</span>
        </button>
      </div>

      {bundle && floorMap && (
        <FloorMapCanvas
          floorMap={floorMap}
          places={floorPlaces}
          currentFloorId={activeSession.floorId}
        />
      )}
    </div>
  );
}
