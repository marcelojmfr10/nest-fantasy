import {
  ImageFolder,
  ImageStorage,
  StoredImage,
} from '../../src/storage/image-storage.js';

/** Sustituto de Cloudinary para pruebas: guarda las imágenes en un Map. */
export class InMemoryImageStorage extends ImageStorage {
  readonly images = new Map<string, { folder: ImageFolder; size: number }>();
  private sequence = 0;

  upload(content: Buffer, folder: ImageFolder): Promise<StoredImage> {
    this.sequence += 1;
    const publicId = `fantasy/${folder}/img${this.sequence}`;
    this.images.set(publicId, { folder, size: content.length });
    return Promise.resolve({
      url: `https://images.test/${publicId}.png`,
      publicId,
    });
  }

  remove(publicId: string): Promise<void> {
    this.images.delete(publicId);
    return Promise.resolve();
  }
}

/** PNG válido de 1x1 píxel (el validador mira el contenido, no la extensión). */
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
