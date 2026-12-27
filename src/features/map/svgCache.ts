import { get, set } from 'idb-keyval';
import { supabase } from '@/lib/supabase';

const SVG_CACHE_PREFIX = 'mallmate:svg:';

export function sanitizeSvg(raw: string): string {
  // Strip <script> tags and inline event handlers (on*=) for safe inline SVG rendering
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
}

export async function fetchFloorSvg(svgPath: string): Promise<string> {
  const cacheKey = `${SVG_CACHE_PREFIX}${svgPath}`;
  try {
    const { data } = supabase.storage.from('floor-maps').getPublicUrl(svgPath);
    const res = await fetch(data.publicUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = sanitizeSvg(await res.text());
    await set(cacheKey, text);
    return text;
  } catch (err) {
    const cached = await get<string>(cacheKey);
    if (cached) return cached;
    throw err;
  }
}
