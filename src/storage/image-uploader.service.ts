import { Injectable } from '@nestjs/common';
import { ImageFolder, ImageStorage, StoredImage } from './image-storage.js';

export interface ImageColumns {
  imageUrl: string | null;
  imagePublicId: string | null;
}

/**
 * Sube una imagen y guarda el registro como una sola operación: si la escritura en la base
 * falla, borra la imagen recién subida; si reemplaza otra, borra la anterior al terminar.
 */
@Injectable()
export class ImageUploader {
  constructor(private readonly storage: ImageStorage) {}

  async save<T>(
    file: Express.Multer.File | undefined,
    folder: ImageFolder,
    write: (image: StoredImage | null) => Promise<T>,
    previousPublicId?: string | null,
  ): Promise<T> {
    const image = file ? await this.storage.upload(file.buffer, folder) : null;
    let result: T;
    try {
      result = await write(image);
    } catch (error) {
      if (image) {
        await this.storage.remove(image.publicId);
      }
      throw error;
    }
    if (image && previousPublicId) {
      await this.storage.remove(previousPublicId);
    }
    return result;
  }

  /** Borra la imagen de un registro ya eliminado. */
  async discard(publicId: string | null | undefined): Promise<void> {
    if (publicId) {
      await this.storage.remove(publicId);
    }
  }
}

/** Columnas para Prisma a partir de la imagen subida (vacío si no hay imagen nueva). */
export function imageData(image: StoredImage | null): Partial<ImageColumns> {
  return image ? { imageUrl: image.url, imagePublicId: image.publicId } : {};
}
