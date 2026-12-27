import { create } from 'zustand';
import { del, get, set } from 'idb-keyval';
import { supabase } from '@/lib/supabase';
import type { VehicleType } from '@/features/settings/preferencesStore';

export interface LocalParkingSession {
  id: string;
  mallId: string;
  mallSlug: string;
  floorId: string;
  floorCode: string;
  zoneId: string | null;
  zoneCode: string;
  slotLabel: string;
  vehicleType: VehicleType;
  note: string;
  savedVia: 'manual' | 'qr';
  startedAt: string;
  photoPath: string | null;
  localPhotoDataUrl: string | null;
  syncStatus: 'synced' | 'pending' | 'guest_local';
}

export interface ParkingOutboxItem {
  type: 'upsert' | 'end';
  sessionId: string;
  userId: string;
  payload?: Omit<LocalParkingSession, 'localPhotoDataUrl' | 'syncStatus'>;
  photoDataUrl?: string | null;
  photoPath?: string | null;
}

const SESSION_KEY = 'mallmate:active-parking';
const OUTBOX_KEY = 'mallmate:parking-outbox';

const hasIdb = () => typeof indexedDB !== 'undefined';
async function idbGet<T>(key: string): Promise<T | undefined> {
  if (!hasIdb()) return undefined;
  return get<T>(key);
}
async function idbSet(key: string, val: unknown): Promise<void> {
  if (!hasIdb()) return;
  await set(key, val);
}
async function idbDel(key: string): Promise<void> {
  if (!hasIdb()) return;
  await del(key);
}

export function formatParkingCode(floorCode: string, zoneCode: string, slotLabel: string): string {
  return `${floorCode} · Zone ${zoneCode} · Slot ${slotLabel}`;
}

export function formatParkingCodeDash(floorCode: string, zoneCode: string, slotLabel: string): string {
  return `${floorCode} – Zone ${zoneCode} – Slot ${slotLabel}`;
}

interface ParkingState {
  activeSession: LocalParkingSession | null;
  outboxCount: number;
  initialized: boolean;
  loadParking: (userId: string | null) => Promise<void>;
  saveParking: (
    session: Omit<LocalParkingSession, 'id' | 'startedAt' | 'syncStatus' | 'photoPath'>,
    userId: string | null
  ) => Promise<LocalParkingSession>;
  endParking: (userId: string | null) => Promise<void>;
  flushOutbox: (userId: string) => Promise<void>;
  migrateGuestToAccount: (userId: string) => Promise<void>;
}

async function syncUpsertToSupabase(
  session: LocalParkingSession,
  userId: string
): Promise<{ ok: boolean; photoPath: string | null }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, photoPath: session.photoPath };
  }

  let photoPath = session.photoPath;
  if (session.localPhotoDataUrl && !photoPath) {
    try {
      const res = await fetch(session.localPhotoDataUrl);
      const blob = await res.blob();
      const targetPath = `${userId}/${session.id}.jpg`;
      const { error: upErr } = await supabase.storage
        .from('parking-photos')
        .upload(targetPath, blob, { contentType: 'image/jpeg', upsert: true });
      if (!upErr) {
        photoPath = targetPath;
      }
    } catch {
      // Will retry in outbox
    }
  }

  // End any previous active sessions for this user first (enforces one active session)
  await supabase
    .from('parking_sessions')
    .update({ status: 'ended', ended_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('status', 'active')
    .neq('id', session.id);

  const { error } = await supabase.from('parking_sessions').upsert({
    id: session.id,
    user_id: userId,
    mall_id: session.mallId,
    floor_id: session.floorId,
    zone_id: session.zoneId,
    slot_label: session.slotLabel,
    vehicle_type: session.vehicleType,
    photo_path: photoPath,
    note: session.note || null,
    saved_via: session.savedVia,
    status: 'active',
    started_at: session.startedAt,
  });

  return { ok: !error, photoPath };
}

export const useParkingStore = create<ParkingState>((setState, getState) => ({
  activeSession: null,
  outboxCount: 0,
  initialized: false,

  loadParking: async (userId) => {
    const local = (await idbGet<LocalParkingSession>(SESSION_KEY)) ?? null;
    const outbox = (await idbGet<ParkingOutboxItem[]>(OUTBOX_KEY)) ?? [];
    setState({ activeSession: local, outboxCount: outbox.length, initialized: true });

    if (userId && typeof navigator !== 'undefined' && navigator.onLine) {
      await getState().flushOutbox(userId);

      // Fetch active session from Supabase if none locally
      if (!local) {
        const { data } = await supabase
          .from('parking_sessions')
          .select('*, floors(code), parking_zones(code), malls(slug)')
          .eq('user_id', userId)
          .eq('status', 'active')
          .maybeSingle();

        if (data) {
          const remote: LocalParkingSession = {
            id: data.id,
            mallId: data.mall_id,
            mallSlug: (data.malls as { slug?: string } | null)?.slug ?? 'orchid-central-demo',
            floorId: data.floor_id,
            floorCode: (data.floors as { code?: string } | null)?.code ?? '',
            zoneId: data.zone_id,
            zoneCode: (data.parking_zones as { code?: string } | null)?.code ?? '',
            slotLabel: data.slot_label,
            vehicleType: data.vehicle_type,
            note: data.note ?? '',
            savedVia: data.saved_via,
            startedAt: data.started_at,
            photoPath: data.photo_path,
            localPhotoDataUrl: null,
            syncStatus: 'synced',
          };
          await idbSet(SESSION_KEY, remote);
          setState({ activeSession: remote });
        }
      }
    }
  },

  saveParking: async (input, userId) => {
    const id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const session: LocalParkingSession = {
      ...input,
      id,
      startedAt: new Date().toISOString(),
      photoPath: null,
      syncStatus: userId ? 'pending' : 'guest_local',
    };

    // Write to IndexedDB first
    await idbSet(SESSION_KEY, session);
    setState({ activeSession: session });

    if (userId) {
      const { ok, photoPath } = await syncUpsertToSupabase(session, userId);
      if (ok) {
        const synced: LocalParkingSession = { ...session, photoPath, syncStatus: 'synced' };
        await idbSet(SESSION_KEY, synced);
        setState({ activeSession: synced });
        return synced;
      } else {
        const outbox = (await idbGet<ParkingOutboxItem[]>(OUTBOX_KEY)) ?? [];
        outbox.push({
          type: 'upsert',
          sessionId: session.id,
          userId,
          payload: { ...session },
          photoDataUrl: session.localPhotoDataUrl,
        });
        await idbSet(OUTBOX_KEY, outbox);
        setState({ outboxCount: outbox.length });
      }
    }

    return session;
  },

  endParking: async (userId) => {
    const current = getState().activeSession;
    await idbDel(SESSION_KEY);
    setState({ activeSession: null });

    if (!current || !userId) return;

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      if (current.photoPath) {
        await supabase.storage.from('parking-photos').remove([current.photoPath]);
      }
      await supabase.rpc('end_parking_session', { p_session_id: current.id });
    } else {
      const outbox = (await idbGet<ParkingOutboxItem[]>(OUTBOX_KEY)) ?? [];
      outbox.push({
        type: 'end',
        sessionId: current.id,
        userId,
        photoPath: current.photoPath,
      });
      await idbSet(OUTBOX_KEY, outbox);
      setState({ outboxCount: outbox.length });
    }
  },

  flushOutbox: async (userId) => {
    const outbox = (await idbGet<ParkingOutboxItem[]>(OUTBOX_KEY)) ?? [];
    if (outbox.length === 0) return;

    const remaining: ParkingOutboxItem[] = [];
    for (const item of outbox) {
      if (item.userId !== userId) {
        remaining.push(item);
        continue;
      }
      if (item.type === 'upsert' && item.payload) {
        const full: LocalParkingSession = {
          ...item.payload,
          localPhotoDataUrl: item.photoDataUrl ?? null,
          syncStatus: 'pending',
        };
        const { ok, photoPath } = await syncUpsertToSupabase(full, userId);
        if (ok) {
          const current = getState().activeSession;
          if (current && current.id === full.id) {
            const updated: LocalParkingSession = { ...current, photoPath, syncStatus: 'synced' };
            await idbSet(SESSION_KEY, updated);
            setState({ activeSession: updated });
          }
        } else {
          remaining.push(item);
        }
      } else if (item.type === 'end') {
        if (item.photoPath) {
          await supabase.storage.from('parking-photos').remove([item.photoPath]);
        }
        const { error } = await supabase.rpc('end_parking_session', { p_session_id: item.sessionId });
        if (error) remaining.push(item);
      }
    }

    await idbSet(OUTBOX_KEY, remaining);
    setState({ outboxCount: remaining.length });
  },

  migrateGuestToAccount: async (userId) => {
    const current = getState().activeSession;
    if (!current || current.syncStatus !== 'guest_local') return;
    const { ok, photoPath } = await syncUpsertToSupabase(current, userId);
    if (ok) {
      const updated: LocalParkingSession = { ...current, photoPath, syncStatus: 'synced' };
      await idbSet(SESSION_KEY, updated);
      setState({ activeSession: updated });
    }
  },
}));
