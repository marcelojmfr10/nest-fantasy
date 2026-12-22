import { pageArgs, paginated } from './pagination.js';
import { PaginationQueryDto } from './dto/pagination-query.dto.js';

function query(page: number, limit: number): PaginationQueryDto {
  return Object.assign(new PaginationQueryDto(), { page, limit });
}

describe('pagination', () => {
  it('calcula skip y take a partir de la página', () => {
    expect(pageArgs(query(3, 20))).toEqual({ skip: 40, take: 20 });
  });

  it('calcula el total de páginas redondeando hacia arriba', () => {
    expect(paginated([1, 2], 21, query(1, 10)).meta).toEqual({
      total: 21,
      page: 1,
      limit: 10,
      pages: 3,
    });
  });
});
