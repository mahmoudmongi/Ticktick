/**
 * Persisted state arrives from disk, another tab, or an older build, so anything the
 * store reads has to survive a bad shape. Arrays become arrays, settings stay an object,
 * and an unusable view falls back to the default instead of crashing a view on first paint.
 */
export const sanitizeSaved = <T extends Record<string, unknown>>(
  saved: Partial<T> | undefined,
  current: T,
  listKeys: readonly string[],
): T => {
  const merged = { ...current, ...(saved ?? {}) } as Record<string, unknown>;
  const base = current as Record<string, unknown>;

  for (const key of listKeys) {
    if (!Array.isArray(merged[key])) merged[key] = base[key];
  }

  const settings = merged.settings;
  merged.settings = {
    ...(base.settings as Record<string, unknown> | undefined),
    ...(settings && typeof settings === 'object' && !Array.isArray(settings)
      ? (settings as Record<string, unknown>)
      : {}),
  };

  const view = merged.view as { type?: unknown; id?: unknown } | undefined;
  const usable = view && typeof view === 'object' && typeof view.type === 'string' && typeof view.id === 'string';
  if (!usable) merged.view = base.view;

  return merged as T;
};
