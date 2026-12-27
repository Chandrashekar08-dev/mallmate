import { useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Download, Printer, Plus, Trash2, AlertTriangle } from 'lucide-react';
import type { MallBundle, QrLocation } from '@/features/malls/types';
import { FloorMapCanvas } from '@/features/map/FloorMapCanvas';
import { checkNavigationGraph, type GraphCheckReport } from '@/features/admin/graphCheck';
import { supabase } from '@/lib/supabase';

const QR_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomQrCode(): string {
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += QR_ALPHABET[Math.floor(Math.random() * QR_ALPHABET.length)];
  }
  return out;
}

export function AdminQrPanel({ bundle, onRefresh }: { bundle: MallBundle; onRefresh: () => void }) {
  const [search, setSearch] = useState('');
  const [label, setLabel] = useState('');
  const [kind, setKind] = useState<QrLocation['kind']>('locator');
  const [floorId, setFloorId] = useState(bundle.floors[0]?.id ?? '');
  const [busy, setBusy] = useState(false);

  const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;

  const createQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    setBusy(true);
    const code = randomQrCode();
    await supabase.from('qr_locations').insert({
      mall_id: bundle.mall.id,
      code,
      kind,
      label: label.trim(),
      floor_id: floorId,
      is_active: true,
    });
    setLabel('');
    setBusy(false);
    onRefresh();
  };

  const downloadPng = async (q: QrLocation) => {
    const dataUrl = await QRCode.toDataURL(`${appUrl}/q/${q.code}`, { width: 400, margin: 2 });
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${q.code}.png`;
    a.click();
  };

  const deleteQr = async (q: QrLocation) => {
    if (!window.confirm(`Delete QR "${q.label}" (${q.code})?`)) return;
    await supabase.from('qr_locations').delete().eq('id', q.id);
    onRefresh();
  };

  const filtered = bundle.qrLocations.filter(
    (q) =>
      q.label.toLowerCase().includes(search.toLowerCase()) ||
      q.code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search QR codes..."
          className="min-h-[44px] flex-1 rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium"
        >
          <Printer className="h-4 w-4" />
          <span>Print sheet</span>
        </button>
      </div>

      <form onSubmit={createQr} className="grid gap-2 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-4">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="QR Label"
          required
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as QrLocation['kind'])}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        >
          <option value="locator">Locator</option>
          <option value="parking_zone">Parking Zone</option>
          <option value="parking_slot">Parking Slot</option>
          <option value="entrance">Entrance</option>
          <option value="exit">Exit</option>
        </select>
        <select
          value={floorId}
          onChange={(e) => setFloorId(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        >
          {bundle.floors.map((f) => (
            <option key={f.id} value={f.id}>{f.code}</option>
          ))}
        </select>
        <button
          type="submit"
          disabled={busy}
          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
        >
          <Plus className="h-4 w-4" />
          <span>Create QR</span>
        </button>
      </form>

      <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
        {filtered.map((q) => (
          <li key={q.id} className="flex items-center justify-between gap-2 p-3">
            <div>
              <div className="text-[15px] font-semibold">{q.label}</div>
              <div className="font-mono text-[13px] text-muted">{q.code} · {q.kind}</div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => void downloadPng(q)}
                aria-label={`Download PNG for ${q.code}`}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] text-primary"
              >
                <Download className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => void deleteQr(q)}
                aria-label={`Delete ${q.code}`}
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

export function AdminGraphPanel({ bundle, onRefresh }: { bundle: MallBundle; onRefresh: () => void }) {
  const [floorId, setFloorId] = useState(bundle.floors[0]?.id ?? '');
  const [fromNode, setFromNode] = useState('');
  const [toNode, setToNode] = useState('');
  const [edgeKind, setEdgeKind] = useState<'walk' | 'elevator' | 'escalator' | 'stairs' | 'ramp'>('walk');
  const [isAccessible, setIsAccessible] = useState(true);
  const [report, setReport] = useState<GraphCheckReport | null>(null);

  const floorMap = bundle.floorMaps.find((fm) => fm.floor_id === floorId);

  const handleTapAddNode = async (x: number, y: number) => {
    await supabase.from('nav_nodes').insert({
      mall_id: bundle.mall.id,
      floor_id: floorId,
      x,
      y,
      kind: 'walkway',
      label: `Node (${x},${y})`,
    });
    onRefresh();
  };

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromNode || !toNode || fromNode === toNode) return;
    const n1 = bundle.navNodes.find((n) => n.id === fromNode);
    const n2 = bundle.navNodes.find((n) => n.id === toNode);
    const dist = n1 && n2 ? Math.round(Math.hypot(n2.x - n1.x, n2.y - n1.y) * 0.1 * 10) / 10 : 5;
    await supabase.from('nav_edges').insert({
      mall_id: bundle.mall.id,
      from_node: fromNode,
      to_node: toNode,
      kind: edgeKind,
      distance_m: dist,
      is_accessible: isAccessible,
      is_bidirectional: edgeKind !== 'escalator',
    });
    onRefresh();
  };

  const runCheck = () => {
    setReport(checkNavigationGraph(bundle.floors, bundle.places, bundle.navNodes, bundle.navEdges));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select
          value={floorId}
          onChange={(e) => setFloorId(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        >
          {bundle.floors.map((f) => (
            <option key={f.id} value={f.id}>{f.code} · {f.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={runCheck}
          className="min-h-[44px] rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
        >
          Check graph
        </button>
      </div>

      {report && (
        <div
          role="status"
          className={`rounded-[16px] border p-4 text-[14px] ${
            report.ok ? 'border-primary bg-surface' : 'border-danger bg-surface'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {report.ok ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>All {report.totalPlaces} places &amp; all floors reachable (including accessible mode).</span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-4 w-4 text-danger" />
                <span>Graph issues detected</span>
              </>
            )}
          </div>
          {report.unreachablePlaces.length > 0 && (
            <p className="mt-1 text-danger">Unreachable places: {report.unreachablePlaces.join(', ')}</p>
          )}
          {report.unreachableAccessibleFloors.length > 0 && (
            <p className="mt-1 text-danger">Unreachable accessible floors: {report.unreachableAccessibleFloors.join(', ')}</p>
          )}
        </div>
      )}

      <p className="text-[13px] text-muted">
        Tap the map to add a walkway node ({bundle.navNodes.length} nodes, {bundle.navEdges.length} edges):
      </p>
      <FloorMapCanvas
        floorMap={floorMap}
        places={bundle.places.filter((p) => p.floor_id === floorId)}
        currentFloorId={floorId}
        onMapTap={(x, y) => void handleTapAddNode(x, y)}
      />

      <form onSubmit={handleConnect} className="grid gap-2 rounded-[20px] border border-border bg-surface p-4 sm:grid-cols-5">
        <select
          value={fromNode}
          onChange={(e) => setFromNode(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-2 text-[13px]"
        >
          <option value="">From node...</option>
          {bundle.navNodes.map((n) => (
            <option key={`fn-${n.id}`} value={n.id}>{n.label || n.id.slice(0, 8)}</option>
          ))}
        </select>
        <select
          value={toNode}
          onChange={(e) => setToNode(e.target.value)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-2 text-[13px]"
        >
          <option value="">To node...</option>
          {bundle.navNodes.map((n) => (
            <option key={`tn-${n.id}`} value={n.id}>{n.label || n.id.slice(0, 8)}</option>
          ))}
        </select>
        <select
          value={edgeKind}
          onChange={(e) => setEdgeKind(e.target.value as typeof edgeKind)}
          className="min-h-[44px] rounded-[12px] border border-border bg-bg px-2 text-[13px]"
        >
          <option value="walk">Walk</option>
          <option value="elevator">Elevator</option>
          <option value="escalator">Escalator</option>
          <option value="stairs">Stairs</option>
          <option value="ramp">Ramp</option>
        </select>
        <label className="flex min-h-[44px] items-center gap-2 px-2 text-[13px]">
          <input
            type="checkbox"
            checked={isAccessible}
            onChange={(e) => setIsAccessible(e.target.checked)}
          />
          <span>Accessible</span>
        </label>
        <button
          type="submit"
          className="min-h-[44px] rounded-[12px] bg-primary px-3 text-[13px] font-semibold text-primary-fg"
        >
          Connect
        </button>
      </form>
    </div>
  );
}
