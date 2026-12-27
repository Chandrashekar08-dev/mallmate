import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, MapPin, Navigation, Search, WifiOff } from 'lucide-react';
import { usePublishedMalls } from '@/features/malls/mallQueries';

export function MallsPage() {
  const [query, setQuery] = useState('');
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const { data: malls, isLoading, isError, error, refetch } = usePublishedMalls();
  const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

  const filtered = useMemo(() => {
    const list = malls ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.city.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q)
    );
  }, [malls, query]);

  const handleNearMe = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Location is not supported on this device.');
      return;
    }
    setGeoStatus('Checking city...');
    navigator.geolocation.getCurrentPosition(
      () => {
        setGeoStatus('Location granted for outdoor mall discovery.');
      },
      () => {
        setGeoStatus('Location permission denied. You can still search by name or city.');
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-tight">Choose a mall</h1>
        <p className="mt-1 text-[15px] text-muted">
          Explore indoor maps, stores, and parking.
        </p>
      </div>

      {isOffline && (
        <div role="status" className="flex items-center gap-2 rounded-[12px] border border-border bg-surface px-4 py-3 text-[13px] text-muted">
          <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>You are offline. Showing cached malls.</span>
        </div>
      )}

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by mall name or city"
            aria-label="Search malls"
            className="min-h-[44px] w-full rounded-[12px] border border-border bg-surface pl-10 pr-3 text-[15px] text-text"
          />
        </div>
        <button
          type="button"
          onClick={handleNearMe}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-text hover:bg-bg"
        >
          <Navigation className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Near me</span>
        </button>
      </div>

      {geoStatus && (
        <p className="text-[13px] text-muted">{geoStatus}</p>
      )}

      {isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Loading malls">
          {[1, 2].map((n) => (
            <div key={n} className="h-24 animate-pulse rounded-[20px] border border-border bg-surface" />
          ))}
        </div>
      )}

      {isError && (
        <div role="alert" className="rounded-[20px] border border-danger bg-surface p-5">
          <p className="text-[15px] font-medium text-danger">Could not load malls</p>
          <p className="mt-1 text-[13px] text-muted">
            {error instanceof Error ? error.message : 'Check your connection and try again.'}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 min-h-[44px] rounded-[12px] bg-primary px-4 text-[15px] font-medium text-primary-fg"
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !isError && filtered.length === 0 && (
        <div className="rounded-[20px] border border-border bg-surface p-6 text-center">
          <Building2 className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
          <p className="mt-2 text-[17px] font-medium">No malls found</p>
          <p className="mt-1 text-[15px] text-muted">
            {query ? 'Try a different search term.' : 'No published malls are available yet.'}
          </p>
        </div>
      )}

      <ul className="space-y-3">
        {filtered.map((mall) => (
          <li key={mall.id}>
            <Link
              to={`/m/${mall.slug}`}
              className="flex min-h-[76px] items-center justify-between gap-3 rounded-[20px] border border-border bg-surface p-4 transition-colors duration-150 hover:border-primary"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold text-text">{mall.name}</span>
                  {mall.is_demo && (
                    <span className="rounded-[8px] border border-border bg-bg px-2 py-0.5 text-[13px] font-medium text-muted">
                      Demo data
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[13px] text-muted">
                  <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {mall.city} · {mall.address}
                  </span>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
