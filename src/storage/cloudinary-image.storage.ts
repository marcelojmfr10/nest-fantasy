import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cloudinaryPackage, { type UploadApiResponse } from 'cloudinary';
import { ImageFolder, ImageStorage, StoredImage } from './image-storage.js';

const cloudinary = cloudinaryPackage.v2;

/**
 * Cloudinary, configurado con CLOUDINARY_URL (`cloudinary://<api_key>:<api_secret>@<cloud_name>`).
 * Sin esa variable la API arranca, pero subir una imagen responde 503.
 */
@Injectable()
export class CloudinaryImageStorage extends ImageStorage {
  private readonly logger = new Logger(CloudinaryImageStorage.name);
  private readonly configured: boolean;

  constructor(config: ConfigService) {
    super();
    const url = config.get<string>('CLOUDINARY_URL');
    this.configured = Boolean(url);
    if (url) {
      const { username, password, hostname } = new URL(url);
      cloudinary.config({
        cloud_name: hostname,
        api_key: decodeURIComponent(username),
        api_secret: decodeURIComponent(password),
        secure: true,
      });
    }
  }

  upload(content: Buffer, folder: ImageFolder): Promise<StoredImage> {
    if (!this.configured) {
      throw new ServiceUnavailableException('Image storage is not configured');
    }
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `fantasy/${folder}`,
          resource_type: 'image',
          allowed_formats: ['jpg', 'png', 'webp'],
        },
        (error, result?: UploadApiResponse) => {
          if (error || !result) {
            this.logger.error('Error al subir la imagen', error);
            reject(new ServiceUnavailableException('Image upload failed'));
            return;
          }
          resolve({ url: result.secure_url, publicId: result.public_id });
        },
      );
      stream.end(content);
    });
  }

  async remove(publicId: string): Promise<void> {
    if (!this.configured) {
      return;
    }
    try {
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
    } catch (error) {
      // La imagen huérfana no debe hacer fallar una operación ya guardada.
      this.logger.warn(`No se pudo borrar la imagen ${publicId}`, error);
    }
  }
}
