/**
 * Resolves a Dataverse choice/boolean value to its display label using the generated
 * enum objects (e.g. Cpg_cpgsModel.Cpg_cpgscpg_region), entirely client-side.
 *
 * The "*name" companion properties Dataverse normally attaches for choice columns
 * (cpg_regionname, cpg_cpgstatusname, ...) turned out not to be selectable via $select
 * in this environment — attempting to select them throws
 * "Could not find a property named '...'" — so every label in this app is resolved
 * from the raw numeric value instead of trusting a server-provided display field.
 */
export function pickLabel(enumObj: Record<number, string>, value?: number | null): string | undefined {
  return value != null ? enumObj[value] : undefined;
}

export function pickLabels(enumObj: Record<number, string>, values?: number[] | null): string | undefined {
  if (!values || values.length === 0) return undefined;
  return values.map(v => enumObj[v]).filter(Boolean).join(', ');
}
