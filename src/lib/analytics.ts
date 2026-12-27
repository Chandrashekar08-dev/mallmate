import { supabase } from '@/lib/supabase';

export type AnalyticsEventKind =
  | 'mall_open'
  | 'search'
  | 'place_view'
  | 'route'
  | 'parking_save'
  | 'exit_reminder'
  | 'find_car'
  | 'assistant_query';

export async function recordEvent(
  mallId: string,
  kind: AnalyticsEventKind,
  placeId?: string | null
): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    await supabase.rpc('record_event', {
      p_mall_id: mallId,
      p_kind: kind,
      p_place_id: placeId ?? null,
    });
  } catch {
    // Analytics must never block visitor flows
  }
}
