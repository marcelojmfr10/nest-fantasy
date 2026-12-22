import { ConfigService } from '@nestjs/config';

/** Orígenes de `CORS_ORIGINS`. Sin ninguno se permite cualquiera (solo para desarrollo). */
export function corsOrigins(config: ConfigService): string[] | true {
  const origins = config
    .get<string>('CORS_ORIGINS', '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return origins.length > 0 ? origins : true;
}
