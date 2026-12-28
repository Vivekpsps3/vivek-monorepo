import { isGarageVehicleId } from './garage-ids';

export const GARAGE_TABS = ['overview', 'schedule', 'history'] as const;
export type GarageTab = typeof GARAGE_TABS[number];

export interface GarageUrl {
  vehicleId: string | null;
  tab: GarageTab | null;
  unavailable: boolean;
}

export function searchFromQuery(map: { keys: readonly string[]; getAll(name: string): string[] }): URLSearchParams {
  const search = new URLSearchParams();
  for (const key of map.keys) {
    for (const value of map.getAll(key)) search.append(key, value);
  }
  return search;
}

/** Accept only opaque vehicle ids and the implemented overview or schedule section. */
export function parseGarageUrl(search: URLSearchParams): GarageUrl {
  const vehicles = search.getAll('v');
  const tabs = search.getAll('tab');
  const items = search.getAll('item');
  const adds = search.getAll('add');
  const unknown = [...search.keys()].some(key => !['v', 'tab', 'item', 'add'].includes(key));
  if (unknown || vehicles.length > 1 || tabs.length > 1 || items.length || adds.length) {
    return { vehicleId: null, tab: null, unavailable: true };
  }
  const vehicle = vehicles[0];
  if (vehicle !== undefined && !isGarageVehicleId(vehicle)) {
    return { vehicleId: null, tab: null, unavailable: true };
  }
  const tab = tabs[0];
  if (tab !== undefined && tab !== 'overview' && tab !== 'schedule' && tab !== 'history') {
    return { vehicleId: vehicle ?? null, tab: null, unavailable: true };
  }
  return {
    vehicleId: vehicle ?? null,
    tab: tab === 'overview' || tab === 'schedule' || tab === 'history' ? tab : null,
    unavailable: false,
  };
}

export function garagePath(vehicleId?: string | null, tab?: GarageTab | null): string {
  if (!vehicleId || !isGarageVehicleId(vehicleId)) return '/garage';
  if (tab === 'schedule' || tab === 'history') return `/garage?v=${vehicleId}&tab=${tab}`;
  return `/garage?v=${vehicleId}`;
}
