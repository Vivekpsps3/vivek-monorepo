/** Four static shoreline editions. Hour is local civil time, independent of UI theme and activity. */
export type ShoreLight = 'morning' | 'midday' | 'evening' | 'night';

export function shoreLight(hour: number): ShoreLight {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'midday';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function shoreLightOffset(light: ShoreLight): number {
  return ({ morning: 0, midday: 64, evening: 128, night: 192 } as const)[light];
}
