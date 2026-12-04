import assert from "node:assert/strict";
import test from "node:test";
import { externalMusicUrl, rhythmReturnQuery } from "../../../frontend/src/music-bar.mjs";
import { emptyLibraryCopy } from "../../../frontend/src/library-filters.mjs";

test("an external music link is http or https and is not a credential or script", () => {
  assert.equal(externalMusicUrl("https://example.com/listen"), "https://example.com/listen");
  assert.equal(externalMusicUrl("  http://example.com/bar  "), "http://example.com/bar");
  assert.equal(externalMusicUrl("javascript:alert(1)"), null);
  assert.equal(externalMusicUrl("ftp://example.com/song"), null);
  assert.equal(externalMusicUrl("https://user:secret@example.com/song"), null);
  assert.equal(externalMusicUrl(""), null);
  assert.equal(externalMusicUrl("not a link"), null);
  assert.equal(externalMusicUrl("https://example.com/" + "a".repeat(2000)), null);
});

test("Harbor Rhythm returns to the music library that opened it", () => {
  assert.deepEqual(rhythmReturnQuery("/media/library?kind=album&sort=title"), {
    from: "music",
    return: "/media/library?kind=album&sort=title",
  });
  assert.deepEqual(rhythmReturnQuery("/media/library?kind=artist&entry=play"), {
    from: "music",
    return: "/media/library?kind=artist",
  });
  assert.deepEqual(rhythmReturnQuery("/media/library?kind=game"), {
    from: "music",
    return: "/media/library?kind=artist",
  });
  assert.deepEqual(rhythmReturnQuery("https://evil.example/media/library?kind=artist"), {
    from: "music",
    return: "/media/library?kind=artist",
  });
  assert.deepEqual(rhythmReturnQuery("/media/library?kind=track&q=lantern"), {
    from: "music",
    return: "/media/library?kind=track&q=lantern",
  });
});

test("music empty states distinguish saved artists, albums and songs", () => {
  assert.match(emptyLibraryCopy("artist", false).message, /Save music or follow an artist/);
  assert.match(emptyLibraryCopy("album", false).message, /without following the artist/);
  assert.match(emptyLibraryCopy("track", false).message, /without saving the rest of the album/);
});
