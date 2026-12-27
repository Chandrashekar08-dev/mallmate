import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

const hasEnv = Boolean(url && anonKey && !url.includes('placeholder'));

describe.skipIf(!hasEnv)('Phase 9: Supabase RLS Enforcement (live anon checks)', () => {
  it('anonymous cannot read parking_sessions, user_roles, or analytics_events', async () => {
    const anon = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const { data: sessions } = await anon.from('parking_sessions').select('*');
    expect(sessions ?? []).toEqual([]);

    const { data: roles } = await anon.from('user_roles').select('*');
    expect(roles ?? []).toEqual([]);

    const { data: events, error: eventsErr } = await anon.from('analytics_events').select('*');
    expect(events ?? []).toEqual([]);
    if (eventsErr) {
      expect(eventsErr.code).toBeTruthy();
    }
  });

  it('anonymous cannot write places or user_roles', async () => {
    const anon = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const { error: placeErr } = await anon.from('places').insert({
      mall_id: '00000000-0000-0000-0000-000000000000',
      floor_id: '00000000-0000-0000-0000-000000000000',
      kind: 'store',
      name: 'Unauthorized Store',
      x: 100,
      y: 100,
    });
    expect(placeErr).toBeTruthy();

    const { error: roleErr } = await anon.from('user_roles').insert({
      user_id: '00000000-0000-0000-0000-000000000000',
      role: 'super_admin',
    });
    expect(roleErr).toBeTruthy();
  });

  it('anonymous can read published demo mall and resolve demo QR', async () => {
    const anon = createClient(url!, anonKey!, { auth: { persistSession: false } });

    const { data: malls, error: mallErr } = await anon
      .from('malls')
      .select('slug, is_demo, is_published')
      .eq('slug', 'orchid-central-demo');
    expect(mallErr).toBeNull();
    expect(malls?.length).toBe(1);
    expect(malls?.[0].is_demo).toBe(true);

    const { data: qr, error: qrErr } = await anon.rpc('resolve_qr', { p_code: 'PRKB2C924X' });
    expect(qrErr).toBeNull();
    expect(qr?.kind).toBe('parking_slot');
    expect(qr?.slot_label).toBe('124');
  });
});
