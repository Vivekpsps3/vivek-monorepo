const ASSET_TOKEN = /^[A-Za-z0-9-]{1,64}$/;

/** Immich UI for one asset. The API key is never part of the URL. */
export function immichPhotoUrl(origin: string, assetId: string): string | null {
  if (!ASSET_TOKEN.test(assetId)) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  return `${url.origin}/photos/${assetId}`;
}
