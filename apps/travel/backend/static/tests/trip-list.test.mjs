import assert from "node:assert/strict";
import test from "node:test";
import {
  PAST_PREVIEW,
  acceptListedLoad,
  cardNextAction,
  cardPlaces,
  cardStatus,
  chronologicalTrips,
  destinationText,
  leadTrip,
  nextStop,
  routePrint,
  routePoints,
  countdownText,
  dayOfTrip,
  isEmpty,
  localToday,
  pastPreviewTrips,
  pastSlice,
  placeSearchCurrent,
  totals,
} from "../../../frontend/src/trip-list.mjs";

test("dayOfTrip and countdownText including Today only", () => {
  assert.deepEqual(dayOfTrip("2026-12-01", "2026-12-04", "2026-12-02"), {
    day: 2,
    of: 4,
  });
  assert.deepEqual(dayOfTrip("2026-12-01", "2026-12-04", "2026-11-20"), {
    day: 1,
    of: 4,
  });
  assert.deepEqual(dayOfTrip("2026-12-01", "2026-12-04", "2026-12-20"), {
    day: 4,
    of: 4,
  });
  const away = {
    phase: "in_progress",
    start_date: "2026-12-01",
    end_date: "2026-12-04",
  };
  assert.equal(countdownText(away, "2026-12-02"), "Day 2 of 4");
  assert.equal(
    countdownText(
      { phase: "in_progress", start_date: "2026-12-14", end_date: "2026-12-14" },
      "2026-12-14",
    ),
    "Today only",
  );
  assert.equal(
    countdownText(
      { phase: "upcoming", start_date: "2026-12-01", end_date: "2026-12-04" },
      "2026-11-01",
    ),
    null,
  );
  assert.equal(
    countdownText(
      { phase: "past", start_date: "2026-12-01", end_date: "2026-12-04" },
      "2026-12-20",
    ),
    null,
  );
});

test("todayIso helper uses local date", () => {
  // Local getters, not UTC: a fixed local Date round-trips its own Y/M/D.
  const fixed = new Date(2026, 11, 7, 23, 59, 30);
  assert.equal(localToday(fixed), "2026-12-07");
  const early = new Date(2027, 0, 1, 0, 1, 0);
  assert.equal(localToday(early), "2027-01-01");
  assert.match(localToday(), /^\d{4}-\d{2}-\d{2}$/);
});

test("cards name saved city, airport, and lodging without inventing a destination", () => {
  const titled = {
    title: "Harbor week",
    phase: "upcoming",
    stays: [],
    transports: [
      { mode: "drive", depart_place: "Garage", arrive_place: "Pier" },
      { mode: "flight", depart_place: "  ", arrive_place: "PAP" },
      { mode: "flight", depart_place: "PAP", arrive_place: "pap" },
    ],
  };
  assert.deepEqual(cardPlaces(titled).map((place) => [place.kind, place.label]), [
    ["airport", "PAP"],
  ]);
  assert.equal(cardStatus(titled), "Upcoming");
  assert.equal(cardNextAction({ phase: "upcoming", next_action: "Review the plan" }), "Review the plan");
  assert.equal(cardNextAction({ phase: "past", next_action: null }), "Open this trip");
  assert.equal(cardStatus({ phase: "past" }), "Past");
  assert.equal(cardStatus({ phase: "in_progress" }), "Away now");
  assert.equal(cardNextAction({ phase: "in_progress", next_action: "Open today's plan" }), "Open today's plan");

  const saved = cardPlaces({
    title: "Do not use this title",
    stays: [
      { city: "Paper City", lodging_name: "Paper Inn", lat: 0, lng: 0 },
      { city: "Paper City", lodging_name: "  ", lat: null, lng: 12 },
      { city: "Second City", lodging_name: "Paper Inn", lat: 99, lng: 10 },
    ],
    transports: [{ mode: "train", depart_place: "Union", arrive_place: "Central" }],
  });
  assert.deepEqual(
    saved.map((place) => [place.kind, place.kindLabel, place.label, place.lat, place.lng]),
    [
      ["city", "City", "Paper City", 0, 0],
      ["lodging", "Lodging", "Paper Inn", null, null],
      ["city", "City", "Second City", null, null],
    ],
  );
  assert.equal(cardPlaces(null).length, 0);
  assert.equal(cardNextAction(null), "");
});

test("route prints use saved stay coordinates and never invent geography", () => {
  assert.equal(routePrint({ title: "Harbor week", stays: [{ city: "Paper City" }] }), null);
  assert.deepEqual(
    routePoints({
      title: "Do not plot this title",
      stays: [
        { city: "Paper City", lat: 1, lng: 2 },
        { city: "Second City", lat: null, lng: 4 },
        { city: "Harbor", lat: 3, lng: 8 },
      ],
      transports: [{ mode: "flight", depart_place: "AAA", arrive_place: "BBB" }],
    }).map((point) => point.label),
    ["Paper City", "Harbor"],
  );
  const crop = routePrint({ stays: [{ city: "Zero Island", lat: 0, lng: 0 }] });
  assert.equal(crop.kind, "crop");
  assert.equal(crop.label, "Zero Island");
  assert.equal(crop.path, "");
  const route = routePrint({
    stays: [
      { city: "West", lat: 10, lng: 0 },
      { city: "East", lat: 10, lng: 10 },
    ],
  });
  assert.equal(route.kind, "route");
  assert.equal(route.start.label, "West");
  assert.equal(route.end.label, "East");
  assert.match(route.path, /^M/);
  assert.equal(route.points.length, 2);
});

test("the lead journey is the current trip, otherwise the next upcoming trip", () => {
  assert.equal(leadTrip({ in_progress: [{ id: 1 }], upcoming: [{ id: 2 }] }).id, 1);
  assert.equal(leadTrip({ in_progress: [], upcoming: [{ id: 2 }] }).id, 2);
  assert.equal(leadTrip({ in_progress: [], upcoming: [], past: [{ id: 3 }] }), null);
  assert.equal(leadTrip({ in_progress: [], upcoming: [], past: [] }), null);
});

test("the past preview starts at the earliest chronological trip", () => {
  const newestFirst = [
    { id: 3, start_date: "2026-11-05", title: "Latest" },
    { id: 2, start_date: "2026-10-12", title: "Middle" },
    { id: 1, start_date: "2026-04-15", title: "Earliest" },
  ];
  assert.deepEqual(
    pastPreviewTrips(newestFirst, false, 2).map((trip) => trip.id),
    [1, 2],
  );
  assert.deepEqual(
    pastPreviewTrips(newestFirst, false, 5).map((trip) => trip.id),
    [1, 2, 3],
  );
  assert.deepEqual(
    pastPreviewTrips(newestFirst, true, 2).map((trip) => trip.id),
    [1, 2, 3],
  );
});

test("the past index stays chronological and destination copy never uses the title", () => {
  assert.deepEqual(
    chronologicalTrips([
      { id: 2, start_date: "2026-11-05", title: "Later title" },
      { id: 1, start_date: "2026-10-12", title: "Earlier title" },
    ]).map((trip) => trip.id),
    [1, 2],
  );
  assert.equal(
    destinationText({ title: "Do not use this title", stays: [{ city: "Harbor" }, { city: "Ridge" }] }),
    "Harbor → Ridge",
  );
  assert.equal(destinationText({ title: "Harbor week", stays: [] }), "No destination saved.");
});

test("next stop reads saved addresses and times without using the trip title", () => {
  const stop = nextStop(
    {
      title: "Ignore this title",
      stays: [
        {
          city: "Paper City",
          lodging_name: "Paper Inn",
          lodging_address: "1 Quay",
          arrive_on: "2026-12-12",
        },
      ],
      transports: [
        {
          label: "Flight",
          depart_place: "Home",
          arrive_place: "Paper City",
          depart_at: "2026-12-12T09:00",
        },
      ],
      days: [],
    },
    "2026-12-12T08:00",
  );
  assert.equal(stop.address, "Paper City");
  assert.equal(stop.time, "09:00");
  assert.equal(
    nextStop({ title: "Only a title", stays: [], transports: [], days: [] }, "2026-12-12T08:00"),
    null,
  );
});

test("a stale home load or place search does not count as current", () => {
  assert.equal(acceptListedLoad(1, 1, true), true);
  assert.equal(acceptListedLoad(1, 2, true), false);
  assert.equal(acceptListedLoad(2, 2, false), false);
  const current = {
    sessionActive: true,
    editor: "location",
    stayId: 4,
    currentStayId: 4,
    query: "Paper City",
    currentQuery: "Paper City",
  };
  assert.equal(placeSearchCurrent(current), true);
  assert.equal(placeSearchCurrent({ ...current, currentQuery: "Other city" }), false);
  assert.equal(placeSearchCurrent({ ...current, sessionActive: false }), false);
  assert.equal(placeSearchCurrent({ ...current, editor: "destination" }), false);
  assert.equal(placeSearchCurrent({ ...current, currentStayId: 9 }), false);
});

test("a first trip invitation requires an empty history as well as no upcoming plans", () => {
  assert.equal(isEmpty({ in_progress: [], upcoming: [], past: [] }), true);
  for (const group of ["past", "upcoming", "in_progress"]) {
    assert.equal(isEmpty({ [group]: [{ id: 8 }] }), false);
  }
});
