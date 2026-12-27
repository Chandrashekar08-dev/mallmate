import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    // Fetch raw events from the last 7 days
    const { data: events, error: fetchErr } = await supabase
      .from('analytics_events')
      .select('mall_id, day, kind, place_id')
      .gte('day', sevenDaysAgo);
    if (fetchErr) throw fetchErr;

    // Aggregate counts by (mall_id, day, kind, place_id)
    const buckets = new Map<string, { mall_id: string; day: string; kind: string; place_id: string | null; count: number }>();
    for (const ev of events ?? []) {
      const key = `${ev.mall_id}|${ev.day}|${ev.kind}|${ev.place_id ?? ''}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        buckets.set(key, {
          mall_id: ev.mall_id,
          day: ev.day,
          kind: ev.kind,
          place_id: ev.place_id ?? null,
          count: 1,
        });
      }
    }

    // Group small per-place counts (< 3) into place_id = null for privacy
    const finalRows = new Map<string, { mall_id: string; day: string; kind: string; place_id: string | null; count: number }>();
    for (const row of buckets.values()) {
      const placeId = row.place_id && row.count < 3 ? null : row.place_id;
      const key = `${row.mall_id}|${row.day}|${row.kind}|${placeId ?? ''}`;
      const existing = finalRows.get(key);
      if (existing) {
        existing.count += row.count;
      } else {
        finalRows.set(key, { ...row, place_id: placeId });
      }
    }

    if (finalRows.size > 0) {
      const { error: upsertErr } = await supabase
        .from('analytics_daily')
        .upsert(Array.from(finalRows.values()), { onConflict: 'mall_id,day,kind,place_id' });
      if (upsertErr) throw upsertErr;
    }

    // Delete raw events older than 7 days
    const { error: delErr } = await supabase
      .from('analytics_events')
      .delete()
      .lt('day', sevenDaysAgo);
    if (delErr) throw delErr;

    return new Response(
      JSON.stringify({ ok: true, aggregated: finalRows.size }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Rollup failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
