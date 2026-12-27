import { create } from 'zustand';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface UserRoleRow {
  role: 'super_admin' | 'mall_admin';
  mall_id: string | null;
}

interface AuthState {
  session: Session | null;
  user: User | null;
  roles: UserRoleRow[];
  isGuest: boolean;
  initialized: boolean;
  initAuth: () => Promise<void>;
  continueAsGuest: () => void;
  signOut: () => Promise<void>;
  isSuperAdmin: () => boolean;
  hasMallAccess: (mallId: string) => boolean;
}

const GUEST_KEY = 'mallmate-guest';

async function fetchRoles(userId: string): Promise<UserRoleRow[]> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role, mall_id')
    .eq('user_id', userId);
  if (error || !data) return [];
  return data as UserRoleRow[];
}

export const useAuthStore = create<AuthState>((set, get) => ({
  session: null,
  user: null,
  roles: [],
  isGuest: typeof localStorage !== 'undefined' ? localStorage.getItem(GUEST_KEY) === '1' : false,
  initialized: false,

  initAuth: async () => {
    const { data } = await supabase.auth.getSession();
    const session = data.session ?? null;
    const user = session?.user ?? null;
    const roles = user ? await fetchRoles(user.id) : [];

    set({
      session,
      user,
      roles,
      isGuest: user ? false : get().isGuest,
      initialized: true,
    });

    supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      const nextUser = nextSession?.user ?? null;
      const nextRoles = nextUser ? await fetchRoles(nextUser.id) : [];
      if (nextUser && typeof localStorage !== 'undefined') {
        localStorage.removeItem(GUEST_KEY);
      }
      set({
        session: nextSession,
        user: nextUser,
        roles: nextRoles,
        isGuest: nextUser ? false : get().isGuest,
      });
    });
  },

  continueAsGuest: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(GUEST_KEY, '1');
    }
    set({ isGuest: true });
  },

  signOut: async () => {
    await supabase.auth.signOut();
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(GUEST_KEY);
    }
    set({ session: null, user: null, roles: [], isGuest: false });
  },

  isSuperAdmin: () => get().roles.some((r) => r.role === 'super_admin' && r.mall_id === null),

  hasMallAccess: (mallId: string) =>
    get().isSuperAdmin() || get().roles.some((r) => r.role === 'mall_admin' && r.mall_id === mallId),
}));
