import { BadRequestException, Injectable } from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeNotifier } from '../realtime/realtime-notifier.service.js';
import { CreateMatchDto, UpdateMatchDto } from './dto/match.dto.js';
import { EXACT_SCORE_POINTS, isFinished } from './scoring.js';

const teamSummary = {
  select: { id: true, name: true, imageUrl: true, isImageSquare: true },
} as const;

export const matchSelect = {
  id: true,
  tournamentId: true,
  date: true,
  isActive: true,
  isClosed: true,
  goalsLocal: true,
  goalsVisitor: true,
  localId: true,
  visitorId: true,
  local: teamSummary,
  visitor: teamSummary,
  tournament: { select: { id: true, name: true } },
} satisfies Prisma.MatchSelect;

@Injectable()
export class MatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeNotifier,
  ) {}

  /** Abiertos primero y por fecha, como en el backend .NET. */
  async findByTournament(tournamentId: number, query: PaginationQueryDto) {
    await this.ensureTournament(tournamentId);
    const where: Prisma.MatchWhereInput = {
      tournamentId,
      ...(query.filter
        ? {
            OR: [
              { local: { name: contains(query.filter) } },
              { visitor: { name: contains(query.filter) } },
            ],
          }
        : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.match.findMany({
        where,
        select: matchSelect,
        orderBy: [{ isClosed: 'asc' }, { date: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.match.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  async findOne(id: number) {
    return orNotFound(
      await this.prisma.match.findUnique({
        where: { id },
        select: matchSelect,
      }),
    );
  }

  /**
   * Crea el partido y, en la misma transacción, los pronósticos vacíos de todos los
   * miembros de los grupos del torneo.
   */
  async create(tournamentId: number, dto: CreateMatchDto) {
    await this.ensureTournament(tournamentId);
    await this.ensureTeams(tournamentId, dto.localId, dto.visitorId);

    const created = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.create({
        data: {
          tournamentId,
          date: dto.date,
          localId: dto.localId,
          visitorId: dto.visitorId,
          isActive: dto.isActive ?? true,
        },
        select: matchSelect,
      });
      const memberships = await tx.userGroup.findMany({
        where: { group: { tournamentId } },
        select: { groupId: true, userId: true },
      });
      if (memberships.length > 0) {
        await tx.prediction.createMany({
          data: memberships.map(({ groupId, userId }) => ({
            tournamentId,
            groupId,
            userId,
            matchId: match.id,
          })),
          skipDuplicates: true,
        });
      }
      return match;
    });
    this.realtime.matchChanged(tournamentId, created.id);
    return created;
  }

  /**
   * Con los dos marcadores, cierra el partido y asigna los puntos en la misma transacción
   * (único lugar donde se asignan). Con los dos en null, lo reabre y quita los puntos.
   */
  async update(id: number, dto: UpdateMatchDto) {
    const current = orNotFound(
      await this.prisma.match.findUnique({
        where: { id },
        select: {
          tournamentId: true,
          localId: true,
          visitorId: true,
          goalsLocal: true,
          goalsVisitor: true,
        },
      }),
    );

    const localId = dto.localId ?? current.localId;
    const visitorId = dto.visitorId ?? current.visitorId;
    if (dto.localId !== undefined || dto.visitorId !== undefined) {
      await this.ensureTeams(current.tournamentId, localId, visitorId);
    }

    const score = {
      goalsLocal:
        dto.goalsLocal !== undefined ? dto.goalsLocal : current.goalsLocal,
      goalsVisitor:
        dto.goalsVisitor !== undefined
          ? dto.goalsVisitor
          : current.goalsVisitor,
    };
    const finished = isFinished(score);
    if (
      !finished &&
      (score.goalsLocal !== null || score.goalsVisitor !== null)
    ) {
      throw new BadRequestException(
        'goalsLocal and goalsVisitor must be set together',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const match = await tx.match.update({
        where: { id },
        data: {
          date: dto.date,
          isActive: dto.isActive,
          localId,
          visitorId,
          goalsLocal: score.goalsLocal,
          goalsVisitor: score.goalsVisitor,
          isClosed: finished,
        },
        select: matchSelect,
      });

      if (finished) {
        // Primero 0 a todos (también a los vacíos) y luego 10 a los exactos.
        await tx.prediction.updateMany({
          where: { matchId: id },
          data: { points: 0 },
        });
        await tx.prediction.updateMany({
          where: {
            matchId: id,
            goalsLocal: score.goalsLocal,
            goalsVisitor: score.goalsVisitor,
          },
          data: { points: EXACT_SCORE_POINTS },
        });
      } else {
        await tx.prediction.updateMany({
          where: { matchId: id },
          data: { points: null },
        });
      }
      return match;
    });
    this.realtime.matchChanged(updated.tournamentId, id);
    return updated;
  }

  /**
   * Borra el partido junto con sus pronósticos vacíos. Si alguien ya pronosticó,
   * no se borra (409 ERR002).
   */
  async remove(id: number): Promise<void> {
    const { tournamentId } = await this.prisma.$transaction(async (tx) => {
      await tx.prediction.deleteMany({
        where: { matchId: id, goalsLocal: null, goalsVisitor: null },
      });
      return tx.match.delete({ where: { id }, select: { tournamentId: true } });
    });
    this.realtime.matchChanged(tournamentId, id);
  }

  private async ensureTournament(id: number): Promise<void> {
    orNotFound(
      await this.prisma.tournament.findUnique({
        where: { id },
        select: { id: true },
      }),
    );
  }

  /** Local y visitante distintos y ambos inscritos en el torneo. */
  private async ensureTeams(
    tournamentId: number,
    localId: number,
    visitorId: number,
  ) {
    if (localId === visitorId) {
      throw new AppException(ErrorCode.InvalidVisitor);
    }
    const rows = await this.prisma.tournamentTeam.findMany({
      where: { tournamentId, teamId: { in: [localId, visitorId] } },
      select: { teamId: true },
    });
    const enrolled = new Set(rows.map((row) => row.teamId));
    if (!enrolled.has(localId)) {
      throw new AppException(ErrorCode.InvalidLocal);
    }
    if (!enrolled.has(visitorId)) {
      throw new AppException(ErrorCode.InvalidVisitor);
    }
  }
}
