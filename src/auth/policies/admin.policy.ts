import { Policy } from '@nestjs/authorization';
import { Role } from '../../generated/prisma/enums.js';
import { AuthUser } from '../auth-user.js';

/** Escrituras de catálogos y datos personales de otros usuarios: solo el rol ADMIN. */
@Policy()
export class AdminPolicy {
  manage(user: AuthUser | null): boolean {
    return user?.role === Role.ADMIN;
  }
}
