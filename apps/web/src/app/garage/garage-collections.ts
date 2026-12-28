/** Garage-owned vault collections. Finance bags and Health collections stay disjoint. */
export const GARAGE_OWNER_COLLECTIONS = ['garage_books'] as const;
export const GARAGE_BOOKS_COLLECTION = GARAGE_OWNER_COLLECTIONS[0];
export const GARAGE_SCHEMA_VERSION = 2;
export const GARAGE_MAX_BOOKS = 12;
export const GARAGE_BOOK_WARN_AT = 10;
export const GARAGE_LOAD_DEADLINE_MS = 8_000;
