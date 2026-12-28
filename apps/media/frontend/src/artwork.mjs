const PATTERNS = 12;

/** Stable identity for a saved work, search hit, or artist group. */
export function workKey(item) {
  if (!item || typeof item !== "object") return "";
  const kind = item.kind ?? "";
  const source = item.source ?? item.catalog?.source ?? "";
  const id = item.id ?? item.catalog_id ?? item.source_id ?? item.saved_id ?? "";
  const title = typeof item.title === "string" ? item.title : "";
  return `${kind}|${source}|${id}|${title}`;
}

/** One of twelve two-ink patterns, keyed to work identity. */
export function patternIndex(key) {
  const text = String(key ?? "");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % PATTERNS;
}

/** Reserve the cover ratio before the image loads. */
export function artRatioFor(kind) {
  if (kind === "album" || kind === "track" || kind === "game") return "1 / 1";
  return "2 / 3";
}

export function unfinishedStatus(status) {
  return status === "in_progress" || status === "paused";
}
