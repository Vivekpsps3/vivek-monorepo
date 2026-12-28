export const PAST_PREVIEW: number;

export interface TripCountdownSource {
  phase?: string;
  start_date: string;
  end_date: string;
}

export interface TripTotalsSource {
  budget?: {
    currencies?: readonly {
      currency: string;
      total_cents?: number;
    }[];
  } | null;
}

export interface HomeGroupsSource {
  in_progress?: readonly unknown[];
  upcoming?: readonly unknown[];
  past?: readonly unknown[];
}

export function localToday(date?: Date): string;
export function dayOfTrip(
  startIso: string,
  endIso: string,
  todayIso: string,
): { day: number; of: number };
export function countdownText(
  trip: TripCountdownSource,
  todayIso: string,
): string | null;
export function totals(
  trip: TripTotalsSource,
): { currency: string; cents: number }[];
export function pastSlice<T>(past: readonly T[], expanded: boolean, preview?: number): T[];
export function pastPreviewTrips<T extends { id?: number; start_date?: string | null }>(
  past: readonly T[] | null | undefined,
  expanded: boolean,
  preview?: number,
): T[];
export function isEmpty(home: HomeGroupsSource | null | undefined): boolean;
export function daysText(value: string | number | null | undefined): string;

export interface CardPlace {
  kind: "city" | "airport" | "lodging";
  kindLabel: string;
  label: string;
  lat: number | null;
  lng: number | null;
}

export interface CardPlaceSource {
  stays?: readonly {
    city?: string | null;
    lodging_name?: string | null;
    lat?: number | null;
    lng?: number | null;
  }[] | null;
  transports?: readonly {
    mode?: string | null;
    depart_place?: string | null;
    arrive_place?: string | null;
  }[] | null;
}

export function cardPlaces(trip: CardPlaceSource | null | undefined): CardPlace[];
export function routePoints(
  trip: CardPlaceSource | null | undefined,
): { label: string; lat: number; lng: number }[];
export function routePrint(
  trip: CardPlaceSource | null | undefined,
  width?: number,
  height?: number,
): {
  kind: "crop" | "route";
  label: string;
  path: string;
  start: { label: string; lat: number; lng: number; x: number; y: number };
  end: { label: string; lat: number; lng: number; x: number; y: number };
  points: { label: string; lat: number; lng: number; x: number; y: number }[];
} | null;
export function leadTrip<T extends { id?: number }>(home: {
  in_progress?: readonly T[];
  upcoming?: readonly T[];
  past?: readonly T[];
} | null | undefined): T | null;
export function chronologicalTrips<T extends { id?: number; start_date?: string | null }>(
  trips: readonly T[] | null | undefined,
): T[];
export function destinationText(trip: CardPlaceSource | null | undefined): string;
export function nextStop(
  trip: {
    stays?: readonly {
      city?: string | null;
      lodging_name?: string | null;
      lodging_address?: string | null;
      arrive_on?: string | null;
    }[] | null;
    transports?: readonly {
      label?: string | null;
      depart_place?: string | null;
      arrive_place?: string | null;
      depart_at?: string | null;
      arrive_at?: string | null;
    }[] | null;
    days?: readonly {
      on_date?: string | null;
      items?: readonly {
        title?: string | null;
        address?: string | null;
        place_name?: string | null;
        start_time?: string | null;
        on_date?: string | null;
      }[];
    }[] | null;
  } | null | undefined,
  nowMinute?: string,
): {
  label: string;
  address: string;
  time: string;
  date: string;
  sort: string;
} | null;
export function cardStatus(trip: { phase?: string | null } | null | undefined): string;
export function cardNextAction(
  trip: { phase?: string | null; next_action?: string | null } | null | undefined,
): string;
export function acceptListedLoad(
  epoch: number,
  currentEpoch: number,
  sessionActive?: boolean,
): boolean;
export function placeSearchCurrent(input: {
  sessionActive?: boolean;
  editor?: string;
  stayId?: number;
  currentStayId?: number;
  query?: string;
  currentQuery?: string;
}): boolean;
