import { DEFAULT_HEALTH_UNITS } from './health-entry';
import {
  CLINIC_PIECES,
  clinicFaded,
  clinicFrames,
  clinicHit,
  clinicObjectId,
  clinicRoomDetail,
  clinicUnitLine,
  type ClinicObjectId,
} from './clinic-room';

describe('Clinic room geometry', () => {
  const ids: Array<ClinicObjectId | null> = [null, 'reception', 'weight', 'rhr', 'bp', 'sleep', 'labs', 'checkups'];

  it('picks the front object and fades whatever covers the selection', () => {
    expect(clinicHit({ x: 40, y: 90 })).toBe('reception');
    expect(clinicHit({ x: 280, y: 120 })).toBe('weight');
    expect(clinicHit({ x: 230, y: 110 })).toBe('weight');
    expect(clinicHit({ x: 430, y: 100 })).toBe('rhr');
    expect(clinicHit({ x: 390, y: 140 })).toBe('rhr');
    expect(clinicHit({ x: 60, y: 250 })).toBe('bp');
    expect(clinicHit({ x: 180, y: 230 })).toBe('bp');
    expect(clinicHit({ x: 320, y: 250 })).toBe('sleep');
    expect(clinicHit({ x: 230, y: 230 })).toBe('sleep');
    expect(clinicHit({ x: 540, y: 120 })).toBe('labs');
    expect(clinicHit({ x: 530, y: 100 })).toBe('labs');
    expect(clinicHit({ x: 500, y: 250 })).toBe('checkups');
    expect(clinicHit({ x: 8, y: 8 })).toBeNull();
    expect(clinicFaded('reception').has('weight')).toBeFalse();
    expect(clinicFaded('reception').has('rhr')).toBeFalse();
    expect(clinicFaded('weight').has('rhr')).toBeFalse();
    expect(clinicFaded('weight').has('bp')).toBeFalse();
    expect(clinicFaded('weight').has('sleep')).toBeFalse();
    expect(clinicFaded('bp').has('sleep')).toBeFalse();
    expect(clinicFaded('rhr').has('labs')).toBeFalse();
    expect(clinicFaded('sleep').size).toBe(0);
    expect(clinicFaded('labs').size).toBe(0);
    expect(clinicFaded('checkups').size).toBe(0);
    expect(clinicFaded(null).size).toBe(0);
    expect(clinicFrames().map(frame => frame.id)).toEqual(['reception', 'weight', 'rhr', 'bp', 'sleep', 'labs', 'checkups']);
    expect(CLINIC_PIECES).toHaveSize(7);
  });

  it('keeps object descriptions free of digits and advice', () => {
    for (const id of ids) {
      const detail = clinicRoomDetail(id);
      expect(detail).not.toMatch(/\d/);
      expect(detail).not.toMatch(/normal|healthy|diagnos/i);
    }
    const units = DEFAULT_HEALTH_UNITS;
    expect(clinicUnitLine('weight', units)).toBe('Shown in pounds. Stored in kilograms.');
    expect(clinicUnitLine('weight', { weight: 'kg', distance: 'mi' })).toBe('Shown in kilograms. Stored in kilograms.');
    expect(clinicUnitLine('rhr', units)).toBe('Shown in beats per minute.');
    expect(clinicUnitLine('bp', units)).toContain('millimetres of mercury');
    expect(clinicUnitLine('sleep', units)).toBe('Shown in hours.');
    for (const id of ['weight', 'rhr', 'bp', 'sleep'] as const) {
      expect(clinicUnitLine(id, units)).not.toMatch(/\d|normal|healthy|diagnos/i);
      expect(clinicUnitLine(id, { weight: 'kg', distance: 'km' })).not.toMatch(/\d|normal|healthy|diagnos/i);
    }
    expect(clinicObjectId('weight')).toBe('weight');
    expect(clinicObjectId('labs')).toBe('labs');
    expect(clinicObjectId('checkups')).toBe('checkups');
    expect(clinicObjectId('desk')).toBeNull();
    expect(clinicObjectId(null)).toBeNull();
  });
});
