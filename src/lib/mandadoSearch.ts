const STOPWORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'con',
  'en',
  'para',
  'por',
  'y',
  'o',
  'a',
  'al',
  'un',
  'una',
]);

/**
 * Normaliza texto eliminando tildes, signos diacríticos y espacios redundantes.
 */
export function normalizeMandadoText(s: string | null | undefined): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza plurales frecuentes en español para empatar singular/plural sin falsos positivos.
 */
export function stemSpanishToken(token: string): string {
  if (!token || token.length <= 3) return token;
  if (token.endsWith('es') && token.length > 4) {
    const base = token.slice(0, -2);
    if (!/[aeiou]$/.test(base)) {
      return base;
    }
  }
  if (token.endsWith('s') && token.length > 3) {
    return token.slice(0, -1);
  }
  return token;
}

/**
 * Extrae tokens significativos ignorando palabras conectoras cuando hay términos principales.
 */
export function tokenizeSearch(s: string): string[] {
  const normalized = normalizeMandadoText(s);
  if (!normalized) return [];
  const allTokens = normalized.split(' ').filter(Boolean);
  const meaningful = allTokens.filter((t) => !STOPWORDS.has(t));
  return meaningful.length > 0 ? meaningful : allTokens;
}

function tokenMatchesCandidate(queryToken: string, queryStem: string, candidateTokens: string[], candidateStems: string[]): boolean {
  return candidateTokens.some((ct, idx) => {
    const cs = candidateStems[idx];
    if (ct === queryToken || cs === queryStem) return true;
    if (queryToken.length >= 2 && (ct.startsWith(queryToken) || cs.startsWith(queryStem))) return true;
    if (queryToken.length >= 4 && ct.includes(queryToken)) return true;
    return false;
  });
}

/**
 * Coincidencia insensible a acentos y multi-palabra (ej. "crema cacahuate" empata con "Crema de cacahuate").
 */
export function matchesMultiTokenSearch(haystack: string, rawQuery: string): boolean {
  const normQuery = normalizeMandadoText(rawQuery);
  if (!normQuery) return true;

  const normHaystack = normalizeMandadoText(haystack);
  if (!normHaystack) return false;
  if (normHaystack.includes(normQuery)) return true;

  const queryTokens = tokenizeSearch(normQuery);
  if (queryTokens.length === 0) return true;

  const hayTokens = normHaystack.split(' ').filter(Boolean);
  const hayStems = hayTokens.map(stemSpanishToken);

  return queryTokens.every((qt) => {
    const qs = stemSpanishToken(qt);
    return tokenMatchesCandidate(qt, qs, hayTokens, hayStems);
  });
}

/**
 * Puntúa de 0 a 100 qué tan bien coincide una búsqueda o nombre de ticket contra un producto del catálogo.
 */
export function scoreMandadoMatch(query: string, candidateName: string): number {
  const normQ = normalizeMandadoText(query);
  const normC = normalizeMandadoText(candidateName);
  if (!normQ || !normC) return 0;

  if (normQ === normC) return 100;

  const qTokens = tokenizeSearch(normQ);
  const cTokens = tokenizeSearch(normC);
  if (qTokens.length === 0 || cTokens.length === 0) return 0;

  const qStems = qTokens.map(stemSpanishToken);
  const cStems = cTokens.map(stemSpanishToken);

  // Igualdad exacta tras normalizar plurales y conectores
  if (
    qStems.length === cStems.length &&
    qStems.every((qs, i) => qs === cStems[i] || qTokens[i] === cTokens[i])
  ) {
    return 96;
  }

  // Prefijo exacto de palabra completa cuando la consulta tiene al menos 4 caracteres
  if (normQ.length >= 4 && (normC.startsWith(`${normQ} `) || normQ.startsWith(`${normC} `))) {
    return 88;
  }

  // Todos los tokens de la consulta presentes en el candidato
  const qMatchedInC = qTokens.filter((qt, idx) =>
    tokenMatchesCandidate(qt, qStems[idx], cTokens, cStems)
  ).length;

  // Todos los tokens del candidato presentes en la consulta (ej. catálogo "Leche" vs ticket "Leche deslactosada")
  const cMatchedInQ = cTokens.filter((ct, idx) =>
    tokenMatchesCandidate(ct, cStems[idx], qTokens, qStems)
  ).length;

  if (qMatchedInC === qTokens.length) {
    const extraTokensPenalty = Math.max(0, cTokens.length - qTokens.length) * 3;
    return Math.max(72, 85 - extraTokensPenalty);
  }

  if (cMatchedInQ === cTokens.length) {
    const extraTokensPenalty = Math.max(0, qTokens.length - cTokens.length) * 2;
    return Math.max(70, 82 - extraTokensPenalty);
  }

  const ratioQ = qMatchedInC / qTokens.length;
  const ratioC = cMatchedInQ / cTokens.length;
  const combined = Math.max(ratioQ, ratioC) * 60 + Math.min(ratioQ, ratioC) * 15;
  return Math.round(combined);
}

/**
 * Detecta cantidades que representan stock agotado ("0", "0 (Agotado)", etc.).
 */
export function isExhaustedStockQuantity(qty: string | null | undefined): boolean {
  const raw = (qty || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!raw) return false;
  if (raw === '0') return true;
  if (/^0(?:\s*\(|\s*\/|$)/.test(raw)) return true;
  if (raw.includes('agotad')) return true;
  return false;
}

/**
 * Evita heredar "0" o "0 (Agotado)" al capturar o confirmar una compra real.
 */
export function sanitizePurchaseQuantity(qty: string | null | undefined): string {
  const trimmed = (qty || '').trim();
  if (!trimmed || isExhaustedStockQuantity(trimmed)) return '';
  return trimmed;
}
