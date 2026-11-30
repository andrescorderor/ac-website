export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'quincenal' | 'monthly' | 'yearly';

export type ReminderCategory =
  | 'Personal'
  | 'Trabajo'
  | 'Pago'
  | 'Hogar'
  | 'Salud'
  | 'Cumpleaños'
  | 'Documento'
  | 'Otro';

export const REMINDER_CATEGORIES: { value: ReminderCategory; label: string }[] = [
  { value: 'Personal', label: '📌 Personal' },
  { value: 'Trabajo', label: '💼 Trabajo' },
  { value: 'Pago', label: '💳 Pago' },
  { value: 'Hogar', label: '🏠 Hogar' },
  { value: 'Salud', label: '💊 Salud' },
  { value: 'Cumpleaños', label: '🎂 Cumpleaños' },
  { value: 'Documento', label: '📄 Documento' },
  { value: 'Otro', label: '✨ Otro' },
];

export const WEEKDAY_OPTIONS: { day: number; short: string; label: string; plural: string }[] = [
  { day: 1, short: 'L', label: 'Lun', plural: 'lunes' },
  { day: 2, short: 'M', label: 'Mar', plural: 'martes' },
  { day: 3, short: 'Mi', label: 'Mié', plural: 'miércoles' },
  { day: 4, short: 'J', label: 'Jue', plural: 'jueves' },
  { day: 5, short: 'V', label: 'Vie', plural: 'viernes' },
  { day: 6, short: 'S', label: 'Sáb', plural: 'sábados' },
  { day: 0, short: 'D', label: 'Dom', plural: 'domingos' },
];

const SHORT_BY_DAY: Record<number, string> = {
  0: 'Dom',
  1: 'Lun',
  2: 'Mar',
  3: 'Mié',
  4: 'Jue',
  5: 'Vie',
  6: 'Sáb',
};

const PLURAL_BY_DAY: Record<number, string> = {
  0: 'domingos',
  1: 'lunes',
  2: 'martes',
  3: 'miércoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sábados',
};

const SAFE_DB_CATEGORIES = new Set(['Cumpleaños', 'Documento', 'Pago', 'Otro']);
const META_HEADER_REGEX = /^\[\[rem:v1\|([^\]]+)\]\]\n?/;
const DAY_MS = 1000 * 60 * 60 * 24;

export interface ParsedReminderMeta {
  freq: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  category: ReminderCategory;
  completed: boolean;
  lastDoneDate: string | null;
  cleanNotes: string;
}

export function parseLocalDate(dateStr?: string | null): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const clean = dateStr.split('T')[0].trim();
  const parts = clean.split('-');
  if (parts.length < 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
  const dt = new Date(y, m, d);
  dt.setHours(0, 0, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function toLocalDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function getWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0 Sun .. 6 Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diffToMonday);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function normalizeCategory(raw?: string | null): ReminderCategory {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'personal') return 'Personal';
  if (val === 'trabajo') return 'Trabajo';
  if (val === 'pago') return 'Pago';
  if (val === 'hogar') return 'Hogar';
  if (val === 'salud') return 'Salud';
  if (val === 'cumpleaños' || val === 'cumpleanos') return 'Cumpleaños';
  if (val === 'documento') return 'Documento';
  return 'Otro';
}

export function toSafeDbReminderCategory(cat: ReminderCategory): 'Cumpleaños' | 'Documento' | 'Pago' | 'Otro' {
  if (SAFE_DB_CATEGORIES.has(cat)) {
    return cat as 'Cumpleaños' | 'Documento' | 'Pago' | 'Otro';
  }
  return 'Otro';
}

export function extractReminderAnchorDate(row: {
  date?: string | null;
  event_date?: string | null;
  created_at?: string | null;
}): string {
  const raw = row.date || row.event_date || (row.created_at ? row.created_at.split('T')[0] : '');
  return typeof raw === 'string' ? raw.split('T')[0] : '';
}

export function parseReminderMeta(row: {
  date?: string | null;
  event_date?: string | null;
  created_at?: string | null;
  category?: string | null;
  recurring?: boolean | null;
  notes?: string | null;
}): ParsedReminderMeta {
  const rawNotes = row.notes || '';
  const anchorStr = extractReminderAnchorDate(row);
  const anchorDate = parseLocalDate(anchorStr) || new Date();

  const match = rawNotes.match(META_HEADER_REGEX);
  if (!match) {
    return {
      freq: row.recurring ? 'yearly' : 'none',
      interval: 1,
      weekdays: [anchorDate.getDay()],
      category: normalizeCategory(row.category),
      completed: false,
      lastDoneDate: null,
      cleanNotes: rawNotes.trim(),
    };
  }

  const kvPairs = match[1].split('|');
  const map: Record<string, string> = {};
  for (const pair of kvPairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx > 0) {
      map[pair.slice(0, eqIdx).trim()] = pair.slice(eqIdx + 1).trim();
    }
  }

  const validFreqs: RecurrenceFrequency[] = ['none', 'daily', 'weekly', 'quincenal', 'monthly', 'yearly'];
  const freq: RecurrenceFrequency = validFreqs.includes(map.freq as RecurrenceFrequency)
    ? (map.freq as RecurrenceFrequency)
    : row.recurring
      ? 'yearly'
      : 'none';

  const parsedInterval = parseInt(map.interval || '1', 10);
  const interval = !Number.isNaN(parsedInterval) && parsedInterval >= 1 ? Math.min(365, parsedInterval) : 1;

  let weekdays: number[] = [];
  if (map.days) {
    weekdays = map.days
      .split(',')
      .map((s) => parseInt(s, 10))
      .filter((n) => !Number.isNaN(n) && n >= 0 && n <= 6);
  }
  if (weekdays.length === 0) {
    weekdays = [anchorDate.getDay()];
  }
  // Deduplicate keeping Mon..Sun order
  const dayOrder = [1, 2, 3, 4, 5, 6, 0];
  weekdays = dayOrder.filter((d) => weekdays.includes(d));

  const category = map.cat ? normalizeCategory(map.cat) : normalizeCategory(row.category);
  const completed = map.done === '1';
  const lastDoneDate = map.lastDone && /^\d{4}-\d{2}-\d{2}$/.test(map.lastDone) ? map.lastDone : null;
  const cleanNotes = rawNotes.replace(META_HEADER_REGEX, '').trim();

  return {
    freq,
    interval,
    weekdays,
    category,
    completed,
    lastDoneDate,
    cleanNotes,
  };
}

export function serializeReminderNotes(meta: Omit<ParsedReminderMeta, 'cleanNotes'>, cleanNotes: string): string {
  const stripped = (cleanNotes || '').replace(META_HEADER_REGEX, '').trim();
  const safeInterval = Math.max(1, Math.min(365, Math.round(meta.interval || 1)));
  const safeDays = meta.weekdays && meta.weekdays.length > 0 ? meta.weekdays.join(',') : '1';
  const parts = [
    `freq=${meta.freq}`,
    `interval=${safeInterval}`,
    `days=${safeDays}`,
    `cat=${meta.category}`,
    `done=${meta.completed ? '1' : '0'}`,
  ];
  if (meta.lastDoneDate) {
    parts.push(`lastDone=${meta.lastDoneDate}`);
  }
  const header = `[[rem:v1|${parts.join('|')}]]`;
  return stripped ? `${header}\n${stripped}` : header;
}

export function matchesReminderOnDate(
  anchorDateStr: string,
  meta: ParsedReminderMeta,
  candidateDate: Date
): boolean {
  const anchor = parseLocalDate(anchorDateStr);
  if (!anchor) return false;

  const candidate = new Date(candidateDate.getFullYear(), candidateDate.getMonth(), candidateDate.getDate());
  candidate.setHours(0, 0, 0, 0);

  if (meta.freq === 'none') {
    return candidate.getTime() === anchor.getTime();
  }

  if (meta.freq === 'yearly') {
    const targetDay = Math.min(anchor.getDate(), getDaysInMonth(candidate.getFullYear(), anchor.getMonth()));
    if (candidate.getMonth() !== anchor.getMonth() || candidate.getDate() !== targetDay) {
      return false;
    }
    if (meta.interval <= 1) {
      return true;
    }
    const yearsDiff = candidate.getFullYear() - anchor.getFullYear();
    return yearsDiff >= 0 && yearsDiff % meta.interval === 0;
  }

  if (candidate.getTime() < anchor.getTime()) {
    return false;
  }

  if (meta.freq === 'daily') {
    const daysDiff = Math.round((candidate.getTime() - anchor.getTime()) / DAY_MS);
    return daysDiff >= 0 && daysDiff % meta.interval === 0;
  }

  if (meta.freq === 'weekly') {
    const daysSet = new Set(meta.weekdays.length > 0 ? meta.weekdays : [anchor.getDay()]);
    if (!daysSet.has(candidate.getDay())) return false;
    if (meta.interval <= 1) return true;

    // Find first matching date >= anchor so week-interval counting starts on the first active week
    const firstMatch = new Date(anchor);
    for (let i = 0; i < 7; i++) {
      if (daysSet.has(firstMatch.getDay())) break;
      firstMatch.setDate(firstMatch.getDate() + 1);
    }
    const startMonday = getWeekMonday(firstMatch);
    const candMonday = getWeekMonday(candidate);
    const weeksDiff = Math.round((candMonday.getTime() - startMonday.getTime()) / (7 * DAY_MS));
    return weeksDiff >= 0 && weeksDiff % meta.interval === 0;
  }

  if (meta.freq === 'quincenal') {
    const d = candidate.getDate();
    return d === 1 || d === 15;
  }

  if (meta.freq === 'monthly') {
    const monthsDiff =
      (candidate.getFullYear() - anchor.getFullYear()) * 12 + (candidate.getMonth() - anchor.getMonth());
    if (monthsDiff < 0 || monthsDiff % meta.interval !== 0) return false;
    const clampedDay = Math.min(anchor.getDate(), getDaysInMonth(candidate.getFullYear(), candidate.getMonth()));
    return candidate.getDate() === clampedDay;
  }

  return false;
}

/**
 * Returns the next occurrence date (>= fromDate) for recurring reminders,
 * or the exact anchor date for one-time reminders.
 */
export function getNextReminderOccurrence(
  anchorDateStr: string,
  meta: ParsedReminderMeta,
  fromDate?: Date
): Date | null {
  const anchor = parseLocalDate(anchorDateStr);
  if (!anchor) return null;

  const base = fromDate
    ? new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate())
    : new Date();
  base.setHours(0, 0, 0, 0);

  if (meta.freq === 'none') {
    return anchor;
  }

  if (meta.freq === 'yearly') {
    let y = base.getFullYear();
    for (let step = 0; step <= meta.interval * 4 + 2; step++) {
      const candYear = y + step;
      const day = Math.min(anchor.getDate(), getDaysInMonth(candYear, anchor.getMonth()));
      const cand = new Date(candYear, anchor.getMonth(), day);
      if (cand.getTime() >= base.getTime() && matchesReminderOnDate(anchorDateStr, meta, cand)) {
        return cand;
      }
    }
    return anchor;
  }

  if (meta.freq === 'monthly') {
    const startPoint = base.getTime() > anchor.getTime() ? base : anchor;
    let y = startPoint.getFullYear();
    let m = startPoint.getMonth();
    for (let step = 0; step <= meta.interval * 14 + 2; step++) {
      const totalM = m + step;
      const candYear = y + Math.floor(totalM / 12);
      const candMonth = totalM % 12;
      const day = Math.min(anchor.getDate(), getDaysInMonth(candYear, candMonth));
      const cand = new Date(candYear, candMonth, day);
      if (cand.getTime() >= base.getTime() && matchesReminderOnDate(anchorDateStr, meta, cand)) {
        return cand;
      }
    }
    return anchor;
  }

  // daily, weekly, quincenal: scan day-by-day from max(base, anchor)
  const cursor = new Date(Math.max(base.getTime(), anchor.getTime()));
  cursor.setHours(0, 0, 0, 0);
  for (let i = 0; i <= 400; i++) {
    if (matchesReminderOnDate(anchorDateStr, meta, cursor)) {
      return new Date(cursor);
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return anchor;
}

/**
 * Lists all YYYY-MM-DD dates in a given (year, monthIndex) where the reminder triggers.
 */
export function getReminderOccurrencesInMonth(
  anchorDateStr: string,
  meta: ParsedReminderMeta,
  year: number,
  monthIndex: number
): string[] {
  if (meta.freq === 'none' && meta.completed) {
    // Still show completed one-time reminder in calendar so history is visible
    const anchor = parseLocalDate(anchorDateStr);
    if (anchor && anchor.getFullYear() === year && anchor.getMonth() === monthIndex) {
      return [toLocalDateStr(anchor)];
    }
    return [];
  }

  const totalDays = getDaysInMonth(year, monthIndex);
  const results: string[] = [];
  for (let day = 1; day <= totalDays; day++) {
    const cand = new Date(year, monthIndex, day);
    if (matchesReminderOnDate(anchorDateStr, meta, cand)) {
      results.push(toLocalDateStr(cand));
    }
  }
  return results;
}

export function formatRecurrenceSummary(meta: ParsedReminderMeta, anchorDateStr?: string): string {
  if (meta.freq === 'none') return 'Una vez';

  if (meta.freq === 'daily') {
    return meta.interval === 1 ? 'Todos los días' : `Cada ${meta.interval} días`;
  }

  if (meta.freq === 'weekly') {
    const days = meta.weekdays.length > 0 ? meta.weekdays : [1];
    const isWeekdays =
      days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d));

    if (isWeekdays && meta.interval === 1) {
      return 'Lun a Vie';
    }

    if (days.length === 1) {
      const dayName = PLURAL_BY_DAY[days[0]] || 'semana';
      return meta.interval === 1 ? `Cada ${dayName}` : `Cada ${meta.interval} sem · ${SHORT_BY_DAY[days[0]]}`;
    }

    const joined = days.map((d) => SHORT_BY_DAY[d]).join(', ');
    return meta.interval === 1 ? `Semanal · ${joined}` : `Cada ${meta.interval} sem · ${joined}`;
  }

  if (meta.freq === 'quincenal') {
    return 'Quincenal (1 y 15)';
  }

  if (meta.freq === 'monthly') {
    const anchor = parseLocalDate(anchorDateStr);
    const dayLabel = anchor ? ` (día ${anchor.getDate()})` : '';
    return meta.interval === 1 ? `Cada mes${dayLabel}` : `Cada ${meta.interval} meses${dayLabel}`;
  }

  if (meta.freq === 'yearly') {
    return meta.interval === 1 ? 'Cada año' : `Cada ${meta.interval} años`;
  }

  return 'Recurrente';
}

export function isReminderDoneForToday(meta: ParsedReminderMeta, todayStr: string): boolean {
  if (meta.freq === 'none') return meta.completed;
  return meta.lastDoneDate === todayStr;
}
