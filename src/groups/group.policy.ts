import { Policy, type PolicyBefore } from '@nestjs/authorization';
import { AuthUser } from '../auth/auth-user.js';
import { Role } from '../generated/prisma/enums.js';

/** Un grupo y sus miembros los gestiona su administrador, o un ADMIN de la aplicación. */
@Policy()
export class GroupPolicy implements PolicyBefore<AuthUser> {
  before(user: AuthUser | null): boolean | undefined {
    return user?.role === Role.ADMIN ? true : undefined;
  }

  manage(user: AuthUser, group: { adminId: string }): boolean {
    return group.adminId === user.id;
  }
}
