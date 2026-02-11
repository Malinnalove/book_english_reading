import { generateId } from '../../../utils/db';
import type { BookMeta } from '../../../utils/db';

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
        return;
      }
      reject(new Error('Failed to convert cover to data URL'));
    };
    reader.onerror = () => reject(reader.error || new Error('Cover read failed'));
    reader.readAsDataURL(blob);
  });
}

export function getBookFileType(file: File): 'pdf' | 'epub' | null {
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf' || ext === 'epub') return ext;
  return null;
}

export async function extractBookMeta(file: File): Promise<{ title: string; author: string; cover?: string }> {
  const name = file.name.replace(/\.(pdf|epub)$/i, '');

  if (file.type === 'application/epub+zip' || file.name.endsWith('.epub')) {
    try {
      const ePub = await import('epubjs');
      const arrayBuffer = await file.arrayBuffer();
      const book = ePub.default(arrayBuffer);
      await book.ready;

      const metadata = await book.loaded.metadata;
      let cover: string | undefined;

      try {
        const coverUrl = await book.coverUrl();
        if (coverUrl) {
          const coverRes = await fetch(coverUrl);
          if (coverRes.ok) {
            const blob = await coverRes.blob();
            cover = await blobToDataUrl(blob);
          }
          if (coverUrl.startsWith('blob:')) {
            URL.revokeObjectURL(coverUrl);
          }
        }
      } catch {
        // Ignore missing cover.
      }

      book.destroy();

      return {
        title: metadata.title || name,
        author: metadata.creator || 'Unknown Author',
        cover,
      };
    } catch (error) {
      console.error('Failed to extract EPUB metadata:', error);
    }
  }

  return { title: name, author: 'Unknown Author' };
}

export function buildBookMeta(
  fileType: 'pdf' | 'epub',
  parsedMeta: { title: string; author: string; cover?: string }
): BookMeta {
  const now = Date.now();
  return {
    id: generateId(),
    title: parsedMeta.title,
    author: parsedMeta.author,
    cover: parsedMeta.cover,
    type: fileType,
    progress: 0,
    addedAt: now,
    lastReadAt: now,
  };
}
