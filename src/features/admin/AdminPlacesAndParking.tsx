import { useState } from 'react';
import { Trash2, Pencil, Plus } from 'lucide-react';
import type { MallBundle, Place, ParkingZone } from '@/features/malls/types';
import { FloorMapCanvas } from '@/features/map/FloorMapCanvas';
import { supabase } from '@/lib/supabase';

interface Props {
  bundle: MallBundle;
  mode: 'stores' | 'facilities' | 'exits' | 'parking';
  onRefresh: () => void;
}

const PLACE_KINDS: Record<'stores' | 'facilities' | 'exits', string[]> = {
  stores: ['store', 'restaurant', 'food_court', 'cinema'],
  facilities: ['washroom', 'elevator', 'escalator', 'stairs', 'ramp', 'atm', 'info_desk', 'first_aid', 'other'],
  exits: ['entrance', 'exit'],
};

export function AdminPlacesAndParking({ bundle, mode, onRefresh }: Props) {
  const [search, setSearch] = useState('');
  const [floorId, setFloorId] = useState(bundle.floors[0]?.id ?? '');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState(mode === 'parking' ? 'parking' : PLACE_KINDS[mode][0]);
  const [unit, setUnit] = useState('');
  const [tapX, setTapX] = useState(500);
  const [tapY, setTapY] = useState(350);
  const [zoneCode, setZoneCode] = useState('E');
  const [slotFrom, setSlotFrom] = useState(1);
  const [slotTo, setSlotTo] = useState(50);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const floorMap = bundle.floorMaps.find((fm) => fm.floor_id === floorId);

  if (mode === 'parking') {
    const zones = bundle.parkingZones.filter((z) =>
      z.code.toLowerCase().includes(search.toLowerCase())
    );

    const saveZone = async (e: React.FormEvent) => {
      e.preventDefault();
      setBusy(true);
      setMsg(null);
      try {
        if (editingId) {
          const { error } = await supabase
            .from('parking_zones')
            .update({ floor_id: floorId, code: zoneCode.trim(), slot_from: slotFrom, slot_to: slotTo, x: tapX, y: tapY })
            .eq('id', editingId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('parking_zones').insert({
            mall_id: bundle.mall.id,
            floor_id: floorId,
            code: zoneCode.trim(),
            slot_from: slotFrom,
            slot_to: slotTo,
            x: tapX,
            y: tapY,
          });
          if (error) throw error;
        }
        setEditingId(null);
        setMsg('Parking zone saved.');
        onRefresh();
      } catch (err) {
        setMsg(err instanceof Error ? err.message : 'Error saving zone');
      } finally {
        setBusy(false);
      }
    };

    const deleteZone = async (z: ParkingZone) => {
      if (!window.confirm(`Delete Zone ${z.code}?`)) return;
      await supabase.from('parking_zones').delete().eq('id', z.id);
      onRefresh();
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search parking zones..."
            className="min-h-[44px] flex-1 rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          />
          <select
            value={floorId}
            onChange={(e) => setFloorId(e.target.value)}
            className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          >
            {bundle.floors.map((f) => (
              <option key={f.id} value={f.id}>{f.code} · {f.name}</option>
            ))}
          </select>
        </div>

        <p className="text-[13px] text-muted">Tap the map below to set position ({tapX}, {tapY}):</p>
        <FloorMapCanvas
          floorMap={floorMap}
          places={bundle.places.filter((p) => p.floor_id === floorId)}
          currentFloorId={floorId}
          onMapTap={(x, y) => {
            setTapX(x);
            setTapY(y);
          }}
        />

        <form onSubmit={saveZone} className="grid gap-3 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-4">
          <input
            type="text"
            value={zoneCode}
            onChange={(e) => setZoneCode(e.target.value)}
            placeholder="Zone code (e.g. A)"
            required
            className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          />
          <input
            type="number"
            value={slotFrom}
            onChange={(e) => setSlotFrom(Number(e.target.value))}
            placeholder="Slot from"
            className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          />
          <input
            type="number"
            value={slotTo}
            onChange={(e) => setSlotTo(Number(e.target.value))}
            placeholder="Slot to"
            className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
          >
            <Plus className="h-4 w-4" />
            <span>{editingId ? 'Update' : 'Add zone'}</span>
          </button>
        </form>

        {msg && <p className="text-[13px] text-primary">{msg}</p>}

        <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
          {zones.map((z) => (
            <li key={z.id} className="flex items-center justify-between gap-2 p-3">
              <div>
                <div className="text-[15px] font-semibold">Zone {z.code}</div>
                <div className="text-[13px] text-muted">Slots {z.slot_from}–{z.slot_to} · ({z.x}, {z.y})</div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(z.id);
                    setFloorId(z.floor_id);
                    setZoneCode(z.code);
                    setSlotFrom(z.slot_from);
                    setSlotTo(z.slot_to);
                    setTapX(z.x);
                    setTapY(z.y);
                  }}
                  aria-label={`Edit Zone ${z.code}`}
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:text-text"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void deleteZone(z)}
                  aria-label={`Delete Zone ${z.code}`}
                  className="flex h-11 w-11 items-center justify-center rounded-[12px] text-danger"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const allowedKinds = PLACE_KINDS[mode];
  const filteredPlaces = bundle.places.filter(
    (p) =>
      allowedKinds.includes(p.kind) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) || p.kind.includes(search.toLowerCase()))
  );

  const savePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      if (editingId) {
        const { error } = await supabase
          .from('places')
          .update({ name: name.trim(), kind, floor_id: floorId, unit_number: unit.trim() || null, x: tapX, y: tapY })
          .eq('id', editingId);
        if (error) throw error;
      } else {
        // Also create a nav_node and connect to nearest walkway node on the same floor
        const { data: node, error: nodeErr } = await supabase
          .from('nav_nodes')
          .insert({
            mall_id: bundle.mall.id,
            floor_id: floorId,
            x: tapX,
            y: tapY,
            kind: 'place',
            label: name.trim(),
          })
          .select('id')
          .single();
        if (nodeErr) throw nodeErr;

        const sameFloorNodes = bundle.navNodes.filter((n) => n.floor_id === floorId);
        if (sameFloorNodes.length > 0) {
          let nearestNode = sameFloorNodes[0];
          let bestD = Infinity;
          for (const n of sameFloorNodes) {
            const d = Math.hypot(n.x - tapX, n.y - tapY);
            if (d < bestD) {
              bestD = d;
              nearestNode = n;
            }
          }
          await supabase.from('nav_edges').insert({
            mall_id: bundle.mall.id,
            from_node: node.id,
            to_node: nearestNode.id,
            kind: 'walk',
            distance_m: Math.round(bestD * 0.1 * 10) / 10,
            is_accessible: true,
            is_bidirectional: true,
          });
        }

        const { error } = await supabase.from('places').insert({
          mall_id: bundle.mall.id,
          floor_id: floorId,
          kind,
          name: name.trim(),
          unit_number: unit.trim() || null,
          x: tapX,
          y: tapY,
          node_id: node.id,
          is_accessible: true,
          is_active: true,
        });
        if (error) throw error;
      }
      setEditingId(null);
      setName('');
      setUnit('');
      setMsg('Place saved.');
      onRefresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Error saving place');
    } finally {
      setBusy(false);
    }
  };

  const deletePlace = async (p: Place) => {
    if (!window.confirm(`Delete "${p.name}"?`)) return;
    await supabase.from('places').delete().eq('id', p.id);
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${mode}...`}
          className="min-h-[44px] flex-1 rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <select
          value={floorId}
          onChange={(e) => setFloorId(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        >
          {bundle.floors.map((f) => (
            <option key={f.id} value={f.id}>{f.code} · {f.name}</option>
          ))}
        </select>
      </div>

      <p className="text-[13px] text-muted">Tap the floor map to set coordinates ({tapX}, {tapY}):</p>
      <FloorMapCanvas
        floorMap={floorMap}
        places={bundle.places.filter((p) => p.floor_id === floorId)}
        currentFloorId={floorId}
        onMapTap={(x, y) => {
          setTapX(x);
          setTapY(y);
        }}
      />

      <form onSubmit={savePlace} className="grid gap-3 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-4">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
          required
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        >
          {allowedKinds.map((k) => (
            <option key={k} value={k}>{k.replace('_', ' ')}</option>
          ))}
        </select>
        <input
          type="text"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder="Unit (optional)"
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
        >
          <Plus className="h-4 w-4" />
          <span>{editingId ? 'Update' : 'Add'}</span>
        </button>
      </form>

      {msg && <p className="text-[13px] text-primary">{msg}</p>}

      <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
        {filteredPlaces.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 p-3">
            <div>
              <div className="text-[15px] font-semibold">{p.name}</div>
              <div className="text-[13px] text-muted">
                {p.kind} {p.unit_number ? `· ${p.unit_number}` : ''} · ({p.x}, {p.y})
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => {
                  setEditingId(p.id);
                  setFloorId(p.floor_id);
                  setName(p.name);
                  setKind(p.kind);
                  setUnit(p.unit_number ?? '');
                  setTapX(p.x);
                  setTapY(p.y);
                }}
                aria-label={`Edit ${p.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:text-text"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void deletePlace(p)}
                aria-label={`Delete ${p.name}`}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
