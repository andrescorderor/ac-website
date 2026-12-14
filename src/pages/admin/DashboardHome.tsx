import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import {
  getPinnedItems,
  removePinnedItem,
  PinnedItem,
  syncPinnedItemsWithSupabase,
} from '@/lib/pinned';
import {
  HiOutlineCurrencyDollar,
  HiOutlineClipboardList,
  HiOutlineLockClosed,
  HiOutlineUserGroup,
  HiOutlineShoppingBag,
  HiOutlineCalendar,
  HiOutlineDocumentText,
  HiOutlineArrowSmRight,
  HiOutlineEye,
  HiOutlineEyeOff,
  HiOutlineBell,
  HiOutlineColorSwatch,
  HiOutlineCheckCircle,
  HiOutlineBookOpen,
  HiOutlineSparkles,
  HiX,
} from 'react-icons/hi';
import { FaDumbbell } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import { useToast } from '@/components/common/ToastContext';
import MandadoModal from '@/components/admin/MandadoModal';
import { parseExpenseInfo } from '@/pages/admin/Finanzas';
import { parseTaskMeta } from '@/lib/taskMeta';
import {
  extractReminderAnchorDate,
  getNextReminderOccurrence,
  isReminderDoneForToday,
  parseReminderMeta,
  toLocalDateStr,
} from '@/lib/reminderMeta';
import {
  requestNotificationPermission,
  sendBrowserNotification,
  scanAndNotifyUpcomingEvents,
} from '@/lib/notifications';
import { fetchWithCache, invalidateCache } from '@/lib/cache';
import {
  EmptyState,
  MetricItem,
  MetricStrip,
  StatusPill,
  WorkspaceHeader,
} from '@/components/admin/ui/WorkspacePrimitives';

export default function DashboardHome() {
  const [stats, setStats] = useState({
    expenses: 0,
    tasks: 0,
    vault: 0,
    debts: 0,
    shopping: 0,
    reminders: 0,
    bookmarks: 0,
    notes: 0,
    projects: 0,
    checklist: 0,
    recipes: 0,
    plants: 0,
  });
  const [briefing, setBriefing] = useState<{
    plantsToWater: {
      id: string;
      nickname: string;
      emoji: string;
      daysDiff: number;
    }[];
    upcomingEvents: {
      id: string;
      title: string;
      category: string;
      daysLeft: number;
      time?: string;
    }[];
    urgentTasks: {
      id: string;
      title: string;
      due_date?: string;
      priority?: string;
      area?: string;
    }[];
    pendingShoppingCount: number;
    quincenaAvailable: number;
    quincenaLabel: string;
    quincenaBudget: number;
    hasAlerts: boolean;
  }>({
    plantsToWater: [],
    upcomingEvents: [],
    urgentTasks: [],
    pendingShoppingCount: 0,
    quincenaAvailable: 0,
    quincenaLabel: '1ª Quincena',
    quincenaBudget: 0,
    hasAlerts: false,
  });
  const [isBriefingDismissed, setIsBriefingDismissed] = useState(() => {
    try {
      const dismissedDate = localStorage.getItem('ac_briefing_dismissed_date');
      const today = new Date().toISOString().split('T')[0];
      return dismissedDate === today;
    } catch {
      return false;
    }
  });
  const [pinnedItems, setPinnedItems] = useState<PinnedItem[]>([]);
  const [pinnedFilter, setPinnedFilter] = useState<string>('all');
  const [isPinnedCollapsed, setIsPinnedCollapsed] = useState<boolean>(true);
  const [loading, setLoading] = useState(true);
  const [isPrivacyMode, setIsPrivacyMode] = useState(true);
  const [showMandadoModal, setShowMandadoModal] = useState(false);
  const { toast } = useToast();

  const translateType = (type: string) => {
    switch (type) {
      case 'note':
        return 'Notas 📝';
      case 'reminder':
        return 'Recordatorios 🔔';
      case 'task':
        return 'Tareas ✅';
      case 'debt':
        return 'Deudas 💸';
      case 'vault':
        return 'Bóveda 🔒';
      case 'shopping':
        return 'Compras 🛒';
      case 'project':
        return 'Proyectos 🎨';
      case 'checklist':
        return 'Checklist 📋';
      case 'recipe':
        return 'Recetas 🍽️';
      case 'plant':
        return 'Plantas 🪴';
      default:
        return type;
    }
  };

  const filteredPinned = pinnedItems.filter(
    (item) => pinnedFilter === 'all' || item.type === pinnedFilter,
  );

  const displayedPinned = isPinnedCollapsed
    ? filteredPinned.slice(0, 6)
    : filteredPinned;
  const activeTypes = Array.from(new Set(pinnedItems.map((item) => item.type)));

  useEffect(() => {
    fetchStats();
    loadPinned();

    const handlePinnedChanged = () => {
      setPinnedItems(getPinnedItems());
    };
    const handlePanelDataChanged = () => {
      fetchStats();
    };
    window.addEventListener('ac_pinned_changed', handlePinnedChanged);
    window.addEventListener('ac_panel_data_changed', handlePanelDataChanged);
    return () => {
      window.removeEventListener('ac_pinned_changed', handlePinnedChanged);
      window.removeEventListener('ac_panel_data_changed', handlePanelDataChanged);
    };
  }, []);

  const loadPinned = async () => {
    await syncPinnedItemsWithSupabase({ silent: true });
    const rawItems = getPinnedItems();
    if (rawItems.length === 0) {
      setPinnedItems([]);
      return;
    }

    try {
      const typesPresent = new Set(rawItems.map((i) => i.type));

      const [
        tasksRes,
        debtsRes,
        shoppingRes,
        notesRes,
        vaultRes,
        remindersRes,
        projectsRes,
        recipesRes,
        plantsRes,
        bookmarksRes,
        checklistRes,
      ] = await Promise.all([
        typesPresent.has('task') ? supabase.from('tasks').select('id, completed') : Promise.resolve({ data: [] }),
        typesPresent.has('debt') ? supabase.from('debts').select('id, settled') : Promise.resolve({ data: [] }),
        typesPresent.has('shopping') ? supabase.from('shopping_list').select('id, bought') : Promise.resolve({ data: [] }),
        typesPresent.has('note') ? supabase.from('notes').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('vault') ? supabase.from('vault_items').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('reminder') ? supabase.from('reminders').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('project') ? supabase.from('creative_projects').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('recipe') ? supabase.from('recipes').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('plant') ? supabase.from('plants').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('bookmark') ? supabase.from('bookmarks').select('id') : Promise.resolve({ data: [] }),
        typesPresent.has('checklist')
          ? supabase
              .from('monthly_checklist_items')
              .select('id')
              .eq('active', true)
          : Promise.resolve({ data: [] }),
      ]);

      const activeTaskIds = new Set(
        (tasksRes.data as any[])
          ?.filter((t) => !t.completed)
          .map((t) => t.id) || [],
      );
      const activeDebtIds = new Set(
        (debtsRes.data as any[])?.filter((d) => !d.settled).map((d) => d.id) ||
          [],
      );
      const activeShoppingIds = new Set(
        (shoppingRes.data as any[])
          ?.filter((s) => !s.bought)
          .map((s) => s.id) || [],
      );

      const existingNoteIds = new Set((notesRes.data as any[])?.map((n) => n.id) || []);
      const existingVaultIds = new Set((vaultRes.data as any[])?.map((v) => v.id) || []);
      const existingReminderIds = new Set((remindersRes.data as any[])?.map((r) => r.id) || []);
      const existingProjectIds = new Set((projectsRes.data as any[])?.map((p) => p.id) || []);
      const existingRecipeIds = new Set((recipesRes.data as any[])?.map((r) => r.id) || []);
      const existingPlantIds = new Set((plantsRes.data as any[])?.map((p) => p.id) || []);
      const existingBookmarkIds = new Set((bookmarksRes.data as any[])?.map((b) => b.id) || []);
      const existingChecklistIds = new Set((checklistRes.data as any[])?.map((c) => c.id) || []);

      const validPinned: PinnedItem[] = [];
      const invalidIds: string[] = [];

      for (const item of rawItems) {
        let isAlive = true;
        switch (item.type) {
          case 'task':
            isAlive = activeTaskIds.has(item.id);
            break;
          case 'debt':
            isAlive = activeDebtIds.has(item.id);
            break;
          case 'shopping':
            isAlive = activeShoppingIds.has(item.id);
            break;
          case 'note':
            isAlive = existingNoteIds.has(item.id);
            break;
          case 'vault':
            isAlive = existingVaultIds.has(item.id);
            break;
          case 'reminder':
            isAlive = existingReminderIds.has(item.id);
            break;
          case 'project':
            isAlive = existingProjectIds.has(item.id);
            break;
          case 'recipe':
            isAlive = existingRecipeIds.has(item.id);
            break;
          case 'plant':
            isAlive = existingPlantIds.has(item.id);
            break;
          case 'bookmark':
            isAlive = existingBookmarkIds.has(item.id);
            break;
          case 'checklist':
            isAlive = existingChecklistIds.has(item.id);
            break;
        }

        if (isAlive) {
          validPinned.push(item);
        } else {
          invalidIds.push(item.id);
        }
      }

      if (invalidIds.length > 0) {
        await supabase.from('user_pinned_items').delete().in('id', invalidIds);
        try {
          localStorage.setItem(
            'ac_pinned_items_v1',
            JSON.stringify(validPinned),
          );
        } catch {
          // Ignore storage quota / private mode errors
        }
      }

      setPinnedItems(validPinned);
    } catch {
      setPinnedItems(rawItems);
    }
  };

  const fetchStats = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return;

    try {
      const cachedDashboard = await fetchWithCache(
        'dashboard_stats_and_briefing_v4',
        async () => {
          const currentMonthYear = `${new Date().getFullYear()}-${String(
            new Date().getMonth() + 1,
          ).padStart(2, '0')}`;

          const [exp, tsk, vlt, dbt, shp, rem, bkm, nts, prj, chk, rec, plt, sal] = await Promise.all([
            supabase.from('finance_expenses').select('amount, category, concept, date, created_at'),
            supabase.from('tasks').select('id, title, description, priority, due_date').eq('completed', false),
            supabase.from('vault_items').select('*', { count: 'exact', head: true }),
            supabase.from('debts').select('amount').eq('settled', false),
            supabase
              .from('shopping_list')
              .select('id', { count: 'exact', head: true })
              .eq('bought', false),
            supabase.from('reminders').select('*'),
            supabase
              .from('bookmarks')
              .select('*', { count: 'exact', head: true }),
            supabase
              .from('notes')
              .select('*', { count: 'exact', head: true })
              .not('category', 'like', 'Fitness_Routine_Data:%')
              .not('category', 'like', 'System_Store:%'),
            supabase
              .from('creative_projects')
              .select('*', { count: 'exact', head: true }),
            supabase
              .from('monthly_checklist_logs')
              .select('*', { count: 'exact', head: true })
              .eq('month_year', currentMonthYear)
              .eq('completed', true)
              .eq('user_id', user.id),
            supabase.from('recipes').select('*', { count: 'exact', head: true }),
            supabase.from('plants').select('id, nickname, species, emoji, watering_frequency_days, last_watered_at'),
            supabase.from('finance_salary').select('amount').eq('user_id', user.id).limit(1),
          ]);

          const computedStats = {
            expenses:
              exp.data?.reduce((acc, curr) => acc + curr.amount, 0) || 0,
            tasks: tsk.data?.length || 0,
            vault: vlt.count || 0,
            debts: dbt.data?.reduce((acc, curr) => acc + curr.amount, 0) || 0,
            shopping: shp.count || 0,
            reminders: rem.data?.length || 0,
            bookmarks: bkm.count || 0,
            notes: nts.count || 0,
            projects: prj.count || 0,
            checklist: chk.count || 0,
            recipes: rec.count || 0,
            plants: plt.data?.length || 0,
          };

          const today = new Date();
          today.setHours(0, 0, 0, 0);

          // 1. Plants that need watering today or overdue
          const plantsToWater: {
            id: string;
            nickname: string;
            emoji: string;
            daysDiff: number;
          }[] = [];
          if (plt?.data) {
            for (const p of plt.data) {
              if (!p.last_watered_at || !p.watering_frequency_days) continue;
              const last = new Date(p.last_watered_at + 'T00:00:00');
              const nextWater = new Date(
                last.getTime() +
                  p.watering_frequency_days * 24 * 60 * 60 * 1000,
              );
              const daysDiff = Math.ceil(
                (nextWater.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
              );
              if (daysDiff <= 0) {
                plantsToWater.push({
                  id: p.id,
                  nickname: p.nickname || p.species,
                  emoji: p.emoji || '🪴',
                  daysDiff,
                });
              }
            }
          }

          // 2. Upcoming events / reminders in the next 5 days (supports flexible recurrence)
          const upcomingEvents: {
            id: string;
            title: string;
            category: string;
            daysLeft: number;
            time?: string;
          }[] = [];
          const todayIso = toLocalDateStr(today);
          if (rem?.data) {
            for (const r of rem.data) {
              const anchorStr = extractReminderAnchorDate(r);
              if (!anchorStr) continue;
              const rMeta = parseReminderMeta(r);
              if (rMeta.freq === 'none' && rMeta.completed) continue;

              const searchBase = new Date(today);
              if (
                rMeta.freq !== 'none' &&
                isReminderDoneForToday(rMeta, todayIso)
              ) {
                searchBase.setDate(searchBase.getDate() + 1);
              }

              const target = getNextReminderOccurrence(
                anchorStr,
                rMeta,
                searchBase,
              );
              if (!target) continue;
              const diffDays = Math.round(
                (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
              );
              if (diffDays >= 0 && diffDays <= 5) {
                upcomingEvents.push({
                  id: r.id,
                  title: r.title,
                  category: rMeta.category,
                  daysLeft: diffDays,
                  time: r.time,
                });
              }
            }
            upcomingEvents.sort((a, b) => a.daysLeft - b.daysLeft);
          }

          // 3. Overdue, urgent, high-priority, or near-term tasks
          const urgentTasks: {
            id: string;
            title: string;
            due_date?: string;
            priority?: string;
            area?: string;
          }[] = [];
          if (tsk?.data) {
            for (const t of tsk.data) {
              const meta = parseTaskMeta(t);
              const diffDays = t.due_date
                ? Math.round(
                    (new Date(t.due_date + 'T00:00:00').getTime() -
                      today.getTime()) /
                      (1000 * 60 * 60 * 24),
                  )
                : null;
              if (diffDays !== null && diffDays < 0) {
                urgentTasks.push({
                  id: t.id,
                  title: t.title,
                  due_date: t.due_date,
                  priority: 'Vencida',
                  area: meta.area,
                });
              } else if (
                meta.priority === 'Alta' ||
                meta.priority === 'Urgente'
              ) {
                urgentTasks.push({
                  id: t.id,
                  title: t.title,
                  due_date: t.due_date,
                  priority: meta.priority,
                  area: meta.area,
                });
              } else if (diffDays !== null && diffDays >= 0 && diffDays <= 5) {
                urgentTasks.push({
                  id: t.id,
                  title: t.title,
                  due_date: t.due_date,
                  priority: 'Próxima',
                  area: meta.area,
                });
              }
            }
            const rank: Record<string, number> = {
              Vencida: 0,
              Urgente: 1,
              Alta: 2,
              Próxima: 3,
            };
            urgentTasks.sort(
              (a, b) =>
                (rank[a.priority || ''] ?? 4) - (rank[b.priority || ''] ?? 4),
            );
          }

          // 4. Current Quincena Balance
          const salaryMonthly = Number(sal?.data?.[0]?.amount || 0);
          const quincenaBudget = salaryMonthly / 2;
          const nowDate = new Date();
          const isQ1 = nowDate.getDate() <= 15;
          const curY = nowDate.getFullYear();
          const curM = nowDate.getMonth();
          let quincenaSpent = 0;

          (exp?.data || []).forEach((e: any) => {
            const info = parseExpenseInfo(e);
            if (info.isBase) {
              if (info.recurrenceDist === 'split')
                quincenaSpent += Number(e.amount || 0) / 2;
              else if (info.recurrenceDist === 'q1' && isQ1)
                quincenaSpent += Number(e.amount || 0);
              else if (info.recurrenceDist === 'q2' && !isQ1)
                quincenaSpent += Number(e.amount || 0);
            } else {
              const dStr = (e.date || e.created_at || '').split('T')[0];
              if (!dStr) return;
              const [y, m, d] = dStr.split('-').map(Number);
              if (y === curY && m - 1 === curM) {
                const expQ1 = (d || 1) <= 15;
                if (expQ1 === isQ1) quincenaSpent += Number(e.amount || 0);
              }
            }
          });

          const quincenaAvailable = quincenaBudget - quincenaSpent;
          const hasAlerts =
            plantsToWater.length > 0 ||
            upcomingEvents.length > 0 ||
            urgentTasks.length > 0 ||
            (shp.count || 0) > 0;

          return {
            stats: computedStats,
            briefing: {
              plantsToWater,
              upcomingEvents,
              urgentTasks: urgentTasks.slice(0, 4),
              pendingShoppingCount: shp.count || 0,
              quincenaAvailable,
              quincenaLabel: isQ1 ? '1ª Quincena' : '2ª Quincena',
              quincenaBudget,
              hasAlerts,
            },
          };
        },
        4 * 60 * 1000,
      );

      setStats(cachedDashboard.stats);
      setBriefing(cachedDashboard.briefing);
    } catch (err) {
      console.warn('Error loading dashboard stats:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTestNotification = async () => {
    const granted = await requestNotificationPermission();
    if (granted) {
      toast.success('Probando notificación PWA...');
      sendBrowserNotification('🔔 Prueba de Notificación', {
        body: 'Las notificaciones de tu panel privado están funcionando perfectamente.',
      });
      scanAndNotifyUpcomingEvents();
    } else {
      toast.info(
        'Habilita las notificaciones en la configuración de tu navegador.',
      );
    }
  };

  const handleQuickCompleteTask = async (taskId: string) => {
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ completed: true })
        .eq('id', taskId);
      if (error) throw error;
      setBriefing((prev) => ({
        ...prev,
        urgentTasks: prev.urgentTasks.filter((t) => t.id !== taskId),
      }));
      setStats((prev) => ({ ...prev, tasks: Math.max(0, prev.tasks - 1) }));
      invalidateCache('dashboard');
      toast.success('Tarea completada desde Mi Día 🎉');
    } catch (err: any) {
      toast.error('Error al completar tarea: ' + err.message);
    }
  };

  const handleQuickWaterPlant = async (plantId: string, nickname: string) => {
    try {
      const todayIso = new Date().toISOString().split('T')[0];
      const { error } = await supabase
        .from('plants')
        .update({ last_watered_at: todayIso })
        .eq('id', plantId);
      if (error) throw error;
      setBriefing((prev) => ({
        ...prev,
        plantsToWater: prev.plantsToWater.filter((p) => p.id !== plantId),
      }));
      invalidateCache('dashboard');
      toast.success(`💧 ${nickname} marcada como regada hoy`);
    } catch (err: any) {
      toast.error('Error al registrar riego: ' + err.message);
    }
  };

  const handleUnpin = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    removePinnedItem(id);
    setPinnedItems((prev) => prev.filter((i) => i.id !== id));
    toast.success('📌 Elemento desfijado del inicio');
  };

  const getItemTone = (
    type: string,
  ): 'success' | 'warning' | 'danger' | 'neutral' | 'info' => {
    switch (type) {
      case 'note':
      case 'shopping':
      case 'plant':
        return 'success';
      case 'task':
      case 'reminder':
        return 'warning';
      case 'debt':
        return 'danger';
      case 'project':
      case 'vault':
        return 'info';
      default:
        return 'neutral';
    }
  };

  const cards = [
    {
      label: 'Gastos Mensuales',
      rawVal: `$${stats.expenses.toLocaleString()}`,
      isMonetary: true,
      icon: HiOutlineCurrencyDollar,
      color: 'bg-sky-600',
      path: '/admin/panel/finanzas',
    },
    {
      label: 'Tareas Pendientes',
      rawVal: stats.tasks,
      isMonetary: false,
      icon: HiOutlineClipboardList,
      color: 'bg-amber-600',
      path: '/admin/panel/pendientes',
    },
    {
      label: 'Cuentas por Cobrar',
      rawVal: `$${stats.debts.toLocaleString()}`,
      isMonetary: true,
      icon: HiOutlineUserGroup,
      color: 'bg-rose-600',
      path: '/admin/panel/deudas',
    },
    {
      label: 'Textos en Bóveda',
      rawVal: stats.vault,
      isMonetary: false,
      icon: HiOutlineLockClosed,
      color: 'bg-violet-600',
      path: '/admin/panel/vault',
    },
    {
      label: 'Lista de Compras',
      rawVal: stats.shopping,
      isMonetary: false,
      icon: HiOutlineShoppingBag,
      color: 'bg-emerald-600',
      path: '/admin/panel/compras',
    },
    {
      label: 'Recordatorios',
      rawVal: stats.reminders,
      isMonetary: false,
      icon: HiOutlineCalendar,
      color: 'bg-pink-600',
      path: '/admin/panel/recordatorios',
    },
    {
      label: 'Notas Importantes',
      rawVal: stats.notes,
      isMonetary: false,
      icon: HiOutlineDocumentText,
      color: 'bg-teal-600',
      path: '/admin/panel/notas',
    },
    {
      label: 'Proyectos Creativos',
      rawVal: stats.projects,
      isMonetary: false,
      icon: HiOutlineColorSwatch,
      color: 'bg-indigo-600',
      path: '/admin/panel/proyectos',
    },
    {
      label: 'Checklist del Mes',
      rawVal: `${stats.checklist} completados`,
      isMonetary: false,
      icon: HiOutlineCheckCircle,
      color: 'bg-cyan-600',
      path: '/admin/panel/checklist',
    },
    {
      label: 'Mis Recetas',
      rawVal: stats.recipes,
      isMonetary: false,
      icon: HiOutlineBookOpen,
      color: 'bg-orange-600',
      path: '/admin/panel/recetas',
    },
    {
      label: 'Jardín & Plantas',
      rawVal: stats.plants,
      isMonetary: false,
      icon: HiOutlineSparkles,
      color: 'bg-green-600',
      path: '/admin/panel/plantas',
    },
    {
      label: 'Gym & Rutinas',
      rawVal: 'Día A / B',
      isMonetary: false,
      icon: FaDumbbell,
      color: 'bg-slate-700',
      path: '/admin/panel/entrenamiento',
    },
  ];

  if (loading)
    return (
      <div className="space-y-6 pb-16">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-9 w-56" />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="skeleton h-11 w-28 rounded-xl" />
            <div className="skeleton h-11 w-32 rounded-xl" />
          </div>
        </div>
        <div className="skeleton h-24 rounded-2xl" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-6 sm:space-y-8 pb-8">
      <WorkspaceHeader
        eyebrow="CENTRO DE MANDO · HOY"
        title={
          <>
            Hola,{' '}
            <span className="text-[#315efb] dark:text-[#8ba3ff]">Andrés</span>
          </>
        }
        description="Prioridades operativas, agenda, finanzas y señales clave en una sola vista."
        actions={
          <>
            <button
              type="button"
              onClick={() => setShowMandadoModal(true)}
              className="flex items-center justify-center gap-2 px-4 min-h-[44px] py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer"
              title="Abrir listado de mandado semanal e insumos"
            >
              <span>🥗 Mandado</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrivacyMode(!isPrivacyMode)}
              className="flex items-center justify-center gap-2 px-3.5 min-h-[44px] py-2 bg-[var(--admin-surface)] rounded-xl border border-[var(--admin-line)] text-sm font-medium text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] transition-colors cursor-pointer"
              title={
                isPrivacyMode
                  ? 'Mostrar montos financieros'
                  : 'Ocultar montos financieros'
              }
            >
              {isPrivacyMode ? (
                <>
                  <HiOutlineEyeOff aria-hidden="true" />
                  <span>Mostrar cifras</span>
                </>
              ) : (
                <>
                  <HiOutlineEye
                    aria-hidden="true"
                    className="text-emerald-500"
                  />
                  <span>Ocultar cifras</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleTestNotification}
              className="flex items-center justify-center gap-2 px-3.5 min-h-[44px] py-2 bg-[var(--admin-surface)] rounded-xl border border-[var(--admin-line)] text-sm font-medium text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] transition-colors cursor-pointer"
              title="Administrar notificaciones"
            >
              <HiOutlineBell className="text-amber-500" aria-hidden="true" />
              <span>Alertas</span>
            </button>
          </>
        }
      />

      <MetricStrip>
        <MetricItem label="Tareas abiertas" value={stats.tasks} detail="Pendientes de ejecución" />
        <MetricItem label="Proyectos" value={stats.projects} detail="En seguimiento" />
        <MetricItem label="Recordatorios (5d)" value={briefing.upcomingEvents.length} detail="Próximos 5 días" />
        <MetricItem label="Lista de compras" value={briefing.pendingShoppingCount} detail="Por completar" />
      </MetricStrip>

      {/* ☀️ Vista Mi Día Accionable */}
      {!isBriefingDismissed && (
        <motion.section
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="surface-card p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="admin-eyebrow">RADAR DIARIO · EJECUCIÓN RÁPIDA</p>
              <h2 className="font-dm-sans text-base sm:text-lg font-bold text-[var(--admin-ink)] truncate">
                Mi Día Accionable
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to="/admin/panel/calendario"
                className="inline-flex items-center gap-1.5 px-3 min-h-[44px] py-1.5 rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] text-xs font-semibold text-[var(--admin-ink)] hover:border-[var(--admin-accent)] transition-colors cursor-pointer"
              >
                <span>📅</span>
                <span className="hidden sm:inline">Calendario 360°</span>
                <span className="sm:hidden">Agenda</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  const today = new Date().toISOString().split('T')[0];
                  try {
                    localStorage.setItem('ac_briefing_dismissed_date', today);
                  } catch {
                    // Ignore storage restrictions in private mode
                  }
                  setIsBriefingDismissed(true);
                }}
                aria-label="Ocultar resumen por hoy"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] rounded-xl transition-colors text-sm shrink-0 cursor-pointer"
                title="Ocultar resumen por hoy"
              >
                <HiX />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {/* 1. Plantas con 1-tap regar */}
            <div className="rounded-xl p-4 bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] space-y-2.5">
              <div className="flex items-center justify-between">
                <StatusPill tone="success">🪴 Riego hoy</StatusPill>
                <Link
                  to="/admin/panel/plantas"
                  className="font-mono text-[11px] text-[var(--admin-muted)] hover:text-[var(--admin-accent)] transition-colors cursor-pointer"
                >
                  Jardín →
                </Link>
              </div>
              {briefing.plantsToWater.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {briefing.plantsToWater.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleQuickWaterPlant(p.id, p.nickname)}
                      title="Clic para marcar como regada hoy"
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] py-1.5 rounded-xl bg-[var(--admin-surface)] hover:border-emerald-500 text-[var(--admin-ink)] text-xs font-medium border border-[var(--admin-line)] transition-colors cursor-pointer"
                    >
                      <span>{p.emoji}</span>
                      <span>{p.nickname}</span>
                      <span>💧</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--admin-muted)]">
                  Todas tus plantas hidratadas al día.
                </p>
              )}
            </div>

            {/* 2. Próximos 5 días de eventos / fechas */}
            <div className="rounded-xl p-4 bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] space-y-2.5">
              <div className="flex items-center justify-between">
                <StatusPill tone="warning">🔔 Recordatorios</StatusPill>
                <Link
                  to="/admin/panel/recordatorios"
                  className="font-mono text-[11px] text-[var(--admin-muted)] hover:text-[var(--admin-accent)] transition-colors cursor-pointer"
                >
                  Ver todo →
                </Link>
              </div>
              {briefing.upcomingEvents.length > 0 ? (
                <div className="space-y-1.5">
                  {briefing.upcomingEvents.map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <span className="font-medium text-[var(--admin-ink)] truncate">
                        {e.title}
                      </span>
                      <StatusPill
                        tone={
                          e.daysLeft === 0
                            ? 'danger'
                            : e.daysLeft === 1
                            ? 'warning'
                            : 'neutral'
                        }
                      >
                        {e.daysLeft === 0
                          ? 'Hoy'
                          : e.daysLeft === 1
                          ? 'Mañana'
                          : `En ${e.daysLeft}d`}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--admin-muted)]">
                  Sin recordatorios en los próximos 5 días.
                </p>
              )}
            </div>

            {/* 3. Tareas Prioritarias con check rápido */}
            <div className="rounded-xl p-4 bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] space-y-2.5">
              <div className="flex items-center justify-between">
                <StatusPill tone="info">🎯 Foco del día</StatusPill>
                <Link
                  to="/admin/panel/pendientes"
                  className="font-mono text-[11px] text-[var(--admin-muted)] hover:text-[var(--admin-accent)] transition-colors cursor-pointer"
                >
                  Tablero →
                </Link>
              </div>
              {briefing.urgentTasks.length > 0 ? (
                <div className="space-y-1">
                  {briefing.urgentTasks.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handleQuickCompleteTask(t.id)}
                        className="flex items-center gap-2 text-left min-w-0 min-h-[44px] py-1 group cursor-pointer"
                        title="Marcar completada"
                      >
                        <span className="size-4 rounded-full border-2 border-gray-400 dark:border-gray-500 group-hover:border-emerald-500 group-hover:bg-emerald-500/20 shrink-0" />
                        <span className="font-medium text-[var(--admin-ink)] truncate group-hover:line-through">
                          {t.title}
                        </span>
                      </button>
                      <StatusPill
                        tone={t.priority === 'Vencida' ? 'danger' : 'info'}
                      >
                        {t.priority === 'Vencida'
                          ? 'Vencida'
                          : t.area || t.priority}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--admin-muted)]">
                  Sin tareas urgentes pendientes.
                </p>
              )}
            </div>

            {/* 4. Saldo Quincena Actual & Mandado Scanner */}
            <div className="rounded-xl p-4 bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] space-y-2.5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <StatusPill tone="neutral">
                  💵 {briefing.quincenaLabel}
                </StatusPill>
                <Link
                  to="/admin/panel/finanzas"
                  className="font-mono text-[11px] text-[var(--admin-muted)] hover:text-[var(--admin-accent)] transition-colors cursor-pointer"
                >
                  Finanzas →
                </Link>
              </div>
              <div>
                <p className="font-dm-sans text-xl font-bold text-[var(--admin-ink)]">
                  {isPrivacyMode
                    ? '$••••••'
                    : `$${briefing.quincenaAvailable.toLocaleString('es-MX', {
                        maximumFractionDigits: 0,
                      })}`}
                </p>
                <span className="text-xs text-[var(--admin-muted)]">
                  Disponible · {briefing.pendingShoppingCount} en mandado
                </span>
              </div>
              <Link
                to="/admin/panel/compras?scan=1"
                className="w-full min-h-[44px] py-2 px-3 rounded-xl bg-[var(--admin-surface)] hover:border-[var(--admin-accent)] border border-[var(--admin-line)] text-[var(--admin-ink)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <span>🛒 Escanear mandado</span>
              </Link>
            </div>
          </div>
        </motion.section>
      )}

      {/* 📌 Pinned Elements Section */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-dm-sans text-base sm:text-lg font-bold text-[var(--admin-ink)]">
              Elementos fijados
            </h2>
            {pinnedItems.length > 0 && (
              <StatusPill tone="info">{pinnedItems.length}</StatusPill>
            )}
          </div>

          {pinnedItems.length > 6 && (
            <button
              type="button"
              onClick={() => setIsPinnedCollapsed(!isPinnedCollapsed)}
              className="font-mono text-xs font-medium text-[var(--admin-accent)] hover:underline min-h-[44px] px-2 cursor-pointer"
            >
              {isPinnedCollapsed
                ? `Mostrar todo (${filteredPinned.length})`
                : 'Contraer'}
            </button>
          )}
        </div>

        {pinnedItems.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setPinnedFilter('all')}
              className={`px-3 min-h-[44px] py-1.5 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                pinnedFilter === 'all'
                  ? 'bg-[#315efb] text-white border-[#315efb]'
                  : 'bg-[var(--admin-surface)] text-[var(--admin-muted)] border-[var(--admin-line)] hover:text-[var(--admin-ink)]'
              }`}
            >
              Todos
            </button>
            {activeTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setPinnedFilter(type)}
                className={`px-3 min-h-[44px] py-1.5 rounded-xl text-xs font-semibold transition-colors border cursor-pointer ${
                  pinnedFilter === type
                    ? 'bg-[#315efb] text-white border-[#315efb]'
                    : 'bg-[var(--admin-surface)] text-[var(--admin-muted)] border-[var(--admin-line)] hover:text-[var(--admin-ink)]'
                }`}
              >
                {translateType(type)}
              </button>
            ))}
          </div>
        )}

        {pinnedItems.length === 0 ? (
          <EmptyState
            title="Sin elementos fijados en tu tablero"
            detail="Fija cualquier tarea, recordatorio, nota o dato clave usando el icono 📍 desde la búsqueda global (Ctrl + K)."
          />
        ) : filteredPinned.length === 0 ? (
          <EmptyState title="No hay elementos fijados para esta categoría" />
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <AnimatePresence>
                {displayedPinned.map((item) => (
                  <motion.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                  >
                    <Link
                      to={item.path}
                      className="group block p-4 surface-card hover:border-[var(--admin-accent)] transition-colors relative overflow-hidden cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill tone={getItemTone(item.type)}>
                          {translateType(item.type)}
                        </StatusPill>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            handleUnpin(item.id, e);
                          }}
                          className="px-2.5 min-h-[44px] py-1 text-[var(--admin-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                          title="Desfijar de la pantalla de inicio"
                        >
                          <span>📌</span>
                          <span className="hidden sm:inline">Desfijar</span>
                        </button>
                      </div>

                      <div className="mt-2 space-y-1">
                        <h4 className="font-dm-sans font-bold text-sm sm:text-base text-[var(--admin-ink)] group-hover:text-[var(--admin-accent)] transition-colors line-clamp-1">
                          {item.title}
                        </h4>
                        {item.subtitle && (
                          <p className="text-xs text-[var(--admin-muted)] line-clamp-2">
                            {item.subtitle}
                          </p>
                        )}
                      </div>
                    </Link>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {filteredPinned.length > 6 && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setIsPinnedCollapsed(!isPinnedCollapsed)}
                  className="px-4 min-h-[44px] py-2 surface-card hover:border-[var(--admin-accent)] text-xs font-semibold text-[var(--admin-ink)] transition-colors cursor-pointer"
                >
                  {isPinnedCollapsed
                    ? `Mostrar ${filteredPinned.length - 6} más`
                    : 'Mostrar menos'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Module Overview Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-dm-sans text-base sm:text-lg font-bold text-[var(--admin-ink)]">
            Módulos
          </h2>
          <span className="font-mono text-[11px] text-[var(--admin-muted)]">
            {cards.length} espacios
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {cards.map((card, idx) => {
            const displayValue =
              card.isMonetary && isPrivacyMode ? '$••••••' : card.rawVal;
            return (
              <motion.div
                key={card.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.02 }}
              >
                <Link
                  to={card.path}
                  className="group flex flex-col justify-between h-full surface-card p-4 sm:p-5 hover:border-[var(--admin-accent)] hover:-translate-y-0.5 transition-all duration-150 cursor-pointer"
                >
                  <div className="flex justify-between items-start gap-2">
                    <div
                      className={`p-2.5 rounded-xl ${card.color} text-white`}
                    >
                      <card.icon className="text-lg sm:text-xl" />
                    </div>
                    <HiOutlineArrowSmRight className="text-lg text-[var(--admin-muted)] group-hover:text-[var(--admin-accent)] group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                  <div className="mt-4 min-w-0">
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--admin-muted)] mb-1 truncate">
                      {card.label}
                    </p>
                    <h3 className="font-dm-sans text-lg sm:text-2xl font-bold text-[var(--admin-ink)] tracking-tight truncate">
                      {displayValue}
                    </h3>
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Mandado Modal */}
      <MandadoModal
        isOpen={showMandadoModal}
        onClose={() => setShowMandadoModal(false)}
      />
    </div>
  );
}
