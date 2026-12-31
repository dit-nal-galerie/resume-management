const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function previewType(mime: string): 'image' | 'pdf' | null {
  if (imageTypes.has(mime)) return 'image';
  if (mime === 'application/pdf') return 'pdf';

  return null;
}

// Never navigate to an object URL using a type supplied by the file or server.
export function previewBlob(blob: Blob, mime: string): Blob {
  return new Blob([blob], { type: mime });
}
