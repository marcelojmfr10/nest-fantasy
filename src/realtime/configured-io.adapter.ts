import { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { ServerOptions } from 'socket.io';
import { corsOrigins } from '../config/cors-origins.js';

/** socket.io con los mismos orígenes CORS que la API REST. */
export class ConfiguredIoAdapter extends IoAdapter {
  constructor(private readonly app: INestApplicationContext) {
    super(app);
  }

  override createIOServer(port: number, options?: Partial<ServerOptions>) {
    const origin = corsOrigins(this.app.get(ConfigService));
    return super.createIOServer(port, {
      ...options,
      cors: { origin },
    } as ServerOptions);
  }
}
