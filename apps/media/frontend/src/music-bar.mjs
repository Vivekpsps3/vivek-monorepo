/** An http(s) link the person typed. Anything else is not opened and is not played. */
export function externalMusicUrl(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > 2000) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  return url.href;
}

const MUSIC_KINDS = new Set(["artist", "album", "track"]);

/** Harbor Rhythm uses the Town game. The return stays on this music library. */
export function rhythmReturnQuery(url) {
  const fallback = "/media/library?kind=artist";
  let target = fallback;
  if (
    typeof url === "string" &&
    url.length <= 2000 &&
    url.startsWith("/media/library?") &&
    !url.includes("\\") &&
    !url.includes("//") &&
    !url.includes("@")
  ) {
    try {
      const parsed = new URL(url, "http://local");
      const kind = parsed.searchParams.get("kind") || "";
      if (
        parsed.origin === "http://local" &&
        parsed.pathname === "/media/library" &&
        MUSIC_KINDS.has(kind)
      ) {
        const next = new URLSearchParams();
        for (const key of parsed.searchParams.keys()) {
          if (key === "entry" || key === "from" || key === "return") continue;
          const values = parsed.searchParams.getAll(key);
          if (values.length !== 1 || !values[0] || values[0].length > 200) continue;
          next.set(key, values[0]);
        }
        if (next.get("kind") === kind) target = `${parsed.pathname}?${next.toString()}`;
      }
    } catch {
      target = fallback;
    }
  }
  return { from: "music", return: target };
}
