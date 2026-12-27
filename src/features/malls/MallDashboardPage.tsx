import { useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Car, Compass, Map, QrCode, Search, Utensils, Bath, ArrowUpDown, DoorOpen } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { formatParkingCode, useParkingStore } from '@/features/parking/parkingStore';
import { useExitStore } from '@/features/exit/exitStore';
import { recordEvent } from '@/lib/analytics';

export function MallDashboardPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: bundle, isLoading, isError, refetch } = useMallBundle(slug);
  const activeSession = useParkingStore((s) => s.activeSession);
  const onExitSignal = useExitStore((s) => s.onExitSignal);
  const hasMallParking = Boolean(activeSession && bundle && activeSession.mallId === bundle.mall.id);

  useEffect(() => {
    if (bundle?.mall.id) {
      void recordEvent(bundle.mall.id, 'mall_open');
    }
  }, [bundle?.mall.id]);

  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading mall">
        <div className="h-8 w-48 animate-pulse rounded-[12px] bg-surface" />
        <div className="h-36 animate-pulse rounded-[20px] border border-border bg-surface" />
        <div className="h-12 animate-pulse rounded-[12px] bg-surface" />
      </div>
    );
  }

  if (isError || !bundle) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6">
        <h1 className="text-[22px] font-semibold">Could not load mall</h1>
        <p className="mt-1 text-[15px] text-muted">
          Check your connection or go back to the mall list.
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] rounded-[12px] bg-primary px-4 text-[15px] font-medium text-primary-fg"
          >
            Retry
          </button>
          <Link
            to="/malls"
            className="inline-flex min-h-[44px] items-center rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text"
          >
            All malls
          </Link>
        </div>
      </div>
    );
  }

  const { mall } = bundle;

  const quickChips = [
    { label: 'Washrooms', q: 'washroom', Icon: Bath },
    { label: 'Food Court', q: 'food_court', Icon: Utensils },
    { label: 'Lifts', q: 'elevator', Icon: ArrowUpDown },
    { label: 'Exits', q: 'exit', Icon: DoorOpen },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight">{mall.name}</h1>
            {mall.is_demo && (
              <span className="rounded-[8px] border border-border bg-surface px-2 py-0.5 text-[13px] font-medium text-muted">
                Demo data
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-muted">{mall.city} · {mall.address}</p>
        </div>
        <Link
          to="/malls"
          className="inline-flex min-h-[44px] shrink-0 items-center rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-muted hover:text-text"
        >
          Switch mall
        </Link>
      </div>

      {/* First card is always Parking */}
      <section aria-label="Parking status" className="rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wide text-muted">
          <Car className="h-4 w-4 text-parking" aria-hidden="true" />
          <span>Parking</span>
        </div>
        {hasMallParking && activeSession ? (
          <>
            <p className="mt-2 text-[40px] font-bold leading-tight tracking-tight tabular-nums text-text">
              {formatParkingCode(activeSession.floorCode, activeSession.zoneCode, activeSession.slotLabel)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to={`/m/${mall.slug}/parking`}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
              >
                <Car className="h-4 w-4" aria-hidden="true" />
                <span>Find my car</span>
              </Link>
              <button
                type="button"
                onClick={() => onExitSignal('manual', mall.id)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text hover:border-parking"
              >
                I&apos;m leaving
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="mt-2 text-[22px] font-semibold tracking-tight">Save your parking spot</h2>
            <p className="mt-1 text-[15px] text-muted">
              Scan a pillar QR or pick your floor, zone, and slot so we can guide you back later.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link
                to={`/m/${mall.slug}/parking/save`}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[12px] bg-parking px-4 text-[15px] font-semibold text-parking-fg"
              >
                <Car className="h-4 w-4" aria-hidden="true" />
                <span>Save my parking</span>
              </Link>
              <Link
                to={`/m/${mall.slug}/scan`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>Scan QR</span>
              </Link>
            </div>
          </>
        )}
      </section>

      {/* Search */}
      <button
        type="button"
        onClick={() => navigate(`/m/${mall.slug}/search`)}
        className="flex min-h-[48px] w-full items-center gap-3 rounded-[12px] border border-border bg-surface px-4 text-left text-[15px] text-muted hover:border-primary"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Search stores, food, washrooms...</span>
      </button>

      {/* Quick chips */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {quickChips.map(({ label, q, Icon }) => (
          <Link
            key={label}
            to={`/m/${mall.slug}/search?kind=${q}`}
            className="flex min-h-[44px] items-center gap-2 rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-text hover:border-primary"
          >
            <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </div>

      {/* Open Floor Map */}
      <Link
        to={`/m/${mall.slug}/map`}
        className="flex min-h-[56px] items-center justify-between rounded-[20px] border border-border bg-surface p-4 hover:border-primary"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-bg text-primary">
            <Map className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[17px] font-semibold">Open floor map</div>
            <div className="text-[13px] text-muted">
              {bundle.floors.length} floors · {bundle.places.length} places
            </div>
          </div>
        </div>
        <Compass className="h-5 w-5 text-muted" aria-hidden="true" />
      </Link>

      {mall.is_demo && (
        <Link
          to="/demo/qr"
          className="flex min-h-[48px] items-center justify-between rounded-[12px] border border-border bg-surface px-4 py-3 text-[15px] font-medium text-text hover:border-primary"
        >
          <span>Demo QR tools (simulate scans)</span>
          <QrCode className="h-4 w-4 text-primary" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
