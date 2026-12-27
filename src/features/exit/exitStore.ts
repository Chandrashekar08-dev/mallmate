import { create } from 'zustand';
import { formatParkingCodeDash, useParkingStore, type LocalParkingSession } from '@/features/parking/parkingStore';
import { recordEvent } from '@/lib/analytics';

export type ExitSignalSource = 'qr' | 'manual' | 'route_arrival';

interface ExitReminderState {
  isOpen: boolean;
  session: LocalParkingSession | null;
  source: ExitSignalSource | null;
  lastRemindedAt: number | null;
  onExitSignal: (source: ExitSignalSource, mallId: string) => boolean;
  dismiss: () => void;
  resetCooldown: () => void;
}

const COOLDOWN_MS = 2 * 60 * 1000;

export function buildExitReminderMessage(session: Pick<LocalParkingSession, 'floorCode' | 'zoneCode' | 'slotLabel'>): string {
  const code = formatParkingCodeDash(session.floorCode, session.zoneCode, session.slotLabel);
  return `You're approaching the mall exit. Don't forget your car parked at ${code}.`;
}

export const useExitStore = create<ExitReminderState>((set, get) => ({
  isOpen: false,
  session: null,
  source: null,
  lastRemindedAt: null,

  onExitSignal: (source, mallId) => {
    const active = useParkingStore.getState().activeSession;
    if (!active || active.mallId !== mallId) {
      return false;
    }

    const now = Date.now();
    const last = get().lastRemindedAt;
    if (last !== null && now - last < COOLDOWN_MS) {
      return false;
    }

    set({
      isOpen: true,
      session: active,
      source,
      lastRemindedAt: now,
    });

    void recordEvent(mallId, 'exit_reminder');

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      new Notification('MallMate Exit Reminder', {
        body: buildExitReminderMessage(active),
      });
    }

    return true;
  },

  dismiss: () => set({ isOpen: false }),
  resetCooldown: () => set({ lastRemindedAt: null }),
}));
