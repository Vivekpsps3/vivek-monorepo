/** Garage client ids are `gar_` plus 22 base64url characters from 16 random bytes. */
export const GARAGE_ID_RE = /^gar_[A-Za-z0-9_-]{22}$/;

export function isGarageVehicleId(value: string): boolean {
  return GARAGE_ID_RE.test(value);
}

function randomToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function newGarageClientId(): string {
  return `gar_${randomToken()}`;
}

/** Mutation ids stay opaque and never encode a name, VIN, or date. */
export function newGarageMutationId(): string {
  return `mut_${randomToken()}`;
}

export function isGarageMutationId(value: string): boolean {
  return /^mut_[A-Za-z0-9_-]{22}$/.test(value);
}

/** Nested reading ids stay opaque and never encode a date or gauge. */
export function newGarageReadingId(): string {
  return `rdg_${randomToken()}`;
}

export function isGarageReadingId(value: string): boolean {
  return /^rdg_[A-Za-z0-9_-]{22}$/.test(value);
}

/** Nested meter-segment ids stay opaque and never encode a date or gauge. */
export function newGarageSegmentId(): string {
  return `seg_${randomToken()}`;
}

export function isGarageSegmentId(value: string): boolean {
  return /^seg_[A-Za-z0-9_-]{22}$/.test(value);
}

/** Nested reminder ids stay opaque and never encode a name or interval. */
export function newGarageTaskId(): string {
  return `tsk_${randomToken()}`;
}

export function isGarageTaskId(value: string): boolean {
  return /^tsk_[A-Za-z0-9_-]{22}$/.test(value);
}

/** Nested visit ids stay opaque and never encode a shop, date, or amount. */
export function newGarageVisitId(): string {
  return `vst_${randomToken()}`;
}

export function isGarageVisitId(value: string): boolean {
  return /^vst_[A-Za-z0-9_-]{22}$/.test(value);
}
