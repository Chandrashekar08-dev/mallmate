import { describe, expect, it, vi } from 'vitest';
import {
  formatParkingCode,
  formatParkingCodeDash,
  useParkingStore,
} from '@/features/parking/parkingStore';

vi.mock('idb-keyval', () => {
  const mem = new Map<string, unknown>();
  return {
    get: async (k: string) => mem.get(k),
    set: async (k: string, v: unknown) => {
      mem.set(k, v);
    },
    del: async (k: string) => {
      mem.delete(k);
    },
  };
});

describe('Phase 5: Parking formatting and session lifecycle', () => {
  it('formats parking code consistently', () => {
    expect(formatParkingCode('B2', 'C', '124')).toBe('B2 · Zone C · Slot 124');
    expect(formatParkingCodeDash('B2', 'C', '124')).toBe('B2 – Zone C – Slot 124');
  });

  it('replaces active session and leaves only one active session, then ends it cleanly', async () => {
    const store = useParkingStore.getState();

    const first = await store.saveParking(
      {
        mallId: 'm1',
        mallSlug: 'orchid-central-demo',
        floorId: 'f1',
        floorCode: 'B1',
        zoneId: 'z1',
        zoneCode: 'A',
        slotLabel: '012',
        vehicleType: 'car',
        note: '',
        savedVia: 'manual',
        localPhotoDataUrl: null,
      },
      null
    );
    expect(useParkingStore.getState().activeSession?.id).toBe(first.id);

    const second = await store.saveParking(
      {
        mallId: 'm1',
        mallSlug: 'orchid-central-demo',
        floorId: 'f2',
        floorCode: 'B2',
        zoneId: 'z2',
        zoneCode: 'C',
        slotLabel: '124',
        vehicleType: 'car',
        note: 'Near Lift 2',
        savedVia: 'qr',
        localPhotoDataUrl: null,
      },
      null
    );
    expect(useParkingStore.getState().activeSession?.id).toBe(second.id);
    expect(useParkingStore.getState().activeSession?.slotLabel).toBe('124');

    await store.endParking(null);
    expect(useParkingStore.getState().activeSession).toBeNull();
  });
});
