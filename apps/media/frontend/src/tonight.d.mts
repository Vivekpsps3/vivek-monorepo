export function recordedRuntimeMinutes(item: unknown): number | null;
export function runtimeLabel(item: unknown): string;
export function tonightBuckets(
  items: readonly unknown[] | null | undefined,
  availableMinutes?: number | null,
): { known: unknown[]; unknown: unknown[]; unfinished: unknown[] };
export function mergeLibraryItems(
  pages: readonly { items?: readonly { id?: number }[] }[] | null | undefined,
): { id?: number }[];
