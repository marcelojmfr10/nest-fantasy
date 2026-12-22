import { Injectable } from '@nestjs/common';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { orNotFound } from '../common/errors/app.exception.js';
import { contains, pageArgs, paginated } from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CountryDto } from './dto/country.dto.js';

const countrySelect = {
  id: true,
  name: true,
  _count: { select: { teams: true, users: true } },
} satisfies Prisma.CountrySelect;

@Injectable()
export class CountriesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: PaginationQueryDto) {
    const where: Prisma.CountryWhereInput = query.filter
      ? { name: contains(query.filter) }
      : {};
    const [data, total] = await this.prisma.$transaction([
      this.prisma.country.findMany({
        where,
        select: countrySelect,
        orderBy: { name: 'asc' },
        ...pageArgs(query),
      }),
      this.prisma.country.count({ where }),
    ]);
    return paginated(data, total, query);
  }

  /** Lista corta para selectores (pública: la usa el registro). */
  options() {
    return this.prisma.country.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(id: number) {
    return orNotFound(
      await this.prisma.country.findUnique({
        where: { id },
        select: countrySelect,
      }),
    );
  }

  create(dto: CountryDto) {
    return this.prisma.country.create({ data: dto, select: countrySelect });
  }

  update(id: number, dto: CountryDto) {
    return this.prisma.country.update({
      where: { id },
      data: dto,
      select: countrySelect,
    });
  }

  async remove(id: number): Promise<void> {
    await this.prisma.country.delete({ where: { id } });
  }
}
