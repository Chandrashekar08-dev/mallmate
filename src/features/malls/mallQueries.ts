import { useQuery } from '@tanstack/react-query';
import { get, set } from 'idb-keyval';
import { supabase } from '@/lib/supabase';
import type { Mall, MallBundle } from '@/features/malls/types';

const MALLS_CACHE_KEY = 'mallmate:malls';
const BUNDLE_PREFIX = 'mallmate:bundle:';

export function usePublishedMalls() {
  return useQuery<Mall[]>({
    queryKey: ['malls', 'published'],
    queryFn: async () => {
      try {
        const { data, error } = await supabase
          .from('malls')
          .select('*')
          .eq('is_published', true)
          .order('is_demo', { ascending: false })
          .order('name', { ascending: true });
        if (error) throw error;
        const malls = (data ?? []) as Mall[];
        await set(MALLS_CACHE_KEY, malls);
        return malls;
      } catch (err) {
        const cached = await get<Mall[]>(MALLS_CACHE_KEY);
        if (cached && cached.length > 0) return cached;
        throw err;
      }
    },
  });
}

export async function fetchMallBundle(slug: string): Promise<MallBundle> {
  const cacheKey = `${BUNDLE_PREFIX}${slug}`;
  try {
    const { data: mall, error: mallErr } = await supabase
      .from('malls')
      .select('*')
      .eq('slug', slug)
      .single();
    if (mallErr || !mall) throw mallErr ?? new Error('Mall not found');

    const mallId = mall.id as string;

    const [
      floorsRes,
      categoriesRes,
      placesRes,
      nodesRes,
      edgesRes,
      zonesRes,
      qrRes,
    ] = await Promise.all([
      supabase.from('floors').select('*').eq('mall_id', mallId).order('level_index'),
      supabase.from('categories').select('*').order('name'),
      supabase.from('places').select('*').eq('mall_id', mallId).eq('is_active', true),
      supabase.from('nav_nodes').select('*').eq('mall_id', mallId),
      supabase.from('nav_edges').select('*').eq('mall_id', mallId),
      supabase.from('parking_zones').select('*').eq('mall_id', mallId).order('code'),
      supabase.from('qr_locations').select('*').eq('mall_id', mallId).eq('is_active', true),
    ]);

    if (floorsRes.error) throw floorsRes.error;
    const floorIds = (floorsRes.data ?? []).map((f) => f.id as string);
    const floorMapsRes = floorIds.length
      ? await supabase.from('floor_maps').select('*').in('floor_id', floorIds)
      : { data: [], error: null };
    if (floorMapsRes.error) throw floorMapsRes.error;

    const bundle: MallBundle = {
      mall: mall as Mall,
      floors: floorsRes.data ?? [],
      floorMaps: floorMapsRes.data ?? [],
      categories: categoriesRes.data ?? [],
      places: placesRes.data ?? [],
      navNodes: nodesRes.data ?? [],
      navEdges: edgesRes.data ?? [],
      parkingZones: zonesRes.data ?? [],
      qrLocations: qrRes.data ?? [],
      cachedAt: new Date().toISOString(),
    };

    await set(cacheKey, bundle);
    return bundle;
  } catch (err) {
    const cached = await get<MallBundle>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}

export function useMallBundle(slug: string | undefined) {
  return useQuery<MallBundle>({
    queryKey: ['mall-bundle', slug],
    enabled: Boolean(slug),
    queryFn: () => fetchMallBundle(slug!),
  });
}
