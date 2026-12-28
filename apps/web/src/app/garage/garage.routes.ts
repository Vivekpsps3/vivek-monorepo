import { Routes } from '@angular/router';
import type { GaragePageComponent } from './garage-page.component';

export const GARAGE_ROUTES: Routes = [
  {
    path: '',
    title: 'Garage',
    loadComponent: () => import('./garage-page.component').then(m => m.GaragePageComponent),
    canDeactivate: [(page: GaragePageComponent | null) => page?.canLeave() ?? true],
    runGuardsAndResolvers: 'paramsOrQueryParamsChange',
  },
];
