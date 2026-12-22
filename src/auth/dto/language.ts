import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export const LANGUAGES = ['es', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Idioma de los correos. Por defecto, español. */
export function IsLanguage(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ enum: LANGUAGES, default: 'es' }),
    IsOptional(),
    IsIn(LANGUAGES),
  );
}
