import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfiguredIoAdapter } from './realtime/configured-io.adapter.js';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

/**
 * Configuración común a `main.ts` y a las pruebas e2e, para que prueben la misma app.
 */
export function setupApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app));
  app.enableShutdownHooks();
}
