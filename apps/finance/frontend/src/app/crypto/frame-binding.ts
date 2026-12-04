/** One private frame reference. Titles, excerpts, and thumbnails are not part of this record. */

export const FRAME_ID = /^[a-z0-9][a-z0-9:_-]{0,63}$/;
export const PHOTO_SOURCE = /^[A-Za-z0-9-]{1,64}$/;
export const NOTE_SOURCE = /^\d+:\d+$/;
const SOURCE_DAY = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_ID = /^[A-Za-z0-9_.:-]{8,128}$/;

export type FrameSourceKind = 'photo' | 'note';

export interface FrameBindingInput {
  frameId: string;
  sourceKind: FrameSourceKind;
  sourceId: string;
  sourceDay?: string;
}

/** Narrow projection. It has no title, excerpt, thumbnail, path, or API key. */
export interface FrameSourceBinding {
  frameId: string;
  sourceKind: FrameSourceKind;
  sourceId: string;
  sourceDay: string;
  revision: number;
}

interface FrameBindingPlain {
  id: number;
  frame_id: string;
  source_kind: FrameSourceKind;
  source_id: string;
  source_day: string;
}

export function frameBindingClientId(frameId: string): string | null {
  if (!FRAME_ID.test(frameId)) return null;
  const clientId = `framebind_${frameId}`;
  return CLIENT_ID.test(clientId) ? clientId : null;
}

export function realSourceDay(value: string): boolean {
  if (!SOURCE_DAY.test(value)) return false;
  const [year, month, date] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, date));
  return parsed.getUTCFullYear() === year
    && parsed.getUTCMonth() === month - 1
    && parsed.getUTCDate() === date;
}

/** Refuse a record that carries anything besides the source reference. */
export function frameBindingPlain(data: unknown): FrameBindingPlain | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  const allowed = new Set(['id', 'frame_id', 'source_kind', 'source_id', 'source_day']);
  if (Object.keys(row).some(key => !allowed.has(key))) return null;
  const id = Number(row['id']);
  const frameId = row['frame_id'];
  const kind = row['source_kind'];
  const sourceId = row['source_id'];
  const day = row['source_day'];
  if (!Number.isInteger(id) || id <= 0) return null;
  if (typeof frameId !== 'string' || frameBindingClientId(frameId) == null) return null;
  if (kind !== 'photo' && kind !== 'note') return null;
  if (typeof sourceId !== 'string') return null;
  if (kind === 'photo' && !PHOTO_SOURCE.test(sourceId)) return null;
  if (kind === 'note' && (!NOTE_SOURCE.test(sourceId) || sourceId.length > 80)) return null;
  if (day != null && typeof day !== 'string') return null;
  const sourceDay = typeof day === 'string' ? day : '';
  if (kind === 'note' && sourceDay !== '') return null;
  if (kind === 'photo' && !realSourceDay(sourceDay)) return null;
  return { id, frame_id: frameId, source_kind: kind, source_id: sourceId, source_day: sourceDay };
}

export function frameSourceBinding(data: unknown, revision: number): FrameSourceBinding | null {
  const plain = frameBindingPlain(data);
  if (!plain || !Number.isInteger(revision) || revision < 1) return null;
  return {
    frameId: plain.frame_id,
    sourceKind: plain.source_kind,
    sourceId: plain.source_id,
    sourceDay: plain.source_day,
    revision,
  };
}

export function frameBindingPayload(input: FrameBindingInput): {
  id?: number;
  frame_id: string;
  source_kind: FrameSourceKind;
  source_id: string;
  source_day?: string;
} | null {
  const frameId = input.frameId.trim();
  const sourceId = input.sourceId.trim();
  const sourceDay = (input.sourceDay ?? '').trim();
  if (frameBindingClientId(frameId) == null) return null;
  if (input.sourceKind === 'photo') {
    if (!PHOTO_SOURCE.test(sourceId) || !realSourceDay(sourceDay)) return null;
    return { frame_id: frameId, source_kind: 'photo', source_id: sourceId, source_day: sourceDay };
  }
  if (input.sourceKind !== 'note' || !NOTE_SOURCE.test(sourceId) || sourceId.length > 80 || sourceDay !== '') return null;
  return { frame_id: frameId, source_kind: 'note', source_id: sourceId };
}
