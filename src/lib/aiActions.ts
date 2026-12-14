import { supabase } from '@/lib/supabase';
import { invalidateCache } from '@/lib/cache';
import { serializeDescriptionWithMeta } from '@/lib/taskMeta';
import {
  parseLocalDate,
  RecurrenceFrequency,
  ReminderCategory,
  serializeReminderNotes,
  toLocalDateStr,
  toSafeDbReminderCategory,
} from '@/lib/reminderMeta';
import { serializeChecklistCategory } from '@/lib/checklistMeta';

export type AiActionType =
  | 'create_task'
  | 'create_reminder'
  | 'create_expense'
  | 'create_mandado'
  | 'create_shopping'
  | 'create_debt'
  | 'create_note'
  | 'create_checklist';

export interface AiActionPayload {
  type: AiActionType;
  summary: string;
  payload: Record<string, any>;
}

export interface ExecutedActionReceipt {
  table: string;
  insertedId: string;
  moduleLabel: string;
  modulePath: string;
}

export const AI_ACTION_META: Record<
  AiActionType,
  { badge: string; moduleLabel: string; modulePath: string; toneClass: string }
> = {
  create_task: {
    badge: '✅ Pendiente',
    moduleLabel: 'Pendientes',
    modulePath: '/admin/panel/pendientes',
    toneClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  create_reminder: {
    badge: '📅 Calendario & Recordatorio',
    moduleLabel: 'Calendario 360°',
    modulePath: '/admin/panel/calendario',
    toneClass: 'bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-500/30',
  },
  create_expense: {
    badge: '💸 Gasto en Finanzas',
    moduleLabel: 'Finanzas',
    modulePath: '/admin/panel/finanzas',
    toneClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  create_mandado: {
    badge: '🥗 Mandado Semanal',
    moduleLabel: 'Mandado',
    modulePath: '/admin/panel/compras?mandado=true',
    toneClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  create_shopping: {
    badge: '🛒 Lista de Compras',
    moduleLabel: 'Compras',
    modulePath: '/admin/panel/compras',
    toneClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
  },
  create_debt: {
    badge: '🤝 Deuda / Préstamo',
    moduleLabel: 'Deudas',
    modulePath: '/admin/panel/deudas',
    toneClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  create_note: {
    badge: '📝 Nota',
    moduleLabel: 'Notas',
    modulePath: '/admin/panel/notas',
    toneClass: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  create_checklist: {
    badge: '📋 Checklist Mensual',
    moduleLabel: 'Checklist',
    modulePath: '/admin/panel/checklist',
    toneClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
};

const SPANISH_WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const SPANISH_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/**
 * Construye una referencia temporal exacta de los próximos 14 días para que Gemini resuelva
 * "hoy", "mañana", "pasado mañana", "este viernes", "el próximo miércoles", etc. sin errores.
 */
export function buildTemporalPromptHeader(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const todayStr = toLocalDateStr(now);
  const todayWeekday = SPANISH_WEEKDAYS[now.getDay()];
  const todayMonth = SPANISH_MONTHS[now.getMonth()];

  const upcomingLines: string[] = [];
  for (let offset = 0; offset < 14; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const iso = toLocalDateStr(d);
    const wd = SPANISH_WEEKDAYS[d.getDay()];
    const tag = offset === 0 ? ' (HOY)' : offset === 1 ? ' (MAÑANA)' : offset === 2 ? ' (PASADO MAÑANA)' : '';
    upcomingLines.push(`  • ${iso} = ${wd} ${d.getDate()} de ${SPANISH_MONTHS[d.getMonth()]} de ${d.getFullYear()}${tag}`);
  }

  return `REFERENCIA TEMPORAL EXACTA DE ANDRÉS:
- Fecha y hora local actual: ${todayWeekday} ${now.getDate()} de ${todayMonth} de ${now.getFullYear()} (${todayStr}), ${hh}:${mm} hrs.
- Mapa exacto de próximos 14 días para calcular fechas relativas:
${upcomingLines.join('\n')}`;
}

export function invalidateAllAiActionCaches(actionType?: AiActionType): void {
  invalidateCache('dashboard');
  invalidateCache('search_global');
  invalidateCache('calendario_360');
  invalidateCache('calendario_360_data');
  invalidateCache('ai_db_snapshot');
  invalidateCache('ai_db_snapshot_v8');

  if (typeof window !== 'undefined') {
    if (actionType === 'create_expense') {
      window.dispatchEvent(new Event('ac_finance_changed'));
    }
    window.dispatchEvent(new CustomEvent('ac_panel_data_changed', { detail: { type: actionType || 'all' } }));
  }
}

function normalizeReminderCategory(raw?: string): ReminderCategory {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'personal') return 'Personal';
  if (v === 'trabajo') return 'Trabajo';
  if (v === 'pago' || v === 'pagos') return 'Pago';
  if (v === 'hogar' || v === 'casa') return 'Hogar';
  if (v === 'salud' || v === 'medico' || v === 'médico') return 'Salud';
  if (v === 'cumpleaños' || v === 'cumpleanos') return 'Cumpleaños';
  if (v === 'documento' || v === 'tramite' || v === 'trámite') return 'Documento';
  return 'Personal';
}

function normalizeRecurrenceFreq(raw?: string): RecurrenceFrequency {
  const v = (raw || '').trim().toLowerCase();
  if (v === 'daily' || v === 'diario') return 'daily';
  if (v === 'weekly' || v === 'semanal') return 'weekly';
  if (v === 'quincenal') return 'quincenal';
  if (v === 'monthly' || v === 'mensual') return 'monthly';
  if (v === 'yearly' || v === 'anual') return 'yearly';
  return 'none';
}

function sanitizeTimeStr(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const clean = raw.trim();
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = Math.min(59, Math.max(0, parseInt(match[2], 10)));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export async function executeAiAction(action: AiActionPayload): Promise<ExecutedActionReceipt> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const user = session?.user;
  if (!user) throw new Error('Sesión no iniciada.');

  const p = action.payload || {};
  const todayStr = toLocalDateStr(new Date());
  const meta = AI_ACTION_META[action.type] || AI_ACTION_META.create_task;

  if (action.type === 'create_task') {
    const cleanArea = String(p.area || 'Personal').trim() || 'Personal';
    const cleanTags = Array.isArray(p.tags)
      ? p.tags.map((t: any) => String(t).trim()).filter(Boolean)
      : [];
    const validDue = /^\d{4}-\d{2}-\d{2}$/.test(String(p.due_date || '').trim())
      ? String(p.due_date).trim()
      : null;
    const cleanNotes = String(p.notes || p.description || '').trim();
    const validPriority = ['Urgente', 'Alta', 'Media', 'Baja'].includes(p.priority)
      ? p.priority
      : 'Media';

    const fullPayload: Record<string, any> = {
      user_id: user.id,
      title: String(p.title || action.summary || 'Nuevo pendiente').trim(),
      description: cleanNotes || null,
      priority: validPriority,
      area: cleanArea,
      status: 'pending',
      tags: cleanTags,
      due_date: validDue,
      completed: false,
    };

    const { data, error } = await supabase.from('tasks').insert([fullPayload]).select('id');
    let insertedId = data?.[0]?.id || '';

    if (error) {
      const fallback = {
        user_id: user.id,
        title: fullPayload.title,
        description: serializeDescriptionWithMeta(cleanNotes, cleanArea, 'pending', cleanTags),
        priority: validPriority,
        due_date: validDue,
        completed: false,
      };
      const retry = await supabase.from('tasks').insert([fallback]).select('id');
      if (retry.error) throw retry.error;
      insertedId = retry.data?.[0]?.id || '';
    }

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'tasks',
      insertedId,
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_reminder') {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '').trim())
      ? String(p.date).trim()
      : todayStr;
    const category = normalizeReminderCategory(p.category);
    const freq = normalizeRecurrenceFreq(p.freq);
    const interval = Math.max(1, Math.min(365, Math.round(Number(p.interval) || 1)));
    const parsedAnchor = parseLocalDate(validDate) || new Date();
    const rawWeekdays = Array.isArray(p.weekdays)
      ? p.weekdays.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n >= 0 && n <= 6)
      : [];
    const weekdays = rawWeekdays.length > 0 ? rawWeekdays : [parsedAnchor.getDay()];

    const serializedNotes = serializeReminderNotes(
      {
        freq,
        interval,
        weekdays,
        category,
        completed: false,
        lastDoneDate: null,
      },
      String(p.notes || '').trim()
    );

    const reminderPayload: Record<string, any> = {
      user_id: user.id,
      title: String(p.title || action.summary || 'Nuevo evento').trim(),
      date: validDate,
      event_date: validDate,
      time: sanitizeTimeStr(p.time),
      category: toSafeDbReminderCategory(category),
      recurring: freq !== 'none',
      notes: serializedNotes,
    };

    const { data, error } = await supabase.from('reminders').insert([reminderPayload]).select('id');
    let insertedId = data?.[0]?.id || '';

    if (error) {
      delete reminderPayload.event_date;
      const retry = await supabase.from('reminders').insert([reminderPayload]).select('id');
      if (retry.error) throw retry.error;
      insertedId = retry.data?.[0]?.id || '';
    }

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'reminders',
      insertedId,
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_expense') {
    const dateVal = /^\d{4}-\d{2}-\d{2}$/.test(String(p.date || '').trim())
      ? String(p.date).trim()
      : todayStr;
    const cat = p.category === 'insumos' || p.category === 'servicios' ? p.category : 'comida';
    const rawConcept = String(p.concept || action.summary || 'Gasto registrado').trim();
    const conceptVal = cat === 'servicios' && !rawConcept.startsWith('[Ocasional]')
      ? `[Ocasional] ${rawConcept}`
      : rawConcept;

    const basePayload = {
      user_id: user.id,
      category: cat,
      concept: conceptVal,
      amount: Math.max(0, Number(p.amount) || 0),
      created_at: new Date(`${dateVal}T12:00:00Z`).toISOString(),
    };

    const { data, error } = await supabase
      .from('finance_expenses')
      .insert([{ ...basePayload, date: dateVal }])
      .select('id');
    let insertedId = data?.[0]?.id || '';

    if (error) {
      const retry = await supabase.from('finance_expenses').insert([basePayload]).select('id');
      if (retry.error) throw retry.error;
      insertedId = retry.data?.[0]?.id || '';
    }

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'finance_expenses',
      insertedId,
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_mandado') {
    const cat = p.category === 'insumos' ? 'insumos' : 'comida';
    const freq = p.frequency === 'ocasional' ? 'ocasional' : 'semanal';
    const catEmoji = cat === 'comida' ? '🍔 Comida' : '🛒 Insumos';
    const freqEmoji = freq === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar';
    const qtyStr = p.quantity ? ` | Cant: ${String(p.quantity).trim()}` : '';
    const storeStr = p.location ? ` — ${String(p.location).trim()}` : '';

    const payload: Record<string, any> = {
      user_id: user.id,
      name: String(p.name || action.summary || 'Producto').trim(),
      price: p.price ? Number(p.price) : null,
      quantity: p.quantity ? String(p.quantity).trim() : null,
      location: `${catEmoji} | ${freqEmoji}${qtyStr}${storeStr}`,
      type: freq,
      category: cat,
      priority: 'Media',
      bought: Boolean(p.bought),
    };

    const { data, error } = await supabase.from('shopping_list').insert([payload]).select('id');
    let insertedId = data?.[0]?.id || '';

    if (error) {
      delete payload.quantity;
      delete payload.type;
      delete payload.category;
      const retry = await supabase.from('shopping_list').insert([payload]).select('id');
      if (retry.error) throw retry.error;
      insertedId = retry.data?.[0]?.id || '';
    }

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'shopping_list',
      insertedId,
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_shopping') {
    const validPriority = ['Alta', 'Media', 'Baja'].includes(p.priority) ? p.priority : 'Media';
    const payload = {
      user_id: user.id,
      name: String(p.name || action.summary || 'Artículo por comprar').trim(),
      location: p.location ? String(p.location).trim() : null,
      price: p.price ? Number(p.price) : null,
      priority: validPriority,
      bought: false,
    };

    const { data, error } = await supabase.from('shopping_list').insert([payload]).select('id');
    if (error) throw error;

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'shopping_list',
      insertedId: data?.[0]?.id || '',
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_debt') {
    const debtType = p.debt_type === 'payable' ? 'payable' : 'receivable';
    const cleanConcept = String(p.concept || '').trim();
    const debtorName = String(p.debtor_name || 'Contacto').trim();
    const amount = Math.max(0, Number(p.amount) || 0);

    const { data, error } = await supabase
      .from('debts')
      .insert([
        {
          user_id: user.id,
          debtor_name: debtorName,
          concept: cleanConcept || null,
          amount,
          settled: false,
          type: debtType,
        },
      ])
      .select('id');

    let insertedId = data?.[0]?.id || '';

    if (error) {
      const fallbackConcept = debtType === 'payable' ? `[Yo Debo] ${cleanConcept}`.trim() : cleanConcept || null;
      const retry = await supabase
        .from('debts')
        .insert([
          {
            user_id: user.id,
            debtor_name: debtorName,
            concept: fallbackConcept,
            amount,
            settled: false,
          },
        ])
        .select('id');
      if (retry.error) throw retry.error;
      insertedId = retry.data?.[0]?.id || '';
    }

    invalidateAllAiActionCaches(action.type);
    return {
      table: 'debts',
      insertedId,
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  if (action.type === 'create_checklist') {
    const iterations = Math.max(1, Math.min(31, Math.round(Number(p.iterations) || 1)));
    const { data, error } = await supabase
      .from('monthly_checklist_items')
      .insert([
        {
          user_id: user.id,
          title: String(p.title || action.summary || 'Nuevo hábito mensual').trim(),
          emoji: String(p.emoji || '✅').trim() || '✅',
          category: serializeChecklistCategory(iterations),
          active: true,
        },
      ])
      .select('id');

    if (error) throw error;
    invalidateAllAiActionCaches(action.type);
    return {
      table: 'monthly_checklist_items',
      insertedId: data?.[0]?.id || '',
      moduleLabel: meta.moduleLabel,
      modulePath: meta.modulePath,
    };
  }

  // Default: create_note
  const { data, error } = await supabase
    .from('notes')
    .insert([
      {
        user_id: user.id,
        title: String(p.title || action.summary || 'Nota rápida').trim(),
        category: String(p.category || 'General').trim() || 'General',
        content: String(p.content || action.summary || '').trim(),
      },
    ])
    .select('id');

  if (error) throw error;
  invalidateAllAiActionCaches('create_note');
  return {
    table: 'notes',
    insertedId: data?.[0]?.id || '',
    moduleLabel: AI_ACTION_META.create_note.moduleLabel,
    modulePath: AI_ACTION_META.create_note.modulePath,
  };
}

export async function undoExecutedAiAction(receipt: ExecutedActionReceipt): Promise<void> {
  if (!receipt.insertedId || !receipt.table) return;
  const { error } = await supabase.from(receipt.table).delete().eq('id', receipt.insertedId);
  if (error) throw error;
  invalidateAllAiActionCaches();
}

export function parseAiActionsFromResponse(rawText: string): {
  cleanText: string;
  actions: AiActionPayload[];
} {
  let cleanText = rawText;
  const actions: AiActionPayload[] = [];

  // 1. Formato múltiple :::ACTIONS[ ... ]:::
  const multiRegex = /:::ACTIONS\s*(\[[\s\S]*?\])\s*:{2,3}/g;
  let match: RegExpExecArray | null;
  while ((match = multiRegex.exec(rawText)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.type === 'string' && AI_ACTION_META[item.type as AiActionType]) {
            actions.push({
              type: item.type as AiActionType,
              summary: String(item.summary || 'Registro detectado'),
              payload: item.payload || {},
            });
          }
        }
      }
      cleanText = cleanText.replace(match[0], '');
    } catch {
      // Ignorar bloque malformado
    }
  }

  // 2. Retrocompatibilidad con bloque único :::ACTION{ ... }:::
  const singleRegex = /:::ACTION\s*(\{[\s\S]*?\})\s*:::/g;
  while ((match = singleRegex.exec(rawText)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed && typeof parsed.type === 'string' && AI_ACTION_META[parsed.type as AiActionType]) {
        actions.push({
          type: parsed.type as AiActionType,
          summary: String(parsed.summary || 'Registro detectado'),
          payload: parsed.payload || {},
        });
      }
      cleanText = cleanText.replace(match[0], '');
    } catch {
      // Ignorar bloque malformado
    }
  }

  return {
    cleanText: cleanText.trim(),
    actions,
  };
}

export const AI_VOICE_SYSTEM_INSTRUCTIONS = `Eres el Asistente Privado por Voz y Texto de Andrés en su panel personal.
REGLAS OBLIGATORIAS:
1. Responde DIRECTAMENTE a Andrés en español con un tono claro, breve, atento y ejecutivo.
2. NUNCA escribas tu proceso de pensamiento, planeación, "thinking" ni encabezados en inglés.
3. Si recibes un mensaje de AUDIO de voz de Andrés, inicia tu respuesta con una línea corta indicando lo que escuchaste entre comillas (como: _🎙️ "Registrar junta mañana a las 10"_), seguida de tu confirmación breve.
4. Usa SIEMPRE la REFERENCIA TEMPORAL EXACTA incluida en el contexto para calcular fechas ("hoy", "mañana", "este viernes", "próximo miércoles", "día 15"). NUNCA inventes años pasados.
5. Cuando Andrés pida registrar, agendar, anotar o agregar UNO o VARIOS elementos en su aplicación, confírmalos brevemente y al FINAL de tu respuesta incluye exactamente UNA línea con un arreglo JSON válido en este formato:
:::ACTIONS[{"type":"...","summary":"Descripción clara y legible del registro","payload":{...}}]:::

TIPOS DE REGISTRO DISPONIBLES Y CUÁNDO USAR CADA UNO:
- "create_reminder" → Para FECHAS EN EL CALENDARIO, citas, reuniones con hora, cumpleaños, eventos, pagos programados o recordatorios únicos o recurrentes:
  payload: { "title": "...", "date": "YYYY-MM-DD", "time": "HH:MM" o "", "category": "Personal|Trabajo|Pago|Hogar|Salud|Cumpleaños|Documento|Otro", "freq": "none|daily|weekly|quincenal|monthly|yearly", "interval": 1, "weekdays": [0..6 donde 0=Dom,1=Lun,2=Mar,3=Mié,4=Jue,5=Vie,6=Sáb], "notes": "" }
- "create_task" → Para PENDIENTES o tareas por ejecutar (con o sin fecha límite):
  payload: { "title": "...", "area": "Personal|Trabajo|Hogar|...", "priority": "Urgente|Alta|Media|Baja", "tags": ["..."], "due_date": "YYYY-MM-DD" o "", "notes": "" }
- "create_expense" → Para GASTOS o compras ya pagadas con monto en pesos:
  payload: { "concept": "...", "amount": 0, "category": "comida|insumos|servicios", "date": "YYYY-MM-DD" }
- "create_mandado" → Para productos recurrentes de MANDADO / supermercado / despensa / limpieza:
  payload: { "name": "...", "price": 0, "quantity": "", "location": "", "category": "comida|insumos", "frequency": "semanal|ocasional", "bought": false }
- "create_shopping" → Para artículos puntuales de la LISTA DE COMPRAS general (tecnología, hogar, regalos, ropa):
  payload: { "name": "...", "price": 0, "location": "", "priority": "Alta|Media|Baja" }
- "create_debt" → Para DEUDAS ("me debe X" -> receivable, o "le debo X a..." -> payable):
  payload: { "debtor_name": "...", "amount": 0, "concept": "...", "debt_type": "receivable|payable" }
- "create_checklist" → Para hábitos o rutinas del CHECKLIST MENSUAL ("4 veces al mes..."):
  payload: { "title": "...", "emoji": "✅", "iterations": 1 }
- "create_note" → Para NOTAS, ideas o apuntes libres:
  payload: { "title": "...", "category": "General", "content": "..." }

Si en una sola frase Andrés menciona varias cosas (como un pendiente y una fecha en el calendario), incluye TODOS los objetos correspondientes dentro del arreglo :::ACTIONS[...]:::.`;
