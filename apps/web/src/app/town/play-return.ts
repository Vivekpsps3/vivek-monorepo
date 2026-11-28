import type { PlaceCrumb } from './town-place.component';

const MUSIC_KINDS = new Set(['artist', 'album', 'track']);

export interface PlayReturn {
  readonly crumbs: readonly PlaceCrumb[];
  readonly label: string;
  readonly href: string;
  readonly query: Readonly<Record<string, string>>;
}

/** Arcade, Music, and Town open the same games. Only a library return is accepted. */
export function libraryReturn(
  value: string | null,
  kinds: ReadonlySet<string>,
): { href: '/media/library'; query: Record<string, string> } | null {
  if (!value || value.length > 2000 || !value.startsWith('/media/library?')) return null;
  if (value.includes('\\') || value.includes('//') || value.includes('@')) return null;
  let parsed: URL;
  try {
    parsed = new URL(value, 'http://local');
  } catch {
    return null;
  }
  if (parsed.origin !== 'http://local' || parsed.pathname !== '/media/library') return null;
  const kind = parsed.searchParams.get('kind') ?? '';
  if (!kinds.has(kind)) return null;
  const query: Record<string, string> = {};
  for (const key of parsed.searchParams.keys()) {
    if (key === 'entry' || key === 'from' || key === 'return') continue;
    const all = parsed.searchParams.getAll(key);
    if (all.length !== 1) continue;
    const item = all[0];
    if (!item || item.length > 200) continue;
    query[key] = item;
  }
  if (query['kind'] !== kind) return null;
  return { href: '/media/library', query };
}

export function playReturn(from: string | null, back: string | null, game: string): PlayReturn {
  if (from === 'arcade') {
    const query = { kind: 'game', entry: 'play' };
    return {
      crumbs: [{ label: 'Arcade', href: '/media/library', query }, { label: game }],
      label: 'Back to Arcade',
      href: '/media/library',
      query,
    };
  }
  if (from === 'music') {
    const target = libraryReturn(back, MUSIC_KINDS) ?? {
      href: '/media/library' as const,
      query: { kind: 'artist' },
    };
    return {
      crumbs: [{ label: 'Music', href: target.href, query: target.query }, { label: game }],
      label: 'Back to Music',
      href: target.href,
      query: target.query,
    };
  }
  return {
    crumbs: [{ label: 'Town', href: '/town' }, { label: game }],
    label: 'Back to Town',
    href: '/town',
    query: {},
  };
}
