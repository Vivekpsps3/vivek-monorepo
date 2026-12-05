export interface ConceptRecord {
  id: number;
  name: string;
  note: string | null;
  source: string | null;
  understood_on: string | null;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface ConceptDraft {
  name: string;
  note: string;
  source: string;
  understood_on: string;
}

export interface ConceptFieldErrors {
  name?: string;
  note?: string;
  source?: string;
  understood_on?: string;
}

export const WORLD_COPY = Object.freeze({
  addConcept: 'Add a concept',
  sourceHelper: 'Stored as text. Never opened or fetched.',
  nameBounds: 'Enter a name of 1 to 80 characters, without control characters.',
  noteBounds: 'Notes can be at most 2,000 characters.',
  sourceBounds: 'Source must be a single line of at most 500 characters.',
  dateBounds: "That date isn't available for a concept.",
  copySource: 'Copy',
  copyFailed: 'Could not copy that source.',
  copied: 'Copied.',
  deleteTitle: 'Delete this concept?',
  deleteMessage: 'This removes the concept. Its beacon disappears.',
  deleteConfirm: 'Delete concept',
  notYet: 'Not yet',
  understood: 'Understood',
  archived: 'Archived',
  markUnderstood: 'Mark understood',
  undoUnderstood: 'Undo',
  changeDate: 'Change date',
  archive: 'Archive',
  unarchive: 'Unarchive',
  edit: 'Edit',
  missing: "That concept doesn't exist.",
} as const);
