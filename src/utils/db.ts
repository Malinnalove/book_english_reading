import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';

export interface BookMeta {
  id: string;
  title: string;
  author: string;
  cover?: string;
  type: 'pdf' | 'epub';
  progress: number; // 0-100
  currentPage?: number;
  currentCfi?: string; // EPUB location
  addedAt: number;
  lastReadAt: number;
}

export interface SavedWord {
  id: string;
  word: string;
  translation?: string;
  context: string;
  bookId: string;
  savedAt: number;
}

export interface SavedSentence {
  id: string;
  sentence: string;
  note?: string;
  bookId: string;
  savedAt: number;
}

export type HighlightColor = 'yellow' | 'blue' | 'pink' | 'green';

export interface SavedHighlight {
  id: string;
  text: string;
  note?: string;
  color: HighlightColor;
  bookId: string;
  cfiRange?: string; // EPUB anchor
  page?: number; // PDF anchor
  savedAt: number;
}

export interface ReaderStats {
  totalWords: number;
  totalSentences: number;
  totalHighlights: number;
  uniqueWords: number;
}

interface ReaderDBSchema extends DBSchema {
  books: {
    key: string;
    value: {
      id: string;
      meta: BookMeta;
      data: ArrayBuffer;
    };
    indexes: { 'by-added': number };
  };
  words: {
    key: string;
    value: SavedWord;
    indexes: { 'by-book': string };
  };
  sentences: {
    key: string;
    value: SavedSentence;
    indexes: { 'by-book': string };
  };
  highlights: {
    key: string;
    value: SavedHighlight;
    indexes: { 'by-book': string };
  };
}

let dbInstance: IDBPDatabase<ReaderDBSchema> | null = null;

export async function getDB(): Promise<IDBPDatabase<ReaderDBSchema>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<ReaderDBSchema>('reader-db', 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        if (!db.objectStoreNames.contains('books')) {
          const bookStore = db.createObjectStore('books', { keyPath: 'id' });
          bookStore.createIndex('by-added', 'meta.addedAt');
        }

        if (!db.objectStoreNames.contains('words')) {
          const wordStore = db.createObjectStore('words', { keyPath: 'id' });
          wordStore.createIndex('by-book', 'bookId');
        }

        if (!db.objectStoreNames.contains('sentences')) {
          const sentenceStore = db.createObjectStore('sentences', { keyPath: 'id' });
          sentenceStore.createIndex('by-book', 'bookId');
        }
      }

      if (oldVersion < 2 && !db.objectStoreNames.contains('highlights')) {
        const highlightStore = db.createObjectStore('highlights', { keyPath: 'id' });
        highlightStore.createIndex('by-book', 'bookId');
      }
    },
  });

  return dbInstance;
}

// Book operations
export async function addBook(meta: BookMeta, data: ArrayBuffer): Promise<void> {
  const db = await getDB();
  // Clone the ArrayBuffer to ensure we store a fresh copy
  const clonedData = data.slice(0);
  await db.put('books', { id: meta.id, meta, data: clonedData });
}

export async function getBook(id: string): Promise<{ meta: BookMeta; data: ArrayBuffer } | undefined> {
  const db = await getDB();
  const book = await db.get('books', id);
  if (book) {
    // Clone the ArrayBuffer to prevent detached ArrayBuffer errors
    const clonedData = book.data.slice(0);
    const normalizedMeta: BookMeta = {
      ...book.meta,
      cover: book.meta.cover?.startsWith('blob:') ? undefined : book.meta.cover,
    };
    return { meta: normalizedMeta, data: clonedData };
  }
  return undefined;
}

export async function getAllBooks(): Promise<BookMeta[]> {
  const db = await getDB();
  const books = await db.getAll('books');
  return books
    .map((book) => ({
      ...book.meta,
      cover: book.meta.cover?.startsWith('blob:') ? undefined : book.meta.cover,
    }))
    .sort((a, b) => b.lastReadAt - a.lastReadAt);
}

export async function updateBookProgress(id: string, progress: number, position?: { page?: number; cfi?: string }): Promise<void> {
  const db = await getDB();
  const book = await db.get('books', id);
  if (book) {
    book.meta.progress = progress;
    book.meta.lastReadAt = Date.now();
    if (position?.page !== undefined) book.meta.currentPage = position.page;
    if (position?.cfi !== undefined) book.meta.currentCfi = position.cfi;
    await db.put('books', book);
  }
}

export async function deleteBook(id: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['books', 'words', 'sentences', 'highlights'], 'readwrite');
  await tx.objectStore('books').delete(id);

  const wordKeys = await tx.objectStore('words').index('by-book').getAllKeys(id);
  for (const key of wordKeys) {
    await tx.objectStore('words').delete(key);
  }

  const sentenceKeys = await tx.objectStore('sentences').index('by-book').getAllKeys(id);
  for (const key of sentenceKeys) {
    await tx.objectStore('sentences').delete(key);
  }

  const highlightKeys = await tx.objectStore('highlights').index('by-book').getAllKeys(id);
  for (const key of highlightKeys) {
    await tx.objectStore('highlights').delete(key);
  }

  await tx.done;
}

// Word operations
export async function saveWord(word: SavedWord): Promise<void> {
  const db = await getDB();
  await db.put('words', word);
}

export async function getWords(bookId?: string): Promise<SavedWord[]> {
  const db = await getDB();
  if (bookId) {
    return db.getAllFromIndex('words', 'by-book', bookId);
  }
  return db.getAll('words');
}

export async function deleteWord(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('words', id);
}

// Sentence operations
export async function saveSentence(sentence: SavedSentence): Promise<void> {
  const db = await getDB();
  await db.put('sentences', sentence);
}

export async function getSentences(bookId?: string): Promise<SavedSentence[]> {
  const db = await getDB();
  if (bookId) {
    return db.getAllFromIndex('sentences', 'by-book', bookId);
  }
  return db.getAll('sentences');
}

export async function deleteSentence(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('sentences', id);
}

// Highlight operations
export async function saveHighlight(highlight: SavedHighlight): Promise<void> {
  const db = await getDB();
  await db.put('highlights', highlight);
}

export async function getHighlights(bookId?: string): Promise<SavedHighlight[]> {
  const db = await getDB();
  if (bookId) {
    return db.getAllFromIndex('highlights', 'by-book', bookId);
  }
  return db.getAll('highlights');
}

export async function deleteHighlight(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('highlights', id);
}

export async function getReaderStats(): Promise<ReaderStats> {
  const db = await getDB();
  const [words, sentences, highlights] = await Promise.all([
    db.getAll('words'),
    db.getAll('sentences'),
    db.getAll('highlights'),
  ]);

  const uniqueWords = new Set(words.map((word) => word.word.trim().toLowerCase()).filter(Boolean)).size;

  return {
    totalWords: words.length,
    totalSentences: sentences.length,
    totalHighlights: highlights.length,
    uniqueWords,
  };
}

// Utility
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}
