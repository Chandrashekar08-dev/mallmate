import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Camera, ImagePlus, QrCode, AlertTriangle } from 'lucide-react';
import { useMallBundle } from '@/features/malls/mallQueries';
import { useAuthStore } from '@/features/auth/authStore';
import { usePreferencesStore, type VehicleType } from '@/features/settings/preferencesStore';
import { useParkingStore } from '@/features/parking/parkingStore';
import { blobToDataUrl, processParkingPhoto } from '@/features/parking/photoUtils';
import { recordEvent } from '@/lib/analytics';

const VEHICLES: { value: VehicleType; label: string }[] = [
  { value: 'car', label: 'Car' },
  { value: 'ev', label: 'EV' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'scooter', label: 'Scooter' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'other', label: 'Other' },
];

export function SaveParkingPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { data: bundle, isLoading } = useMallBundle(slug);
  const user = useAuthStore((s) => s.user);
  const defaultVehicle = usePreferencesStore((s) => s.defaultVehicle);
  const { activeSession, saveParking } = useParkingStore();

  const parkingFloors = useMemo(
    () => (bundle?.floors ?? []).filter((f) => f.is_parking),
    [bundle]
  );

  const [floorId, setFloorId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [slotLabel, setSlotLabel] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>(defaultVehicle);
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [saving, setSaving] = useState(false);

  const savedVia = searchParams.get('via') === 'qr' ? 'qr' : 'manual';

  useEffect(() => {
    if (!bundle || parkingFloors.length === 0) return;
    const qFloor = searchParams.get('floor');
    const matchedFloor =
      parkingFloors.find((f) => f.code === qFloor || f.id === qFloor) ?? parkingFloors[0];
    if (!floorId && matchedFloor) {
      setFloorId(matchedFloor.id);
    }
  }, [bundle, parkingFloors, searchParams, floorId]);

  const floorZones = useMemo(
    () => (bundle?.parkingZones ?? []).filter((z) => z.floor_id === floorId),
    [bundle, floorId]
  );

  useEffect(() => {
    if (floorZones.length === 0) return;
    const qZone = searchParams.get('zone');
    const matchedZone = floorZones.find((z) => z.code === qZone || z.id === qZone) ?? floorZones[0];
    if (!zoneId || !floorZones.some((z) => z.id === zoneId)) {
      setZoneId(matchedZone.id);
    }
  }, [floorZones, searchParams, zoneId]);

  useEffect(() => {
    const qSlot = searchParams.get('slot');
    if (qSlot && !slotLabel) setSlotLabel(qSlot);
  }, [searchParams, slotLabel]);

  const selectedFloor = parkingFloors.find((f) => f.id === floorId);
  const selectedZone = floorZones.find((z) => z.id === zoneId);

  const slotRangeWarning = useMemo(() => {
    if (!selectedZone || !slotLabel.trim()) return null;
    const num = Number(slotLabel.trim());
    if (Number.isNaN(num)) return null;
    if (num < selectedZone.slot_from || num > selectedZone.slot_to) {
      return `Zone ${selectedZone.code} normally covers slots ${selectedZone.slot_from}–${selectedZone.slot_to}. You can still save this slot.`;
    }
    return null;
  }, [selectedZone, slotLabel]);

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processParkingPhoto(file);
      const url = await blobToDataUrl(processed);
      setPhotoDataUrl(url);
    } catch {
      setErrorMsg('Could not process that image. Try another JPEG/PNG/WebP photo.');
    }
  };

  const performSave = async () => {
    if (!bundle || !selectedFloor || !selectedZone) return;
    const trimmedSlot = slotLabel.trim().toUpperCase();
    if (!/^[A-Z0-9-]{1,20}$/.test(trimmedSlot)) {
      setErrorMsg('Enter a valid slot number or code (e.g. 124).');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      await saveParking(
        {
          mallId: bundle.mall.id,
          mallSlug: bundle.mall.slug,
          floorId: selectedFloor.id,
          floorCode: selectedFloor.code,
          zoneId: selectedZone.id,
          zoneCode: selectedZone.code,
          slotLabel: trimmedSlot,
          vehicleType,
          note: note.trim(),
          savedVia,
          localPhotoDataUrl: photoDataUrl,
        },
        user?.id ?? null
      );
      void recordEvent(bundle.mall.id, 'parking_save');
      navigate(`/m/${bundle.mall.slug}/parking/saved`, { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save parking');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSession && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    void performSave();
  };

  if (isLoading || !bundle) {
    return <div className="h-64 animate-pulse rounded-[20px] border border-border bg-surface" />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-[22px] font-semibold tracking-tight">Save parking</h1>
        <Link
          to={`/m/${bundle.mall.slug}/scan?intent=parking`}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-border bg-surface px-3 text-[13px] font-medium text-text"
        >
          <QrCode className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Scan QR</span>
        </Link>
      </div>

      {!user && (
        <div className="rounded-[12px] border border-border bg-surface px-4 py-3 text-[13px] text-muted">
          Guest mode: parking is saved on this device.{' '}
          <Link to="/auth" className="font-medium text-primary underline">
            Sign in
          </Link>{' '}
          to back it up.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-[20px] border border-border bg-surface p-5">
        <div>
          <span className="block text-[13px] font-medium text-muted">Floor</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {parkingFloors.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFloorId(f.id)}
                className={`min-h-[44px] min-w-[60px] rounded-[12px] border px-3 text-[15px] font-semibold ${
                  f.id === floorId
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-bg text-text'
                }`}
              >
                {f.code}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[13px] font-medium text-muted">Zone</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {floorZones.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => setZoneId(z.id)}
                className={`min-h-[44px] rounded-[12px] border px-3 text-[15px] font-medium ${
                  z.id === zoneId
                    ? 'border-parking bg-parking text-parking-fg'
                    : 'border-border bg-bg text-text'
                }`}
              >
                Zone {z.code} ({z.slot_from}–{z.slot_to})
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="slot-input" className="block text-[13px] font-medium text-muted">
            Slot / Pillar number
          </label>
          <input
            id="slot-input"
            type="text"
            value={slotLabel}
            onChange={(e) => setSlotLabel(e.target.value)}
            placeholder="e.g. 124"
            required
            className="mt-1 min-h-[48px] w-full rounded-[12px] border border-border bg-bg px-3 text-[17px] font-semibold tabular-nums"
          />
          {slotRangeWarning && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-parking">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{slotRangeWarning}</span>
            </p>
          )}
        </div>

        <div>
          <span className="block text-[13px] font-medium text-muted">Vehicle type</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {VEHICLES.map((v) => (
              <button
                key={v.value}
                type="button"
                onClick={() => setVehicleType(v.value)}
                className={`min-h-[44px] rounded-[12px] border px-2 text-[13px] font-medium ${
                  vehicleType === v.value
                    ? 'border-primary bg-primary text-primary-fg'
                    : 'border-border bg-bg text-text'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[13px] font-medium text-muted">Photo (optional)</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-border bg-bg px-3 text-[13px] font-medium text-text">
              <Camera className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Take photo</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhoto}
                className="sr-only"
              />
            </label>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-border bg-bg px-3 text-[13px] font-medium text-text">
              <ImagePlus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Choose from gallery</span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePhoto}
                className="sr-only"
              />
            </label>
          </div>
          {photoDataUrl && (
            <div className="mt-2 flex items-center gap-3">
              <img
                src={photoDataUrl}
                alt="Parking spot preview"
                className="h-20 w-20 rounded-[12px] border border-border object-cover"
              />
              <button
                type="button"
                onClick={() => setPhotoDataUrl(null)}
                className="min-h-[44px] text-[13px] font-medium text-danger hover:underline"
              >
                Remove photo
              </button>
            </div>
          )}
        </div>

        <div>
          <label htmlFor="parking-note" className="block text-[13px] font-medium text-muted">
            Note (optional)
          </label>
          <input
            id="parking-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            placeholder="e.g. Near Lift 2 pillar"
            className="mt-1 min-h-[44px] w-full rounded-[12px] border border-border bg-bg px-3 text-[15px]"
          />
        </div>

        {errorMsg && (
          <div role="alert" className="rounded-[12px] border border-danger bg-bg p-3 text-[13px] text-danger">
            {errorMsg}
          </div>
        )}

        {confirmReplace && activeSession && (
          <div role="alert" className="rounded-[12px] border border-parking bg-bg p-4 space-y-2">
            <p className="text-[15px] font-medium">
              Replace your active parking at {activeSession.floorCode} · Zone {activeSession.zoneCode} · Slot {activeSession.slotLabel}?
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void performSave()}
                disabled={saving}
                className="min-h-[44px] flex-1 rounded-[12px] bg-parking px-3 text-[15px] font-semibold text-parking-fg"
              >
                Yes, replace
              </button>
              <button
                type="button"
                onClick={() => setConfirmReplace(false)}
                className="min-h-[44px] rounded-[12px] border border-border bg-surface px-3 text-[15px] font-medium"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!confirmReplace && (
          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center rounded-[12px] bg-parking px-4 text-[15px] font-semibold text-parking-fg disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save parking spot'}
          </button>
        )}
      </form>
    </div>
  );
}
