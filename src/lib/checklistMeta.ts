export type ChecklistMonthEntry = {
  count: number;
  updatedAt: string | null;
};

/**
 * Keyed by month_year ("YYYY-MM") -> item_id -> { count, updatedAt }
 */
export type ChecklistProgressMap = Record<string, Record<string, ChecklistMonthEntry>>;

export const CHECKLIST_PROGRESS_STORE_KEY = 'checklist_progress_v1';

const ITER_PREFIX = 'iter:';

export function parseChecklistTarget(item: {
  category?: string | null;
  target_count?: number | null;
}): number {
  if (typeof item.target_count === 'number' && Number.isFinite(item.target_count) && item.target_count >= 1) {
    return Math.min(31, Math.round(item.target_count));
  }
  const raw = (item.category || '').trim();
  if (raw.startsWith(ITER_PREFIX)) {
    const parsed = parseInt(raw.slice(ITER_PREFIX.length), 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      return Math.min(31, parsed);
    }
  }
  return 1;
}

export function serializeChecklistCategory(targetCount: number): string {
  const safe = Math.max(1, Math.min(31, Math.round(targetCount || 1)));
  return safe > 1 ? `${ITER_PREFIX}${safe}` : 'General';
}

export function formatChecklistFrequency(targetCount: number): string {
  return targetCount > 1 ? `${targetCount} veces al mes` : '1 vez al mes';
}

export function resolveItemMonthCount(
  itemId: string,
  monthYear: string,
  targetCount: number,
  progressMap: ChecklistProgressMap,
  logCompleted?: boolean
): number {
  const stored = progressMap[monthYear]?.[itemId];
  if (stored && typeof stored.count === 'number' && stored.count >= 0) {
    if (logCompleted && stored.count < targetCount) {
      return targetCount;
    }
    return Math.min(targetCount, stored.count);
  }
  return logCompleted ? targetCount : 0;
}
