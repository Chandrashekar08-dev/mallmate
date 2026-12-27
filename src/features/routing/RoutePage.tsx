import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Accessibility, ArrowUpDown, CheckCircle2, Clock, Footprints } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { FloorMapCanvas, type RouteOverlaySegment } from '@/features/map/FloorMapCanvas';
import { usePositionStore } from '@/features/position/positionStore';
import { usePreferencesStore } from '@/features/settings/preferencesStore';
import { findRoute } from '@/features/routing/router';
import { useExitStore } from '@/features/exit/exitStore';
import { recordEvent } from '@/lib/analytics';

export function RoutePage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { data: bundle, isLoading, isError } = useMallBundle(slug);
  const { fix: positionFix, setFix } = usePositionStore();
  const { accessibleRoutes, setAccessibleRoutes } = usePreferencesStore();

  const [fromNodeId, setFromNodeId] = useState<string>('');
  const [toNodeId, setToNodeId] = useState<string>('');
  const [viewedFloorId, setViewedFloorId] = useState<string>('');

  // Build selectable endpoints (places with node_id + current position if custom)
  const endpoints = useMemo(() => {
    if (!bundle) return [];
    const floorMap = new Map(bundle.floors.map((f) => [f.id, f.code]));
    return bundle.places
      .filter((p) => Boolean(p.node_id))
      .map((p) => ({
        nodeId: p.node_id!,
        label: `${p.name} (${floorMap.get(p.floor_id) ?? ''})`,
        place: p,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [bundle]);

  useEffect(() => {
    if (!bundle) return;
    if (!fromNodeId) {
      if (positionFix && positionFix.mallId === bundle.mall.id) {
        setFromNodeId(positionFix.nodeId);
      } else {
        const mainEntrance = bundle.places.find((p) => p.kind === 'entrance' && p.node_id);
        if (mainEntrance?.node_id) setFromNodeId(mainEntrance.node_id);
      }
    }

    const toPlaceParam = searchParams.get('to');
    const toNodeParam = searchParams.get('toNode');
    if (toNodeParam && !toNodeId) {
      setToNodeId(toNodeParam);
    } else if (toPlaceParam && !toNodeId) {
      const target = bundle.places.find((p) => p.id === toPlaceParam);
      if (target?.node_id) setToNodeId(target.node_id);
    }
  }, [bundle, positionFix, searchParams, fromNodeId, toNodeId]);

  const routeResult = useMemo(() => {
    if (!bundle || !fromNodeId || !toNodeId) return null;
    return findRoute(
      bundle.navNodes,
      bundle.navEdges,
      bundle.floors,
      fromNodeId,
      toNodeId,
      { accessible: accessibleRoutes }
    );
  }, [bundle, fromNodeId, toNodeId, accessibleRoutes]);

  useEffect(() => {
    if (bundle?.mall.id && routeResult?.status === 'ok') {
      void recordEvent(bundle.mall.id, 'route');
    }
  }, [bundle?.mall.id, fromNodeId, toNodeId, routeResult?.status]);

  useEffect(() => {
    if (!bundle) return;
    if (!viewedFloorId) {
      const startNode = bundle.navNodes.find((n) => n.id === fromNodeId);
      setViewedFloorId(startNode?.floor_id ?? bundle.floors[0]?.id ?? '');
    }
  }, [bundle, fromNodeId, viewedFloorId]);

  const routeSegmentsForFloor = useMemo((): RouteOverlaySegment[] => {
    if (!bundle || !routeResult || routeResult.status !== 'ok' || !viewedFloorId) return [];
    const nodeById = new Map(bundle.navNodes.map((n) => [n.id, n]));
    const segments: RouteOverlaySegment[] = [];
    let currentPts: { x: number; y: number }[] = [];

    for (const id of routeResult.nodeIds) {
      const n = nodeById.get(id);
      if (n && n.floor_id === viewedFloorId) {
        currentPts.push({ x: n.x, y: n.y });
      } else if (currentPts.length > 0) {
        if (currentPts.length >= 2) segments.push({ points: currentPts });
        currentPts = [];
      }
    }
    if (currentPts.length >= 2) segments.push({ points: currentPts });
    return segments;
  }, [bundle, routeResult, viewedFloorId]);

  if (isLoading) {
    return <div className="h-64 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  if (isError || !bundle) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6">
        <p className="text-[17px] font-semibold">Could not load routing data</p>
        <Link to={`/m/${slug}`} className="mt-3 inline-block text-primary underline">
          Back to mall
        </Link>
      </div>
    );
  }

  const currentFloor = bundle.floors.find((f) => f.id === viewedFloorId) ?? bundle.floors[0];
  const currentFloorMap = bundle.floorMaps.find((fm) => fm.floor_id === currentFloor?.id);
  const floorPlaces = bundle.places.filter((p) => p.floor_id === currentFloor?.id);

  const handleSwap = () => {
    setFromNodeId(toNodeId);
    setToNodeId(fromNodeId);
  };

  const handleArrived = () => {
    const destNode = bundle.navNodes.find((n) => n.id === toNodeId);
    if (!destNode) return;
    const destPlace = bundle.places.find((p) => p.node_id === toNodeId);
    setFix({
      mallId: bundle.mall.id,
      floorId: destNode.floor_id,
      nodeId: destNode.id,
      label: destPlace?.name ?? destNode.label ?? 'Destination',
      x: destNode.x,
      y: destNode.y,
      source: 'manual',
    });
    if (destPlace?.kind === 'exit') {
      useExitStore.getState().onExitSignal('route_arrival', bundle.mall.id);
    }
    navigate(`/m/${bundle.mall.slug}/map?floor=${bundle.floors.find((f) => f.id === destNode.floor_id)?.code ?? 'G'}`);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-border bg-surface p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-[22px] font-semibold tracking-tight">Directions</h1>
          <button
            type="button"
            role="switch"
            aria-checked={accessibleRoutes}
            onClick={() => setAccessibleRoutes(!accessibleRoutes)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border px-3 text-[13px] font-medium ${
              accessibleRoutes
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-bg text-text'
            }`}
          >
            <Accessibility className="h-4 w-4" aria-hidden="true" />
            <span>Accessible</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex-1 space-y-2">
            <div>
              <label htmlFor="route-from" className="sr-only">From</label>
              <select
                id="route-from"
                value={fromNodeId}
                onChange={(e) => setFromNodeId(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px]"
              >
                <option value="">Choose start...</option>
                {positionFix && positionFix.mallId === bundle.mall.id && (
                  <option value={positionFix.nodeId}>
                    My position: {positionFix.label}
                  </option>
                )}
                {endpoints.map((ep) => (
                  <option key={`from-${ep.place.id}`} value={ep.nodeId}>
                    From: {ep.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="route-to" className="sr-only">To</label>
              <select
                id="route-to"
                value={toNodeId}
                onChange={(e) => setToNodeId(e.target.value)}
                className="min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px]"
              >
                <option value="">Choose destination...</option>
                {endpoints.map((ep) => (
                  <option key={`to-${ep.place.id}`} value={ep.nodeId}>
                    To: {ep.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap start and destination"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] border border-border bg-bg text-text hover:bg-surface"
          >
            <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {routeResult && routeResult.status === 'ok' && (
          <div className="flex items-center justify-between border-t border-border pt-3 text-[15px]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Footprints className="h-4 w-4 text-primary" aria-hidden="true" />
                {Math.round(routeResult.totalDistanceM)} m
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted">
                <Clock className="h-4 w-4" aria-hidden="true" />
                {Math.max(1, Math.round(routeResult.durationSec / 60))} min
              </span>
            </div>
            <button
              type="button"
              onClick={handleArrived}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-primary px-3 text-[13px] font-semibold text-primary-fg"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>I&apos;ve arrived</span>
            </button>
          </div>
        )}

        {routeResult && routeResult.status === 'no_accessible_route' && (
          <div role="alert" className="rounded-[12px] border border-danger bg-bg p-3 text-[13px] text-danger">
            No step-free accessible route is available between these points.
          </div>
        )}

        {routeResult && routeResult.status === 'no_route' && (
          <div role="alert" className="rounded-[12px] border border-danger bg-bg p-3 text-[13px] text-danger">
            No route found between these points.
          </div>
        )}
      </div>

      {/* Floor Switcher */}
      <div role="tablist" aria-label="Route floors" className="flex gap-1.5 overflow-x-auto pb-1">
        {bundle.floors.map((f) => {
          const active = f.id === currentFloor?.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setViewedFloorId(f.id)}
              className={`min-h-[44px] min-w-[52px] rounded-[12px] border px-3 text-[15px] font-semibold ${
                active
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-text'
              }`}
            >
              {f.code}
            </button>
          );
        })}
      </div>

      {currentFloor && (
        <FloorMapCanvas
          floorMap={currentFloorMap}
          places={floorPlaces}
          positionFix={positionFix}
          currentFloorId={currentFloor.id}
          routeSegments={routeSegmentsForFloor}
        />
      )}

      {/* Tappable step list */}
      {routeResult && routeResult.steps.length > 0 && (
        <section aria-label="Route steps" className="rounded-[20px] border border-border bg-surface p-4">
          <h2 className="mb-2 text-[13px] font-semibold uppercase tracking-wide text-muted">
            Steps
          </h2>
          <ol className="space-y-2">
            {routeResult.steps.map((step, idx) => (
              <li key={idx}>
                <button
                  type="button"
                  onClick={() => setViewedFloorId(step.floorId)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[12px] border border-border bg-bg px-3 py-2 text-left hover:border-primary"
                >
                  <div>
                    <div className="text-[15px] font-medium text-text">{step.instruction}</div>
                    <div className="text-[13px] text-muted">
                      Floor {step.floorCode}
                      {step.targetFloorCode ? ` → ${step.targetFloorCode}` : ''}
                    </div>
                  </div>
                  {step.targetFloorCode && (
                    <span className="rounded-[8px] bg-primary px-2 py-1 text-[12px] font-semibold text-primary-fg">
                      {step.targetFloorCode}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
