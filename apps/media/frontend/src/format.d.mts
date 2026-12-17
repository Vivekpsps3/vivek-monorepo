/** A month or year stays a band. The implementation lives in format.mjs. */
export function releaseBand(
  event:
    | {
        release_status?: string | null;
        status?: string | null;
        precision?: string | null;
        release_on?: string | null;
        released_on?: string | null;
      }
    | null
    | undefined,
): string;

export function isProgressUnit(unit: unknown): boolean;
export function progressUnits(
  kind: string,
  saved?: string | null,
  draft?: string,
): { value: string; label: string }[];
export function editUnit(kind: string, value: number | null, unit?: string | null, savedUnit?: string | null): string;
export function parseProgress(
  text: string | number | null,
  unit: string,
): { value: number | null; error: string };
