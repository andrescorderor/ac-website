import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePencil,
  HiOutlineCake,
  HiOutlineDocumentText,
  HiOutlineCreditCard,
  HiOutlineBell,
  HiOutlineBriefcase,
  HiOutlineHome,
  HiOutlineHeart,
  HiOutlineSparkles,
  HiOutlineSearch,
  HiOutlineCheck,
  HiOutlineRefresh,
  HiOutlineClock,
  HiOutlineMinusSm,
  HiOutlinePlusSm,
  HiX,
} from 'react-icons/hi';
import { useToast } from '@/components/common/ToastContext';
import CustomSelect from '@/components/common/CustomSelect';
import CustomDatePicker from '@/components/common/CustomDatePicker';
import { useAccessibleModal } from '@/components/common/modals/Modal';
import { togglePinItem, isItemPinned } from '@/lib/pinned';
import { moveToTrash } from '@/lib/trash';
import { invalidateCache } from '@/lib/cache';
import AutoFormattedText from '@/components/common/AutoFormattedText';
import RichTextEditor from '@/components/common/RichTextEditor';
import {
  EmptyState,
  FilterToolbar,
  MetricItem,
  MetricStrip,
  StatusPill,
  WorkspaceHeader,
} from '@/components/admin/ui/WorkspacePrimitives';
import {
  extractReminderAnchorDate,
  formatRecurrenceSummary,
  getNextReminderOccurrence,
  isReminderDoneForToday,
  ParsedReminderMeta,
  parseLocalDate,
  parseReminderMeta,
  RecurrenceFrequency,
  REMINDER_CATEGORIES,
  ReminderCategory,
  serializeReminderNotes,
  toLocalDateStr,
  toSafeDbReminderCategory,
  WEEKDAY_OPTIONS,
} from '@/lib/reminderMeta';

type ReminderRow = {
  id: string;
  title: string;
  date: string;
  event_date?: string | null;
  time: string | null;
  category: string;
  recurring: boolean;
  notes: string | null;
  created_at?: string;
};

type EnrichedReminder = {
  row: ReminderRow;
  anchorDate: string;
  meta: ParsedReminderMeta;
  nextDate: Date;
  nextDateStr: string;
  daysUntil: number;
  doneToday: boolean;
  recurrenceLabel: string;
};

const CATEGORY_ICONS: Record<ReminderCategory, { icon: any; colorClass: string }> = {
  Personal: { icon: HiOutlineBell, colorClass: 'bg-[#edf2ff] dark:bg-[#202b4b] text-[#315efb] dark:text-[#8ba3ff]' },
  Trabajo: { icon: HiOutlineBriefcase, colorClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400' },
  Pago: { icon: HiOutlineCreditCard, colorClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400' },
  Hogar: { icon: HiOutlineHome, colorClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400' },
  Salud: { icon: HiOutlineHeart, colorClass: 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400' },
  Cumpleaños: { icon: HiOutlineCake, colorClass: 'bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400' },
  Documento: { icon: HiOutlineDocumentText, colorClass: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400' },
  Otro: { icon: HiOutlineSparkles, colorClass: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300' },
};

const FREQUENCY_TABS: { value: RecurrenceFrequency; label: string }[] = [
  { value: 'none', label: 'Una vez' },
  { value: 'daily', label: 'Diario' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'quincenal', label: 'Quincenal' },
  { value: 'monthly', label: 'Mensual' },
  { value: 'yearly', label: 'Anual' },
];

const DAY_MS = 1000 * 60 * 60 * 24;

const normalize = (s: string | null | undefined) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function formatReadableOccurrence(d: Date, timeStr?: string | null): string {
  const formatted = d.toLocaleDateString('es-MX', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const cap = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  return timeStr ? `${cap} · ${timeStr} hrs` : cap;
}

export default function Recordatorios() {
  const [searchParams] = useSearchParams();
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showModal, setShowModal] = useState(false);

  // Filters
  const [scopeFilter, setScopeFilter] = useState<'active' | 'recurring' | 'today' | 'completed'>('active');
  const [filterCat, setFilterCat] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');

  // Form State
  const todayDate = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const todayStr = useMemo(() => toLocalDateStr(todayDate), [todayDate]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDoneMeta, setEditingDoneMeta] = useState<{ completed: boolean; lastDoneDate: string | null }>({
    completed: false,
    lastDoneDate: null,
  });
  const [form, setForm] = useState<{
    title: string;
    date: string;
    time: string;
    category: ReminderCategory;
    freq: RecurrenceFrequency;
    interval: number;
    weekdays: number[];
    notes: string;
  }>({
    title: '',
    date: todayStr,
    time: '',
    category: 'Personal',
    freq: 'weekly',
    interval: 1,
    weekdays: [todayDate.getDay()],
    notes: '',
  });

  const modalRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useAccessibleModal(
    showModal,
    () => {
      setShowModal(false);
      setEditingId(null);
    },
    modalRef
  );

  useEffect(() => {
    const queryParam = searchParams.get('search');
    if (queryParam !== null) {
      setSearchTerm(queryParam);
    }
  }, [searchParams]);

  useEffect(() => {
    fetchReminders();
    const onPanelChanged = () => {
      fetchReminders();
    };
    window.addEventListener('ac_panel_data_changed', onPanelChanged);
    return () => window.removeEventListener('ac_panel_data_changed', onPanelChanged);
  }, []);

  const invalidateAllReminderCaches = () => {
    invalidateCache('dashboard');
    invalidateCache('calendario_360_data');
    invalidateCache('search_global');
    invalidateCache('ai_db_snapshot');
  };

  const fetchReminders = async () => {
    const { data, error } = await supabase.from('reminders').select('*');

    if (error) {
      toast.error('Error al cargar recordatorios: ' + error.message);
    } else if (data) {
      const normalizedRows: ReminderRow[] = data.map((r: any) => ({
        ...r,
        date: extractReminderAnchorDate(r),
      }));
      setReminders(normalizedRows);
    }
    setLoading(false);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setEditingDoneMeta({ completed: false, lastDoneDate: null });
    setForm({
      title: '',
      date: todayStr,
      time: '',
      category: 'Personal',
      freq: 'none',
      interval: 1,
      weekdays: [todayDate.getDay()],
      notes: '',
    });
    setShowModal(true);
  };

  const openEditModal = (item: EnrichedReminder) => {
    setEditingId(item.row.id);
    setEditingDoneMeta({
      completed: item.meta.completed,
      lastDoneDate: item.meta.lastDoneDate,
    });
    setForm({
      title: item.row.title,
      date: item.anchorDate || todayStr,
      time: item.row.time || '',
      category: item.meta.category,
      freq: item.meta.freq,
      interval: item.meta.interval,
      weekdays: item.meta.weekdays.length > 0 ? item.meta.weekdays : [todayDate.getDay()],
      notes: item.meta.cleanNotes,
    });
    setShowModal(true);
  };

  const toggleFormWeekday = (dayNum: number) => {
    setForm((prev) => {
      const exists = prev.weekdays.includes(dayNum);
      const nextDays = exists ? prev.weekdays.filter((d) => d !== dayNum) : [...prev.weekdays, dayNum];
      // Keep at least 1 weekday selected
      if (nextDays.length === 0) return prev;
      const ordered = [1, 2, 3, 4, 5, 6, 0].filter((d) => nextDays.includes(d));
      return { ...prev, weekdays: ordered };
    });
  };

  const handleFrequencySelect = (nextFreq: RecurrenceFrequency) => {
    setForm((prev) => {
      const parsedAnchor = parseLocalDate(prev.date) || todayDate;
      const ensuredWeekdays = prev.weekdays.length > 0 ? prev.weekdays : [parsedAnchor.getDay()];
      return {
        ...prev,
        freq: nextFreq,
        interval: 1,
        weekdays: ensuredWeekdays,
      };
    });
  };

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      toast.error('Sesión no válida');
      return;
    }
    if (!form.title.trim()) {
      toast.error('El título del recordatorio es obligatorio');
      return;
    }
    const anchorDate = form.date || todayStr;

    setSubmitting(true);
    try {
      const serializedNotes = serializeReminderNotes(
        {
          freq: form.freq,
          interval: Math.max(1, Math.min(365, Math.round(form.interval || 1))),
          weekdays: form.weekdays,
          category: form.category,
          completed: form.freq === 'none' ? editingDoneMeta.completed : false,
          lastDoneDate: form.freq !== 'none' ? editingDoneMeta.lastDoneDate : null,
        },
        form.notes
      );

      const payload: Record<string, any> = {
        user_id: user.id,
        title: form.title.trim(),
        date: anchorDate,
        event_date: anchorDate,
        time: form.time || null,
        category: toSafeDbReminderCategory(form.category),
        recurring: form.freq !== 'none',
        notes: serializedNotes,
      };

      let error;
      if (editingId) {
        ({ error } = await supabase.from('reminders').update(payload).eq('id', editingId));
      } else {
        ({ error } = await supabase.from('reminders').insert([payload]));
      }

      if (error) throw error;

      toast.success(editingId ? 'Recordatorio actualizado' : 'Recordatorio guardado');
      invalidateAllReminderCaches();
      setShowModal(false);
      setEditingId(null);
      fetchReminders();
    } catch (err: any) {
      toast.error(err.message || 'Error al guardar recordatorio');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDone = async (item: EnrichedReminder) => {
    const prevRows = reminders;
    const isOneTime = item.meta.freq === 'none';

    const nextCompleted = isOneTime ? !item.meta.completed : false;
    const nextLastDoneDate = isOneTime
      ? null
      : item.doneToday
        ? null
        : todayStr;

    const updatedNotes = serializeReminderNotes(
      {
        freq: item.meta.freq,
        interval: item.meta.interval,
        weekdays: item.meta.weekdays,
        category: item.meta.category,
        completed: nextCompleted,
        lastDoneDate: nextLastDoneDate,
      },
      item.meta.cleanNotes
    );

    setReminders((curr) =>
      curr.map((r) => (r.id === item.row.id ? { ...r, notes: updatedNotes } : r))
    );

    try {
      const { error } = await supabase
        .from('reminders')
        .update({ notes: updatedNotes })
        .eq('id', item.row.id);
      if (error) throw error;
      invalidateAllReminderCaches();

      if (isOneTime) {
        toast.success(nextCompleted ? 'Recordatorio marcado como atendido ✓' : 'Recordatorio reabierto');
      } else {
        toast.success(
          nextLastDoneDate
            ? `Marcado como hecho hoy ✓ (${item.recurrenceLabel})`
            : 'Estado de hoy restablecido'
        );
      }
    } catch (err: any) {
      setReminders(prevRows);
      toast.error('Error al actualizar recordatorio: ' + err.message);
    }
  };

  const deleteReminder = async (item: EnrichedReminder) => {
    const reminderToDelete = item.row;

    try {
      const { error } = await supabase.from('reminders').delete().eq('id', reminderToDelete.id);
      if (error) throw error;
      setReminders((prev) => prev.filter((r) => r.id !== reminderToDelete.id));
      invalidateAllReminderCaches();
      moveToTrash({
        table: 'reminders',
        entityLabel: 'Recordatorio',
        title: reminderToDelete.title,
        subtitle: `${item.recurrenceLabel} · ${reminderToDelete.date || ''}`,
        payload: { ...reminderToDelete },
      });

      toast.undoable('Recordatorio movido a Papelera', async () => {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return;
          const { id: _, created_at: __, ...rest } = reminderToDelete as any;
          const { error: restoreErr } = await supabase.from('reminders').insert([
            {
              id: reminderToDelete.id,
              user_id: user.id,
              ...rest,
            },
          ]);
          if (restoreErr) throw restoreErr;
          invalidateAllReminderCaches();
          fetchReminders();
          toast.success('Recordatorio restaurado ↩️');
        } catch (err: any) {
          toast.error('Error al restaurar recordatorio: ' + err.message);
        }
      });
    } catch (err: any) {
      toast.error(err.message || 'Error al eliminar');
    }
  };

  const enriched = useMemo<EnrichedReminder[]>(() => {
    return reminders
      .map((row) => {
        const anchorDate = extractReminderAnchorDate(row) || todayStr;
        const meta = parseReminderMeta(row);
        const doneToday = isReminderDoneForToday(meta, todayStr);

        // If recurring and already marked done today, show next occurrence starting tomorrow in subtitle,
        // while keeping daysUntil = 0 for today's visibility if it matched today.
        const nextFromToday = getNextReminderOccurrence(anchorDate, meta, todayDate) || todayDate;
        const daysUntil = Math.round((nextFromToday.getTime() - todayDate.getTime()) / DAY_MS);

        return {
          row,
          anchorDate,
          meta,
          nextDate: nextFromToday,
          nextDateStr: toLocalDateStr(nextFromToday),
          daysUntil,
          doneToday,
          recurrenceLabel: formatRecurrenceSummary(meta, anchorDate),
        };
      })
      .sort((a, b) => {
        if (a.meta.completed !== b.meta.completed) return a.meta.completed ? 1 : -1;
        if (a.daysUntil !== b.daysUntil) return a.daysUntil - b.daysUntil;
        return (a.row.time || '23:59').localeCompare(b.row.time || '23:59');
      });
  }, [reminders, todayDate, todayStr]);

  const metrics = useMemo(() => {
    const activeItems = enriched.filter((i) => !i.meta.completed);
    const dueToday = activeItems.filter((i) => i.daysUntil === 0 && !i.doneToday).length;
    const next7 = activeItems.filter((i) => i.daysUntil >= 0 && i.daysUntil <= 7).length;
    const recurringCount = activeItems.filter((i) => i.meta.freq !== 'none').length;
    return {
      dueToday,
      next7,
      recurringCount,
      totalActive: activeItems.length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const term = normalize(searchTerm.trim());
    return enriched.filter((item) => {
      if (filterCat !== 'all' && item.meta.category !== filterCat) return false;

      if (scopeFilter === 'completed') {
        const isPastOneTime = item.meta.freq === 'none' && (item.meta.completed || item.daysUntil < 0);
        if (!isPastOneTime && !item.doneToday) return false;
      } else if (scopeFilter === 'recurring') {
        if (item.meta.freq === 'none') return false;
      } else if (scopeFilter === 'today') {
        if (item.meta.completed) return false;
        if (item.daysUntil > 7) return false;
      } else {
        // 'active': hide completed one-time items so list stays focused
        if (item.meta.freq === 'none' && item.meta.completed) return false;
      }

      if (!term) return true;
      return (
        normalize(item.row.title).includes(term) ||
        normalize(item.meta.cleanNotes).includes(term) ||
        normalize(item.meta.category).includes(term) ||
        normalize(item.recurrenceLabel).includes(term)
      );
    });
  }, [enriched, filterCat, scopeFilter, searchTerm]);

  const sections = useMemo(() => {
    if (scopeFilter === 'completed') {
      return [{ id: 'done', title: 'Atendidos e historial', tone: 'neutral' as const, items: filtered }];
    }

    const immediate = filtered.filter((i) => i.daysUntil <= 0);
    const thisWeek = filtered.filter((i) => i.daysUntil >= 1 && i.daysUntil <= 7);
    const upcomingMonth = filtered.filter((i) => i.daysUntil >= 8 && i.daysUntil <= 30);
    const later = filtered.filter((i) => i.daysUntil > 30);

    return [
      { id: 'immediate', title: 'Hoy y atención inmediata', tone: 'danger' as const, items: immediate },
      { id: 'week', title: 'Próximos 7 días', tone: 'info' as const, items: thisWeek },
      { id: 'month', title: 'Este mes (8 a 30 días)', tone: 'warning' as const, items: upcomingMonth },
      { id: 'later', title: 'Más adelante', tone: 'neutral' as const, items: later },
    ].filter((sec) => sec.items.length > 0);
  }, [filtered, scopeFilter]);

  const previewSummary = useMemo(() => {
    return formatRecurrenceSummary(
      {
        freq: form.freq,
        interval: form.interval,
        weekdays: form.weekdays,
        category: form.category,
        completed: false,
        lastDoneDate: null,
        cleanNotes: '',
      },
      form.date || todayStr
    );
  }, [form.freq, form.interval, form.weekdays, form.category, form.date, todayStr]);

  if (loading)
    return (
      <div className="space-y-6 pb-16">
        <div className="flex justify-between items-end">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-9 w-52" />
          </div>
          <div className="skeleton h-11 w-44 rounded-xl" />
        </div>
        <div className="skeleton h-24 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-36 rounded-2xl" />
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-6 pb-8">
      <WorkspaceHeader
        eyebrow="ALERTAS & RECURRENCIA · AGENDA"
        title="Recordatorios"
        description="Programa recordatorios únicos o recurrentes (por días de la semana como cada miércoles, diarios, quincenales, mensuales o anuales)."
        actions={
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 min-h-[44px] py-2 bg-[#315efb] hover:bg-[#254edb] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all shrink-0"
          >
            <HiOutlinePlus className="text-base" />
            <span>Nuevo recordatorio</span>
          </button>
        }
      />

      <MetricStrip>
        <MetricItem
          label="Para hoy"
          value={metrics.dueToday}
          detail={metrics.dueToday > 0 ? 'Pendientes de atender' : 'Todo al día hoy'}
        />
        <MetricItem label="Próximos 7 días" value={metrics.next7} detail="Semana entrante" />
        <MetricItem label="Recurrentes" value={metrics.recurringCount} detail="Ciclos automáticos" />
        <MetricItem label="Activos totales" value={metrics.totalActive} detail="En seguimiento" />
      </MetricStrip>

      <FilterToolbar count={`${filtered.length} mostrados`}>
        <div className="relative flex-1 min-w-[210px]">
          <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--admin-muted)] text-base pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar por título, día (ej. miércoles) o nota..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 min-h-[44px] py-2 bg-[var(--admin-canvas)] border border-[var(--admin-line)] rounded-xl outline-none text-sm text-[var(--admin-ink)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'active', label: 'Activos' },
              { id: 'today', label: 'Hoy y 7d' },
              { id: 'recurring', label: 'Recurrentes' },
              { id: 'completed', label: 'Historial' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScopeFilter(tab.id)}
              className={`px-3 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                scopeFilter === tab.id
                  ? 'bg-[#315efb] text-white border-[#315efb]'
                  : 'bg-[var(--admin-surface)] text-[var(--admin-muted)] border-[var(--admin-line)] hover:text-[var(--admin-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-48">
          <CustomSelect
            value={filterCat}
            onChange={setFilterCat}
            options={[{ value: 'all', label: 'Todas las categorías' }, ...REMINDER_CATEGORIES]}
          />
        </div>
      </FilterToolbar>

      {/* Add / Edit Modal (Strict 4-Part Architecture) */}
      {createPortal(
        <AnimatePresence>
          {showModal && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setShowModal(false);
                  setEditingId(null);
                }
              }}
            >
              <motion.div
                ref={modalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="reminder-modal-title"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[90vh] flex flex-col max-w-2xl w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl my-8 cursor-default overflow-hidden outline-none"
              >
                {/* 1. Sticky Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#315efb] dark:text-[#8ba3ff] block">
                      RECORDATORIOS & RECURRENCIA
                    </span>
                    <h2
                      id="reminder-modal-title"
                      className="font-dm-sans text-xl font-bold text-[#171a21] dark:text-white"
                    >
                      {editingId ? 'Editar recordatorio' : 'Nuevo recordatorio'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar modal"
                    onClick={() => {
                      setShowModal(false);
                      setEditingId(null);
                    }}
                    className="min-w-[44px] min-h-[44px] p-2 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <form onSubmit={handleSaveReminder} className="flex flex-col flex-1 min-h-0">
                  {/* 2. Scrollable Body */}
                  <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2 space-y-1.5">
                        <label
                          htmlFor="reminder-title-input"
                          className="block font-mono text-[11px] uppercase tracking-wider text-[#737b89]"
                        >
                          Título *
                        </label>
                        <input
                          id="reminder-title-input"
                          type="text"
                          required
                          placeholder="Revisión semanal, Sacar basura, Pago tarjeta..."
                          value={form.title}
                          onChange={(e) => setForm({ ...form, title: e.target.value })}
                          className="w-full px-3.5 min-h-[44px] py-2.5 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] rounded-xl outline-none text-sm text-[#171a21] dark:text-white placeholder-[#737b89]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-wider text-[#737b89]">
                          Categoría
                        </label>
                        <CustomSelect
                          value={form.category}
                          onChange={(val) => setForm({ ...form, category: val as ReminderCategory })}
                          options={REMINDER_CATEGORIES}
                        />
                      </div>
                    </div>

                    {/* Recurrence Configurator */}
                    <div className="p-4 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[11px] uppercase tracking-wider text-[#737b89]">
                          Frecuencia de repetición
                        </span>
                        <StatusPill tone={form.freq === 'none' ? 'neutral' : 'info'}>
                          {form.freq === 'none' ? 'Puntual · Una vez' : `🔄 ${previewSummary}`}
                        </StatusPill>
                      </div>

                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {FREQUENCY_TABS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => handleFrequencySelect(opt.value)}
                            className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              form.freq === opt.value
                                ? 'bg-[#315efb] text-white border-[#315efb]'
                                : 'bg-white dark:bg-[#181b21] text-[#171a21] dark:text-gray-200 border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {/* Weekly Day-of-Week Selector (e.g. Miércoles) */}
                      {form.freq === 'weekly' && (
                        <div className="space-y-3 pt-1">
                          <div className="space-y-1.5">
                            <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] block">
                              Días de la semana
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {WEEKDAY_OPTIONS.map((wd) => {
                                const selected = form.weekdays.includes(wd.day);
                                return (
                                  <button
                                    key={wd.day}
                                    type="button"
                                    onClick={() => toggleFormWeekday(wd.day)}
                                    title={wd.label}
                                    aria-pressed={selected}
                                    className={`min-w-[44px] min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-[#315efb] text-white border-[#315efb]'
                                        : 'bg-white dark:bg-[#181b21] text-[#171a21] dark:text-gray-200 border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb]'
                                    }`}
                                  >
                                    {wd.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Interval Stepper for Daily / Weekly / Monthly / Yearly */}
                      {(form.freq === 'daily' ||
                        form.freq === 'weekly' ||
                        form.freq === 'monthly' ||
                        form.freq === 'yearly') && (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <span className="text-xs font-medium text-[#5c6472] dark:text-gray-300">Repetir cada</span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label="Disminuir intervalo"
                              onClick={() =>
                                setForm((prev) => ({ ...prev, interval: Math.max(1, (prev.interval || 1) - 1) }))
                              }
                              className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-white flex items-center justify-center cursor-pointer hover:border-[#315efb]"
                            >
                              <HiOutlineMinusSm className="text-lg" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={365}
                              value={form.interval}
                              onChange={(e) => {
                                const v = parseInt(e.target.value, 10);
                                setForm((prev) => ({
                                  ...prev,
                                  interval: Number.isNaN(v) ? 1 : Math.max(1, Math.min(365, v)),
                                }));
                              }}
                              className="w-16 text-center min-h-[44px] px-2 rounded-xl bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] font-mono text-sm font-semibold text-[#171a21] dark:text-white outline-none focus:border-[#315efb]"
                            />
                            <button
                              type="button"
                              aria-label="Aumentar intervalo"
                              onClick={() =>
                                setForm((prev) => ({ ...prev, interval: Math.min(365, (prev.interval || 1) + 1) }))
                              }
                              className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-white flex items-center justify-center cursor-pointer hover:border-[#315efb]"
                            >
                              <HiOutlinePlusSm className="text-lg" />
                            </button>
                          </div>
                          <span className="text-xs font-medium text-[#5c6472] dark:text-gray-300">
                            {form.freq === 'daily'
                              ? form.interval === 1
                                ? 'día'
                                : 'días'
                              : form.freq === 'weekly'
                                ? form.interval === 1
                                  ? 'semana'
                                  : 'semanas'
                                : form.freq === 'monthly'
                                  ? form.interval === 1
                                    ? 'mes'
                                    : 'meses'
                                  : form.interval === 1
                                    ? 'año'
                                    : 'años'}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Date & Optional Time */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="sm:col-span-2 space-y-1.5">
                        <label className="block font-mono text-[11px] uppercase tracking-wider text-[#737b89]">
                          {form.freq === 'none' ? 'Fecha del recordatorio *' : 'Fecha base / inicio *'}
                        </label>
                        <CustomDatePicker
                          required
                          value={form.date}
                          onChange={(val) => setForm({ ...form, date: val })}
                          placeholder="Seleccionar fecha..."
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="reminder-time-input"
                          className="block font-mono text-[11px] uppercase tracking-wider text-[#737b89]"
                        >
                          Hora (opcional)
                        </label>
                        <input
                          id="reminder-time-input"
                          type="time"
                          value={form.time}
                          onChange={(e) => setForm({ ...form, time: e.target.value })}
                          className="w-full px-3.5 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] rounded-xl outline-none text-sm text-[#171a21] dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Optional Notes */}
                    <div>
                      <RichTextEditor
                        label="Notas adicionales (opcional)"
                        value={form.notes}
                        onChange={(val) => setForm({ ...form, notes: val })}
                        placeholder="Detalles, enlaces o instrucciones para cuando llegue el recordatorio..."
                        minHeight="140px"
                        rows={5}
                      />
                    </div>
                  </div>

                  {/* 3. Sticky Footer */}
                  <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setShowModal(false);
                        setEditingId(null);
                      }}
                      className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {submitting ? 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar recordatorio'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/*Grouped Reminder Sections */}
      {sections.length === 0 ? (
        <EmptyState
          title={
            reminders.length === 0
              ? 'Aún no tienes recordatorios configurados'
              : 'Sin coincidencias para los filtros actuales'
          }
          detail={
            reminders.length === 0
              ? 'Crea recordatorios únicos o recurrentes (todos los miércoles, cada quincena o el día 15 de cada mes).'
              : 'Prueba limpiando la búsqueda o cambiando la pestaña activa.'
          }
          action={
            searchTerm || filterCat !== 'all' || scopeFilter !== 'active' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setFilterCat('all');
                  setScopeFilter('active');
                }}
                className="px-4 min-h-[44px] rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
              >
                Restablecer filtros
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-7">
          {sections.map((section) => (
            <section key={section.id} className="space-y-3">
              <div className="flex items-center gap-2">
                <StatusPill tone={section.tone}>{section.title}</StatusPill>
                <span className="font-mono text-[11px] text-[var(--admin-muted)]">{section.items.length}</span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {section.items.map((item) => (
                  <ReminderCard
                    key={item.row.id}
                    item={item}
                    todayDate={todayDate}
                    onEdit={() => openEditModal(item)}
                    onToggleDone={() => handleToggleDone(item)}
                    onDelete={() => deleteReminder(item)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function ReminderCard({
  item,
  todayDate,
  onEdit,
  onToggleDone,
  onDelete,
}: {
  item: EnrichedReminder;
  todayDate: Date;
  onEdit: () => void;
  onToggleDone: () => void;
  onDelete: () => void;
}) {
  const { toast } = useToast();
  const [, setPinTick] = useState(0);
  const { row, meta, nextDate, daysUntil, doneToday, recurrenceLabel } = item;
  const catVisual = CATEGORY_ICONS[meta.category] || CATEGORY_ICONS.Otro;
  const Icon = catVisual.icon;

  // If recurring and marked done today, compute when the following cycle hits
  const followingDate = useMemo(() => {
    if (meta.freq === 'none' || !doneToday) return null;
    const tomorrow = new Date(todayDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return getNextReminderOccurrence(item.anchorDate, meta, tomorrow);
  }, [meta, doneToday, todayDate, item.anchorDate]);

  const countdownBadge = useMemo(() => {
    if (meta.freq === 'none' && meta.completed) {
      return { tone: 'success' as const, text: 'Atendido ✓' };
    }
    if (doneToday) {
      return { tone: 'success' as const, text: 'Hecho hoy ✓' };
    }
    if (daysUntil === 0) {
      return { tone: 'danger' as const, text: '¡Hoy!' };
    }
    if (daysUntil === 1) {
      return { tone: 'warning' as const, text: 'Mañana' };
    }
    if (daysUntil < 0) {
      return { tone: 'danger' as const, text: `Vencido ${Math.abs(daysUntil)}d` };
    }
    if (daysUntil <= 7) {
      return { tone: 'info' as const, text: `En ${daysUntil}d` };
    }
    return { tone: 'neutral' as const, text: `En ${daysUntil}d` };
  }, [meta.freq, meta.completed, doneToday, daysUntil]);

  const showDoneAction =
    meta.freq === 'none' || daysUntil <= 0 || doneToday;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className={`p-4 sm:p-5 rounded-2xl border transition-colors flex flex-col justify-between gap-3 ${
        (meta.freq === 'none' && meta.completed) || doneToday
          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300/60 dark:border-emerald-800/40'
          : 'surface-card hover:border-[var(--admin-accent)]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className={`size-11 rounded-xl ${catVisual.colorClass} flex items-center justify-center text-xl shrink-0`}>
            <Icon />
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusPill tone={countdownBadge.tone}>{countdownBadge.text}</StatusPill>
              <StatusPill tone={meta.freq === 'none' ? 'neutral' : 'info'}>
                {meta.freq === 'none' ? 'Una vez' : `🔄 ${recurrenceLabel}`}
              </StatusPill>
              <span className="font-mono text-[10px] text-[var(--admin-muted)]">{meta.category}</span>
            </div>

            <h3
              className={`font-dm-sans font-bold text-base sm:text-lg leading-snug ${
                meta.freq === 'none' && meta.completed
                  ? 'line-through text-[var(--admin-muted)]'
                  : 'text-[var(--admin-ink)]'
              }`}
            >
              {row.title}
            </h3>

            <p className="text-xs text-[var(--admin-muted)] flex flex-wrap items-center gap-1.5">
              <HiOutlineClock className="text-sm shrink-0" />
              <span>
                {doneToday && followingDate
                  ? `Próxima vez: ${formatReadableOccurrence(followingDate, row.time)}`
                  : formatReadableOccurrence(nextDate, row.time)}
              </span>
            </p>
          </div>
        </div>
      </div>

      {meta.cleanNotes && (
        <AutoFormattedText
          text={meta.cleanNotes}
          className="text-xs sm:text-sm text-[#5c6472] dark:text-gray-300 pt-2.5 border-t border-[var(--admin-line)]"
        />
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--admin-line)]">
        <div>
          {showDoneAction ? (
            <button
              type="button"
              onClick={onToggleDone}
              className={`inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                (meta.freq === 'none' && meta.completed) || doneToday
                  ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                  : 'bg-[var(--admin-surface-subtle)] hover:border-emerald-500 border-[var(--admin-line)] text-[var(--admin-ink)]'
              }`}
            >
              <HiOutlineCheck className="text-sm" />
              <span>
                {meta.freq === 'none'
                  ? meta.completed
                    ? 'Atendido'
                    : 'Marcar atendido'
                  : doneToday
                    ? 'Hecho hoy'
                    : 'Marcar hecho hoy'}
              </span>
            </button>
          ) : (
            <span className="font-mono text-[11px] text-[var(--admin-muted)] inline-flex items-center gap-1">
              <HiOutlineRefresh className="text-xs" />
              Se repite automáticamente
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              const isNowPinned = togglePinItem({
                id: row.id,
                type: 'reminder',
                title: row.title,
                subtitle: `${recurrenceLabel}${row.time ? ` · ${row.time} hrs` : ''}`,
                path: '/admin/panel/recordatorios',
              });
              setPinTick((v) => v + 1);
              toast.info(isNowPinned ? 'Recordatorio fijado 📌' : 'Recordatorio desfijado');
            }}
            aria-label={isItemPinned(row.id) ? `Desfijar ${row.title}` : `Fijar ${row.title}`}
            className={`min-w-[44px] min-h-[44px] p-2 rounded-xl transition-colors cursor-pointer flex items-center justify-center ${
              isItemPinned(row.id)
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                : 'text-[var(--admin-muted)] hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
            }`}
            title={isItemPinned(row.id) ? 'Desfijar del inicio' : 'Fijar en el inicio'}
          >
            📌
          </button>

          <button
            type="button"
            onClick={onEdit}
            aria-label={`Editar ${row.title}`}
            title="Editar recordatorio"
            className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] transition-colors cursor-pointer flex items-center justify-center"
          >
            <HiOutlinePencil className="text-base" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            aria-label={`Eliminar ${row.title}`}
            title="Eliminar recordatorio"
            className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer flex items-center justify-center"
          >
            <HiOutlineTrash className="text-base" />
          </button>
        </div>
      </div>
    </motion.article>
  );
}
