import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const VALID_INTENTS = new Set([
  'find_place',
  'find_category',
  'nearest_facility',
  'route_to',
  'find_car',
  'unknown',
]);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiKey) {
    return new Response(JSON.stringify({ mode: 'unavailable', error: 'GEMINI_API_KEY not configured' }), {
      status: 503,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = await req.json();
    const mallId = typeof body?.mall_id === 'string' ? body.mall_id : '';
    const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 300) : '';
    const hasParking = Boolean(body?.has_parking);
    const hasPosition = Boolean(body?.has_position);

    if (!mallId || !query) {
      return new Response(JSON.stringify({ error: 'mall_id and query are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const [{ data: categories }, { data: places }] = await Promise.all([
      supabase.from('categories').select('slug, name, keywords'),
      supabase.from('places').select('name, kind').eq('mall_id', mallId).eq('is_active', true).limit(100),
    ]);

    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.0-flash';
    const prompt = [
      'You are an intent parser for MallMate, an indoor mall navigation app.',
      'Return ONLY valid JSON with these exact keys:',
      'intent ("find_place" | "find_category" | "nearest_facility" | "route_to" | "find_car" | "unknown"),',
      'place_name (string or null), category_slug (string or null), facility_kind (string or null),',
      'needs_position (boolean), reply (short 1-sentence helpful response).',
      `User has_parking=${hasParking}, has_position=${hasPosition}.`,
      `Available categories: ${JSON.stringify((categories ?? []).map((c) => c.slug))}.`,
      `Available places in this mall: ${JSON.stringify((places ?? []).map((p) => `${p.name} (${p.kind})`))}.`,
      `User question: ${JSON.stringify(query)}`,
    ].join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
        }),
      }
    );

    if (!geminiRes.ok) {
      return new Response(JSON.stringify({ mode: 'unavailable', error: 'Upstream AI error' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const geminiJson = await geminiRes.json();
    const text = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty AI response');

    const parsed = JSON.parse(text);
    const intent = VALID_INTENTS.has(parsed.intent) ? parsed.intent : 'unknown';

    return new Response(
      JSON.stringify({
        mode: 'ai',
        result: {
          intent,
          place_name: typeof parsed.place_name === 'string' ? parsed.place_name : null,
          category_slug: typeof parsed.category_slug === 'string' ? parsed.category_slug : null,
          facility_kind: typeof parsed.facility_kind === 'string' ? parsed.facility_kind : null,
          needs_position: Boolean(parsed.needs_position),
          reply: typeof parsed.reply === 'string' ? parsed.reply : 'Here is what I found.',
        },
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ mode: 'unavailable', error: err instanceof Error ? err.message : 'Failed' }),
      { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
