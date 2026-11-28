import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePencil,
  HiX,
  HiOutlineCheck,
  HiOutlineRefresh,
  HiChevronLeft,
  HiChevronRight,
  HiOutlineEye,
  HiOutlineSearch,
  HiOutlineMinusSm,
  HiOutlinePlusSm,
} from 'react-icons/hi';
import { useToast } from '@/components/common/ToastContext';
import { useAccessibleModal } from '@/components/common/modals/Modal';
import { togglePinItem, isItemPinned } from '@/lib/pinned';
import { loadSystemData, saveSystemData } from '@/lib/systemStore';
import { invalidateCache } from '@/lib/cache';
import {
  CHECKLIST_PROGRESS_STORE_KEY,
  ChecklistProgressMap,
  formatChecklistFrequency,
  parseChecklistTarget,
  resolveItemMonthCount,
  serializeChecklistCategory,
} from '@/lib/checklistMeta';
import {
  EmptyState,
  FilterToolbar,
  MetricItem,
  MetricStrip,
  StatusPill,
  WorkspaceHeader,
} from '@/components/admin/ui/WorkspacePrimitives';

type ChecklistItem = {
  id: string;
  title: string;
  category?: string;
  target_count?: number;
  emoji: string;
  sort_order: number;
  active: boolean;
};

type ChecklistLog = {
  id: string;
  item_id: string;
  month_year: string;
  completed: boolean;
  completed_at: string | null;
};

const EMOJIS = ['✅', '🧹', '🪟', '💳', '🏠', '💊', '📞', '🌐', '⚡', '💧', '🍱', '🏋️', '📚', '🎯', '💰', '🔧'];
const ITERATION_PRESETS = [1, 2, 3, 4, 6, 8];

const normalize = (s: string | null | undefined) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const toMonthYear = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const formatMonthLabel = (my: string) => {
  const [year, month] = my.split('-');
  const d = new Date(Number(year), Number(month) - 1, 1);
  return d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
};

const EMPTY_FORM = { title: '', emoji: '✅', iterations: 1 };

export default function ChecklistMensual() {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [logs, setLogs] = useState<ChecklistLog[]>([]);
  const [progressMap, setProgressMap] = useState<ChecklistProgressMap>({});
  const progressRef = useRef<ChecklistProgressMap>({});
  const logsRef = useRef<ChecklistLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [viewingMonth, setViewingMonth] = useState(toMonthYear(new Date()));
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ChecklistItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('all');

  useEffect(() => {
    const queryParam = searchParams.get('search');
    if (queryParam !== null) {
      setSearchTerm(queryParam);
    }
  }, [searchParams]);

  const [submitting, setSubmitting] = useState(false);
  const modalPanelRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  useAccessibleModal(
    showAddForm,
    () => {
      setShowAddForm(false);
      setEditingItem(null);
    },
    modalPanelRef
  );

  const currentMonthYear = toMonthYear(new Date());
  const isCurrentMonth = viewingMonth === currentMonthYear;
  const isPastMonth = viewingMonth < currentMonthYear;
  const isFutureMonth = viewingMonth > currentMonthYear;
  const isReadOnly = isPastMonth;

  useEffect(() => {
    fetchData();
  }, [viewingMonth]);

  const fetchData = async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const [itemsRes, logsRes, storedProgress] = await Promise.all([
      supabase.from('monthly_checklist_items').select('*').eq('active', true).order('sort_order'),
      supabase.from('monthly_checklist_logs').select('*').eq('month_year', viewingMonth).eq('user_id', user.id),
      loadSystemData<ChecklistProgressMap>(CHECKLIST_PROGRESS_STORE_KEY, {}),
    ]);

    if (itemsRes.error) {
      toast.error('Error al cargar checklist: ' + itemsRes.error.message);
    } else {
      setItems(itemsRes.data || []);
    }

    const loadedLogs = logsRes.data || [];
    logsRef.current = loadedLogs;
    setLogs(loadedLogs);

    const safeProgress = storedProgress && typeof storedProgress === 'object' ? storedProgress : {};
    progressRef.current = safeProgress;
    setProgressMap(safeProgress);
    setLoading(false);
  };

  const getLog = (itemId: string) => logs.find((l) => l.item_id === itemId);

  const getItemCount = (item: ChecklistItem) => {
    const target = parseChecklistTarget(item);
    const log = getLog(item.id);
    return resolveItemMonthCount(item.id, viewingMonth, target, progressMap, log?.completed);
  };

  const isCompleted = (item: ChecklistItem) => {
    const target = parseChecklistTarget(item);
    return getItemCount(item) >= target;
  };

  const syncLogCompletion = async (itemId: string, monthYear: string, isNowDone: boolean, timestampIso: string | null) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const existing = logsRef.current.find((l) => l.item_id === itemId && l.month_year === monthYear);
    if (existing) {
      const { error } = await supabase
        .from('monthly_checklist_logs')
        .update({ completed: isNowDone, completed_at: isNowDone ? timestampIso : null })
        .eq('id', existing.id);
      if (!error) {
        const nextLogs = logsRef.current.map((l) =>
          l.id === existing.id ? { ...l, completed: isNowDone, completed_at: isNowDone ? timestampIso : null } : l
        );
        logsRef.current = nextLogs;
        setLogs(nextLogs);
      }
    } else if (isNowDone) {
      const { data, error } = await supabase
        .from('monthly_checklist_logs')
        .insert([
          {
            item_id: itemId,
            user_id: user.id,
            month_year: monthYear,
            completed: true,
            completed_at: timestampIso,
          },
        ])
        .select();
      if (!error && data && data[0]) {
        const nextLogs = [...logsRef.current, data[0]];
        logsRef.current = nextLogs;
        setLogs(nextLogs);
      }
    }

    invalidateCache('dashboard');
    invalidateCache('ai_db_snapshot');
  };

  const applyCountUpdate = async (item: ChecklistItem, nextCount: number) => {
    if (isReadOnly) {
      toast.info('Los meses pasados son solo lectura');
      return;
    }

    const target = parseChecklistTarget(item);
    const clamped = Math.max(0, Math.min(target, nextCount));
    const nowIso = clamped > 0 ? new Date().toISOString() : null;
    const isNowDone = clamped >= target;

    const nextMap: ChecklistProgressMap = {
      ...progressRef.current,
      [viewingMonth]: {
        ...(progressRef.current[viewingMonth] || {}),
        [item.id]: {
          count: clamped,
          updatedAt: nowIso,
        },
      },
    };

    progressRef.current = nextMap;
    setProgressMap(nextMap);

    // Optimistically reflect completion in local logs state
    const existingLog = logsRef.current.find((l) => l.item_id === item.id && l.month_year === viewingMonth);
    if (existingLog) {
      const optimisticLogs = logsRef.current.map((l) =>
        l.id === existingLog.id ? { ...l, completed: isNowDone, completed_at: isNowDone ? nowIso : null } : l
      );
      logsRef.current = optimisticLogs;
      setLogs(optimisticLogs);
    }

    await Promise.all([
      saveSystemData(CHECKLIST_PROGRESS_STORE_KEY, nextMap),
      syncLogCompletion(item.id, viewingMonth, isNowDone, nowIso),
    ]);
  };

  const handleAdvanceIteration = async (item: ChecklistItem) => {
    if (isReadOnly) {
      toast.info('Los meses pasados son solo lectura');
      return;
    }
    const target = parseChecklistTarget(item);
    const current = resolveItemMonthCount(
      item.id,
      viewingMonth,
      target,
      progressRef.current,
      logsRef.current.find((l) => l.item_id === item.id)?.completed
    );

    // Cycle: 0 -> 1 -> ... -> target; if already at target, tapping resets to 0
    const nextCount = current >= target ? 0 : current + 1;
    await applyCountUpdate(item, nextCount);

    if (target > 1) {
      if (nextCount === target) {
        toast.success(`¡"${item.title}" completado (${target}/${target}) este mes! 🎉`);
      } else if (nextCount === 0) {
        toast.info(`Conteo reiniciado a 0/${target}`);
      }
    }
  };

  const handleStepBackIteration = async (item: ChecklistItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (isReadOnly) return;
    const target = parseChecklistTarget(item);
    const current = resolveItemMonthCount(
      item.id,
      viewingMonth,
      target,
      progressRef.current,
      logsRef.current.find((l) => l.item_id === item.id)?.completed
    );
    if (current <= 0) return;
    await applyCountUpdate(item, current - 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('El título es obligatorio');
      return;
    }
    const safeIterations = Math.max(1, Math.min(31, Math.round(Number(form.iterations) || 1)));
    const serializedCategory = serializeChecklistCategory(safeIterations);

    setSubmitting(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      return;
    }

    try {
      if (editingItem) {
        const prevTarget = parseChecklistTarget(editingItem);
        const prevCount = resolveItemMonthCount(
          editingItem.id,
          viewingMonth,
          prevTarget,
          progressRef.current,
          logsRef.current.find((l) => l.item_id === editingItem.id)?.completed
        );

        const { error } = await supabase
          .from('monthly_checklist_items')
          .update({
            title: form.title.trim(),
            emoji: form.emoji,
            category: serializedCategory,
          })
          .eq('id', editingItem.id);
        if (error) throw error;

        const updatedItem: ChecklistItem = {
          ...editingItem,
          title: form.title.trim(),
          emoji: form.emoji,
          category: serializedCategory,
        };
        setItems(items.map((i) => (i.id === editingItem.id ? updatedItem : i)));

        // Reconcile current month completion if target count changed
        if (prevTarget !== safeIterations && !isReadOnly) {
          const reconciledCount = Math.min(prevCount, safeIterations);
          const nextMap: ChecklistProgressMap = {
            ...progressRef.current,
            [viewingMonth]: {
              ...(progressRef.current[viewingMonth] || {}),
              [editingItem.id]: {
                count: reconciledCount,
                updatedAt:
                  progressRef.current[viewingMonth]?.[editingItem.id]?.updatedAt ||
                  (reconciledCount > 0 ? new Date().toISOString() : null),
              },
            },
          };
          progressRef.current = nextMap;
          setProgressMap(nextMap);
          await Promise.all([
            saveSystemData(CHECKLIST_PROGRESS_STORE_KEY, nextMap),
            syncLogCompletion(
              editingItem.id,
              viewingMonth,
              reconciledCount >= safeIterations,
              reconciledCount >= safeIterations ? new Date().toISOString() : null
            ),
          ]);
        }

        toast.success('Ítem actualizado');
      } else {
        const { data, error } = await supabase
          .from('monthly_checklist_items')
          .insert([
            {
              user_id: user.id,
              title: form.title.trim(),
              category: serializedCategory,
              emoji: form.emoji,
              sort_order: items.length,
            },
          ])
          .select();
        if (error) throw error;
        if (data) setItems([...items, data[0]]);
        toast.success('Ítem añadido al checklist');
      }

      invalidateCache('search_global');
      invalidateCache('ai_db_snapshot');
      invalidateCache('dashboard');

      setShowAddForm(false);
      setEditingItem(null);
      setForm(EMPTY_FORM);
    } catch (err: any) {
      toast.error('Error: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const deleteItem = async (id: string) => {
    const itemToDelete = items.find((i) => i.id === id);
    if (!itemToDelete) return;

    const { error } = await supabase.from('monthly_checklist_items').update({ active: false }).eq('id', id);
    if (error) {
      toast.error('Error al eliminar');
      return;
    }
    setItems((prev) => prev.filter((i) => i.id !== id));
    invalidateCache('search_global');
    invalidateCache('ai_db_snapshot');
    invalidateCache('dashboard');

    toast.undoable('Ítem eliminado del checklist', async () => {
      try {
        const { error: restoreErr } = await supabase
          .from('monthly_checklist_items')
          .update({ active: true })
          .eq('id', id);
        if (restoreErr) throw restoreErr;
        setItems((prev) => [...prev, itemToDelete]);
        invalidateCache('search_global');
        invalidateCache('ai_db_snapshot');
        invalidateCache('dashboard');
        toast.success('Ítem del checklist restaurado ↩️');
      } catch (err: any) {
        toast.error('Error al restaurar ítem: ' + err.message);
      }
    });
  };

  const openEdit = (item: ChecklistItem) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      emoji: item.emoji,
      iterations: parseChecklistTarget(item),
    });
    setShowAddForm(true);
  };

  const navigateMonth = (direction: number) => {
    const [year, month] = viewingMonth.split('-').map(Number);
    const d = new Date(year, month - 1 + direction, 1);
    setViewingMonth(toMonthYear(d));
  };

  const completedCount = items.filter((i) => isCompleted(i)).length;
  const totalCount = items.length;
  const totalPressesDone = items.reduce((sum, i) => sum + getItemCount(i), 0);
  const totalPressesRequired = items.reduce((sum, i) => sum + parseChecklistTarget(i), 0);
  const progressPct =
    totalPressesRequired > 0 ? Math.round((totalPressesDone / totalPressesRequired) * 100) : 0;

  const normSearch = normalize(searchTerm.trim());
  const filteredItems = items.filter((i) => {
    const matchesSearch = !normSearch || normalize(i.title).includes(normSearch);
    if (!matchesSearch) return false;
    if (statusFilter === 'completed') return isCompleted(i);
    if (statusFilter === 'pending') return !isCompleted(i);
    return true;
  });

  if (loading)
    return (
      <div className="space-y-6 pb-16">
        <div className="flex justify-between items-end">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-9 w-52" />
          </div>
          <div className="skeleton h-11 w-36 rounded-xl" />
        </div>
        <div className="skeleton h-24 rounded-2xl" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-6 pb-8">
      <WorkspaceHeader
        eyebrow="EJECUCIÓN RECURRENTE · HÁBITOS & PAGOS"
        title="Checklist Mensual"
        description="Pendientes, pagos y rutinas con soporte de múltiples iteraciones por mes. Se reinicia automáticamente cada mes."
        actions={
          <button
            type="button"
            onClick={() => {
              setEditingItem(null);
              setForm(EMPTY_FORM);
              setShowAddForm(true);
            }}
            className="px-4 min-h-[44px] py-2 bg-[#315efb] hover:bg-[#254edb] text-white text-sm font-semibold rounded-xl active:scale-[0.98] transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <HiOutlinePlus className="text-base" />
            <span>Añadir ítem</span>
          </button>
        }
      />

      <MetricStrip>
        <MetricItem
          label="Avance mensual"
          value={`${progressPct}%`}
          detail={progressPct === 100 && totalCount > 0 ? '¡Mes completado!' : formatMonthLabel(viewingMonth)}
        />
        <MetricItem
          label="Ítems terminados"
          value={`${completedCount} / ${totalCount}`}
          detail="Metas cerradas"
        />
        <MetricItem
          label="Iteraciones hechas"
          value={`${totalPressesDone} / ${totalPressesRequired}`}
          detail="Pulsaciones del mes"
        />
        <MetricItem
          label="Por realizar"
          value={Math.max(0, totalPressesRequired - totalPressesDone)}
          detail="Repeticiones restantes"
        />
      </MetricStrip>

      {/* Month Navigation & Progress Bar */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigateMonth(-1)}
              aria-label="Mes anterior"
              className="min-w-[44px] min-h-[44px] p-2.5 bg-[var(--admin-surface-subtle)] hover:border-[var(--admin-accent)] border border-[var(--admin-line)] rounded-xl text-[var(--admin-ink)] transition-colors flex items-center justify-center cursor-pointer"
            >
              <HiChevronLeft className="text-lg" />
            </button>
            <div>
              <h2 className="font-dm-sans text-lg sm:text-xl font-bold text-[var(--admin-ink)] capitalize">
                {formatMonthLabel(viewingMonth)}
              </h2>
              {!isCurrentMonth && (
                <button
                  type="button"
                  onClick={() => setViewingMonth(currentMonthYear)}
                  className="font-mono text-[11px] font-medium text-[var(--admin-accent)] hover:underline cursor-pointer min-h-[44px] inline-flex items-center"
                >
                  Volver al mes actual
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigateMonth(1)}
              aria-label="Mes siguiente"
              className="min-w-[44px] min-h-[44px] p-2.5 bg-[var(--admin-surface-subtle)] hover:border-[var(--admin-accent)] border border-[var(--admin-line)] rounded-xl text-[var(--admin-ink)] transition-colors flex items-center justify-center cursor-pointer"
            >
              <HiChevronRight className="text-lg" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            {isPastMonth && <StatusPill tone="warning">Solo lectura</StatusPill>}
            {isFutureMonth && <StatusPill tone="info">Mes futuro</StatusPill>}
            {isCurrentMonth && <StatusPill tone={progressPct === 100 && totalCount > 0 ? 'success' : 'info'}>Mes actual</StatusPill>}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className={`h-full rounded-full ${progressPct === 100 ? 'bg-emerald-500' : 'bg-[#315efb]'}`}
            />
          </div>
        </div>

        {isPastMonth && (
          <div className="flex items-center gap-2 px-3.5 py-2.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl">
            <HiOutlineEye className="text-amber-500 shrink-0" />
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Estás consultando un mes pasado en modo de solo lectura.
            </p>
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <FilterToolbar count={`${filteredItems.length} / ${items.length} ítems`}>
        <div className="relative flex-1 min-w-[200px]">
          <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--admin-muted)] text-base pointer-events-none" />
          <input
            type="text"
            placeholder="Buscar en checklist..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 min-h-[44px] py-2 bg-[var(--admin-canvas)] border border-[var(--admin-line)] rounded-xl outline-none text-sm text-[var(--admin-ink)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'completed', label: 'Completados' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#315efb] text-white border-[#315efb]'
                  : 'bg-[var(--admin-surface)] text-[var(--admin-muted)] border-[var(--admin-line)] hover:text-[var(--admin-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </FilterToolbar>

      {/* Add/Edit Modal (Strict 4-Part Architecture) */}
      {createPortal(
        <AnimatePresence>
          {showAddForm && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setShowAddForm(false);
                  setEditingItem(null);
                }
              }}
            >
              <motion.div
                ref={modalPanelRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="checklist-modal-title"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[90vh] flex flex-col max-w-xl w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl my-8 cursor-default overflow-hidden outline-none"
              >
                {/* 1. Sticky Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] block">
                      CHECKLIST MENSUAL
                    </span>
                    <h3 id="checklist-modal-title" className="font-dm-sans text-xl font-bold text-[#171a21] dark:text-white">
                      {editingItem ? 'Editar ítem' : 'Nuevo ítem del checklist'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar modal"
                    onClick={() => {
                      setShowAddForm(false);
                      setEditingItem(null);
                    }}
                    className="min-w-[44px] min-h-[44px] p-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb] rounded-xl transition-colors flex items-center justify-center cursor-pointer text-[#171a21] dark:text-gray-200"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                  {/* 2. Scrollable Body */}
                  <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    {/* Emoji */}
                    <div className="space-y-2">
                      <label className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block">
                        Ícono
                      </label>
                      <div className="flex flex-wrap gap-2">
                        {EMOJIS.map((e) => (
                          <button
                            key={e}
                            type="button"
                            onClick={() => setForm({ ...form, emoji: e })}
                            className={`size-11 text-lg rounded-xl border transition-all cursor-pointer flex items-center justify-center ${
                              form.emoji === e
                                ? 'border-[#315efb] bg-[#edf2ff] dark:bg-[#202b4b] scale-105'
                                : 'border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] hover:border-[#315efb]/60'
                            }`}
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Title */}
                    <div className="space-y-2">
                      <label
                        htmlFor="checklist-title-input"
                        className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block"
                      >
                        Título *
                      </label>
                      <input
                        id="checklist-title-input"
                        required
                        value={form.title}
                        onChange={(e) => setForm({ ...form, title: e.target.value })}
                        placeholder="Limpiar el vidrio, Pagar renta, Lavar filtros..."
                        className="w-full px-3.5 min-h-[48px] py-2.5 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] rounded-xl outline-none text-sm text-[#171a21] dark:text-white placeholder-[#737b89]"
                      />
                    </div>

                    {/* Monthly Iterations Selector */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="checklist-iterations-input"
                          className="font-mono text-[11px] uppercase tracking-wider text-[#737b89]"
                          title="Cantidad de veces que debes presionar este ítem durante el mes para marcarlo como completado"
                        >
                          Iteraciones por mes
                        </label>
                        <span className="font-mono text-xs font-semibold text-[#315efb] dark:text-[#8ba3ff]">
                          {formatChecklistFrequency(form.iterations)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ITERATION_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setForm({ ...form, iterations: preset })}
                            className={`min-w-[48px] min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                              form.iterations === preset
                                ? 'bg-[#315efb] text-white border-[#315efb]'
                                : 'bg-[#f7f8fa] dark:bg-[#101216] text-[#171a21] dark:text-gray-200 border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb]'
                            }`}
                          >
                            {preset}x
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          aria-label="Disminuir iteraciones"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, iterations: Math.max(1, (prev.iterations || 1) - 1) }))
                          }
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-white flex items-center justify-center cursor-pointer hover:border-[#315efb]"
                        >
                          <HiOutlineMinusSm className="text-lg" />
                        </button>

                        <input
                          id="checklist-iterations-input"
                          type="number"
                          min={1}
                          max={31}
                          value={form.iterations}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setForm((prev) => ({
                              ...prev,
                              iterations: Number.isNaN(val) ? 1 : Math.max(1, Math.min(31, val)),
                            }));
                          }}
                          className="w-24 text-center min-h-[44px] px-3 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] font-mono text-sm font-semibold text-[#171a21] dark:text-white outline-none focus:border-[#315efb]"
                        />

                        <button
                          type="button"
                          aria-label="Aumentar iteraciones"
                          onClick={() =>
                            setForm((prev) => ({ ...prev, iterations: Math.min(31, (prev.iterations || 1) + 1) }))
                          }
                          className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-white flex items-center justify-center cursor-pointer hover:border-[#315efb]"
                        >
                          <HiOutlinePlusSm className="text-lg" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 3. Sticky Footer Actions */}
                  <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddForm(false);
                        setEditingItem(null);
                      }}
                      className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 min-h-[44px] bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold rounded-xl disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {submitting ? 'Guardando...' : editingItem ? 'Guardar cambios' : 'Añadir ítem'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Checklist Items */}
      {items.length === 0 ? (
        <EmptyState
          title="Tu checklist mensual está vacío"
          detail="Añade los pagos, limpiezas o pendientes que repites una o varias veces cada mes."
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="Sin coincidencias para los filtros actuales"
          action={
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setStatusFilter('all');
              }}
              className="px-4 min-h-[44px] rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
            >
              Restablecer filtros
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence>
            {filteredItems.map((item) => {
              const target = parseChecklistTarget(item);
              const count = getItemCount(item);
              const done = count >= target;
              const isPartial = target > 1 && count > 0 && count < target;
              const log = getLog(item.id);
              const lastStepAt = progressMap[viewingMonth]?.[item.id]?.updatedAt || log?.completed_at || null;

              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest('.action-btn')) return;
                    handleAdvanceIteration(item);
                  }}
                  className={`group flex items-center gap-2.5 sm:gap-3.5 p-3 sm:p-4 rounded-2xl border transition-colors cursor-pointer ${
                    done
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300/70 dark:border-emerald-800/50'
                      : isPartial
                        ? 'bg-[#edf2ff]/60 dark:bg-[#202b4b]/35 border-[#315efb]/40 dark:border-[#8ba3ff]/35'
                        : 'surface-card hover:border-[var(--admin-accent)]'
                  }`}
                >
                  {/* Primary Check / Iteration Advance Button */}
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={done ? true : isPartial ? 'mixed' : false}
                    aria-label={
                      target > 1
                        ? `Registrar avance de ${item.title} (${count} de ${target})`
                        : `Marcar ${item.title} como ${done ? 'pendiente' : 'completado'}`
                    }
                    title={
                      target > 1
                        ? done
                          ? `Completado (${target}/${target}). Clic para reiniciar a 0`
                          : `Clic para sumar iteración (${count + 1}/${target})`
                        : done
                          ? 'Marcar pendiente'
                          : 'Marcar completado'
                    }
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAdvanceIteration(item);
                    }}
                    className="action-btn min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl shrink-0 cursor-pointer"
                  >
                    <span
                      className={`size-9 rounded-full border-2 flex items-center justify-center transition-all font-mono text-[10px] font-bold ${
                        done
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : isPartial
                            ? 'bg-[#315efb] border-[#315efb] text-white'
                            : 'border-gray-300 dark:border-gray-600 text-[var(--admin-muted)] group-hover:border-[#315efb]'
                      }`}
                    >
                      {done ? <HiOutlineCheck className="text-white text-base" /> : target > 1 ? `${count}/${target}` : null}
                    </span>
                  </button>

                  <span className="text-xl shrink-0">{item.emoji}</span>

                  {/* Content + Multi-Iteration Segments */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={`text-sm font-semibold ${
                          done ? 'line-through text-[var(--admin-muted)]' : 'text-[var(--admin-ink)]'
                        }`}
                      >
                        {item.title}
                      </p>

                      {target > 1 && (
                        <StatusPill tone={done ? 'success' : isPartial ? 'info' : 'neutral'}>
                          {count} / {target} al mes
                        </StatusPill>
                      )}
                    </div>

                    {target > 1 && (
                      <div className="flex items-center gap-1.5 max-w-xs" aria-hidden="true">
                        {target <= 12 ? (
                          Array.from({ length: target }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-1.5 flex-1 rounded-full transition-colors ${
                                idx < count
                                  ? done
                                    ? 'bg-emerald-500'
                                    : 'bg-[#315efb] dark:bg-[#8ba3ff]'
                                  : 'bg-gray-200 dark:bg-gray-700'
                              }`}
                            />
                          ))
                        ) : (
                          <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                            <div
                              style={{ width: `${Math.min(100, (count / target) * 100)}%` }}
                              className={`h-full rounded-full ${done ? 'bg-emerald-500' : 'bg-[#315efb]'}`}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {done && lastStepAt ? (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        Completado el{' '}
                        {new Date(lastStepAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })}
                      </p>
                    ) : isPartial && lastStepAt ? (
                      <p className="text-[11px] text-[var(--admin-muted)]">
                        Última vez:{' '}
                        {new Date(lastStepAt).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' })} · Faltan{' '}
                        {target - count}
                      </p>
                    ) : null}
                  </div>

                  {/* Row Actions */}
                  {!isReadOnly && (
                    <div className="action-btn flex items-center gap-1 shrink-0">
                      {target > 1 && count > 0 && (
                        <button
                          type="button"
                          onClick={(e) => handleStepBackIteration(item, e)}
                          aria-label={`Restar una iteración a ${item.title}`}
                          title="Restar 1 iteración"
                          className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] font-mono text-xs font-semibold text-[var(--admin-ink)] flex items-center justify-center cursor-pointer transition-colors"
                        >
                          -1
                        </button>
                      )}

                      <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 [@media(hover:none)]:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => {
                            const isNowPinned = togglePinItem({
                              id: item.id,
                              type: 'checklist',
                              title: item.title,
                              subtitle: `Checklist mensual · ${formatChecklistFrequency(target)}`,
                              path: '/admin/panel/checklist',
                            });
                            toast.info(isNowPinned ? 'Ítem fijado 📌' : 'Ítem desfijado');
                            setItems([...items]);
                          }}
                          aria-label={isItemPinned(item.id) ? `Desfijar ${item.title}` : `Fijar ${item.title}`}
                          className={`min-w-[44px] min-h-[44px] p-1.5 rounded-xl transition-colors cursor-pointer flex items-center justify-center ${
                            isItemPinned(item.id)
                              ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                              : 'text-[var(--admin-muted)] hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                          }`}
                          title={isItemPinned(item.id) ? 'Desfijar del inicio' : 'Fijar en la página principal'}
                        >
                          📌
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          aria-label={`Editar ${item.title}`}
                          className="min-w-[44px] min-h-[44px] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] rounded-xl transition-colors cursor-pointer flex items-center justify-center"
                          title="Editar ítem e iteraciones"
                        >
                          <HiOutlinePencil className="text-sm" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteItem(item.id)}
                          aria-label={`Eliminar ${item.title}`}
                          className="min-w-[44px] min-h-[44px] p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors shrink-0 cursor-pointer flex items-center justify-center"
                          title="Eliminar ítem"
                        >
                          <HiOutlineTrash className="text-sm" />
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Reset hint */}
      <div className="flex items-center gap-2 text-[var(--admin-muted)]">
        <HiOutlineRefresh className="shrink-0" />
        <p className="text-xs">
          Todas las iteraciones y estados del checklist se reinician automáticamente al comenzar cada nuevo mes.
        </p>
      </div>
    </div>
  );
}
