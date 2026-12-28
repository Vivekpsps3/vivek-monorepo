import assert from "node:assert/strict";
import test from "node:test";
import {
  artRatioFor,
  patternIndex,
  unfinishedStatus,
  workKey,
} from "../../../frontend/src/artwork.mjs";

test("work identity stays stable and distinct", () => {
  const dune = { id: 4, kind: "book", title: "Dune" };
  assert.equal(workKey(dune), workKey({ ...dune }));
  assert.notEqual(workKey(dune), workKey({ ...dune, id: 5 }));
  assert.notEqual(
    workKey({ kind: "movie", source: "tmdb", source_id: "1", title: "Dune" }),
    workKey({ kind: "tv", source: "tmdb", source_id: "1", title: "Dune" }),
  );
  assert.equal(workKey(null), "");
});

test("pattern index stays inside the twelve commissioned inks", () => {
  const seen = new Set();
  for (let i = 0; i < 48; i += 1) {
    const index = patternIndex("book||" + i + "|Title " + i);
    assert.equal(Number.isInteger(index), true);
    assert.equal(index >= 0 && index < 12, true);
    seen.add(index);
  }
  assert.equal(seen.size > 1, true);
  assert.equal(patternIndex("same"), patternIndex("same"));
});

test("cover ratios reserve album and game squares", () => {
  assert.equal(artRatioFor("movie"), "2 / 3");
  assert.equal(artRatioFor("tv"), "2 / 3");
  assert.equal(artRatioFor("book"), "2 / 3");
  assert.equal(artRatioFor("album"), "1 / 1");
  assert.equal(artRatioFor("track"), "1 / 1");
  assert.equal(artRatioFor("game"), "1 / 1");
  assert.equal(unfinishedStatus("in_progress"), true);
  assert.equal(unfinishedStatus("paused"), true);
  assert.equal(unfinishedStatus("completed"), false);
});
