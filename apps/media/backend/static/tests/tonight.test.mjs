import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeLibraryItems,
  recordedRuntimeMinutes,
  runtimeLabel,
  tonightBuckets,
} from "../../../frontend/src/tonight.mjs";

test("tonight keeps unfinished works and does not invent a runtime", () => {
  const reading = { id: 1, title: "Dune", status: "in_progress", kind: "book" };
  const paused = { id: 2, title: "Paused film", status: "paused", kind: "movie", runtime_minutes: 95 };
  const done = { id: 3, title: "Finished", status: "completed", kind: "book", runtime_minutes: 40 };
  const fake = { id: 4, title: "Guess", status: "in_progress", runtime_minutes: "90" };
  assert.equal(recordedRuntimeMinutes(reading), null);
  assert.equal(recordedRuntimeMinutes(paused), 95);
  assert.equal(recordedRuntimeMinutes(fake), null);
  assert.equal(runtimeLabel(reading), "runtime unknown");
  assert.equal(runtimeLabel(paused), "95 minutes");
  const all = tonightBuckets([reading, paused, done, fake], null);
  assert.deepEqual(
    all.known.map((item) => item.id),
    [2],
  );
  assert.deepEqual(
    all.unknown.map((item) => item.id),
    [1, 4],
  );
  const hour = tonightBuckets([reading, paused, fake], 60);
  assert.deepEqual(hour.known, []);
  assert.deepEqual(
    hour.unknown.map((item) => item.id),
    [1, 4],
  );
});

test("library pages merge unfinished rows without dropping a later status", () => {
  const merged = mergeLibraryItems([
    { items: [{ id: 1, status: "in_progress" }] },
    { items: [{ id: 1, status: "in_progress" }, { id: 2, status: "paused" }] },
  ]);
  assert.deepEqual(
    merged.map((item) => item.id),
    [1, 2],
  );
});
