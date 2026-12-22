import { Injectable } from '@nestjs/common';
import { AuthorizationService } from '@nestjs/authorization';
import { AuthUser } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { imageData, ImageUploader } from '../storage/image-uploader.service.js';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto.js';
import { createEmptyPredictions } from './empty-predictions.js';
import { generateGroupCode, normalizeGroupCode } from './group-code.js';
import { GroupPolicy } from './group.policy.js';

const MAX_CODE_ATTEMPTS = 5;

/** Datos públicos de un grupo: sin el código, que es lo que permite unirse. */
export const publicGroupSelect = {
  id: true,
  name: true,
  imageUrl: true,
  isActive: true,
  remarks: true,
  adminId: true,
  admin: {
    select: { id: true, firstName: true, lastName: true, photoUrl: true },
  },
  tournamentId: true,
  tournament: { select: { id: true, name: true, imageUrl: true } },
  _count: { select: { members: true } },
} satisfies Prisma.GroupSelect;

/** Para sus miembros, con el código para invitar a otros. */
const memberGroupSelect = {
  ...publicGroupSelect,
  code: true,
} satisfies Prisma.GroupSelect;

@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImageUploader,
    private readonly authorization: AuthorizationService,
  ) {}

  /** Grupos a los que pertenece el usuario. */
  async findMine(userId: string, query: PaginationQueryDto) {
    const where: Prisma.GroupWhereInput = {
      members: { some: { userId } },
      ...(query.filter ? { name: contains(query.filter) } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.group.findMany({
        where,
        select: memberGroupSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.group.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /** Grupos activos, para la vista pública de posiciones. */
  async findPublic(query: PaginationQueryDto) {
    const where: Prisma.GroupWhereInput = {
      isActive: true,
      ...(query.filter ? { name: contains(query.filter) } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.group.findMany({
        where,
        select: publicGroupSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.group.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  async findOne(id: number) {
    return orNotFound(
      await this.prisma.group.findUnique({
        where: { id },
        select: publicGroupSelect,
      }),
    );
  }

  /** Vista previa antes de unirse. */
  async findByCode(code: string) {
    const group = await this.prisma.group.findUnique({
      where: { code: normalizeGroupCode(code) },
      select: publicGroupSelect,
    });
    if (!group) {
      throw AppException.notFound(ErrorCode.InvalidGroupCode);
    }
    return group;
  }

  /**
   * Cualquier usuario crea un grupo y queda como su administrador y miembro activo,
   * con sus pronósticos vacíos para los partidos del torneo.
   */
  async create(
    user: AuthUser,
    dto: CreateGroupDto,
    file?: Express.Multer.File,
  ) {
    const tournament = await this.prisma.tournament.findUnique({
      where: { id: dto.tournamentId },
      select: { id: true, isActive: true },
    });
    if (!tournament?.isActive) {
      throw new AppException(ErrorCode.InvalidTournament);
    }

    return this.images.save(file, 'groups', (image) =>
      this.withUniqueCode((code) =>
        this.prisma.$transaction(async (tx) => {
          const group = await tx.group.create({
            data: {
              name: dto.name,
              remarks: dto.remarks,
              tournamentId: dto.tournamentId,
              adminId: user.id,
              code,
              ...imageData(image),
              members: { create: { userId: user.id, isActive: true } },
            },
            select: memberGroupSelect,
          });
          await createEmptyPredictions(tx, group, user.id);
          return group;
        }),
      ),
    );
  }

  async update(
    user: AuthUser,
    id: number,
    dto: UpdateGroupDto,
    file?: Express.Multer.File,
  ) {
    const current = await this.authorizeManage(user, id);
    return this.images.save(
      file,
      'groups',
      (image) =>
        this.prisma.group.update({
          where: { id },
          data: {
            name: dto.name,
            remarks: dto.remarks,
            isActive: dto.isActive,
            ...imageData(image),
          },
          select: memberGroupSelect,
        }),
      current.imagePublicId,
    );
  }

  /**
   * Borra el grupo con sus miembros y pronósticos vacíos. Si ya hay pronósticos con
   * marcador, no se borra (409 ERR002): mejor desactivarlo.
   */
  async remove(user: AuthUser, id: number): Promise<void> {
    const current = await this.authorizeManage(user, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.prediction.deleteMany({
        where: { groupId: id, goalsLocal: null, goalsVisitor: null },
      });
      await tx.userGroup.deleteMany({ where: { groupId: id } });
      await tx.group.delete({ where: { id } });
    });
    await this.images.discard(current.imagePublicId);
  }

  /** 404 si no existe; 403 si el usuario no es su administrador ni ADMIN. */
  async authorizeManage(
    user: AuthUser,
    groupId: number,
  ): Promise<{
    id: number;
    adminId: string;
    tournamentId: number;
    imagePublicId: string | null;
  }> {
    const group = orNotFound(
      await this.prisma.group.findUnique({
        where: { id: groupId },
        select: {
          id: true,
          adminId: true,
          tournamentId: true,
          imagePublicId: true,
        },
      }),
    );
    await this.authorization.authorize(GroupPolicy, 'manage', user, group);
    return group;
  }

  /** Reintenta con otro código si choca con uno existente (índice único). */
  private async withUniqueCode<T>(
    create: (code: string) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await create(generateGroupCode());
      } catch (error) {
        const codeTaken =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          JSON.stringify(error.meta ?? {}).includes('code');
        if (!codeTaken || attempt >= MAX_CODE_ATTEMPTS) {
          throw error;
        }
      }
    }
  }
}
