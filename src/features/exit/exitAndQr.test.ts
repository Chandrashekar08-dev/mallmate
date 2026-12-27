import { beforeEach, describe, expect, it } from 'vitest';
import { buildExitReminderMessage, useExitStore } from '@/features/exit/exitStore';
import { useParkingStore } from '@/features/parking/parkingStore';
import { parseQrInput } from '@/features/qr/qrResolver';

describe('Phase 6: QR parser and Exit Reminder', () => {
  beforeEach(async () => {
    useExitStore.getState().dismiss();
    useExitStore.getState().resetCooldown();
    await useParkingStore.getState().endParking(null);
  });

  it('parseQrInput extracts 10-char A-Z2-9 codes from URLs or bare strings', () => {
    expect(parseQrInput('PRKB2C924X')).toBe('PRKB2C924X');
    expect(parseQrInput('https://mallmate.app/q/PRKB2C924X')).toBe('PRKB2C924X');
    expect(parseQrInput('https://mallmate.app/q/extgnorth2')).toBe('EXTGNORTH2');
    expect(parseQrInput('https://example.com/other')).toBeNull();
    expect(parseQrInput('TOO-SHORT')).toBeNull();
  });

  it('onExitSignal does nothing when no active session exists', () => {
    const opened = useExitStore.getState().onExitSignal('qr', 'mall-1');
    expect(opened).toBe(false);
    expect(useExitStore.getState().isOpen).toBe(false);
  });

  it('onExitSignal opens with exact sentence when active session exists and respects 2-minute cooldown', async () => {
    await useParkingStore.getState().saveParking(
      {
        mallId: 'mall-1',
        mallSlug: 'orchid-central-demo',
        floorId: 'f-b2',
        floorCode: 'B2',
        zoneId: 'z-c',
        zoneCode: 'C',
        slotLabel: '124',
        vehicleType: 'car',
        note: '',
        savedVia: 'qr',
        localPhotoDataUrl: null,
      },
      null
    );

    const opened = useExitStore.getState().onExitSignal('qr', 'mall-1');
    expect(opened).toBe(true);
    expect(useExitStore.getState().isOpen).toBe(true);

    const session = useExitStore.getState().session!;
    expect(buildExitReminderMessage(session)).toBe(
      "You're approaching the mall exit. Don't forget your car parked at B2 – Zone C – Slot 124."
    );

    // Second signal within 2 minutes should be suppressed
    useExitStore.getState().dismiss();
    const openedAgain = useExitStore.getState().onExitSignal('manual', 'mall-1');
    expect(openedAgain).toBe(false);
  });
});
