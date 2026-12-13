import assert from "node:assert/strict";
import test from "node:test";
import {
  nightsWord,
  ptoText,
  showSubtitle,
  transportWhen,
} from "../../../frontend/src/trip-header.mjs";

test("saved PTO distinguishes exclusion from a counted zero and formats projected days", () => {
  assert.equal(ptoText({ counts: false, days: "0" }), "PTO off");
  assert.equal(ptoText({ counts: true, days: "0" }), "PTO · 0 days");
  assert.equal(ptoText({ counts: true, days: "1.00" }), "PTO · 1 day");
  assert.equal(ptoText({ counts: true, days: "0.5" }), "PTO · 0.5 days");
  assert.equal(ptoText({ counts: true, days: "1.35" }), "PTO · 1.35 days");
});

test("transportWhen same day and overnight and missing side", () => {
  assert.deepEqual(transportWhen("2026-12-12T09:00", "2026-12-12T11:40"), {
    depart: { date: "2026-12-12", time: "09:00" },
    arrive: { date: "2026-12-12", time: "11:40" },
    sameDay: true,
  });
  const overnight = transportWhen("2026-12-12T21:00", "2026-12-13T06:10");
  assert.equal(overnight.sameDay, false);
  assert.deepEqual(overnight.arrive, { date: "2026-12-13", time: "06:10" });
  assert.deepEqual(transportWhen(null, "2026-12-13T06:10"), {
    depart: null,
    arrive: { date: "2026-12-13", time: "06:10" },
    sameDay: false,
  });
  assert.deepEqual(transportWhen("", null), {
    depart: null,
    arrive: null,
    sameDay: false,
  });
});
