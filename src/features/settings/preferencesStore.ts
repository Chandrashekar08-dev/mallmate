import { create } from 'zustand';

export type VehicleType = 'car' | 'motorcycle' | 'scooter' | 'bicycle' | 'ev' | 'other';

interface PreferencesState {
  accessibleRoutes: boolean;
  defaultVehicle: VehicleType;
  setAccessibleRoutes: (val: boolean) => void;
  setDefaultVehicle: (val: VehicleType) => void;
}

const ACCESSIBLE_KEY = 'mallmate-accessible-routes';
const VEHICLE_KEY = 'mallmate-default-vehicle';

function readBool(key: string, fallback: boolean): boolean {
  if (typeof localStorage === 'undefined') return fallback;
  const v = localStorage.getItem(key);
  if (v === '1') return true;
  if (v === '0') return false;
  return fallback;
}

function readVehicle(): VehicleType {
  if (typeof localStorage === 'undefined') return 'car';
  const v = localStorage.getItem(VEHICLE_KEY);
  if (v === 'car' || v === 'motorcycle' || v === 'scooter' || v === 'bicycle' || v === 'ev' || v === 'other') {
    return v;
  }
  return 'car';
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  accessibleRoutes: readBool(ACCESSIBLE_KEY, false),
  defaultVehicle: readVehicle(),
  setAccessibleRoutes: (val) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ACCESSIBLE_KEY, val ? '1' : '0');
    }
    set({ accessibleRoutes: val });
  },
  setDefaultVehicle: (val) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VEHICLE_KEY, val);
    }
    set({ defaultVehicle: val });
  },
}));
