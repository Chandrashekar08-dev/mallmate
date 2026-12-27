import { Car, Home, Map, MessageSquare, User } from 'lucide-react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';

const DEFAULT_MALL_SLUG = 'orchid-central-demo';

export function AppShell() {
  const { slug } = useParams<{ slug?: string }>();
  const mallSlug = slug || DEFAULT_MALL_SLUG;

  const tabs = [
    { to: slug ? `/m/${mallSlug}` : '/malls', label: 'Home', Icon: Home, end: true },
    { to: `/m/${mallSlug}/map`, label: 'Map', Icon: Map, end: false },
    { to: `/m/${mallSlug}/parking`, label: 'Parking', Icon: Car, end: false },
    { to: `/m/${mallSlug}/assistant`, label: 'Assistant', Icon: MessageSquare, end: false },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-text">
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface px-4">
        <Link
          to="/malls"
          className="inline-flex min-h-[44px] items-center gap-2 text-[17px] font-semibold tracking-tight text-text"
        >
          <span>MallMate</span>
        </Link>
        <Link
          to="/profile"
          aria-label="Profile and settings"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[12px] text-muted transition-colors duration-150 hover:bg-bg hover:text-text"
        >
          <User className="h-5 w-5" aria-hidden="true" />
        </Link>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-24 pt-4">
        <Outlet />
      </main>

      <nav
        aria-label="Main navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {tabs.map(({ to, label, Icon, end }) => (
            <NavLink
              key={label}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex min-h-[56px] flex-col items-center justify-center gap-1 text-[13px] font-medium transition-colors duration-150 ${
                  isActive ? 'text-primary' : 'text-muted hover:text-text'
                }`
              }
            >
              <Icon className="h-5 w-5" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
