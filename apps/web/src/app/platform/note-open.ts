const FILE_LIMIT = 240;

/** Exact Obsidian open for a note the day query already returned. Never creates a file. */
export function obsidianNoteUrl(vaultDirectory: string, file: string): string | null {
  const vault = vaultName(vaultDirectory);
  if (!vault || !noteFile(file)) return null;
  const href = `obsidian://open?vault=${encodeURIComponent(vault)}&file=${encodeURIComponent(file)}`;
  if (!href.startsWith('obsidian://open?') || href.includes('path=')) return null;
  return href;
}

function vaultName(directory: string): string | null {
  const raw = directory.trim();
  if (!raw.startsWith('/') || raw.length > 4096 || /[\\<>]/.test(raw) || hasControl(raw)) return null;
  const parts = raw.split('/').filter(part => part.length > 0);
  if (parts.length < 2) return null;
  const name = parts[parts.length - 1];
  if (!name || name === '.' || name === '..' || name.startsWith('.') || name === 'Excluded') return null;
  if (name.length > FILE_LIMIT || /[\\<>]/.test(name) || hasControl(name)) return null;
  return name;
}

function noteFile(file: string): boolean {
  if (!file.endsWith('.md') || file.length > FILE_LIMIT) return false;
  if (file.startsWith('/') || file.includes('\\') || file.includes('..') || file.includes('<')) return false;
  if (hasControl(file)) return false;
  const parts = file.split('/');
  return parts.every(part => part.length > 0 && !part.startsWith('.') && part !== 'Excluded');
}

function hasControl(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    if (value.charCodeAt(index) <= 31) return true;
  }
  return false;
}
