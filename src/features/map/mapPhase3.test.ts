import { describe, expect, it } from 'vitest';
import {
  BeaconPositionProvider,
  ManualPositionProvider,
  QrPositionProvider,
  usePositionStore,
} from '@/features/position/positionStore';
import { sanitizeSvg } from '@/features/map/svgCache';

describe('Phase 3: Position providers and SVG sanitizer', () => {
  it('BeaconPositionProvider is unavailable and Manual/QR providers emit fixes', () => {
    const beacon = new BeaconPositionProvider();
    expect(beacon.isAvailable()).toBe(false);

    const manual = new ManualPositionProvider();
    expect(manual.isAvailable()).toBe(true);
    let capturedSource: string | null = null;
    manual.start((fix) => {
      capturedSource = fix.source;
    });
    manual.emit({
      mallId: 'm1',
      floorId: 'f1',
      nodeId: 'n1',
      label: 'Info Desk',
      x: 100,
      y: 200,
    });
    expect(capturedSource).toBe('manual');

    const qr = new QrPositionProvider();
    qr.start((fix) => {
      usePositionStore.getState().setFix(fix);
    });
    qr.emit({
      mallId: 'm1',
      floorId: 'f1',
      nodeId: 'n2',
      label: 'Atrium QR',
      x: 500,
      y: 220,
    });
    expect(usePositionStore.getState().fix?.source).toBe('qr');
    expect(usePositionStore.getState().fix?.label).toBe('Atrium QR');
  });

  it('sanitizeSvg strips script tags and inline event handlers', () => {
    const dirty = '<svg><script>alert(1)</script><rect onclick="evil()" width="10" height="10" /></svg>';
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toContain('<script>');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('<rect');
  });
});
