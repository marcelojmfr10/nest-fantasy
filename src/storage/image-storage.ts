export type ImageFolder = 'teams' | 'tournaments' | 'groups' | 'users';

export interface StoredImage {
  url: string;
  publicId: string;
}

/**
 * Almacén de imágenes. La implementación real es Cloudinary; las pruebas la sustituyen
 * por una en memoria.
 */
export abstract class ImageStorage {
  abstract upload(content: Buffer, folder: ImageFolder): Promise<StoredImage>;
  /** Borra una imagen. No falla si ya no existe. */
  abstract remove(publicId: string): Promise<void>;
}
