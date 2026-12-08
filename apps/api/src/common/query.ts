import type { Paginated } from '@physio/shared';

export const USER_SUMMARY = { id: true, name: true, color: true } as const;
export const PATIENT_SUMMARY = {
  id: true,
  mrn: true,
  firstName: true,
  lastName: true,
} as const;

export async function paginate<T>(
  page: number,
  pageSize: number,
  run: (args: { skip: number; take: number }) => Promise<[T[], number]>,
): Promise<Paginated<T>> {
  const [items, total] = await run({
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Case-insensitive "contains" filter for MongoDB, safe against regex injection (Prisma escapes it). */
export const icontains = (value: string) => ({
  contains: value,
  mode: 'insensitive' as const,
});

/**
 * Matches documents where an optional field is null OR absent.
 * In MongoDB, Prisma's `{ field: null }` only matches stored nulls, and Prisma does not
 * store optional fields that were never set — so a bare `null` filter silently misses them.
 */
export const isNull = <K extends string>(field: K) =>
  ({ OR: [{ [field]: null }, { [field]: { isSet: false } }] }) as {
    OR: Record<K, null | { isSet: false }>[];
  };
