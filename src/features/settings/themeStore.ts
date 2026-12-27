import { create } from 'zustand';

export type ThemePreference = 'system' | 'light' | 'dark';

interface ThemeState {
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  setTheme: (preference: ThemePreference) => void;
  initTheme: () => void;
}

const STORAGE_KEY = 'mallmate-theme';

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDom(resolved: 'light' | 'dark') {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (resolved === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', resolved === 'dark' ? '#0E1113' : '#F7F7F5');
  }
}

function readStoredPreference(): ThemePreference {
  if (typeof localStorage === 'undefined') return 'system';
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return 'system';
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  resolved: 'light',
  setTheme: (preference) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, preference);
    }
    const resolved = preference === 'system' ? getSystemTheme() : preference;
    applyThemeToDom(resolved);
    set({ preference, resolved });
  },
  initTheme: () => {
    const preference = readStoredPreference();
    const resolved = preference === 'system' ? getSystemTheme() : preference;
    applyThemeToDom(resolved);
    set({ preference, resolved });

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => {
        if (get().preference === 'system') {
          const next = getSystemTheme();
          applyThemeToDom(next);
          set({ resolved: next });
        }
      };
      mq.addEventListener('change', onChange);
    }
  },
}));
