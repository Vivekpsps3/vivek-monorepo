import { obsidianNoteUrl } from './note-open';

describe('Obsidian note open', () => {
  const vault = '/home/vivek/Deployments/obsidian-vault';

  it('keeps the vault folder and the exact relative path', () => {
    expect(obsidianNoteUrl(vault, 'notes/trip.md')).toBe(
      'obsidian://open?vault=obsidian-vault&file=notes%2Ftrip.md',
    );
    expect(obsidianNoteUrl(vault, 'Daily Notes/2026-12-04.md')).toBe(
      'obsidian://open?vault=obsidian-vault&file=Daily%20Notes%2F2026-12-04.md',
    );
    expect(obsidianNoteUrl('/tmp/note vault', 'notes/trip.md')).toBe(
      'obsidian://open?vault=note%20vault&file=notes%2Ftrip.md',
    );
  });

  it('does not emit new, daily, path, or an excluded file', () => {
    for (const file of ['Excluded/secret.md', '.obsidian/app.json', '../notes/trip.md', '/tmp/vault/notes/trip.md', 'notes/trip.txt']) {
      expect(obsidianNoteUrl(vault, file)).toBeNull();
    }
    expect(obsidianNoteUrl('/vault', 'notes/trip.md')).toBeNull();
    expect(obsidianNoteUrl('tmp/vault', 'notes/trip.md')).toBeNull();
    const href = obsidianNoteUrl(vault, 'notes/trip.md') ?? '';
    expect(href).not.toContain('path=');
    expect(href).not.toContain('obsidian://new');
    expect(href).not.toContain('obsidian://daily');
    expect(href).not.toContain('/home/');
  });
});
