/** Deterministic fictional dispatch. No employer topology or live session data. */

export type Bank = 'west' | 'east';

export interface SignalFrame {
  step: number;
  westArm: number;
  eastArm: number;
  wheel: number;
  slots: readonly [string | null, string | null, string | null, string | null];
  interrupted: Bank | null;
  activeBank: Bank;
  receipt: string | null;
  duplicateSuppressed: boolean;
  event: string;
}

export const SIGNAL_FRAMES: readonly SignalFrame[] = [
  {
    step: 0,
    westArm: 28,
    eastArm: 28,
    wheel: 0,
    slots: [null, null, null, null],
    interrupted: null,
    activeBank: 'west',
    receipt: null,
    duplicateSuppressed: false,
    event: 'Both stations ready. This demonstration is fictional.',
  },
  {
    step: 1,
    westArm: -42,
    eastArm: 28,
    wheel: 1,
    slots: ['01', null, null, null],
    interrupted: null,
    activeBank: 'west',
    receipt: null,
    duplicateSuppressed: false,
    event: 'Dispatch 01 sent from West. The brass wheel indexes one tooth.',
  },
  {
    step: 2,
    westArm: -42,
    eastArm: -42,
    wheel: 1,
    slots: ['01', null, null, null],
    interrupted: null,
    activeBank: 'west',
    receipt: '01',
    duplicateSuppressed: false,
    event: 'East semaphore answers across the water. Receipt 01 recorded.',
  },
  {
    step: 3,
    westArm: -18,
    eastArm: -18,
    wheel: 2,
    slots: ['01', '02', null, null],
    interrupted: null,
    activeBank: 'west',
    receipt: '01',
    duplicateSuppressed: false,
    event: 'Dispatch 02 queued in slot 2. Ordering stays with the numbered slots.',
  },
  {
    step: 4,
    westArm: -18,
    eastArm: -18,
    wheel: 2,
    slots: ['01', '02', null, null],
    interrupted: null,
    activeBank: 'west',
    receipt: '01',
    duplicateSuppressed: true,
    event: 'A second copy of 02 is suppressed. The operator still decides the next send.',
  },
  {
    step: 5,
    westArm: -18,
    eastArm: 62,
    wheel: 2,
    slots: ['01', '02', null, null],
    interrupted: 'east',
    activeBank: 'west',
    receipt: '01',
    duplicateSuppressed: true,
    event: 'East station interrupted. Its semaphore holds. West remains the surviving bank.',
  },
  {
    step: 6,
    westArm: -42,
    eastArm: 62,
    wheel: 3,
    slots: ['01', '02', '03', null],
    interrupted: 'east',
    activeBank: 'west',
    receipt: '01',
    duplicateSuppressed: true,
    event: 'Dispatch 03 collects in slot 3. East does not answer.',
  },
  {
    step: 7,
    westArm: -42,
    eastArm: 62,
    wheel: 3,
    slots: ['01', '02', '03', null],
    interrupted: 'east',
    activeBank: 'east',
    receipt: '01',
    duplicateSuppressed: true,
    event: 'Operator switches banks. East is still interrupted, so the receipt cannot cross.',
  },
  {
    step: 8,
    westArm: 8,
    eastArm: 62,
    wheel: 3,
    slots: ['01', '02', '03', null],
    interrupted: 'east',
    activeBank: 'west',
    receipt: '03',
    duplicateSuppressed: true,
    event: 'Operator returns to West. Receipt 03 follows the surviving queue.',
  },
];

export function frameAt(step: number): SignalFrame {
  const last = SIGNAL_FRAMES.length - 1;
  const index = Math.min(last, Math.max(0, step));
  return SIGNAL_FRAMES[index];
}
