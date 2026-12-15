export const MANDADO_TRIP_LIST_STORE_KEY = 'mandado_trip_list_v1';

export interface MandadoTripListState {
  itemIds: string[];
  label: string;
  updatedAt: string | null;
}

export const EMPTY_MANDADO_TRIP_LIST: MandadoTripListState = {
  itemIds: [],
  label: '',
  updatedAt: null,
};

export function normalizeMandadoTripList(raw: unknown): MandadoTripListState {
  if (!raw || typeof raw !== 'object') {
    return EMPTY_MANDADO_TRIP_LIST;
  }
  const obj = raw as Record<string, unknown>;
  const itemIds = Array.isArray(obj.itemIds)
    ? Array.from(
        new Set(
          obj.itemIds
            .map((id) => (typeof id === 'string' ? id.trim() : ''))
            .filter(Boolean)
        )
      )
    : [];
  const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : null;

  return {
    itemIds,
    label,
    updatedAt,
  };
}
