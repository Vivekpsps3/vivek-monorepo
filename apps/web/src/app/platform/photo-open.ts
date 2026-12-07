const ASSET_TOKEN = /^[A-Za-z0-9-]{1,64}$/;
const PRIVATE_IPV4 = /^(?:10\.\d+|172\.(?:1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+$/;

/** Immich UI for one asset. The API key is never part of the URL. */
export function immichPhotoUrl(origin: string, assetId: string): string | null {
  if (!ASSET_TOKEN.test(assetId)) return null;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  const privateHttp = url.protocol === 'http:' && PRIVATE_IPV4.test(url.hostname);
  if ((url.protocol !== 'https:' && !privateHttp) || url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  return `${url.origin}/photos/${assetId}`;
}
