import { useEffect, useRef, useState } from 'react';
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react';
import type { FloorMap, Place } from '@/features/malls/types';
import type { PositionFix } from '@/features/position/positionStore';
import { fetchFloorSvg } from '@/features/map/svgCache';
import { getPlaceVisual } from '@/features/map/placeIcons';

export interface RouteOverlaySegment {
  points: { x: number; y: number }[];
}

interface FloorMapCanvasProps {
  floorMap: FloorMap | undefined;
  places: Place[];
  selectedPlaceId?: string | null;
  onSelectPlace?: (place: Place) => void;
  positionFix?: PositionFix | null;
  currentFloorId: string;
  routeSegments?: RouteOverlaySegment[];
  onMapTap?: (x: number, y: number) => void;
}

export function FloorMapCanvas({
  floorMap,
  places,
  selectedPlaceId,
  onSelectPlace,
  positionFix,
  currentFloorId,
  routeSegments,
  onMapTap,
}: FloorMapCanvasProps) {
  const transformRef = useRef<ReactZoomPanPinchRef | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);
  const [svgError, setSvgError] = useState<string | null>(null);

  const width = floorMap?.width ?? 1000;
  const height = floorMap?.height ?? 700;

  useEffect(() => {
    let active = true;
    if (!floorMap?.svg_path) {
      setSvgMarkup(null);
      return;
    }
    setSvgError(null);
    fetchFloorSvg(floorMap.svg_path)
      .then((markup) => {
        if (active) setSvgMarkup(markup);
      })
      .catch((err) => {
        if (active) setSvgError(err instanceof Error ? err.message : 'Failed to load floor map');
      });
    return () => {
      active = false;
    };
  }, [floorMap?.svg_path]);

  const showYouAreHere = positionFix && positionFix.floorId === currentFloorId;

  return (
    <div className="relative overflow-hidden rounded-[20px] border border-border bg-surface touch-none overscroll-contain">
      {svgError ? (
        <div className="flex h-[420px] items-center justify-center p-6 text-center text-[15px] text-danger">
          Could not load floor map ({svgError}).
        </div>
      ) : (
        <TransformWrapper
          ref={transformRef}
          initialScale={1}
          minScale={0.6}
          maxScale={4}
          centerOnInit
          wheel={{ step: 0.15 }}
          pinch={{ step: 5 }}
        >
          {({ zoomIn, zoomOut, resetTransform }) => (
            <>
              <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => zoomIn()}
                  aria-label="Zoom in"
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-border bg-surface text-text hover:bg-bg"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => zoomOut()}
                  aria-label="Zoom out"
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-border bg-surface text-text hover:bg-bg"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => resetTransform()}
                  aria-label="Reset map view"
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] border border-border bg-surface text-text hover:bg-bg"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <TransformComponent
                wrapperStyle={{ width: '100%', height: '420px' }}
                contentStyle={{ width: '100%', height: '100%' }}
              >
                <div
                  className="relative w-full"
                  style={{ aspectRatio: `${width} / ${height}` }}
                  onClick={(e) => {
                    if (!onMapTap) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.round(((e.clientX - rect.left) / rect.width) * width);
                    const y = Math.round(((e.clientY - rect.top) / rect.height) * height);
                    onMapTap(x, y);
                  }}
                >
                  {svgMarkup ? (
                    <div
                      className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                      dangerouslySetInnerHTML={{ __html: svgMarkup }}
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-bg text-[13px] text-muted">
                      Loading map...
                    </div>
                  )}

                  {/* Route polyline overlay */}
                  {routeSegments && routeSegments.length > 0 && (
                    <svg
                      viewBox={`0 0 ${width} ${height}`}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      {routeSegments.map((seg, idx) => (
                        <polyline
                          key={idx}
                          fill="none"
                          stroke="var(--primary)"
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={seg.points.map((p) => `${p.x},${p.y}`).join(' ')}
                        />
                      ))}
                    </svg>
                  )}

                  {/* Place markers (icon + colour, never colour alone) */}
                  {places.map((place) => {
                    const { Icon, bgClass, fgClass } = getPlaceVisual(place.kind);
                    const isSelected = place.id === selectedPlaceId;
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectPlace?.(place);
                        }}
                        aria-label={`${place.name} (${place.kind})`}
                        style={{
                          left: `${(place.x / width) * 100}%`,
                          top: `${(place.y / height) * 100}%`,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform duration-150 ${bgClass} ${fgClass} ${
                          isSelected ? 'scale-125 ring-2 ring-primary' : 'hover:scale-110'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    );
                  })}

                  {/* You are here pin ONLY when positionFix is explicitly set */}
                  {showYouAreHere && (
                    <div
                      style={{
                        left: `${(positionFix.x / width) * 100}%`,
                        top: `${(positionFix.y / height) * 100}%`,
                      }}
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                    >
                      <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface bg-primary text-primary-fg">
                        <Crosshair className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <span className="mt-1 whitespace-nowrap rounded-[8px] border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-text">
                        You ({positionFix.source.toUpperCase()} · {new Date(positionFix.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                      </span>
                    </div>
                  )}
                </div>
              </TransformComponent>
            </>
          )}
        </TransformWrapper>
      )}
    </div>
  );
}
