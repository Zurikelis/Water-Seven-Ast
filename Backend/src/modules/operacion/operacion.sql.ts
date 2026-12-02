import { AppError } from '../../errors/app-error.js';

// columns is a fixed, server-owned map; only values from patch become SQL parameters.
export function setClause(columns: Record<string, string>, patch: Record<string, unknown>, firstIndex: number) {
  const entries = Object.entries(patch).filter(([key, value]) => value !== undefined && Object.hasOwn(columns, key));
  return {
    sql: entries.map(([key], index) => `${columns[key]}=$${firstIndex + index}`).join(','),
    values: entries.map(([, value]) => value),
  };
}

export async function dbCall<T>(work: () => Promise<T>, code: 'BAD_REQUEST' | 'CONFLICT' = 'CONFLICT'): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error !== null && typeof error === 'object' && 'code' in error && error.code === 'P0001' &&
      'message' in error && typeof error.message === 'string' && error.message) {
      throw new AppError(code, error.message);
    }
    throw error;
  }
}