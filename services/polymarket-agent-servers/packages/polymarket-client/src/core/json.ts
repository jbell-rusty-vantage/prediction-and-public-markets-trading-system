export function stringValue(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number" || typeof value === "bigint")
    return String(value);
  return undefined;
}

export function boolValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

export function arrayFromJsonish(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function stringArrayFromJsonish(value: unknown): string[] {
  return arrayFromJsonish(value)
    .map(stringValue)
    .filter((item): item is string => item !== undefined);
}

export function firstString(...values: unknown[]): string | undefined {
  for (const value of values) {
    const stringified = stringValue(value);
    if (stringified) return stringified;
  }
  return undefined;
}

export function getRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function asRecords(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) {
    return value.map(getRecord);
  }
  return [];
}

export function extractItems(response: unknown): unknown[] {
  if (Array.isArray(response)) return response;
  const record = getRecord(response);
  for (const key of ["data", "results", "events", "markets"]) {
    const candidate = record[key];
    if (Array.isArray(candidate)) return candidate;
  }
  return [];
}
