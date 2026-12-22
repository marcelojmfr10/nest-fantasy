import { PaginationQueryDto } from './dto/pagination-query.dto.js';

export interface PageMeta {
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

/** `skip`/`take` para Prisma. Usar siempre junto con un `orderBy`. */
export function pageArgs(query: PaginationQueryDto): {
  skip: number;
  take: number;
} {
  return { skip: (query.page - 1) * query.limit, take: query.limit };
}

export function paginated<T>(
  data: T[],
  total: number,
  query: PaginationQueryDto,
): Paginated<T> {
  return {
    data,
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      pages: Math.ceil(total / query.limit),
    },
  };
}

/** Filtro de texto de Prisma que ignora mayúsculas (Postgres distingue por defecto). */
export function contains(filter: string): {
  contains: string;
  mode: 'insensitive';
} {
  return { contains: filter, mode: 'insensitive' };
}
