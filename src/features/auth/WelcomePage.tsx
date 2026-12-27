import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, Compass, QrCode } from 'lucide-react';

const ONBOARDING_KEY = 'mallmate-onboarded';

const PANELS = [
  {
    title: 'Find your way inside any mall',
    body: 'Browse interactive floor maps, search stores and washrooms, and get step-by-step walking routes including accessible lift paths.',
    Icon: Compass,
  },
  {
    title: 'Save your parking in seconds',
    body: 'Scan a pillar QR code or pick your floor, zone, and slot. Add a quick photo or note so you never forget where you parked.',
    Icon: Car,
  },
  {
    title: 'Private by design',
    body: 'MallMate never tracks your location indoors. Your position is only set when you scan a QR code or choose a spot yourself.',
    Icon: QrCode,
  },
];

export function hasCompletedOnboarding(): boolean {
  if (typeof localStorage === 'undefined') return true;
  return localStorage.getItem(ONBOARDING_KEY) === '1';
}

export function WelcomePage() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();

  const finish = () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_KEY, '1');
    }
    navigate('/auth', { replace: true });
  };

  const current = PANELS[step];
  const Icon = current.Icon;
  const isLast = step === PANELS.length - 1;

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-bg px-6 py-8 text-text">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={finish}
          className="inline-flex min-h-[44px] items-center px-3 text-[15px] font-medium text-muted hover:text-text"
        >
          Skip
        </button>
      </div>

      <div className="mx-auto flex w-full max-w-md flex-col items-center text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-border bg-surface text-primary">
          <Icon className="h-8 w-8" aria-hidden="true" />
        </div>
        <h1 className="mt-6 text-[28px] font-semibold leading-tight tracking-tight">
          {current.title}
        </h1>
        <p className="mt-3 text-[15px] text-muted">{current.body}</p>
      </div>

      <div className="mx-auto w-full max-w-md space-y-4">
        <div className="flex justify-center gap-2" aria-label={`Step ${step + 1} of ${PANELS.length}`}>
          {PANELS.map((p, idx) => (
            <span
              key={p.title}
              className={`h-2 rounded-full transition-all duration-150 ${
                idx === step ? 'w-6 bg-primary' : 'w-2 bg-border'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => (isLast ? finish() : setStep((s) => s + 1))}
          className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg transition-opacity duration-150 hover:opacity-90"
        >
          {isLast ? 'Get started' : 'Next'}
        </button>
      </div>
    </div>
  );
}
