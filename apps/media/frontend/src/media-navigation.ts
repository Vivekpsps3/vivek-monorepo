import type { UiSectionNavItem } from "@vivek/ui";

export const mediaSections: readonly UiSectionNavItem[] = [
  { label: "Now", link: "/media", exact: true },
  {
    label: "Library",
    link: "/media/library",
    also: [
      "/media/library?kind=movie",
      "/media/library?kind=tv",
      "/media/library?kind=book",
      "/media/library?kind=artist",
      "/media/library?kind=album",
      "/media/library?kind=track",
      "/media/library?kind=game",
      "/media/item",
      "/media/add",
    ],
  },
  { label: "Discover", link: "/media/discover", also: ["/media/search"] },
  { label: "Calendar", link: "/media/calendar" },
];
