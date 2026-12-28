import assert from "node:assert/strict";
import test from "node:test";
import {
  halfNote,
  ratingOptions,
  segmentValue,
} from "../../../frontend/src/rating-model.mjs";

test("segmentValue accepts half-point ratings from 0 to 10", () => {
  assert.equal(segmentValue(0), 0);
  assert.equal(segmentValue(7), 7);
  assert.equal(segmentValue(7.5), 7.5);
  assert.equal(segmentValue(10), 10);
  assert.equal(segmentValue(7.25), null);
  assert.equal(segmentValue(-1), null);
  assert.equal(segmentValue(11), null);
  assert.equal(segmentValue(null), null);
  assert.equal(segmentValue(undefined), null);
  assert.equal(segmentValue("7"), null);
  assert.equal(segmentValue(NaN), null);
});

test("ratingOptions lists every half point from 0 to 10", () => {
  const options = ratingOptions();
  assert.equal(options.length, 21);
  assert.equal(options[0].value, 0);
  assert.equal(options[15].value, 7.5);
  assert.equal(options[20].value, 10);
  assert.equal(halfNote(7.5), "");
});
