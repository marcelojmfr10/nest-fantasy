import { Role } from '../generated/prisma/enums.js';

/**
 * Columnas de un usuario que pueden salir en respuestas. Nunca incluye el hash de la
 * contraseña ni los contadores de bloqueo.
 */
export const authUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  photoUrl: true,
  role: true,
  countryId: true,
} as const;

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  photoUrl: string | null;
  role: Role;
  countryId: number;
}

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: AuthUser;
    refreshTokens: false;
  }
}
