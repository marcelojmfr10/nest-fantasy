import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  JwtClaims,
} from '@nestjs/authentication';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthUser, authUserSelect } from './auth-user.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * `Authorization: Bearer <jwt>`. El usuario y su rol se leen de la base en cada
 * petición: un cambio de rol o un usuario borrado se aplican al momento.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<AuthUser> {
  constructor(
    private readonly prisma: PrismaService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate({ sub }: JwtClaims): Promise<AuthUser | null> | null {
    if (!sub || !UUID.test(sub)) {
      return null;
    }
    return this.prisma.user.findUnique({
      where: { id: sub },
      select: authUserSelect,
    });
  }
}
