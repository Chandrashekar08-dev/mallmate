import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Car, ArrowUpDown } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { formatParkingCode, useParkingStore } from '@/features/parking/parkingStore';

export function ParkingSavedPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: bundle } = useMallBundle(slug);
  const activeSession = useParkingStore((s) => s.activeSession);

  if (!activeSession) {
    return (
      <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
        <p className="text-[17px] font-medium">No active parking saved</p>
        <Link
          to={`/m/${slug}/parking/save`}
          className="mt-4 inline-flex min-h-[44px] items-center rounded-[12px] bg-parking px-4 text-[15px] font-semibold text-parking-fg"
        >
          Save my parking
        </Link>
      </div>
    );
  }

  const zone = bundle?.parkingZones.find((z) => z.id === activeSession.zoneId);
  const nearestLift = zone?.nearest_connector_place_id
    ? bundle?.places.find((p) => p.id === zone.nearest_connector_place_id)
    : undefined;

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h1 className="mt-3 text-[22px] font-semibold">Parking saved</h1>
        <p
          aria-label="Saved parking location"
          className="mt-3 text-[40px] font-bold leading-tight tracking-tight tabular-nums text-text"
        >
          {formatParkingCode(activeSession.floorCode, activeSession.zoneCode, activeSession.slotLabel)}
        </p>

        {nearestLift && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-[12px] border border-border bg-bg px-3 py-2 text-[15px]">
            <ArrowUpDown className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Nearest lift: <strong>{nearestLift.name}</strong></span>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          <Link
            to={`/m/${slug}/parking`}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
          >
            <Car className="h-4 w-4" aria-hidden="true" />
            <span>View Find My Car</span>
          </Link>
          <Link
            to={`/m/${slug}`}
            className="inline-flex min-h-[48px] items-center justify-center rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text"
          >
            Back to mall
          </Link>
        </div>
      </div>
    </div>
  );
}
