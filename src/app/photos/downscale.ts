import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE, PHOTO_QUALITY } from '../../shared/photos';

/** Bild laden – respektiert die Drehung aus den EXIF-Daten */
async function load(file: Blob): Promise<{ src: CanvasImageSource; w: number; h: number; close: () => void }> {
  if ('createImageBitmap' in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() };
    } catch {
      /* ältere Browser: über <img> */
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden.'))), 'image/jpeg', quality));
}

/**
 * Verkleinert ein Galeriefoto direkt auf dem Handy (längste Kante ≤ PHOTO_MAX_EDGE, JPEG),
 * damit Hochladen und Anzeigen auf dem Fernseher möglichst schnell gehen.
 */
export async function downscalePhoto(file: Blob, maxEdge = PHOTO_MAX_EDGE): Promise<Blob> {
  const img = await load(file);
  try {
    let edge = maxEdge;
    let quality = PHOTO_QUALITY;
    for (let attempt = 0; attempt < 6; attempt++) {
      const scale = Math.min(1, edge / Math.max(img.w, img.h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.w * scale));
      canvas.height = Math.max(1, Math.round(img.h * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img.src, 0, 0, canvas.width, canvas.height);
      const blob = await toBlob(canvas, quality);
      if (blob.size <= PHOTO_MAX_BYTES * 0.95) return blob;
      quality = Math.max(0.35, quality - 0.12);
      edge = Math.round(edge * 0.82);
    }
    throw new Error('Das Foto ist zu groß.');
  } finally {
    img.close();
  }
}
