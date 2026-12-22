import {
  applyDecorators,
  FileTypeValidator,
  MaxFileSizeValidator,
  ParseFilePipe,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_FIELD = 'image';

/**
 * El endpoint recibe `multipart/form-data` con una imagen opcional en el campo `image`
 * (jpeg, png o webp, máximo 2 MB). Multer la guarda en memoria.
 */
export function AcceptsImage(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    ApiConsumes('multipart/form-data', 'application/json'),
    UseInterceptors(
      FileInterceptor(IMAGE_FIELD, {
        limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
      }),
    ),
  );
}

/** Parámetro con la imagen validada (tipo real por contenido y tamaño). */
export function ImageFile(): ParameterDecorator {
  return UploadedFile(
    new ParseFilePipe({
      fileIsRequired: false,
      validators: [
        new MaxFileSizeValidator({ maxSize: MAX_IMAGE_BYTES }),
        new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
      ],
    }),
  );
}
