import { libraryReturn, playReturn } from './play-return';

describe('play return', () => {
  it('sends Arcade and Music back to the page that opened the game', () => {
    const arcade = playReturn('arcade', 'https://evil.example', 'Memory Shelves');
    expect(arcade.label).toBe('Back to Arcade');
    expect(arcade.href).toBe('/media/library');
    expect(arcade.query).toEqual({ kind: 'game', entry: 'play' });
    expect(arcade.crumbs[0].label).toBe('Arcade');

    const music = playReturn('music', '/media/library?kind=album&sort=title&group=4', 'Harbor Rhythm');
    expect(music.label).toBe('Back to Music');
    expect(music.query).toEqual({ kind: 'album', sort: 'title', group: '4' });

    const dropped = playReturn('music', '/media/library?kind=artist&entry=play', 'Harbor Rhythm');
    expect(dropped.query).toEqual({ kind: 'artist' });
    expect(dropped.query).not.toEqual(jasmine.objectContaining({ entry: 'play' }));
  });

  it('rejects a return that is not this user\'s music library', () => {
    expect(libraryReturn('https://evil.example/media/library?kind=artist', new Set(['artist']))).toBeNull();
    expect(libraryReturn('//evil.example/media/library?kind=artist', new Set(['artist']))).toBeNull();
    expect(libraryReturn('/town/clinic', new Set(['artist']))).toBeNull();
    expect(libraryReturn('/media/library?kind=game', new Set(['artist']))).toBeNull();
    expect(playReturn('music', 'https://evil.example', 'Harbor Rhythm').query).toEqual({ kind: 'artist' });
    expect(playReturn(null, null, 'Memory Shelves').label).toBe('Back to Town');
    expect(playReturn('town', null, 'Harbor Rhythm').href).toBe('/town');
  });
});
