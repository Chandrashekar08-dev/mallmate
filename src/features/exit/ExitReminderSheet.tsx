import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Car, Check, ChevronDown, ChevronUp, X } from 'lucide-react';
import { buildExitReminderMessage, useExitStore } from '@/features/exit/exitStore';
import { useParkingStore } from '@/features/parking/parkingStore';
import { useAuthStore } from '@/features/auth/authStore';

export function ExitReminderSheet() {
  const { isOpen, session, dismiss } = useExitStore();
  const endParking = useParkingStore((s) => s.endParking);
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [showExplain, setShowExplain] = useState(false);

  if (!isOpen || !session) return null;

  const message = buildExitReminderMessage(session);

  const handleTakeMe = () => {
    dismiss();
    navigate(`/m/${session.mallSlug}/parking`);
  };

  const handleGotCar = async () => {
    await endParking(user?.id ?? null);
    dismiss();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-reminder-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
    >
      <div className="w-full max-w-md rounded-[20px] border border-border bg-surface p-6 shadow-sheet">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-parking">
            <Car className="h-5 w-5" aria-hidden="true" />
            <h2 id="exit-reminder-title" className="text-[17px] font-semibold text-text">
              Exit Reminder
            </h2>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss exit reminder"
            className="flex h-11 w-11 items-center justify-center rounded-[12px] text-muted hover:bg-bg hover:text-text"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-[17px] font-medium leading-snug text-text">{message}</p>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={handleTakeMe}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
          >
            <Car className="h-4 w-4" aria-hidden="true" />
            <span>Take me to my car</span>
          </button>
          <button
            type="button"
            onClick={() => void handleGotCar()}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[12px] border border-primary bg-bg px-4 text-[15px] font-semibold text-primary"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>I&apos;ve got my car</span>
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="flex min-h-[44px] w-full items-center justify-center rounded-[12px] text-[15px] font-medium text-muted hover:text-text"
          >
            Dismiss
          </button>
        </div>

        <div className="mt-4 border-t border-border pt-3">
          <button
            type="button"
            onClick={() => setShowExplain((v) => !v)}
            aria-expanded={showExplain}
            className="flex min-h-[44px] w-full items-center justify-between text-[13px] font-medium text-muted hover:text-text"
          >
            <span>How does MallMate know I&apos;m leaving?</span>
            {showExplain ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
          {showExplain && (
            <p className="mt-1 text-[13px] text-muted">
              GPS is not accurate indoors, and MallMate does not track you. Your position comes
              only from QR codes you scan or locations you choose yourself.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
