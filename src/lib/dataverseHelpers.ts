export function escapeODataString(value: string): string {
  return value.replace(/'/g, "''");
}

export function containsFilter(field: string, term: string): string {
  return `contains(${field}, '${escapeODataString(term)}')`;
}

export function dateRangeFilter(field: string, from?: string, to?: string): string[] {
  const parts: string[] = [];
  if (from && !to) {
    // Only a "From" date is picked (no "To" yet) — match that single day only,
    // rather than leaving the range open-ended toward the future.
    parts.push(`${field} ge ${from}T00:00:00Z`);
    parts.push(`${field} le ${from}T23:59:59Z`);
    return parts;
  }
  if (from) parts.push(`${field} ge ${from}T00:00:00Z`);
  if (to) parts.push(`${field} le ${to}T23:59:59Z`);
  return parts;
}

export function combineFilters(parts: (string | undefined | false)[], op: 'and' | 'or' = 'and'): string | undefined {
  const valid = parts.filter((p): p is string => !!p);
  if (valid.length === 0) return undefined;
  if (valid.length === 1) return valid[0];
  return valid.map(p => `(${p})`).join(` ${op} `);
}

export function todayISODate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDate(value?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function isSuccess<T>(result: { success?: boolean; data?: T | null; error?: { message?: string } | null }): result is { success: true; data: T; error?: null } {
  return !!result.success && result.data != null;
}

export function errorMessage(result: { error?: { message?: string } | null } | undefined, fallback: string): string {
  return result?.error?.message || fallback;
}
