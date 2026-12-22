import { Injectable } from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { orNotFound } from '../common/errors/app.exception.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { imageData, ImageUploader } from '../storage/image-uploader.service.js';
import {
  CreateTournamentDto,
  UpdateTournamentDto,
} from './dto/tournament.dto.js';

const tournamentSelect = {
  id: true,
  name: true,
  imageUrl: true,
  isActive: true,
  remarks: true,
  _count: { select: { tournamentTeams: true, matches: true, groups: true } },
} satisfies Prisma.TournamentSelect;

@Injectable()
export class TournamentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImageUploader,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.TournamentWhereInput = query.filter
      ? { name: contains(query.filter) }
      : {};
    const [data, total] = await this.prisma.$transaction([
      this.prisma.tournament.findMany({
        where,
        select: tournamentSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.tournament.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /** Torneos activos, para elegir al crear un grupo. */
  options() {
    return this.prisma.tournament.findMany({
      where: { isActive: true },
      select: { id: true, name: true, imageUrl: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: number) {
    return orNotFound(
      await this.prisma.tournament.findUnique({
        where: { id },
        select: tournamentSelect,
      }),
    );
  }

  create(dto: CreateTournamentDto, file?: Express.Multer.File) {
    return this.images.save(file, 'tournaments', (image) =>
      this.prisma.tournament.create({
        data: {
          name: dto.name,
          isActive: dto.isActive,
          remarks: dto.remarks,
          ...imageData(image),
        },
        select: tournamentSelect,
      }),
    );
  }

  async update(
    id: number,
    dto: UpdateTournamentDto,
    file?: Express.Multer.File,
  ) {
    const current = orNotFound(
      await this.prisma.tournament.findUnique({
        where: { id },
        select: { imagePublicId: true },
      }),
    );
    return this.images.save(
      file,
      'tournaments',
      (image) =>
        this.prisma.tournament.update({
          where: { id },
          data: {
            name: dto.name,
            isActive: dto.isActive,
            remarks: dto.remarks,
            ...imageData(image),
          },
          select: tournamentSelect,
        }),
      current.imagePublicId,
    );
  }

  async remove(id: number): Promise<void> {
    const { imagePublicId } = await this.prisma.tournament.delete({
      where: { id },
      select: { imagePublicId: true },
    });
    await this.images.discard(imagePublicId);
  }
}
