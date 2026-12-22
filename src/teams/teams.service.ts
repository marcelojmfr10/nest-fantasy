import { Injectable } from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException, orNotFound } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { imageData, ImageUploader } from '../storage/image-uploader.service.js';
import { CreateTeamDto, UpdateTeamDto } from './dto/team.dto.js';

const teamSelect = {
  id: true,
  name: true,
  imageUrl: true,
  isImageSquare: true,
  countryId: true,
  country: { select: { id: true, name: true } },
  _count: { select: { tournamentTeams: true } },
} satisfies Prisma.TeamSelect;

@Injectable()
export class TeamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImageUploader,
  ) {}

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.TeamWhereInput = query.filter
      ? {
          OR: [
            { name: contains(query.filter) },
            { country: { name: contains(query.filter) } },
          ],
        }
      : {};
    const [data, total] = await this.prisma.$transaction([
      this.prisma.team.findMany({
        where,
        select: teamSelect,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.team.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  options(countryId?: number) {
    return this.prisma.team.findMany({
      where: countryId ? { countryId } : {},
      select: { id: true, name: true, imageUrl: true, isImageSquare: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: number) {
    return orNotFound(
      await this.prisma.team.findUnique({ where: { id }, select: teamSelect }),
    );
  }

  async create(dto: CreateTeamDto, file?: Express.Multer.File) {
    await this.ensureCountry(dto.countryId);
    return this.images.save(file, 'teams', (image) =>
      this.prisma.team.create({
        data: {
          name: dto.name,
          countryId: dto.countryId,
          isImageSquare: dto.isImageSquare,
          ...imageData(image),
        },
        select: teamSelect,
      }),
    );
  }

  async update(id: number, dto: UpdateTeamDto, file?: Express.Multer.File) {
    const current = orNotFound(
      await this.prisma.team.findUnique({
        where: { id },
        select: { imagePublicId: true },
      }),
    );
    if (dto.countryId !== undefined) {
      await this.ensureCountry(dto.countryId);
    }
    return this.images.save(
      file,
      'teams',
      (image) =>
        this.prisma.team.update({
          where: { id },
          data: {
            name: dto.name,
            countryId: dto.countryId,
            isImageSquare: dto.isImageSquare,
            ...imageData(image),
          },
          select: teamSelect,
        }),
      current.imagePublicId,
    );
  }

  async remove(id: number): Promise<void> {
    const { imagePublicId } = await this.prisma.team.delete({
      where: { id },
      select: { imagePublicId: true },
    });
    await this.images.discard(imagePublicId);
  }

  private async ensureCountry(countryId: number): Promise<void> {
    const country = await this.prisma.country.findUnique({
      where: { id: countryId },
      select: { id: true },
    });
    if (!country) {
      throw new AppException(ErrorCode.InvalidCountry);
    }
  }
}
