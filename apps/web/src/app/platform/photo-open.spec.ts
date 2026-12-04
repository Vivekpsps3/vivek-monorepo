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

  it('rejects a key, an original download, and a non-https origin', () => {
    expect(immichPhotoUrl('https://photos.synthetic.test?api_key=secret', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://user:secret@photos.synthetic.test', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://photos.synthetic.test/api/assets/asset-a/original', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('http://photos.synthetic.test', 'asset-a')).toBeNull();
    expect(immichPhotoUrl('https://photos.synthetic.test', '../asset-a')).toBeNull();
    expect(immichPhotoUrl('not a url', 'asset-a')).toBeNull();
  });
});
