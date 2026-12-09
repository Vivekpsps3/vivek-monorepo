import { Routes } from '@angular/router';
import { PixelsShellComponent } from './pixels-shell.component';

export const PIXELS_ROUTES: Routes = [
  {
    path: '',
    component: PixelsShellComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Pixels',
        loadComponent: () => import('./year-page.component').then(m => m.YearPageComponent),
      },
      {
        path: 'life',
        title: 'Life in Pixels',
        loadComponent: () => import('./life-page.component').then(m => m.LifePageComponent),
      },
      {
        path: 'photos',
        title: 'Photos in Pixels',
        loadComponent: () => import('./photos-page.component').then(m => m.PhotosPageComponent),
      },
      {
        path: 'day',
        title: 'Day in Pixels',
        loadComponent: () => import('./day-page.component').then(m => m.DayPageComponent),
      },
    ],
  },
];
