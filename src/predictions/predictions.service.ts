import { BadRequestException, HttpStatus, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { Role } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdatePredictionDto } from './dto/prediction.dto.js';
import {
  arePredictionsVisible,
  isOpenForPredictions,
  PREDICTION_CUTOFF_MS,
} from './prediction-window.js';

const teamSummary = {
  select: { id: true, name: true, imageUrl: true, isImageSquare: true },
} as const;

const ownPredictionSelect = {
  id: true,
  groupId: true,
  matchId: true,
  goalsLocal: true,
  goalsVisitor: true,
  points: true,
  match: {
    select: {
      id: true,
      date: true,
      isClosed: true,
      goalsLocal: true,
      goalsVisitor: true,
      local: teamSummary,
      visitor: teamSummary,
    },
  },
} satisfies Prisma.PredictionSelect;

type OwnPrediction = Prisma.PredictionGetPayload<{
  select: typeof ownPredictionSelect;
}>;

export interface Position {
  position: number;
  points: number;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    photoUrl: string | null;
  };
}

function teamFilter(filter?: string): Prisma.PredictionWhereInput {
  return filter
    ? {
        OR: [
          { match: { local: { name: contains(filter) } } },
          { match: { visitor: { name: contains(filter) } } },
        ],
      }
    : {};
}

/** Agrega `isOpen`: si el pronóstico todavía se puede editar. */
function withIsOpen(prediction: OwnPrediction, now: Date) {
  return { ...prediction, isOpen: isOpenForPredictions(prediction.match, now) };
}

@Injectable()
export class PredictionsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Pronósticos propios en un grupo: abiertos primero y por fecha. */
  async findMine(userId: string, groupId: number, query: PaginationQueryDto) {
    await this.ensureGroup(groupId);
    const where: Prisma.PredictionWhereInput = {
      groupId,
      userId,
      ...teamFilter(query.filter),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.prediction.findMany({
        where,
        select: ownPredictionSelect,
        orderBy: [
          { match: { isClosed: 'asc' } },
          { match: { date: 'asc' } },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.prediction.count({ where }),
    ]);
    const now = new Date();
    return paginated(
      data.map((p) => withIsOpen(p, now)),
      total,
      query,
    );
  }

  /** Pronósticos propios de partidos con resultado, con sus puntos. */
  async findMyBalance(
    userId: string,
    groupId: number,
    query: PaginationQueryDto,
  ) {
    await this.ensureGroup(groupId);
    const where: Prisma.PredictionWhereInput = {
      groupId,
      userId,
      match: { goalsLocal: { not: null }, goalsVisitor: { not: null } },
      ...teamFilter(query.filter),
    };
    const [data, total, sum] = await this.prisma.$transaction([
      this.prisma.prediction.findMany({
        where,
        select: ownPredictionSelect,
        orderBy: [{ match: { date: 'asc' } }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.prediction.count({ where }),
      this.prisma.prediction.aggregate({
        where: { groupId, userId, points: { not: null } },
        _sum: { points: true },
      }),
    ]);
    return {
      ...paginated(data, total, query),
      totalPoints: sum._sum.points ?? 0,
    };
  }

  /**
   * Edita un pronóstico propio. La escritura es condicional (dueño, partido sin resultado,
   * fuera del plazo de 10 minutos y miembro activo), así que dos peticiones simultáneas o el
   * paso del tiempo entre la comprobación y el guardado no la saltan.
   */
  async update(userId: string, id: number, dto: UpdatePredictionDto) {
    if ((dto.goalsLocal === null) !== (dto.goalsVisitor === null)) {
      throw new BadRequestException(
        'goalsLocal and goalsVisitor must be set together',
      );
    }
    const now = new Date();
    const { count } = await this.prisma.prediction.updateMany({
      where: {
        id,
        userId,
        match: {
          goalsLocal: null,
          goalsVisitor: null,
          date: { gt: new Date(now.getTime() + PREDICTION_CUTOFF_MS) },
        },
        group: { members: { some: { userId, isActive: true } } },
      },
      data: { goalsLocal: dto.goalsLocal, goalsVisitor: dto.goalsVisitor },
    });

    const prediction = await this.prisma.prediction.findFirst({
      where: { id, userId },
      select: {
        ...ownPredictionSelect,
        group: {
          select: {
            members: { where: { userId }, select: { isActive: true } },
          },
        },
      },
    });
    if (!prediction) {
      // Un pronóstico ajeno se trata como inexistente.
      throw AppException.notFound(ErrorCode.InvalidPrediction);
    }
    if (count === 0) {
      if (!isOpenForPredictions(prediction.match, now)) {
        throw new AppException(ErrorCode.PredictionsClosed);
      }
      throw new AppException(ErrorCode.InactiveMember, HttpStatus.FORBIDDEN);
    }
    const { group: _group, ...result } = prediction;
    return withIsOpen(result, now);
  }

  /**
   * Pronósticos de todos los miembros para un partido. Solo para miembros del grupo (o
   * ADMIN) y solo cuando ya no se pueden cambiar.
   */
  async findByMatch(
    user: AuthUser,
    groupId: number,
    matchId: number,
    query: PaginationQueryDto,
  ) {
    const group = await this.ensureGroup(groupId);
    if (user.role !== Role.ADMIN) {
      const member = await this.prisma.userGroup.findUnique({
        where: { userId_groupId: { userId: user.id, groupId } },
        select: { id: true },
      });
      if (!member) {
        throw new AppException(ErrorCode.NotGroupMember, HttpStatus.FORBIDDEN);
      }
    }
    const match = await this.prisma.match.findFirst({
      where: { id: matchId, tournamentId: group.tournamentId },
      select: { date: true, goalsLocal: true, goalsVisitor: true },
    });
    if (!match) {
      throw AppException.notFound(ErrorCode.InvalidMatch);
    }
    if (!arePredictionsVisible(match, new Date())) {
      throw new AppException(ErrorCode.PredictionsHidden, HttpStatus.FORBIDDEN);
    }

    const where: Prisma.PredictionWhereInput = {
      groupId,
      matchId,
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
      this.prisma.prediction.findMany({
        where,
        select: {
          id: true,
          goalsLocal: true,
          goalsVisitor: true,
          points: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              photoUrl: true,
            },
          },
        },
        orderBy: [
          { user: { firstName: 'asc' } },
          { user: { lastName: 'asc' } },
          { id: 'asc' },
        ],
        ...pageArgs(query),
      }),
      this.prisma.prediction.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /**
   * Tabla de posiciones (pública). Suma en SQL los puntos de partidos cerrados por usuario;
   * la posición se calcula antes de filtrar, así que no cambia al buscar por nombre.
   */
  async positions(groupId: number, query: PaginationQueryDto) {
    await this.ensureGroup(groupId);
    const { skip, take } = pageArgs(query);
    const nameFilter = query.filter
      ? Prisma.sql`WHERE first_name ILIKE ${'%' + query.filter + '%'} OR last_name ILIKE ${'%' + query.filter + '%'}`
      : Prisma.empty;

    const ranked = Prisma.sql`
      WITH totals AS (
        SELECT user_id, SUM(points)::int AS points
        FROM predictions
        WHERE group_id = ${groupId} AND points IS NOT NULL
        GROUP BY user_id
      ),
      ranked AS (
        SELECT u.id, u.first_name, u.last_name, u.photo_url, t.points,
               RANK() OVER (ORDER BY t.points DESC)::int AS position
        FROM totals t
        JOIN users u ON u.id = t.user_id
      )`;

    const [rows, [{ total }]] = await Promise.all([
      this.prisma.$queryRaw<
        {
          id: string;
          first_name: string;
          last_name: string;
          photo_url: string | null;
          points: number;
          position: number;
        }[]
      >`${ranked}
        SELECT * FROM ranked ${nameFilter}
        ORDER BY points DESC, first_name, last_name, id
        LIMIT ${take} OFFSET ${skip}`,
      this.prisma.$queryRaw<{ total: number }[]>`${ranked}
        SELECT COUNT(*)::int AS total FROM ranked ${nameFilter}`,
    ]);

    const data: Position[] = rows.map((row) => ({
      position: row.position,
      points: row.points,
      user: {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        photoUrl: row.photo_url,
      },
    }));
    return paginated(data, total, query);
  }

  private async ensureGroup(id: number): Promise<{ tournamentId: number }> {
    return orNotFound(
      await this.prisma.group.findUnique({
        where: { id },
        select: { tournamentId: true },
      }),
    );
  }
}
