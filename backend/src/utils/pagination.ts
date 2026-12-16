import { Model, FilterQuery } from 'mongoose';

export interface PaginationParams {
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: 1 | -1;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Parses and clamps server-side pagination parameters using an explicit sort allowlist
 * so admin queries always leverage indexed sort fields.
 */
export function parsePagination(
  query: Record<string, unknown>,
  allowedSortFields: readonly string[],
  defaultSortField = 'createdAt'
): PaginationParams {
  const rawPage = Number(query.page);
  const rawLimit = Number(query.limit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(50, Math.floor(rawLimit)) : 20;

  const requestedSort = typeof query.sortBy === 'string' ? query.sortBy : defaultSortField;
  const sortBy = allowedSortFields.includes(requestedSort) ? requestedSort : defaultSortField;
  const sortOrder: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;

  return { page, limit, sortBy, sortOrder };
}

export async function paginateModel<T>(
  model: Model<T>,
  filter: FilterQuery<T>,
  params: PaginationParams,
  select?: string,
  populate?: string | { path: string; select?: string }
): Promise<{ data: unknown[]; pagination: PaginationMeta }> {
  const skip = (params.page - 1) * params.limit;
  const sort: Record<string, 1 | -1> = { [params.sortBy]: params.sortOrder };

  let findQuery = model.find(filter).sort(sort).skip(skip).limit(params.limit);
  if (select) findQuery = findQuery.select(select);
  if (populate) findQuery = findQuery.populate(populate as never);

  const [data, totalItems] = await Promise.all([
    findQuery.lean(),
    model.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / params.limit));

  return {
    data,
    pagination: {
      page: params.page,
      limit: params.limit,
      totalItems,
      totalPages,
      hasNext: params.page < totalPages,
      hasPrev: params.page > 1,
    },
  };
}
