import { create } from 'zustand';

export type PositionSource = 'manual' | 'qr' | 'beacon';

export interface PositionFix {
  mallId: string;
  floorId: string;
  nodeId: string;
  label: string;
  x: number;
  y: number;
  source: PositionSource;
  at: string; // ISO timestamp
}

export interface PositionProvider {
  readonly source: PositionSource;
  isAvailable: () => boolean;
  start: (onFix: (fix: PositionFix) => void) => void;
  stop: () => void;
}

export class ManualPositionProvider implements PositionProvider {
  readonly source = 'manual' as const;
  private onFix: ((fix: PositionFix) => void) | null = null;
  isAvailable() {
    return true;
  }
  start(onFix: (fix: PositionFix) => void) {
    this.onFix = onFix;
  }
  stop() {
    this.onFix = null;
  }
  emit(fix: Omit<PositionFix, 'source' | 'at'>) {
    this.onFix?.({ ...fix, source: 'manual', at: new Date().toISOString() });
  }
}

export class QrPositionProvider implements PositionProvider {
  readonly source = 'qr' as const;
  private onFix: ((fix: PositionFix) => void) | null = null;
  isAvailable() {
    return true;
  }
  start(onFix: (fix: PositionFix) => void) {
    this.onFix = onFix;
  }
  stop() {
    this.onFix = null;
  }
  emit(fix: Omit<PositionFix, 'source' | 'at'>) {
    this.onFix?.({ ...fix, source: 'qr', at: new Date().toISOString() });
  }
}

// Stub for future BLE/UWB beacon support; never shown in UI while isAvailable() is false.
export class BeaconPositionProvider implements PositionProvider {
  readonly source = 'beacon' as const;
  isAvailable() {
    return false;
  }
  start() {}
  stop() {}
}

interface PositionState {
  fix: PositionFix | null;
  setFix: (fix: Omit<PositionFix, 'at'> & { at?: string }) => void;
  clearFix: () => void;
}

export const usePositionStore = create<PositionState>((set) => ({
  fix: null,
  setFix: (fix) =>
    set({
      fix: {
        ...fix,
        at: fix.at ?? new Date().toISOString(),
      },
    }),
  clearFix: () => set({ fix: null }),
}));
