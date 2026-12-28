import { Routes } from "@angular/router";
import { MediaComponent } from "./media.component";
const leave = (component: { canLeave(): boolean | Promise<boolean> }) =>
  component.canLeave();
export const routes: Routes = [
  {
    path: "",
    component: MediaComponent,
    children: [
      {
        path: "",
        pathMatch: "full",
        title: "Media · Now",
        loadComponent: () =>
          import("./now.component").then((m) => m.NowComponent),
      },
      {
        path: "library",
        title: "Media · Library",
        loadComponent: () =>
          import("./library.component").then((m) => m.LibraryComponent),
      },
      {
        path: "discover",
        title: "Media · Discover",
        canDeactivate: [leave],
        loadComponent: () =>
          import("./search.component").then((m) => m.SearchComponent),
      },
      {
        path: "search",
        title: "Media · Search",
        canDeactivate: [leave],
        loadComponent: () =>
          import("./search.component").then((m) => m.SearchComponent),
      },
      {
        path: "calendar",
        title: "Media · Calendar",
        loadComponent: () =>
          import("./calendar.component").then((m) => m.CalendarComponent),
      },
      { path: "new", redirectTo: "add", pathMatch: "full" },
      {
        path: "add",
        title: "Media · Add",
        canDeactivate: [leave],
        loadComponent: () =>
          import("./search.component").then((m) => m.SearchComponent),
      },
      {
        path: "item/:id/discography",
        title: "Media · Discography",
        loadComponent: () =>
          import("./discography.component").then((m) => m.DiscographyComponent),
      },
      {
        path: "item/:id/season/:season",
        redirectTo: "item/:id",
        pathMatch: "full",
      },
      {
        path: "item/:id",
        title: "Media · Item",
        canDeactivate: [leave],
        loadComponent: () =>
          import("./detail.component").then((m) => m.DetailComponent),
      },
    ],
  },
];

export { NextEpisodeButtonComponent } from "./next-episode-button.component";
export type { NextResult } from "./next-episode.service";
export { NextEpisodeUndoService } from "./next-episode-undo.service";

export { mediaSections } from "./media-navigation";
