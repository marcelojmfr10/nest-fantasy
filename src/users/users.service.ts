import { Injectable } from '@nestjs/common';
import { AuthUser, authUserSelect } from '../auth/auth-user.js';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto.js';
import { AppException } from '../common/errors/app.exception.js';
import { ErrorCode } from '../common/errors/error-code.js';
import {
  contains,
  pageArgs,
  Paginated,
  paginated,
} from '../common/pagination.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findMe(userId: string): Promise<AuthUser> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: authUserSelect,
    });
  }

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<AuthUser> {
    if (dto.countryId !== undefined) {
      const country = await this.prisma.country.findUnique({
        where: { id: dto.countryId },
        select: { id: true },
      });
      if (!country) {
        throw new AppException(ErrorCode.InvalidCountry);
      }
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: dto,
      select: authUserSelect,
    });
  }

  /** Datos personales: solo para ADMIN (lo exige el controlador). */
  async findAll(query: PaginationQueryDto): Promise<Paginated<AuthUser>> {
    const where: Prisma.UserWhereInput = query.filter
      ? {
          OR: [
            { firstName: contains(query.filter) },
            { lastName: contains(query.filter) },
            { email: contains(query.filter) },
          ],
        }
      : {};
    const [data, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        select: authUserSelect,
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }, { id: 'asc' }],
        ...pageArgs(query),
      }),
      this.prisma.user.count({ where }),
    ]);
    return paginated(data, total, query);
  }
}
