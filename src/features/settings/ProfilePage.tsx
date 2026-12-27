import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Accessibility, Car, LogOut, ShieldCheck, Trash2, User } from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';
import { usePreferencesStore, type VehicleType } from '@/features/settings/preferencesStore';
import { useParkingStore } from '@/features/parking/parkingStore';
import { ThemeToggle } from '@/ui/ThemeToggle';

export function ProfilePage() {
  const { user, isGuest, roles, signOut } = useAuthStore();
  const { accessibleRoutes, setAccessibleRoutes, defaultVehicle, setDefaultVehicle } = usePreferencesStore();
  const endParking = useParkingStore((s) => s.endParking);
  const navigate = useNavigate();
  const [clearedMsg, setClearedMsg] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth', { replace: true });
  };

  const handleDeleteLocalData = async () => {
    await endParking(user?.id ?? null);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('mallmate-accessible-routes');
      localStorage.removeItem('mallmate-default-vehicle');
    }
    setClearedMsg(true);
  };

  return (
    <div className="space-y-4">
      <h1 className="text-[28px] font-semibold tracking-tight">Profile & Settings</h1>

      <section className="rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-border bg-bg text-primary">
            <User className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-semibold">
              {user ? user.email : isGuest ? 'Guest visitor' : 'Not signed in'}
            </div>
            <div className="text-[13px] text-muted">
              {user
                ? roles.length > 0
                  ? `Role: ${roles.map((r) => r.role).join(', ')}`
                  : 'Visitor account'
                : 'Parking is saved on this device only.'}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text hover:border-danger hover:text-danger"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <Link
              to="/auth"
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
            >
              Sign in or create account
            </Link>
          )}
          {roles.length > 0 && (
            <Link
              to="/admin"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-border bg-bg px-4 text-[15px] font-medium text-text hover:border-primary"
            >
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Admin area</span>
            </Link>
          )}
        </div>
      </section>

      <section className="rounded-[20px] border border-border bg-surface p-5 space-y-4">
        <h2 className="text-[17px] font-semibold">Navigation & Parking</h2>

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Accessibility className="h-4 w-4 text-primary" aria-hidden="true" />
            <div>
              <div className="text-[15px] font-medium">Accessible routes</div>
              <div className="text-[13px] text-muted">Avoid stairs and escalators; prefer lifts</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={accessibleRoutes}
            aria-label="Accessible routes"
            onClick={() => setAccessibleRoutes(!accessibleRoutes)}
            className={`min-h-[44px] rounded-[12px] border px-4 text-[13px] font-semibold ${
              accessibleRoutes
                ? 'border-primary bg-primary text-primary-fg'
                : 'border-border bg-bg text-text'
            }`}
          >
            {accessibleRoutes ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="default-vehicle" className="flex items-center gap-2 text-[15px] font-medium">
            <Car className="h-4 w-4 text-parking" aria-hidden="true" />
            <span>Default vehicle</span>
          </label>
          <select
            id="default-vehicle"
            value={defaultVehicle}
            onChange={(e) => setDefaultVehicle(e.target.value as VehicleType)}
            className="min-h-[44px] rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          >
            <option value="car">Car</option>
            <option value="ev">EV</option>
            <option value="motorcycle">Motorcycle</option>
            <option value="scooter">Scooter</option>
            <option value="bicycle">Bicycle</option>
            <option value="other">Other</option>
          </select>
        </div>
      </section>

      <section className="rounded-[20px] border border-border bg-surface p-5 space-y-4">
        <h2 className="text-[17px] font-semibold">Appearance</h2>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-medium text-muted">Theme</span>
          <div>
            <ThemeToggle />
          </div>
        </div>
      </section>

      <section className="rounded-[20px] border border-border bg-surface p-5 space-y-2">
        <h2 className="text-[17px] font-semibold">How location works</h2>
        <p className="text-[15px] text-muted">
          GPS is not accurate indoors. MallMate does not track your position or detect exits
          automatically. Your indoor position is only set when you scan a QR code or choose a
          location yourself.
        </p>
      </section>

      <section className="rounded-[20px] border border-border bg-surface p-5 space-y-2">
        <h2 className="text-[17px] font-semibold">Your data</h2>
        <button
          type="button"
          onClick={() => void handleDeleteLocalData()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[12px] border border-danger bg-bg px-4 text-[15px] font-medium text-danger"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Delete my parking &amp; preferences</span>
        </button>
        {clearedMsg && (
          <p role="status" className="text-[13px] text-primary">
            Local parking session and preferences cleared.
          </p>
        )}
      </section>
    </div>
  );
}
