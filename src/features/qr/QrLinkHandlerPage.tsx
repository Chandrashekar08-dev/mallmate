import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { handleResolvedQr, resolveQrCode } from '@/features/qr/qrResolver';

export function QrLinkHandlerPage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!code) {
      setError('Invalid QR link.');
      return;
    }
    resolveQrCode(code).then(async (resolved) => {
      if (!active) return;
      if (!resolved) {
        setError(`QR code "${code}" could not be found.`);
        return;
      }
      await handleResolvedQr(resolved, undefined, navigate);
    });
    return () => {
      active = false;
    };
  }, [code, navigate]);

  if (error) {
    return (
      <div className="mx-auto max-w-md p-6">
        <div role="alert" className="rounded-[20px] border border-danger bg-surface p-6 text-center">
          <h1 className="text-[22px] font-semibold">QR not recognized</h1>
          <p className="mt-2 text-[15px] text-muted">{error}</p>
          <Link
            to="/malls"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg"
          >
            Choose a mall
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6 text-[15px] text-muted">
      Opening location...
    </div>
  );
}
