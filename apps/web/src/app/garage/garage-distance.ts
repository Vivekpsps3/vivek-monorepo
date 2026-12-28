/** Canonical millimetres. Comparisons use these integers, never a rounded label. */
export type GarageDistanceUnit = 'mi' | 'km';
export const MM_PER_MI = 1_609_344;
export const MM_PER_KM = 1_000_000;
export const GARAGE_GAUGE_MAX = '9999999.999';

const GAUGE_RE = /^(?:0|[1-9]\d{0,6})(?:\.\d{1,3})?$/;

export interface GarageGauge {
  value: string;
  unit: GarageDistanceUnit;
  millimetres: number;
}

export function millimetresPerUnit(unit: GarageDistanceUnit): number {
  return unit === 'mi' ? MM_PER_MI : MM_PER_KM;
}

export function parseGaugeInput(raw: string, unit: string): GarageGauge | { error: string } {
  if (unit !== 'mi' && unit !== 'km') return { error: 'Choose miles or kilometres.' };
  const value = raw.trim();
  if (!value) return { error: 'Enter the odometer reading.' };
  if (!GAUGE_RE.test(value)) return { error: 'Enter a distance with up to three decimal places.' };
  const millimetres = millimetresFromValue(value, unit);
  if (millimetres === null) return { error: 'Enter a distance with up to three decimal places.' };
  return { value, unit, millimetres };
}

export function millimetresFromValue(value: string, unit: GarageDistanceUnit): number | null {
  if (!GAUGE_RE.test(value)) return null;
  const [whole, frac = ''] = value.split('.');
  const thousandths = BigInt(whole) * 1000n + BigInt((frac + '000').slice(0, 3));
  const product = thousandths * BigInt(millimetresPerUnit(unit));
  const rounded = (product + 500n) / 1000n;
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(rounded);
}

export function gaugesMatch(gauge: GarageGauge): boolean {
  return millimetresFromValue(gauge.value, gauge.unit) === gauge.millimetres;
}

/** Format millimetres in a display unit. Status decisions never use this label. */
export function formatMillimetres(millimetres: number, unit: GarageDistanceUnit): string {
  const per = BigInt(millimetresPerUnit(unit));
  const thousandths = (BigInt(millimetres) * 1000n + per / 2n) / per;
  const whole = thousandths / 1000n;
  const frac = (thousandths % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${grouped}.${frac}` : grouped;
}

export function formatGauge(gauge: Pick<GarageGauge, 'value' | 'unit'>): string {
  const unit = gauge.unit === 'km' ? 'km' : 'mi';
  const [whole, frac] = gauge.value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${frac ? `${grouped}.${frac}` : grouped} ${unit}`;
}

export function unitName(unit: GarageDistanceUnit): string {
  return unit === 'km' ? 'Kilometres' : 'Miles';
}
