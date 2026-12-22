import { Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeNotifier } from '../realtime/realtime-notifier.service.js';
import { AddMemberDto } from './dto/group.dto.js';
import { createEmptyPredictions } from './empty-predictions.js';
import { normalizeGroupCode } from './group-code.js';
import { GroupsService } from './groups.service.js';

/** Sin correo ni teléfono: la lista la ven todos los usuarios autenticados. */
const memberSelect = {
  id: true,
  groupId: true,
  isActive: true,
  user: {
    select: { id: true, firstName: true, lastName: true, photoUrl: true },
  },
} satisfies Prisma.UserGroupSelect;

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly groups: GroupsService,
    private readonly realtime: RealtimeNotifier,
  ) {}

  async findAll(groupId: number, query: PaginationQueryDto) {
    orNotFound(
      await this.prisma.group.findUnique({
        where: { id: groupId },
        select: { id: true },
      }),
    );
    const where: Prisma.UserGroupWhereInput = {
      groupId,
      ...(query.filter
        ? {
            OR: [
              { user: { firstName: contains(query.filter) } },
              { user: { lastName: contains(query.filter) } },
            ],
          }
        : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.userGroup.findMany({
        where,
        select: memberSelect,
        orderBy: [
          { user: { firstName: 'asc' } },
          { user: { lastName: 'asc' } },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.userGroup.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /** Membresía del usuario en el grupo (404 si no pertenece). */
  async findMine(groupId: number, userId: string) {
    return orNotFound(
      await this.prisma.userGroup.findUnique({
        where: { userId_groupId: { userId, groupId } },
        select: memberSelect,
      }),
    );
  }

  /**
   * Unirse con el código. La membresía queda inactiva hasta que el administrador del
   * grupo la active (como en el backend .NET).
   */
  async join(user: AuthUser, code: string) {
    const group = await this.prisma.group.findUnique({
      where: { code: normalizeGroupCode(code) },
      select: { id: true, tournamentId: true, isActive: true },
    });
    if (!group?.isActive) {
      throw new AppException(ErrorCode.InvalidGroupCode);
    }
    const member = await this.addMembership(group, user.id, false);
    this.realtime.membersChanged(group.id);
    return member;
  }

  /** El administrador del grupo (o un ADMIN) agrega un usuario, activo por defecto. */
  async add(caller: AuthUser, groupId: number, dto: AddMemberDto) {
    const group = await this.groups.authorizeManage(caller, groupId);
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true },
    });
    if (!user) {
      throw new AppException(ErrorCode.InvalidUser);
    }
    const member = await this.addMembership(
      group,
      user.id,
      dto.isActive ?? true,
    );
    this.realtime.membersChanged(group.id);
    this.realtime.groupsChanged(user.id);
    return member;
  }

  /**
   * Activa o desactiva un miembro. El miembro se busca dentro del grupo de la ruta: un id
   * de otro grupo responde 404.
   */
  async update(
    caller: AuthUser,
    groupId: number,
    memberId: number,
    isActive: boolean,
  ) {
    await this.groups.authorizeManage(caller, groupId);
    const { count } = await this.prisma.userGroup.updateMany({
      where: { id: memberId, groupId },
      data: { isActive },
    });
    if (count === 0) {
      throw AppException.notFound(ErrorCode.InvalidUserGroup);
    }
    this.realtime.membersChanged(groupId);
    return this.prisma.userGroup.findUniqueOrThrow({
      where: { id: memberId },
      select: memberSelect,
    });
  }

  /** Membresía y pronósticos vacíos en una transacción. Repetido: 409 ERR003. */
  private addMembership(
    group: { id: number; tournamentId: number },
    userId: string,
    isActive: boolean,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const member = await tx.userGroup.create({
        data: { groupId: group.id, userId, isActive },
        select: memberSelect,
      });
      await createEmptyPredictions(tx, group, userId);
      return member;
    });
  }
}
