import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Upload, Plus, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';
import { fetchMallBundle } from '@/features/malls/mallQueries';
import type { Mall } from '@/features/malls/types';
import { sanitizeSvg } from '@/features/map/svgCache';
import { AdminPlacesAndParking } from '@/features/admin/AdminPlacesAndParking';
import { AdminGraphPanel, AdminQrPanel } from '@/features/admin/AdminQrAndGraph';
import { AdminAnalyticsPanel, AdminTeamPanel } from '@/features/admin/AdminAnalyticsAndTeam';
import { supabase } from '@/lib/supabase';

type AdminTab =
  | 'overview'
  | 'malls'
  | 'floors'
  | 'stores'
  | 'facilities'
  | 'exits'
  | 'parking'
  | 'qr'
  | 'graph'
  | 'analytics'
  | 'team';

export function AdminPage() {
  const { user, roles, isSuperAdmin, initialized } = useAuthStore();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [selectedSlug, setSelectedSlug] = useState('orchid-central-demo');

  // New mall form (super_admin)
  const [mallName, setMallName] = useState('');
  const [mallSlug, setMallSlug] = useState('');
  const [mallCity, setMallCity] = useState('');
  const [mallAddress, setMallAddress] = useState('');

  // New floor form
  const [floorCode, setFloorCode] = useState('');
  const [floorName, setFloorName] = useState('');
  const [levelIdx, setLevelIdx] = useState(3);
  const [isParking, setIsParking] = useState(false);

  const { data: allMalls = [], refetch: refetchMalls } = useQuery<Mall[]>({
    queryKey: ['admin-malls'],
    enabled: Boolean(user && roles.length > 0),
    queryFn: async () => {
      const { data, error } = await supabase.from('malls').select('*').order('name');
      if (error) throw error;
      return (data ?? []) as Mall[];
    },
  });

  useEffect(() => {
    if (allMalls.length > 0 && !allMalls.some((m) => m.slug === selectedSlug)) {
      setSelectedSlug(allMalls[0].slug);
    }
  }, [allMalls, selectedSlug]);

  const { data: bundle, refetch: refetchBundle } = useQuery({
    queryKey: ['admin-bundle', selectedSlug],
    enabled: Boolean(user && roles.length > 0 && selectedSlug),
    queryFn: () => fetchMallBundle(selectedSlug),
  });

  const refreshAll = () => {
    void refetchBundle();
    void queryClient.invalidateQueries({ queryKey: ['mall-bundle', selectedSlug] });
  };

  if (!initialized) {
    return <div className="h-40 animate-pulse rounded-[20px] bg-surface" />;
  }

  if (!user || roles.length === 0) {
    return (
      <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6 text-center">
        <ShieldAlert className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
        <h1 className="mt-3 text-[22px] font-semibold">Admin access required</h1>
        <p className="mt-1 text-[15px] text-muted">
          Sign in with a mall admin or super admin account to manage mall data.
        </p>
        <Link
          to="/malls"
          className="mt-4 inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
        >
          Back to malls
        </Link>
      </div>
    );
  }

  const superAdmin = isSuperAdmin();

  const createMall = async (e: React.FormEvent) => {
    e.preventDefault();
    await supabase.from('malls').insert({
      name: mallName.trim(),
      slug: mallSlug.trim().toLowerCase(),
      city: mallCity.trim(),
      address: mallAddress.trim(),
      is_published: false,
      is_demo: false,
    });
    setMallName('');
    setMallSlug('');
    setMallCity('');
    setMallAddress('');
    void refetchMalls();
  };

  const togglePublish = async (m: Mall) => {
    await supabase.from('malls').update({ is_published: !m.is_published }).eq('id', m.id);
    void refetchMalls();
  };

  const addFloor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundle) return;
    await supabase.from('floors').insert({
      mall_id: bundle.mall.id,
      code: floorCode.trim().toUpperCase(),
      name: floorName.trim(),
      level_index: levelIdx,
      is_parking: isParking,
    });
    setFloorCode('');
    setFloorName('');
    refreshAll();
  };

  const uploadSvg = async (floorId: string, floorCodeStr: string, file: File) => {
    if (!bundle) return;
    const raw = await file.text();
    const clean = sanitizeSvg(raw);
    const path = `${bundle.mall.id}/${floorCodeStr}.svg`;
    await supabase.storage
      .from('floor-maps')
      .upload(path, new Blob([clean], { type: 'image/svg+xml' }), { upsert: true });

    await supabase.from('floor_maps').upsert(
      { floor_id: floorId, svg_path: path, width: 1000, height: 700, metres_per_unit: 0.1 },
      { onConflict: 'floor_id' }
    );
    refreshAll();
  };

  const deleteFloor = async (id: string, code: string) => {
    if (!window.confirm(`Delete floor ${code}?`)) return;
    await supabase.from('floors').delete().eq('id', id);
    refreshAll();
  };

  const tabs: { id: AdminTab; label: string; show?: boolean }[] = [
    { id: 'overview', label: 'Overview', show: true },
    { id: 'malls', label: 'Malls', show: superAdmin },
    { id: 'floors', label: 'Floors & Maps', show: true },
    { id: 'stores', label: 'Stores', show: true },
    { id: 'facilities', label: 'Facilities', show: true },
    { id: 'exits', label: 'Entrances & Exits', show: true },
    { id: 'parking', label: 'Parking', show: true },
    { id: 'qr', label: 'QR Points', show: true },
    { id: 'graph', label: 'Nav Graph', show: true },
    { id: 'analytics', label: 'Analytics', show: true },
    { id: 'team', label: 'Team', show: superAdmin },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-[22px] font-semibold tracking-tight">MallMate Admin</h1>
        <select
          value={selectedSlug}
          onChange={(e) => setSelectedSlug(e.target.value)}
          aria-label="Select mall to manage"
          className="min-h-[44px] rounded-[12px] border border-border bg-surface px-3 text-[15px]"
        >
          {allMalls.map((m) => (
            <option key={m.id} value={m.slug}>
              {m.name} {!m.is_published ? '(Draft)' : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] shrink-0 rounded-[12px] border px-3 text-[13px] font-medium ${
                tab === t.id
                  ? 'border-primary bg-primary text-primary-fg'
                  : 'border-border bg-surface text-text'
              }`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === 'overview' && bundle && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-[20px] border border-border bg-surface p-4">
            <div className="text-[13px] text-muted">Floors</div>
            <div className="mt-1 text-[28px] font-bold tabular-nums">{bundle.floors.length}</div>
          </div>
          <div className="rounded-[20px] border border-border bg-surface p-4">
            <div className="text-[13px] text-muted">Places</div>
            <div className="mt-1 text-[28px] font-bold tabular-nums">{bundle.places.length}</div>
          </div>
          <div className="rounded-[20px] border border-border bg-surface p-4">
            <div className="text-[13px] text-muted">QR Points</div>
            <div className="mt-1 text-[28px] font-bold tabular-nums">{bundle.qrLocations.length}</div>
          </div>
        </div>
      )}

      {tab === 'malls' && superAdmin && (
        <div className="space-y-4">
          <form onSubmit={createMall} className="grid gap-2 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-5">
            <input
              type="text"
              value={mallName}
              onChange={(e) => setMallName(e.target.value)}
              placeholder="Mall name"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <input
              type="text"
              value={mallSlug}
              onChange={(e) => setMallSlug(e.target.value)}
              placeholder="slug"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <input
              type="text"
              value={mallCity}
              onChange={(e) => setMallCity(e.target.value)}
              placeholder="City"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <input
              type="text"
              value={mallAddress}
              onChange={(e) => setMallAddress(e.target.value)}
              placeholder="Address"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[12px] bg-primary px-3 text-[15px] font-semibold text-primary-fg"
            >
              <Plus className="h-4 w-4" />
              <span>Create</span>
            </button>
          </form>

          <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
            {allMalls.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 p-4">
                <div>
                  <div className="text-[15px] font-semibold">{m.name}</div>
                  <div className="text-[13px] text-muted">{m.slug} · {m.city}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void togglePublish(m)}
                  className={`min-h-[44px] rounded-[12px] border px-3 text-[13px] font-semibold ${
                    m.is_published ? 'border-primary text-primary' : 'border-border text-muted'
                  }`}
                >
                  {m.is_published ? 'Published' : 'Publish'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {tab === 'floors' && bundle && (
        <div className="space-y-4">
          <form onSubmit={addFloor} className="grid gap-2 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-5">
            <input
              type="text"
              value={floorCode}
              onChange={(e) => setFloorCode(e.target.value)}
              placeholder="Code (e.g. L3)"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <input
              type="text"
              value={floorName}
              onChange={(e) => setFloorName(e.target.value)}
              placeholder="Name (Level 3)"
              required
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <input
              type="number"
              value={levelIdx}
              onChange={(e) => setLevelIdx(Number(e.target.value))}
              className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
            />
            <label className="flex min-h-[44px] items-center gap-2 px-2 text-[13px]">
              <input
                type="checkbox"
                checked={isParking}
                onChange={(e) => setIsParking(e.target.checked)}
              />
              <span>Parking</span>
            </label>
            <button
              type="submit"
              className="min-h-[44px] rounded-[12px] bg-primary px-3 text-[15px] font-semibold text-primary-fg"
            >
              Add floor
            </button>
          </form>

          <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
            {bundle.floors.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <div className="text-[15px] font-semibold">{f.code} · {f.name}</div>
                  <div className="text-[13px] text-muted">Level {f.level_index}</div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-[12px] border border-border bg-bg px-3 text-[13px] font-medium">
                    <Upload className="h-4 w-4 text-primary" />
                    <span>Upload SVG</span>
                    <input
                      type="file"
                      accept="image/svg+xml"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadSvg(f.id, f.code, file);
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void deleteFloor(f.id, f.code)}
                    aria-label={`Delete floor ${f.code}`}
                    className="flex h-11 w-11 items-center justify-center rounded-[12px] text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {(tab === 'stores' || tab === 'facilities' || tab === 'exits' || tab === 'parking') && bundle && (
        <AdminPlacesAndParking bundle={bundle} mode={tab} onRefresh={refreshAll} />
      )}
      {tab === 'qr' && bundle && <AdminQrPanel bundle={bundle} onRefresh={refreshAll} />}
      {tab === 'graph' && bundle && <AdminGraphPanel bundle={bundle} onRefresh={refreshAll} />}
      {tab === 'analytics' && bundle && <AdminAnalyticsPanel bundle={bundle} />}
      {tab === 'team' && bundle && superAdmin && <AdminTeamPanel mallId={bundle.mall.id} />}
    </div>
  );
}
