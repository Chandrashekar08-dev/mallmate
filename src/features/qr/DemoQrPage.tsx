import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { handleResolvedQr, resolveQrCode } from '@/features/qr/qrResolver';

export function DemoQrPage() {
  const { data: bundle, isLoading } = useMallBundle('orchid-central-demo');
  const navigate = useNavigate();
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;

  useEffect(() => {
    if (!bundle) return;
    let active = true;
    const generate = async () => {
      const entries: [string, string][] = [];
      for (const q of bundle.qrLocations) {
        const url = `${appUrl}/q/${q.code}`;
        const dataUrl = await QRCode.toDataURL(url, { width: 160, margin: 1 });
        entries.push([q.code, dataUrl]);
      }
      if (active) setQrDataUrls(Object.fromEntries(entries));
    };
    void generate();
    return () => {
      active = false;
    };
  }, [bundle, appUrl]);

  const simulateScan = async (code: string) => {
    setBusyCode(code);
    const resolved = await resolveQrCode(code, bundle);
    setBusyCode(null);
    if (resolved) {
      await handleResolvedQr(resolved, bundle, navigate);
    }
  };

  if (isLoading || !bundle) {
    return <div className="h-64 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-semibold tracking-tight">Demo QR Tools</h1>
          <span className="rounded-[8px] border border-border bg-surface px-2 py-0.5 text-[13px] font-medium text-muted">
            Demo data
          </span>
        </div>
        <p className="mt-1 text-[15px] text-muted">
          Software alternative for physical mall QR signs. Scan with your phone or tap Simulate scan.
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {bundle.qrLocations.map((q) => (
          <li
            key={q.id}
            className="flex flex-col justify-between rounded-[20px] border border-border bg-surface p-4"
          >
            <div className="flex items-start gap-3">
              {qrDataUrls[q.code] ? (
                <img
                  src={qrDataUrls[q.code]}
                  alt={`QR code for ${q.label}`}
                  className="h-20 w-20 rounded-[8px] border border-border bg-white p-1"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-[8px] border border-border bg-bg">
                  <QrCode className="h-6 w-6 text-muted" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-text">{q.label}</div>
                <div className="mt-0.5 text-[13px] text-muted capitalize">{q.kind.replace('_', ' ')}</div>
                <div className="mt-1 font-mono text-[12px] text-muted">{q.code}</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void simulateScan(q.code)}
              disabled={busyCode === q.code}
              className="mt-3 min-h-[44px] w-full rounded-[12px] bg-primary px-3 text-[13px] font-semibold text-primary-fg disabled:opacity-60"
            >
              {busyCode === q.code ? 'Resolving...' : 'Simulate scan'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
