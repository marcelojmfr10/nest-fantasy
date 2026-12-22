import { Injectable } from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const teamSummary = {
  id: true,
  name: true,
  imageUrl: true,
  isImageSquare: true,
  country: { select: { id: true, name: true } },
} satisfies Prisma.TeamSelect;

/** Equipos que participan en un torneo. */
@Injectable()
export class TournamentTeamsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(tournamentId: number, query: PaginationQueryDto) {
    await this.ensureTournament(tournamentId);
    const where: Prisma.TournamentTeamWhereInput = {
      tournamentId,
      ...(query.filter ? { team: { name: contains(query.filter) } } : {}),
    };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.tournamentTeam.findMany({
        where,
        select: { id: true, team: { select: teamSummary } },
        orderBy: [{ team: { name: 'asc' } }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.tournamentTeam.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /** Equipos del torneo para elegir local y visitante de un partido. */
  async options(tournamentId: number) {
    await this.ensureTournament(tournamentId);
    const rows = await this.prisma.tournamentTeam.findMany({
      where: { tournamentId },
      select: {
        team: {
          select: { id: true, name: true, imageUrl: true, isImageSquare: true },
        },
      },
      orderBy: { team: { name: 'asc' } },
    });
    return rows.map((row) => row.team);
  }

  async add(tournamentId: number, teamId: number) {
    await this.ensureTournament(tournamentId);
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true },
    });
    if (!team) {
      throw new AppException(ErrorCode.InvalidTeam);
    }
    // Un equipo repetido lo rechaza el índice único (409 ERR003).
    return this.prisma.tournamentTeam.create({
      data: { tournamentId, teamId },
      select: { id: true, team: { select: teamSummary } },
    });
  }

  async remove(tournamentId: number, teamId: number): Promise<void> {
    await this.prisma.tournamentTeam.delete({
      where: { tournamentId_teamId: { tournamentId, teamId } },
    });
  }

  private async ensureTournament(id: number): Promise<void> {
    orNotFound(
      await this.prisma.tournament.findUnique({
        where: { id },
        select: { id: true },
      }),
    );
  }
}
