import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { UserTokenType } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export const TOKEN_TTL_MS: Record<UserTokenType, number> = {
  CONFIRM_EMAIL: 24 * 60 * 60 * 1000,
  RESET_PASSWORD: 60 * 60 * 1000,
};

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Tokens de un solo uso que viajan en los correos. En la base solo se guarda su SHA-256.
 */
@Injectable()
export class UserTokensService {
  constructor(private readonly prisma: PrismaService) {}

  /** Crea un token nuevo y anula los anteriores sin usar del mismo tipo. */
  async issue(userId: string, type: UserTokenType): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.userToken.updateMany({
        where: { userId, type, usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.userToken.create({
        data: {
          userId,
          type,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[type]),
        },
      }),
    ]);
    return token;
  }

  /**
   * Gasta el token y devuelve su usuario, o null si no existe, ya se usó o venció.
   * La marca de uso es condicional: dos peticiones simultáneas no lo gastan dos veces.
   */
  async consume(token: string, type: UserTokenType): Promise<string | null> {
    const tokenHash = hashToken(token);
    const { count } = await this.prisma.userToken.updateMany({
      where: { tokenHash, type, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (count === 0) {
      return null;
    }
    const row = await this.prisma.userToken.findUnique({
      where: { tokenHash },
      select: { userId: true },
    });
    return row?.userId ?? null;
  }
}
