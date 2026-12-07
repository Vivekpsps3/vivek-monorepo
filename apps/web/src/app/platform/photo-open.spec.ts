import { immichPhotoUrl } from './photo-open';

describe('Immich open link', () => {
  it('points at the asset in the Immich UI and omits the key', () => {
    expect(immichPhotoUrl('https://photos.synthetic.test', 'asset-a')).toBe(
      'https://photos.synthetic.test/photos/asset-a',
    );
    expect(immichPhotoUrl('https://photos.synthetic.test/', 'asset-a')).toBe(
      'https://photos.synthetic.test/photos/asset-a',
    );
  });

  it('opens the Immich UI on private LAN addresses', () => {
    for (const host of ['10.2.3.4', '172.16.3.4', '172.31.3.4', '192.168.3.4']) {
      const origin = `http://${host}:2283`;
      expect(immichPhotoUrl(origin, 'asset-a')).toBe(`${origin}/photos/asset-a`);
    }
  });

  it('rejects credentials, original download paths, and public HTTP origins', () => {
    expect(immichPhotoUrl('https://photos.synthetic.test?api_key=secret', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://user:secret@photos.synthetic.test', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://photos.synthetic.test/api/assets/asset-a/original', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('http://photos.synthetic.test', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('http://172.32.3.4:2283', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('http://192.168.3.4.evil.test:2283', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://photos.synthetic.test', '../asset-a')).toBeNull();
    expect(immichPhotoUrl('not a url', 'asset-a')).toBeNull();
  });
});
