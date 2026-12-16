/**
 * Guardia estricta de Costo $0 USD y Cuota Gratuita para todas las funciones de IA (Gemini).
 *
 * Capas de protección:
 * 1. Lista blanca estricta de modelos Free-Tier (Flash / Flash-Lite). Bloquea Pro/Ultra/pagos.
 * 2. Tope preventivo local diario (120 req/día) y por minuto (8 req/min) antes de enviar a la API.
 * 3. Paro inmediato sin reintentos ante HTTP 429, RESOURCE_EXHAUSTED, quota o billing.
 */

export const AI_FREE_DAILY_CAP = 120;
export const AI_FREE_MINUTE_CAP = 8;

/** Lista de respaldo solo si falla el descubrimiento en vivo `/v1beta/models` */
export const STRICT_FREE_TIER_MODELS = [
  'gemini-3.8-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

const BLOCKED_MODEL_KEYWORDS = [
  'pro',
  'ultra',
  'opus',
  'sonnet',
  'embedding',
  'imagen',
  'veo',
  'tts',
  'audio',
  'aqa',
  'lyria',
  'robotics',
  'computer-use',
  'customtools',
  'live',
];

const STORAGE_KEY = 'ac_ai_free_guard_v1';

export type FreeAiLockReason = 'minute' | 'daily' | 'billing' | null;

export interface FreeAiGuardState {
  date: string;
  requestsToday: number;
  tokensToday: number;
  recentTimestamps: number[];
  lockedUntilMs: number;
  lockReason: FreeAiLockReason;
  lastErrorDetail: string;
}

export class AiFreeGuardError extends Error {
  public readonly reason: FreeAiLockReason;
  constructor(message: string, reason: FreeAiLockReason) {
    super(message);
    this.name = 'AiFreeGuardError';
    this.reason = reason;
  }
}

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getEndOfLocalDayMs(now = new Date()): number {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 5, 0, 0);
  return end.getTime();
}

function defaultState(): FreeAiGuardState {
  return {
    date: getLocalDateKey(),
    requestsToday: 0,
    tokensToday: 0,
    recentTimestamps: [],
    lockedUntilMs: 0,
    lockReason: null,
    lastErrorDetail: '',
  };
}

export function readFreeAiGuardState(): FreeAiGuardState {
  const today = getLocalDateKey();
  const nowMs = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<FreeAiGuardState>;
    const recent = Array.isArray(parsed.recentTimestamps)
      ? parsed.recentTimestamps.filter((ts) => typeof ts === 'number' && nowMs - ts < 60_000)
      : [];

    if (parsed.date !== today) {
      return {
        ...defaultState(),
        recentTimestamps: recent,
      };
    }

    const lockExpired = typeof parsed.lockedUntilMs === 'number' && parsed.lockedUntilMs <= nowMs;
    return {
      date: today,
      requestsToday: typeof parsed.requestsToday === 'number' ? Math.max(0, parsed.requestsToday) : 0,
      tokensToday: typeof parsed.tokensToday === 'number' ? Math.max(0, parsed.tokensToday) : 0,
      recentTimestamps: recent,
      lockedUntilMs: lockExpired ? 0 : Number(parsed.lockedUntilMs || 0),
      lockReason: lockExpired ? null : (parsed.lockReason ?? null),
      lastErrorDetail: lockExpired ? '' : String(parsed.lastErrorDetail || ''),
    };
  } catch {
    return defaultState();
  }
}

function writeFreeAiGuardState(state: FreeAiGuardState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new Event('ac_ai_guard_changed'));
  } catch {
    // Ignorar restricciones de almacenamiento en modo privado
  }
}

export function resetFreeAiLock(): void {
  const st = readFreeAiGuardState();
  writeFreeAiGuardState({
    ...st,
    lockedUntilMs: 0,
    lockReason: null,
    lastErrorDetail: '',
  });
}

export function isStrictFreeTierModel(modelName: string): boolean {
  const clean = modelName.replace(/^models\//, '').toLowerCase().trim();
  if (!clean.startsWith('gemini-')) return false;
  if (!clean.includes('flash')) return false;
  if (BLOCKED_MODEL_KEYWORDS.some((kw) => clean.includes(kw))) return false;
  return true;
}

function scoreFreeFlashModel(name: string): number {
  const lower = name.toLowerCase();
  const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  const major = verMatch ? Number(verMatch[1]) : 0;
  const minor = verMatch && verMatch[2] ? Number(verMatch[2]) : 0;
  let score = major * 100 + minor * 10;
  if (!lower.includes('preview') && !lower.includes('exp')) score += 5;
  if (!lower.includes('lite')) score += 2;
  if (lower.includes('-latest')) score += 1;
  return score;
}

/**
 * Filtra y ordena exclusivamente modelos gratuitos Flash/Flash-Lite vigentes
 * descubiertos en la cuenta (del más reciente al anterior).
 * Nunca incluye modelos Pro, Ultra ni de pago.
 */
export function resolveFreeTierModels(discoveredModels: string[]): string[] {
  const cleanDiscovered = Array.from(
    new Set(
      discoveredModels
        .map((m) => m.replace(/^models\//, '').trim())
        .filter(isStrictFreeTierModel)
    )
  ).sort((a, b) => scoreFreeFlashModel(b) - scoreFreeFlashModel(a));

  if (cleanDiscovered.length > 0) {
    return cleanDiscovered.slice(0, 5);
  }
  return [...STRICT_FREE_TIER_MODELS];
}

export function getFreeAiStatus() {
  const st = readFreeAiGuardState();
  const nowMs = Date.now();
  const isLocked = st.lockedUntilMs > nowMs || st.requestsToday >= AI_FREE_DAILY_CAP;
  const remainingToday = Math.max(0, AI_FREE_DAILY_CAP - st.requestsToday);
  const secondsToUnlock = st.lockedUntilMs > nowMs ? Math.max(1, Math.ceil((st.lockedUntilMs - nowMs) / 1000)) : 0;

  return {
    ...st,
    dailyCap: AI_FREE_DAILY_CAP,
    minuteCap: AI_FREE_MINUTE_CAP,
    remainingToday,
    isLocked,
    secondsToUnlock,
  };
}

/**
 * Debe llamarse antes de iniciar cualquier petición a Gemini.
 * Lanza AiFreeGuardError si se alcanzó el tope preventivo o existe un bloqueo por cuota.
 */
export function assertFreeAiAllowed(): void {
  const st = readFreeAiGuardState();
  const nowMs = Date.now();

  if (st.lockedUntilMs > nowMs) {
    const secs = Math.max(1, Math.ceil((st.lockedUntilMs - nowMs) / 1000));
    if (st.lockReason === 'billing') {
      throw new AiFreeGuardError(
        'Bloqueado por seguridad ($0 USD): la API reportó límite de cuota o facturación. Verifica en Google AI Studio que tu proyecto esté en Plan Gratis.',
        'billing'
      );
    }
    if (st.lockReason === 'daily') {
      throw new AiFreeGuardError(
        'Cuota diaria gratuita alcanzada. Las funciones de IA se pausaron hasta mañana para evitar cualquier cobro ($0 USD).',
        'daily'
      );
    }
    throw new AiFreeGuardError(
      `Límite gratuito por minuto alcanzado. Espera ${secs}s antes de volver a consultar (protección $0 USD).`,
      'minute'
    );
  }

  if (st.requestsToday >= AI_FREE_DAILY_CAP) {
    writeFreeAiGuardState({
      ...st,
      lockedUntilMs: getEndOfLocalDayMs(),
      lockReason: 'daily',
      lastErrorDetail: 'Tope preventivo diario alcanzado',
    });
    throw new AiFreeGuardError(
      `Tope preventivo diario alcanzado (${AI_FREE_DAILY_CAP}/${AI_FREE_DAILY_CAP} consultas gratis hoy). Bloqueado hasta mañana para proteger tu costo $0 USD.`,
      'daily'
    );
  }

  if (st.recentTimestamps.length >= AI_FREE_MINUTE_CAP) {
    const oldest = st.recentTimestamps[0] || nowMs;
    const waitMs = Math.max(15_000, 60_000 - (nowMs - oldest));
    const waitSec = Math.ceil(waitMs / 1000);
    writeFreeAiGuardState({
      ...st,
      lockedUntilMs: nowMs + waitMs,
      lockReason: 'minute',
      lastErrorDetail: 'Tope preventivo por minuto alcanzado',
    });
    throw new AiFreeGuardError(
      `Límite preventivo alcanzado (${AI_FREE_MINUTE_CAP} consultas/min). Espera ${waitSec}s para mantener el uso dentro de la capa gratuita ($0 USD).`,
      'minute'
    );
  }
}

/**
 * Registra un intento de petición saliente para contabilizar RPM y RPD.
 */
export function recordFreeAiAttempt(): void {
  const st = readFreeAiGuardState();
  const nowMs = Date.now();
  writeFreeAiGuardState({
    ...st,
    requestsToday: st.requestsToday + 1,
    recentTimestamps: [...st.recentTimestamps, nowMs].slice(-AI_FREE_MINUTE_CAP - 4),
  });
}

/**
 * Suma los tokens reales reportados por Gemini (`usageMetadata.totalTokenCount`).
 */
export function recordFreeAiTokens(usageMetadata?: { totalTokenCount?: number } | null): void {
  const total = Number(usageMetadata?.totalTokenCount || 0);
  if (!Number.isFinite(total) || total <= 0) return;
  const st = readFreeAiGuardState();
  writeFreeAiGuardState({
    ...st,
    tokensToday: st.tokensToday + Math.round(total),
  });
}

/**
 * Detecta si la respuesta HTTP o mensaje de Gemini indica exceso de cuota, 429 o facturación.
 */
export function isQuotaOrBillingApiError(status: number, message: string, errorStatus = ''): boolean {
  if (status === 429 || status === 402) return true;
  const combined = `${errorStatus} ${message}`.toLowerCase();
  return (
    combined.includes('resource_exhausted') ||
    combined.includes('quota') ||
    combined.includes('rate limit') ||
    combined.includes('ratelimit') ||
    combined.includes('too many requests') ||
    combined.includes('exceeded') ||
    combined.includes('limit: 0') ||
    combined.includes('billing') ||
    combined.includes('payment') ||
    combined.includes('credit')
  );
}

/**
 * Activa el freno de emergencia inmediato al detectar 429/cuota agotada en la API
 * y devuelve un mensaje claro para el usuario sin reintentar otros modelos.
 */
export function tripFreeAiCircuitBreaker(status: number, rawMessage: string, errorStatus = ''): AiFreeGuardError {
  const st = readFreeAiGuardState();
  const nowMs = Date.now();
  const lower = `${errorStatus} ${rawMessage}`.toLowerCase();

  let reason: FreeAiLockReason = 'minute';
  let lockedUntilMs = nowMs + 65_000;
  let userMessage =
    'Límite gratuito por minuto alcanzado en Gemini. Se detuvo la consulta al instante para evitar cargos ($0 USD); intenta de nuevo en ~1 minuto.';

  if (lower.includes('billing') || lower.includes('payment') || lower.includes('limit: 0')) {
    reason = 'billing';
    lockedUntilMs = getEndOfLocalDayMs();
    userMessage =
      'Se detuvo la consulta por protección $0 USD: tu llave reportó restricción de cuota o facturación (limit: 0 / billing). Revisa en Google AI Studio que el proyecto esté en Plan Gratis.';
  } else if (
    lower.includes('perday') ||
    lower.includes('per_day') ||
    lower.includes('daily') ||
    lower.includes('requests per day') ||
    lower.includes('tokens per day')
  ) {
    reason = 'daily';
    lockedUntilMs = getEndOfLocalDayMs();
    userMessage =
      'Se agotaron los tokens/consultas gratis de hoy en Gemini. Bloqueado automáticamente hasta mañana para garantizar costo $0 USD.';
  } else if (status === 429 || lower.includes('resource_exhausted') || lower.includes('quota')) {
    reason = 'minute';
    lockedUntilMs = nowMs + 65_000;
  }

  writeFreeAiGuardState({
    ...st,
    lockedUntilMs,
    lockReason: reason,
    lastErrorDetail: rawMessage.slice(0, 180),
  });

  return new AiFreeGuardError(userMessage, reason);
}
