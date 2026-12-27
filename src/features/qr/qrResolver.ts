import type { NavigateFunction } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import type { MallBundle } from '@/features/malls/types';
import { usePositionStore } from '@/features/position/positionStore';
import { useExitStore } from '@/features/exit/exitStore';
import { fetchMallBundle } from '@/features/malls/mallQueries';

export interface ResolvedQr {
  id: string;
  mall_id: string;
  mall_slug: string;
  code: string;
  kind: 'parking_slot' | 'parking_zone' | 'exit' | 'entrance' | 'locator';
  label: string;
  floor_id: string;
  node_id: string | null;
  zone_id: string | null;
  slot_label: string | null;
  place_id: string | null;
}

const CODE_RE = /^[A-Z2-9]{10}$/;

export function parseQrInput(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const upper = trimmed.toUpperCase();
  if (CODE_RE.test(upper)) return upper;

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/q\/([A-Z2-9]{10})$/i);
    if (match) return match[1].toUpperCase();
  } catch {
    // Not a URL
  }
  return null;
}

export async function resolveQrCode(
  code: string,
  cachedBundle?: MallBundle
): Promise<ResolvedQr | null> {
  const clean = parseQrInput(code);
  if (!clean) return null;

  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const { data, error } = await supabase.rpc('resolve_qr', { p_code: clean });
      if (!error && data) {
        return data as ResolvedQr;
      }
    } catch {
      // Fall through to offline cache
    }
  }

  if (cachedBundle) {
    const hit = cachedBundle.qrLocations.find((q) => q.code === clean && q.is_active);
    if (hit) {
      return {
        ...hit,
        mall_slug: cachedBundle.mall.slug,
      };
    }
  }

  return null;
}

export async function handleResolvedQr(
  resolved: ResolvedQr,
  bundle: MallBundle | undefined,
  navigate: NavigateFunction
): Promise<void> {
  const activeBundle = bundle?.mall.id === resolved.mall_id
    ? bundle
    : await fetchMallBundle(resolved.mall_slug).catch(() => undefined);

  const floor = activeBundle?.floors.find((f) => f.id === resolved.floor_id);
  const zone = activeBundle?.parkingZones.find((z) => z.id === resolved.zone_id);
  const node = activeBundle?.navNodes.find((n) => n.id === resolved.node_id);

  if (resolved.kind === 'parking_slot') {
    const params = new URLSearchParams({
      via: 'qr',
      ...(floor ? { floor: floor.code } : {}),
      ...(zone ? { zone: zone.code } : {}),
      ...(resolved.slot_label ? { slot: resolved.slot_label } : {}),
    });
    navigate(`/m/${resolved.mall_slug}/parking/save?${params.toString()}`);
    return;
  }

  if (resolved.kind === 'parking_zone') {
    const params = new URLSearchParams({
      via: 'qr',
      ...(floor ? { floor: floor.code } : {}),
      ...(zone ? { zone: zone.code } : {}),
    });
    navigate(`/m/${resolved.mall_slug}/parking/save?${params.toString()}`);
    return;
  }

  // locator, entrance, or exit -> set position
  if (resolved.node_id && node) {
    usePositionStore.getState().setFix({
      mallId: resolved.mall_id,
      floorId: resolved.floor_id,
      nodeId: resolved.node_id,
      label: resolved.label,
      x: node.x,
      y: node.y,
      source: 'qr',
    });
  }

  if (resolved.kind === 'exit') {
    useExitStore.getState().onExitSignal('qr', resolved.mall_id);
  }

  navigate(`/m/${resolved.mall_slug}/map?floor=${floor?.code ?? 'G'}`);
}
