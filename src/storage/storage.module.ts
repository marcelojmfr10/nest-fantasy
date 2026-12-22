import { Global, Module } from '@nestjs/common';
import { CloudinaryImageStorage } from './cloudinary-image.storage.js';
import { ImageStorage } from './image-storage.js';
import { ImageUploader } from './image-uploader.service.js';

@Global()
@Module({
  providers: [
    { provide: ImageStorage, useClass: CloudinaryImageStorage },
    ImageUploader,
  ],
  exports: [ImageStorage, ImageUploader],
})
export class StorageModule {}
