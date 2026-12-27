import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BrowserQRCodeReader } from '@zxing/browser';
import { Flashlight, ImagePlus, Keyboard, QrCode } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { handleResolvedQr, parseQrInput, resolveQrCode } from '@/features/qr/qrResolver';

export function ScanPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { data: bundle } = useMallBundle(slug);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const processScannedText = async (raw: string) => {
    const code = parseQrInput(raw);
    if (!code) {
      setStatusError('That QR code is not a MallMate location code.');
      return;
    }
    setBusy(true);
    setStatusError(null);
    const resolved = await resolveQrCode(code, bundle);
    setBusy(false);
    if (!resolved) {
      setStatusError(`Code "${code}" was not found or is inactive.`);
      return;
    }
    stopCamera();
    await handleResolvedQr(resolved, bundle, navigate);
  };

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera is unavailable in this browser. Enter a code or upload a photo.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        const track = stream.getVideoTracks()[0];
        const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
        if (caps?.torch) setTorchSupported(true);

        const BarcodeDetectorCtor = (window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: HTMLVideoElement | ImageBitmap) => Promise<{ rawValue: string }[]>;
          };
        }).BarcodeDetector;

        if (BarcodeDetectorCtor) {
          const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          const tick = async () => {
            if (!active || !videoRef.current) return;
            try {
              const results = await detector.detect(videoRef.current);
              if (results.length > 0 && results[0].rawValue) {
                await processScannedText(results[0].rawValue);
                return;
              }
            } catch {
              // ignore frame errors
            }
            timer = window.setTimeout(tick, 350);
          };
          timer = window.setTimeout(tick, 400);
        } else {
          const reader = new BrowserQRCodeReader();
          if (videoRef.current) {
            reader.decodeFromVideoElement(videoRef.current, (result) => {
              if (!active || !result) return;
              void processScannedText(result.getText());
            }).catch(() => {});
          }
        }
      } catch {
        if (active) {
          setCameraError('Camera permission denied or unavailable. Use the options below.');
        }
      }
    };

    void startCamera();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
      stopCamera();
    };
  }, []);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // ignore if unsupported
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    try {
      const url = URL.createObjectURL(file);
      const reader = new BrowserQRCodeReader();
      const result = await reader.decodeFromImageUrl(url);
      URL.revokeObjectURL(url);
      await processScannedText(result.getText());
    } catch {
      setStatusError('Could not read a MallMate QR code from that image.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void processScannedText(manualCode);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight">Scan QR code</h1>
        {torchSupported && (
          <button
            type="button"
            onClick={() => void toggleTorch()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium"
          >
            <Flashlight className="h-4 w-4" aria-hidden="true" />
            <span>{torchOn ? 'Torch on' : 'Torch'}</span>
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-[20px] border border-border bg-surface">
        {cameraError ? (
          <div className="flex h-52 flex-col items-center justify-center p-6 text-center">
            <QrCode className="h-8 w-8 text-muted" aria-hidden="true" />
            <p className="mt-2 text-[15px] text-muted">{cameraError}</p>
          </div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="h-64 w-full bg-black object-cover"
          />
        )}
      </div>

      {statusError && (
        <div role="alert" className="rounded-[12px] border border-danger bg-surface p-3 text-[13px] text-danger">
          {statusError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="rounded-[20px] border border-border bg-surface p-4 space-y-3">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-muted">
          <Keyboard className="h-4 w-4" aria-hidden="true" />
          <span>Enter code instead</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="e.g. PRKB2C924X"
            aria-label="QR code"
            className="min-h-[44px] flex-1 rounded-[12px] border border-border bg-bg px-3 text-[15px] uppercase"
          />
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] rounded-[12px] bg-primary px-4 text-[15px] font-semibold text-primary-fg disabled:opacity-60"
          >
            Go
          </button>
        </div>
      </form>

      <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-border bg-surface px-4 text-[15px] font-medium text-text">
        <ImagePlus className="h-4 w-4 text-primary" aria-hidden="true" />
        <span>Upload a photo of the code</span>
        <input
          type="file"
          accept="image/*"
          onChange={handlePhotoUpload}
          className="sr-only"
        />
      </label>
    </div>
  );
}
