import { useEffect, useState } from 'react';
import { BarChart3, Trash2, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MallBundle } from '@/features/malls/types';

interface DailyRow {
  id: string;
  day: string;
  kind: string;
  place_id: string | null;
  count: number;
}

export function AdminAnalyticsPanel({ bundle }: { bundle: MallBundle }) {
  const [rows, setRows] = useState<DailyRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    supabase
      .from('analytics_daily')
      .select('*')
      .eq('mall_id', bundle.mall.id)
      .order('day', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (active) {
          setRows((data ?? []) as DailyRow[]);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [bundle.mall.id]);

  if (loading) {
    return <div className="h-32 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-[20px] border border-border bg-surface p-8 text-center">
        <BarChart3 className="mx-auto h-8 w-8 text-muted" aria-hidden="true" />
        <p className="mt-2 text-[17px] font-semibold">No data yet</p>
        <p className="mt-1 text-[15px] text-muted">
          Daily counts will appear here after the analytics rollup runs.
        </p>
      </div>
    );
  }

  const placeMap = new Map(bundle.places.map((p) => [p.id, p.name]));

  return (
    <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
      <table className="w-full text-left text-[14px]">
        <thead className="border-b border-border bg-bg text-[12px] uppercase text-muted">
          <tr>
            <th className="p-3">Day</th>
            <th className="p-3">Event</th>
            <th className="p-3">Place</th>
            <th className="p-3 text-right">Count</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="p-3">{r.day}</td>
              <td className="p-3">{r.kind}</td>
              <td className="p-3">{r.place_id ? placeMap.get(r.place_id) ?? 'Place' : 'All'}</td>
              <td className="p-3 text-right font-semibold tabular-nums">{r.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface TeamRow {
  id: string;
  user_id: string;
  role: string;
  mall_id: string | null;
}

export function AdminTeamPanel({ mallId }: { mallId: string }) {
  const [roles, setRoles] = useState<TeamRow[]>([]);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase
      .from('user_roles')
      .select('*')
      .eq('mall_id', mallId);
    setRoles((data ?? []) as TeamRow[]);
  };

  useEffect(() => {
    void load();
  }, [mallId]);

  const assignAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email.trim())
      .maybeSingle();

    if (!profile) {
      setMsg('No user profile found with that email.');
      return;
    }

    const { error } = await supabase.from('user_roles').insert({
      user_id: profile.id,
      role: 'mall_admin',
      mall_id: mallId,
    });
    if (error) {
      setMsg(error.message);
      return;
    }
    setEmail('');
    setMsg('Mall admin assigned.');
    await load();
  };

  const removeRole = async (id: string) => {
    if (!window.confirm('Remove this admin?')) return;
    await supabase.from('user_roles').delete().eq('id', id);
    await load();
  };

  return (
    <div className="space-y-4">
      <form onSubmit={assignAdmin} className="flex gap-2 rounded-[20px] border border-border bg-surface p-4">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Staff email address"
          required
          className="min-h-[44px] flex-1 rounded-[12px] border border-border bg-bg px-3 text-[15px]"
        />
        <button
          type="submit"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
        >
          <UserPlus className="h-4 w-4" />
          <span>Assign</span>
        </button>
      </form>
      {msg && <p className="text-[13px] text-primary">{msg}</p>}

      <ul className="divide-y divide-border rounded-[20px] border border-border bg-surface">
        {roles.length === 0 ? (
          <li className="p-4 text-[15px] text-muted">No mall-specific admins assigned yet.</li>
        ) : (
          roles.map((r) => (
            <li key={r.id} className="flex items-center justify-between p-3">
              <div className="text-[14px]">
                <span className="font-mono">{r.user_id}</span> · <span>{r.role}</span>
              </div>
              <button
                type="button"
                onClick={() => void removeRole(r.id)}
                aria-label="Remove admin"
                className="flex h-11 w-11 items-center justify-center rounded-[12px] text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
