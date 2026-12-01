import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlinePencil,
  HiX,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineExternalLink,
  HiOutlineCheckCircle,
  HiOutlineSearch,
  HiOutlineDuplicate,
  HiOutlineClipboardList,
  HiOutlineBookOpen,
  HiOutlineCalendar,
  HiOutlineCheck,
} from 'react-icons/hi';
import { useToast } from '@/components/common/ToastContext';
import CustomSelect from '@/components/common/CustomSelect';
import { useAccessibleModal } from '@/components/common/modals/Modal';
import { togglePinItem, isItemPinned } from '@/lib/pinned';
import { moveToTrash } from '@/lib/trash';
import { loadSystemData, saveSystemData } from '@/lib/systemStore';
import { invalidateCache } from '@/lib/cache';
import AutoFormattedText from '@/components/common/AutoFormattedText';
import RichTextEditor from '@/components/common/RichTextEditor';
import {
  EmptyState,
  FilterToolbar,
  MetricItem,
  MetricStrip,
  StatusPill,
  ViewSwitcher,
  WorkspaceHeader,
} from '@/components/admin/ui/WorkspacePrimitives';
import {
  countDayDishes,
  countWeeklyDishes,
  createEmptyDayPlan,
  createEmptyWeeklyDietPlan,
  DIET_DAYS,
  DIET_PLAN_STORE_KEY,
  DietDayKey,
  MEAL_SLOTS,
  MealSlotKey,
  normalizeWeeklyDietPlan,
  getTodayDietDayKey,
  WeeklyDietPlan,
} from '@/lib/dietPlan';

type Ingredient = {
  id: string;
  name: string;
  quantity: string;
  checked: boolean;
};

type Recipe = {
  id: string;
  name: string;
  description: string | null;
  category: string;
  emoji: string;
  ingredients: Ingredient[];
  reference_url: string | null;
  created_at: string;
};

const CATEGORIES = ['General', 'Desayuno', 'Comida', 'Almuerzo', 'Cena', 'Snack', 'Postre', 'Bebida'];

const EMOJIS = [
  '🍽️',
  '🥗',
  '🍗',
  '🥩',
  '🥚',
  '🥞',
  '🌮',
  '🥙',
  '🍱',
  '🍜',
  '🥘',
  '🍲',
  '🍝',
  '🍕',
  '🍛',
  '🫕',
  '🥤',
  '☕',
  '🧁',
  '🍰',
];

const EMPTY_FORM = { name: '', description: '', category: 'Comida', emoji: '🍽️', reference_url: '' };
const EMPTY_INGREDIENT = { name: '', quantity: '' };

const normalize = (s: string | null | undefined) =>
  (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function getReferenceIcon(url: string) {
  if (url.includes('youtube') || url.includes('youtu.be')) return '▶️ YouTube';
  if (url.includes('instagram')) return '📸 Instagram';
  if (url.includes('tiktok')) return '🎵 TikTok';
  if (url.includes('facebook')) return '📘 Facebook';
  return '🔗 Ver referencia';
}

function getCategoryTone(cat: string): 'info' | 'warning' | 'success' | 'neutral' | 'danger' {
  switch (cat) {
    case 'Desayuno':
      return 'warning';
    case 'Comida':
    case 'Almuerzo':
      return 'info';
    case 'Cena':
      return 'neutral';
    case 'Snack':
      return 'success';
    default:
      return 'neutral';
  }
}

export default function Recetas() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('search') ? 'recipes' : searchParams.get('tab') === 'recetario' ? 'recipes' : 'diet';

  const [activeTab, setActiveTab] = useState<'diet' | 'recipes'>(initialTab);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [dietPlan, setDietPlan] = useState<WeeklyDietPlan>(createEmptyWeeklyDietPlan);
  const dietPlanRef = useRef<WeeklyDietPlan>(createEmptyWeeklyDietPlan());

  const todayDayKey = useMemo(() => getTodayDietDayKey(), []);
  const [selectedDay, setSelectedDay] = useState<DietDayKey>(todayDayKey);
  const [dietLayout, setDietLayout] = useState<'list' | 'columns'>('list'); // list = Vista del día, columns = Semana completa

  // Diet Modals State
  const [pickerTarget, setPickerTarget] = useState<{ day: DietDayKey; slot: MealSlotKey } | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerFilterCat, setPickerFilterCat] = useState<string>('Todas');

  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyTargetDays, setCopyTargetDays] = useState<DietDayKey[]>([]);

  const [previewRecipe, setPreviewRecipe] = useState<Recipe | null>(null);
  const [showIngredientsSummary, setShowIngredientsSummary] = useState(false);

  // Recipe Catalog State
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingRecipe, setEditingRecipe] = useState<Recipe | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState('Todas');
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [form, setForm] = useState(EMPTY_FORM);
  const [ingredientForm, setIngredientForm] = useState(EMPTY_INGREDIENT);
  const [editIngredients, setEditIngredients] = useState<Ingredient[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const formModalRef = useRef<HTMLDivElement>(null);
  const pickerModalRef = useRef<HTMLDivElement>(null);
  const copyModalRef = useRef<HTMLDivElement>(null);
  const previewModalRef = useRef<HTMLDivElement>(null);
  const ingSummaryModalRef = useRef<HTMLDivElement>(null);

  const { toast } = useToast();

  useAccessibleModal(showForm, () => setShowForm(false), formModalRef);
  useAccessibleModal(Boolean(pickerTarget), () => setPickerTarget(null), pickerModalRef);
  useAccessibleModal(copyModalOpen, () => setCopyModalOpen(false), copyModalRef);
  useAccessibleModal(Boolean(previewRecipe), () => setPreviewRecipe(null), previewModalRef);
  useAccessibleModal(showIngredientsSummary, () => setShowIngredientsSummary(false), ingSummaryModalRef);

  useEffect(() => {
    const queryParam = searchParams.get('search');
    if (queryParam !== null) {
      setSearchTerm(queryParam);
      setActiveTab('recipes');
    } else if (searchParams.get('tab') === 'dieta') {
      setActiveTab('diet');
    }
  }, [searchParams]);

  useEffect(() => {
    loadAll();
  }, []);

  const loadAll = async () => {
    setLoading(true);
    const [recipesRes, storedPlan] = await Promise.all([
      supabase.from('recipes').select('*').order('created_at', { ascending: false }),
      loadSystemData<WeeklyDietPlan>(DIET_PLAN_STORE_KEY, createEmptyWeeklyDietPlan()),
    ]);

    if (recipesRes.error) {
      toast.error('Error al cargar recetas: ' + recipesRes.error.message);
    } else if (recipesRes.data) {
      setRecipes(recipesRes.data.map((r) => ({ ...r, ingredients: r.ingredients || [] })));
    }

    const normalizedPlan = normalizeWeeklyDietPlan(storedPlan);
    dietPlanRef.current = normalizedPlan;
    setDietPlan(normalizedPlan);
    setLoading(false);
  };

  const persistDietPlan = async (nextPlan: WeeklyDietPlan) => {
    dietPlanRef.current = nextPlan;
    setDietPlan(nextPlan);
    await saveSystemData(DIET_PLAN_STORE_KEY, nextPlan);
    invalidateCache('ai_db_snapshot');
  };

  const recipesById = useMemo(() => {
    const map = new Map<string, Recipe>();
    recipes.forEach((r) => map.set(r.id, r));
    return map;
  }, [recipes]);

  const validRecipeIds = useMemo(() => new Set(recipes.map((r) => r.id)), [recipes]);

  // ══════════════════════════════════════════════════════════
  // DIET PLANNER ACTIONS
  // ══════════════════════════════════════════════════════════
  const openDishPicker = (day: DietDayKey, slot: MealSlotKey) => {
    if (recipes.length === 0) {
      toast.info('Primero registra al menos una receta en tu Recetario para armar tu dieta');
      setActiveTab('recipes');
      openAddForm();
      return;
    }
    setPickerTarget({ day, slot });
    setPickerSearch('');
    setPickerFilterCat('Todas');
  };

  const handleToggleDishInSlot = async (recipe: Recipe) => {
    if (!pickerTarget) return;
    const { day, slot } = pickerTarget;
    const currentDay = dietPlanRef.current[day] || createEmptyDayPlan();
    const currentSlotList = currentDay[slot] || [];
    const alreadyAssigned = currentSlotList.some((e) => e.recipeId === recipe.id);

    const nextSlotList = alreadyAssigned
      ? currentSlotList.filter((e) => e.recipeId !== recipe.id)
      : [
          ...currentSlotList,
          {
            id: `${day}-${slot}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            recipeId: recipe.id,
          },
        ];

    const nextPlan: WeeklyDietPlan = {
      ...dietPlanRef.current,
      [day]: {
        ...currentDay,
        [slot]: nextSlotList,
      },
    };

    await persistDietPlan(nextPlan);
    const slotLabel = MEAL_SLOTS.find((s) => s.key === slot)?.label || slot;
    if (alreadyAssigned) {
      toast.info(`"${recipe.name}" quitado de ${slotLabel}`);
    } else {
      toast.success(`"${recipe.name}" añadido a ${slotLabel}`);
    }
  };

  const handleRemoveDishFromSlot = async (day: DietDayKey, slot: MealSlotKey, entryId: string) => {
    const prevSnapshot = dietPlanRef.current;
    const currentDay = prevSnapshot[day] || createEmptyDayPlan();
    const removedEntry = (currentDay[slot] || []).find((e) => e.id === entryId);
    const removedRecipe = removedEntry ? recipesById.get(removedEntry.recipeId) : null;

    const nextPlan: WeeklyDietPlan = {
      ...prevSnapshot,
      [day]: {
        ...currentDay,
        [slot]: (currentDay[slot] || []).filter((e) => e.id !== entryId),
      },
    };

    await persistDietPlan(nextPlan);

    toast.undoable(
      removedRecipe ? `"${removedRecipe.name}" quitado del menú` : 'Platillo quitado del menú',
      async () => {
        await persistDietPlan(prevSnapshot);
        toast.success('Platillo restaurado en tu dieta ↩️');
      }
    );
  };

  const handleClearDay = async (day: DietDayKey) => {
    const prevSnapshot = dietPlanRef.current;
    if (countDayDishes(prevSnapshot[day], validRecipeIds) === 0) return;

    const dayLabel = DIET_DAYS.find((d) => d.key === day)?.label || day;
    const nextPlan: WeeklyDietPlan = {
      ...prevSnapshot,
      [day]: createEmptyDayPlan(),
    };

    await persistDietPlan(nextPlan);

    toast.undoable(`Dieta del ${dayLabel} vaciada`, async () => {
      await persistDietPlan(prevSnapshot);
      toast.success(`Dieta del ${dayLabel} restaurada ↩️`);
    });
  };

  const openCopyDayModal = () => {
    const defaultTargets = DIET_DAYS.map((d) => d.key).filter(
      (k) => k !== selectedDay && k !== 'sabado' && k !== 'domingo'
    );
    setCopyTargetDays(defaultTargets);
    setCopyModalOpen(true);
  };

  const handleConfirmCopyDay = async () => {
    if (copyTargetDays.length === 0) {
      toast.info('Selecciona al menos un día destino');
      return;
    }
    const sourceDayPlan = dietPlanRef.current[selectedDay] || createEmptyDayPlan();
    const nextPlan: WeeklyDietPlan = { ...dietPlanRef.current };

    for (const targetDay of copyTargetDays) {
      const clonedSlots = createEmptyDayPlan();
      for (const slot of MEAL_SLOTS) {
        clonedSlots[slot.key] = (sourceDayPlan[slot.key] || []).map((entry, idx) => ({
          id: `${targetDay}-${slot.key}-${Date.now()}-${idx}`,
          recipeId: entry.recipeId,
          portion: entry.portion,
        }));
      }
      nextPlan[targetDay] = clonedSlots;
    }

    await persistDietPlan(nextPlan);
    setCopyModalOpen(false);
    const sourceLabel = DIET_DAYS.find((d) => d.key === selectedDay)?.label || selectedDay;
    toast.success(`Menú del ${sourceLabel} copiado a ${copyTargetDays.length} día(s)`);
  };

  // ══════════════════════════════════════════════════════════
  // RECIPE CATALOG ACTIONS
  // ══════════════════════════════════════════════════════════
  const openAddForm = () => {
    setEditingRecipe(null);
    setForm(EMPTY_FORM);
    setEditIngredients([]);
    setShowForm(true);
  };

  const openEditForm = (r: Recipe) => {
    setEditingRecipe(r);
    setForm({
      name: r.name,
      description: r.description || '',
      category: r.category,
      emoji: r.emoji,
      reference_url: r.reference_url || '',
    });
    setEditIngredients([...r.ingredients]);
    setShowForm(true);
  };

  const addIngredientToForm = () => {
    if (!ingredientForm.name.trim()) {
      toast.error('El nombre del ingrediente es obligatorio');
      return;
    }
    const newIng: Ingredient = {
      id: Date.now().toString(),
      name: ingredientForm.name.trim(),
      quantity: ingredientForm.quantity.trim(),
      checked: false,
    };
    setEditIngredients((prev) => [...prev, newIng]);
    setIngredientForm(EMPTY_INGREDIENT);
  };

  const removeIngredientFromForm = (id: string) => {
    setEditIngredients((prev) => prev.filter((i) => i.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('El nombre de la receta es obligatorio');
      return;
    }
    setSubmitting(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      return;
    }

    try {
      if (editingRecipe) {
        const { error } = await supabase
          .from('recipes')
          .update({
            name: form.name.trim(),
            description: form.description,
            category: form.category,
            emoji: form.emoji,
            reference_url: form.reference_url || null,
            ingredients: editIngredients,
          })
          .eq('id', editingRecipe.id);
        if (error) throw error;
        setRecipes(
          recipes.map((r) =>
            r.id === editingRecipe.id
              ? { ...r, ...form, name: form.name.trim(), ingredients: editIngredients, reference_url: form.reference_url || null }
              : r
          )
        );
        toast.success('Receta actualizada');
      } else {
        const { data, error } = await supabase
          .from('recipes')
          .insert([
            {
              user_id: user.id,
              ...form,
              name: form.name.trim(),
              reference_url: form.reference_url || null,
              ingredients: editIngredients,
            },
          ])
          .select();
        if (error) throw error;
        if (data) setRecipes([{ ...data[0], ingredients: editIngredients }, ...recipes]);
        toast.success('Receta creada');
      }

      invalidateCache('dashboard');
      invalidateCache('search_global');
      invalidateCache('ai_db_snapshot');

      setShowForm(false);
      setForm(EMPTY_FORM);
      setEditingRecipe(null);
      setEditIngredients([]);
    } catch (err: any) {
      toast.error('Error: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const deleteRecipe = async (id: string) => {
    const recipeToDelete = recipes.find((r) => r.id === id);
    if (!recipeToDelete) return;

    try {
      const { error } = await supabase.from('recipes').delete().eq('id', id);
      if (error) throw error;
      setRecipes((prev) => prev.filter((r) => r.id !== id));
      invalidateCache('dashboard');
      invalidateCache('search_global');
      invalidateCache('ai_db_snapshot');

      moveToTrash({
        table: 'recipes',
        entityLabel: 'Receta',
        title: recipeToDelete.name,
        subtitle: recipeToDelete.category || '',
        payload: { ...recipeToDelete },
      });

      toast.undoable('Receta movida a Papelera', async () => {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return;
          const { id: _, created_at: __, ...rest } = recipeToDelete as any;
          const { error: restoreErr } = await supabase.from('recipes').insert([
            {
              id: recipeToDelete.id,
              user_id: user.id,
              ...rest,
            },
          ]);
          if (restoreErr) throw restoreErr;
          invalidateCache('dashboard');
          invalidateCache('search_global');
          invalidateCache('ai_db_snapshot');
          loadAll();
          toast.success('Receta restaurada ↩️');
        } catch (err: any) {
          toast.error('Error al restaurar receta: ' + err.message);
        }
      });
    } catch (err: any) {
      toast.error('Error al eliminar: ' + err.message);
    }
  };

  const toggleIngredient = async (recipe: Recipe, ingId: string) => {
    const updatedIngredients = recipe.ingredients.map((i) =>
      i.id === ingId ? { ...i, checked: !i.checked } : i
    );
    await supabase.from('recipes').update({ ingredients: updatedIngredients }).eq('id', recipe.id);
    setRecipes((prev) => prev.map((r) => (r.id === recipe.id ? { ...r, ingredients: updatedIngredients } : r)));
    if (previewRecipe?.id === recipe.id) {
      setPreviewRecipe((prev) => (prev ? { ...prev, ingredients: updatedIngredients } : null));
    }
  };

  const resetChecklist = async (recipe: Recipe) => {
    const updatedIngredients = recipe.ingredients.map((i) => ({ ...i, checked: false }));
    await supabase.from('recipes').update({ ingredients: updatedIngredients }).eq('id', recipe.id);
    setRecipes((prev) => prev.map((r) => (r.id === recipe.id ? { ...r, ingredients: updatedIngredients } : r)));
    toast.success('Lista de ingredientes reiniciada');
  };

  const handleTogglePin = (e: React.MouseEvent, recipe: Recipe) => {
    e.stopPropagation();
    const isNowPinned = togglePinItem({
      id: recipe.id,
      type: 'recipe',
      title: `${recipe.emoji} ${recipe.name}`,
      subtitle: recipe.category,
      path: '/admin/panel/recetas?tab=recetario',
    });

    toast.info(isNowPinned ? 'Receta fijada en el inicio 📌' : 'Receta desfijada del inicio');
    setRecipes([...recipes]);
  };

  // ══════════════════════════════════════════════════════════
  // COMPUTED METRICS & FILTERS
  // ══════════════════════════════════════════════════════════
  const filteredRecipes = useMemo(() => {
    const term = normalize(searchTerm.trim());
    return recipes
      .filter((r) => filterCategory === 'Todas' || r.category === filterCategory)
      .filter((r) => {
        if (!term) return true;
        return (
          normalize(r.name).includes(term) ||
          normalize(r.description).includes(term) ||
          normalize(r.category).includes(term) ||
          (Array.isArray(r.ingredients) && r.ingredients.some((ing) => normalize(ing.name).includes(term)))
        );
      });
  }, [recipes, filterCategory, searchTerm]);

  const pickerFilteredRecipes = useMemo(() => {
    if (!pickerTarget) return [];
    const slotMeta = MEAL_SLOTS.find((s) => s.key === pickerTarget.slot);
    const term = normalize(pickerSearch.trim());

    const matching = recipes.filter((r) => {
      if (pickerFilterCat !== 'Todas' && r.category !== pickerFilterCat) return false;
      if (!term) return true;
      return (
        normalize(r.name).includes(term) ||
        normalize(r.category).includes(term) ||
        (Array.isArray(r.ingredients) && r.ingredients.some((ing) => normalize(ing.name).includes(term)))
      );
    });

    // Sort recipes matching suggested meal categories to the top for convenience
    const suggested = new Set(slotMeta?.suggestedCategories || []);
    return [...matching].sort((a, b) => {
      const aSug = suggested.has(a.category) ? 0 : 1;
      const bSug = suggested.has(b.category) ? 0 : 1;
      if (aSug !== bSug) return aSug - bSug;
      return a.name.localeCompare(b.name, 'es');
    });
  }, [recipes, pickerTarget, pickerSearch, pickerFilterCat]);

  const configuredDaysCount = useMemo(
    () => DIET_DAYS.filter((d) => countDayDishes(dietPlan[d.key], validRecipeIds) > 0).length,
    [dietPlan, validRecipeIds]
  );

  const selectedDayMeta = DIET_DAYS.find((d) => d.key === selectedDay) || DIET_DAYS[0];
  const selectedDayDishesCount = countDayDishes(dietPlan[selectedDay], validRecipeIds);
  const totalWeeklyDishesCount = countWeeklyDishes(dietPlan, validRecipeIds);

  // Aggregated ingredients needed for the currently selected day
  const selectedDayIngredients = useMemo(() => {
    const dayObj = dietPlan[selectedDay] || createEmptyDayPlan();
    const list: { key: string; name: string; quantities: string[]; recipesUsed: string[] }[] = [];
    const byNormName = new Map<string, { key: string; name: string; quantities: string[]; recipesUsed: string[] }>();

    for (const slot of MEAL_SLOTS) {
      for (const entry of dayObj[slot.key] || []) {
        const rec = recipesById.get(entry.recipeId);
        if (!rec) continue;
        for (const ing of rec.ingredients || []) {
          const norm = normalize(ing.name);
          if (!norm) continue;
          const existing = byNormName.get(norm);
          if (existing) {
            if (ing.quantity && !existing.quantities.includes(ing.quantity)) {
              existing.quantities.push(ing.quantity);
            }
            if (!existing.recipesUsed.includes(rec.name)) {
              existing.recipesUsed.push(rec.name);
            }
          } else {
            const item = {
              key: norm,
              name: ing.name,
              quantities: ing.quantity ? [ing.quantity] : [],
              recipesUsed: [rec.name],
            };
            byNormName.set(norm, item);
            list.push(item);
          }
        }
      }
    }
    return list;
  }, [dietPlan, selectedDay, recipesById]);

  if (loading)
    return (
      <div className="space-y-6 pb-16">
        <div className="flex justify-between items-end">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-9 w-56" />
          </div>
          <div className="skeleton h-11 w-40 rounded-xl" />
        </div>
        <div className="skeleton h-24 rounded-2xl" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-52 rounded-2xl" />
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-6 pb-8">
      <WorkspaceHeader
        eyebrow="NUTRICIÓN & PREPARACIÓN · PLANIFICADOR"
        title="Recetas & Dieta Diaria"
        description="Configura tu menú diario por Desayuno, Comida, Cena y Colación a partir de las recetas de tu catálogo."
        actions={
          <>
            <div className="admin-view-switcher" role="tablist" aria-label="Secciones de Recetas">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'diet'}
                aria-pressed={activeTab === 'diet'}
                onClick={() => setActiveTab('diet')}
              >
                <HiOutlineCalendar aria-hidden="true" />
                <span>Mi Dieta</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'recipes'}
                aria-pressed={activeTab === 'recipes'}
                onClick={() => setActiveTab('recipes')}
              >
                <HiOutlineBookOpen aria-hidden="true" />
                <span>Recetario ({recipes.length})</span>
              </button>
            </div>

            <button
              type="button"
              onClick={openAddForm}
              className="px-4 min-h-[44px] py-2 bg-[#315efb] hover:bg-[#254edb] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 shrink-0 cursor-pointer active:scale-[0.98] transition-all"
            >
              <HiOutlinePlus className="text-base" />
              <span>Nueva receta</span>
            </button>
          </>
        }
      />

      <MetricStrip>
        <MetricItem
          label={`Platillos (${selectedDayMeta.label})`}
          value={selectedDayDishesCount}
          detail={selectedDay === todayDayKey ? 'Tu menú de hoy' : 'Día seleccionado'}
        />
        <MetricItem
          label="Días planificados"
          value={`${configuredDaysCount} / 7`}
          detail="Cobertura semanal"
        />
        <MetricItem
          label="Platillos en semana"
          value={totalWeeklyDishesCount}
          detail="Asignaciones activas"
        />
        <MetricItem
          label="Recetas disponibles"
          value={recipes.length}
          detail="En tu catálogo"
        />
      </MetricStrip>

      {/* ══════════════════════════════════════════════════════════
          TAB 1: MI DIETA DIARIA / SEMANAL
         ══════════════════════════════════════════════════════════ */}
      {activeTab === 'diet' ? (
        <div className="space-y-5">
          {/* Day Selector Strip + Actions */}
          <div className="surface-card p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {DIET_DAYS.map((d) => {
                  const count = countDayDishes(dietPlan[d.key], validRecipeIds);
                  const isSelected = selectedDay === d.key;
                  const isToday = d.key === todayDayKey;
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => {
                        setSelectedDay(d.key);
                        if (dietLayout === 'columns') setDietLayout('list');
                      }}
                      className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                        isSelected && dietLayout === 'list'
                          ? 'bg-[#315efb] text-white border-[#315efb]'
                          : 'bg-[var(--admin-surface-subtle)] text-[var(--admin-ink)] border-[var(--admin-line)] hover:border-[var(--admin-accent)]'
                      }`}
                    >
                      <span>{d.label}</span>
                      {isToday && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-mono uppercase ${
                            isSelected && dietLayout === 'list'
                              ? 'bg-white/20 text-white'
                              : 'bg-[#edf2ff] dark:bg-[#202b4b] text-[#315efb] dark:text-[#8ba3ff]'
                          }`}
                        >
                          Hoy
                        </span>
                      )}
                      {count > 0 && (
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full ${
                            isSelected && dietLayout === 'list'
                              ? 'bg-black/20 text-white'
                              : 'bg-[var(--admin-surface)] text-[var(--admin-muted)]'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <ViewSwitcher value={dietLayout} onChange={setDietLayout} />
            </div>

            {dietLayout === 'list' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--admin-line)]">
                <div className="flex items-center gap-2">
                  <h2 className="font-dm-sans text-base sm:text-lg font-bold text-[var(--admin-ink)]">
                    Menú del {selectedDayMeta.label}
                  </h2>
                  {selectedDay === todayDayKey && <StatusPill tone="info">Día actual</StatusPill>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedDayIngredients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowIngredientsSummary(true)}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] text-xs font-semibold text-[var(--admin-ink)] cursor-pointer transition-colors"
                    >
                      <HiOutlineClipboardList className="text-sm" />
                      <span>Ingredientes del día ({selectedDayIngredients.length})</span>
                    </button>
                  )}

                  {selectedDayDishesCount > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={openCopyDayModal}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] text-xs font-semibold text-[var(--admin-ink)] cursor-pointer transition-colors"
                        title="Copiar los platillos de este día a otros días de la semana"
                      >
                        <HiOutlineDuplicate className="text-sm" />
                        <span>Copiar día a...</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleClearDay(selectedDay)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold cursor-pointer transition-colors"
                      >
                        <HiOutlineTrash className="text-sm" />
                        <span>Limpiar día</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {recipes.length === 0 ? (
            <EmptyState
              title="Tu catálogo de recetas aún está vacío"
              detail="Primero crea tus recetas base (desayunos, comidas, cenas o snacks) para asignarlas a cada día de la semana."
              action={
                <button
                  type="button"
                  onClick={openAddForm}
                  className="px-4 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold cursor-pointer"
                >
                  Crear mi primera receta
                </button>
              }
            />
          ) : dietLayout === 'list' ? (
            /* Single Day View: Desayuno, Comida, Cena, Colación */
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {MEAL_SLOTS.map((slot) => {
                const rawEntries = dietPlan[selectedDay]?.[slot.key] || [];
                const validEntries = rawEntries
                  .map((entry) => ({ entry, recipe: recipesById.get(entry.recipeId) }))
                  .filter((item): item is { entry: typeof rawEntries[number]; recipe: Recipe } => Boolean(item.recipe));

                return (
                  <section key={slot.key} className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xl" aria-hidden="true">
                            {slot.emoji}
                          </span>
                          <h3 className="font-dm-sans text-base font-bold text-[var(--admin-ink)]">{slot.label}</h3>
                          <StatusPill tone={validEntries.length > 0 ? 'success' : 'neutral'}>
                            {validEntries.length} {validEntries.length === 1 ? 'platillo' : 'platillos'}
                          </StatusPill>
                        </div>

                        <button
                          type="button"
                          onClick={() => openDishPicker(selectedDay, slot.key)}
                          className="inline-flex items-center gap-1 px-3 min-h-[44px] rounded-xl bg-[#edf2ff] dark:bg-[#202b4b] hover:bg-[#dde7ff] dark:hover:bg-[#283760] text-[#2452d5] dark:text-[#a6baff] text-xs font-semibold cursor-pointer transition-colors"
                        >
                          <HiOutlinePlus className="text-sm" />
                          <span>Agregar</span>
                        </button>
                      </div>

                      {validEntries.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-[var(--admin-line)] p-5 text-center">
                          <p className="text-xs text-[var(--admin-muted)]">
                            Sin platillos asignados para {slot.label.toLowerCase()}.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {validEntries.map(({ entry, recipe }) => (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => setPreviewRecipe(recipe)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left min-h-[44px] cursor-pointer"
                                title="Ver preparación e ingredientes de esta receta"
                              >
                                <span className="size-10 rounded-xl bg-[var(--admin-surface)] border border-[var(--admin-line)] flex items-center justify-center text-lg shrink-0">
                                  {recipe.emoji}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="font-dm-sans text-sm font-bold text-[var(--admin-ink)] truncate">
                                    {recipe.name}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                    <span className="font-mono text-[10px] text-[var(--admin-muted)]">
                                      {recipe.category}
                                    </span>
                                    {entry.portion && (
                                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[var(--admin-surface)] border border-[var(--admin-line)] text-[var(--admin-ink)]">
                                        {entry.portion}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleRemoveDishFromSlot(selectedDay, slot.key, entry.id)}
                                aria-label={`Quitar ${recipe.name} de ${slot.label}`}
                                title="Quitar platillo"
                                className="min-w-[44px] min-h-[44px] rounded-xl text-[var(--admin-muted)] hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                              >
                                <HiX className="text-base" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            /* Full 7-Day Kanban Board View */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
              {DIET_DAYS.map((d) => {
                const dayPlan = dietPlan[d.key] || createEmptyDayPlan();
                const dayCount = countDayDishes(dayPlan, validRecipeIds);
                const isToday = d.key === todayDayKey;

                return (
                  <div
                    key={d.key}
                    className={`surface-card p-4 space-y-3 ${
                      isToday ? 'ring-1 ring-[#315efb]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--admin-line)]">
                      <div className="flex items-center gap-2">
                        <h3 className="font-dm-sans text-base font-bold text-[var(--admin-ink)]">{d.label}</h3>
                        {isToday && <StatusPill tone="info">Hoy</StatusPill>}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDay(d.key);
                          setDietLayout('list');
                        }}
                        className="px-2.5 min-h-[44px] rounded-lg text-xs font-mono text-[var(--admin-accent)] hover:underline cursor-pointer"
                      >
                        Editar ({dayCount})
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {MEAL_SLOTS.map((slot) => {
                        const slotItems = (dayPlan[slot.key] || [])
                          .map((e) => ({ entry: e, recipe: recipesById.get(e.recipeId) }))
                          .filter((x): x is { entry: typeof dayPlan[MealSlotKey][number]; recipe: Recipe } =>
                            Boolean(x.recipe)
                          );

                        return (
                          <div key={slot.key} className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--admin-muted)]">
                                {slot.emoji} {slot.label}
                              </span>
                              <button
                                type="button"
                                onClick={() => openDishPicker(d.key, slot.key)}
                                aria-label={`Agregar platillo a ${slot.label} del ${d.label}`}
                                className="min-w-[44px] min-h-[44px] -my-2 flex items-center justify-center text-xs font-semibold text-[var(--admin-accent)] cursor-pointer"
                              >
                                +
                              </button>
                            </div>

                            {slotItems.length === 0 ? (
                              <p className="text-[11px] text-[var(--admin-muted)] italic pl-1">—</p>
                            ) : (
                              <div className="space-y-1">
                                {slotItems.map(({ entry, recipe }) => (
                                  <button
                                    key={entry.id}
                                    type="button"
                                    onClick={() => setPreviewRecipe(recipe)}
                                    className="w-full text-left px-2.5 py-2 min-h-[44px] rounded-lg bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] flex items-center gap-2 cursor-pointer transition-colors"
                                  >
                                    <span className="text-sm shrink-0">{recipe.emoji}</span>
                                    <span className="text-xs font-medium text-[var(--admin-ink)] truncate flex-1">
                                      {recipe.name}
                                    </span>
                                    {entry.portion && (
                                      <span className="font-mono text-[10px] text-[var(--admin-muted)] shrink-0">
                                        {entry.portion}
                                      </span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ══════════════════════════════════════════════════════════
           TAB 2: CATÁLOGO DE RECETAS
           ══════════════════════════════════════════════════════════ */
        <div className="space-y-5">
          <FilterToolbar count={`${filteredRecipes.length} / ${recipes.length} recetas`}>
            <div className="relative flex-1 min-w-[210px]">
              <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--admin-muted)] text-base pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar receta o ingrediente..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 min-h-[44px] py-2 bg-[var(--admin-canvas)] border border-[var(--admin-line)] rounded-xl outline-none text-sm text-[var(--admin-ink)]"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {['Todas', ...CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 min-h-[44px] rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-[#315efb] text-white border-[#315efb]'
                      : 'bg-[var(--admin-surface)] text-[var(--admin-muted)] border-[var(--admin-line)] hover:text-[var(--admin-ink)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </FilterToolbar>

          {filteredRecipes.length === 0 ? (
            <EmptyState
              title={recipes.length === 0 ? 'No hay recetas registradas todavía' : 'Sin coincidencias para la búsqueda'}
              detail={
                recipes.length === 0
                  ? 'Guarda tus platillos con ingredientes e instrucciones para usarlos en tu dieta diaria.'
                  : 'Prueba cambiando la categoría o limpiando el filtro.'
              }
              action={
                searchTerm || filterCategory !== 'Todas' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setFilterCategory('Todas');
                    }}
                    className="px-4 min-h-[44px] rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] text-xs font-semibold text-[var(--admin-ink)] cursor-pointer"
                  >
                    Restablecer filtros
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              <AnimatePresence>
                {filteredRecipes.map((recipe) => {
                  const isExpanded = expandedId === recipe.id;
                  const checkedCount = recipe.ingredients.filter((i) => i.checked).length;
                  const totalCount = recipe.ingredients.length;

                  return (
                    <motion.div
                      key={recipe.id}
                      layout
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="surface-card p-5 flex flex-col justify-between overflow-hidden"
                    >
                      <div className="space-y-3.5 flex-1">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="size-11 rounded-xl bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] flex items-center justify-center text-2xl shrink-0">
                              {recipe.emoji}
                            </div>
                            <div className="min-w-0">
                              <h3 className="font-dm-sans font-bold text-base text-[var(--admin-ink)] leading-snug truncate">
                                {recipe.name}
                              </h3>
                              <div className="mt-1">
                                <StatusPill tone={getCategoryTone(recipe.category)}>{recipe.category}</StatusPill>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => handleTogglePin(e, recipe)}
                              aria-label={isItemPinned(recipe.id) ? `Desfijar ${recipe.name}` : `Fijar ${recipe.name}`}
                              className={`min-w-[44px] min-h-[44px] p-1.5 rounded-xl transition-colors flex items-center justify-center cursor-pointer ${
                                isItemPinned(recipe.id)
                                  ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                                  : 'text-[var(--admin-muted)] hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                              }`}
                              title={isItemPinned(recipe.id) ? 'Desfijar del inicio' : 'Fijar en el inicio'}
                            >
                              📌
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(recipe)}
                              aria-label={`Editar ${recipe.name}`}
                              title="Editar receta"
                              className="min-w-[44px] min-h-[44px] p-1.5 text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                            >
                              <HiOutlinePencil className="text-base" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteRecipe(recipe.id)}
                              aria-label={`Eliminar ${recipe.name}`}
                              title="Eliminar receta"
                              className="min-w-[44px] min-h-[44px] p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors flex items-center justify-center cursor-pointer"
                            >
                              <HiOutlineTrash className="text-base" />
                            </button>
                          </div>
                        </div>

                        {recipe.description && (
                          <AutoFormattedText
                            text={recipe.description}
                            className="text-xs sm:text-sm text-[#5c6472] dark:text-gray-300"
                          />
                        )}

                        {totalCount > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex justify-between items-center">
                              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--admin-muted)]">
                                Ingredientes listos
                              </span>
                              <span className="font-mono text-xs font-semibold text-[var(--admin-ink)]">
                                {checkedCount}/{totalCount}
                              </span>
                            </div>
                            <div className="h-1.5 bg-[var(--admin-surface-subtle)] rounded-full overflow-hidden">
                              <motion.div
                                animate={{ width: `${totalCount > 0 ? (checkedCount / totalCount) * 100 : 0}%` }}
                                className={`h-full rounded-full ${
                                  checkedCount === totalCount && totalCount > 0 ? 'bg-emerald-500' : 'bg-[#315efb]'
                                }`}
                              />
                            </div>
                          </div>
                        )}

                        {recipe.reference_url && (
                          <a
                            href={recipe.reference_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-3 min-h-[44px] bg-[var(--admin-surface-subtle)] border border-[var(--admin-line)] hover:border-[var(--admin-accent)] rounded-xl text-xs font-semibold text-[var(--admin-ink)] transition-colors cursor-pointer"
                          >
                            <span>{getReferenceIcon(recipe.reference_url)}</span>
                            <HiOutlineExternalLink className="text-sm" />
                          </a>
                        )}
                      </div>

                      {totalCount > 0 && (
                        <div className="border-t border-[var(--admin-line)] -mx-5 -mb-5 mt-4">
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : recipe.id)}
                            className="w-full px-5 min-h-[44px] py-2.5 flex items-center justify-between text-xs font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] transition-colors cursor-pointer"
                          >
                            <span>Ingredientes ({totalCount})</span>
                            <div className="flex items-center gap-2">
                              {checkedCount > 0 && <StatusPill tone="success">{checkedCount} listos</StatusPill>}
                              {isExpanded ? <HiOutlineChevronUp /> : <HiOutlineChevronDown />}
                            </div>
                          </button>

                          <AnimatePresence>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="px-4 pb-4 pt-1 space-y-1.5">
                                  {recipe.ingredients.map((ing) => (
                                    <button
                                      key={ing.id}
                                      type="button"
                                      onClick={() => toggleIngredient(recipe, ing.id)}
                                      className={`w-full flex items-center gap-3 px-3.5 min-h-[44px] py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                                        ing.checked
                                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200/70 dark:border-emerald-900/40'
                                          : 'bg-[var(--admin-surface-subtle)] border-[var(--admin-line)] hover:border-[var(--admin-accent)]'
                                      }`}
                                    >
                                      <span
                                        className={`size-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                                          ing.checked
                                            ? 'bg-emerald-500 border-emerald-500'
                                            : 'border-gray-300 dark:border-gray-600'
                                        }`}
                                      >
                                        {ing.checked && <HiOutlineCheckCircle className="text-white text-xs" />}
                                      </span>
                                      <span
                                        className={`text-xs sm:text-sm flex-1 ${
                                          ing.checked ? 'line-through text-[var(--admin-muted)]' : 'text-[var(--admin-ink)]'
                                        }`}
                                      >
                                        {ing.name}
                                      </span>
                                      {ing.quantity && (
                                        <span className="font-mono text-[10px] text-[var(--admin-muted)] bg-[var(--admin-surface)] border border-[var(--admin-line)] px-2 py-0.5 rounded-md shrink-0">
                                          {ing.quantity}
                                        </span>
                                      )}
                                    </button>
                                  ))}

                                  {checkedCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => resetChecklist(recipe)}
                                      className="w-full min-h-[44px] py-2 text-xs font-semibold text-[var(--admin-muted)] hover:text-[var(--admin-ink)] hover:bg-[var(--admin-surface-subtle)] rounded-xl transition-colors cursor-pointer"
                                    >
                                      ↺ Reiniciar marcas
                                    </button>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          MODAL 1: DISH PICKER FOR DIET SLOT (4-Part Architecture)
         ══════════════════════════════════════════════════════════ */}
      {createPortal(
        <AnimatePresence>
          {pickerTarget && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPickerTarget(null);
              }}
            >
              <motion.div
                ref={pickerModalRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[88vh] flex flex-col max-w-xl w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl cursor-default overflow-hidden outline-none"
              >
                <div className="shrink-0 px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between gap-3">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#315efb] dark:text-[#8ba3ff] block">
                      {DIET_DAYS.find((d) => d.key === pickerTarget.day)?.label.toUpperCase()} ·{' '}
                      {MEAL_SLOTS.find((s) => s.key === pickerTarget.slot)?.label.toUpperCase()}
                    </span>
                    <h3 className="font-dm-sans text-lg sm:text-xl font-bold text-[#171a21] dark:text-white">
                      Seleccionar platillos de tus recetas
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar selector"
                    onClick={() => setPickerTarget(null)}
                    className="min-w-[44px] min-h-[44px] p-2 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="relative sm:col-span-2">
                      <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#737b89] text-base pointer-events-none" />
                      <input
                        type="text"
                        value={pickerSearch}
                        onChange={(e) => setPickerSearch(e.target.value)}
                        placeholder="Buscar receta o ingrediente..."
                        className="w-full pl-10 pr-3.5 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-sm text-[#171a21] dark:text-white outline-none focus:border-[#315efb]"
                      />
                    </div>
                    <div>
                      <CustomSelect
                        value={pickerFilterCat}
                        onChange={setPickerFilterCat}
                        options={[
                          { value: 'Todas', label: 'Todas las categorías' },
                          ...CATEGORIES.map((c) => ({ value: c, label: c })),
                        ]}
                      />
                    </div>
                  </div>

                  {pickerFilteredRecipes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#e3e6eb] dark:border-[#2b3039] p-8 text-center">
                      <p className="text-sm font-medium text-[#737b89]">No se encontraron recetas con ese filtro.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pickerFilteredRecipes.map((rec) => {
                        const isAssigned = (dietPlan[pickerTarget.day]?.[pickerTarget.slot] || []).some(
                          (e) => e.recipeId === rec.id
                        );

                        return (
                          <button
                            key={rec.id}
                            type="button"
                            onClick={() => handleToggleDishInSlot(rec)}
                            className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                              isAssigned
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-400/70 dark:border-emerald-700/60'
                                : 'bg-[#f7f8fa] dark:bg-[#101216] border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                className={`size-9 rounded-xl flex items-center justify-center text-lg shrink-0 border ${
                                  isAssigned
                                    ? 'bg-emerald-500 border-emerald-500 text-white'
                                    : 'bg-white dark:bg-[#181b21] border-[#e3e6eb] dark:border-[#2b3039]'
                                }`}
                              >
                                {isAssigned ? <HiOutlineCheck className="text-base" /> : rec.emoji}
                              </span>
                              <div className="min-w-0">
                                <p className="font-dm-sans text-sm font-bold text-[#171a21] dark:text-white truncate">
                                  {rec.name}
                                </p>
                                <span className="font-mono text-[10px] text-[#737b89] block mt-0.5">
                                  {rec.category}
                                </span>
                              </div>
                            </div>

                            <span
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                                isAssigned
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200'
                              }`}
                            >
                              {isAssigned ? 'En el menú' : 'Seleccionar'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="shrink-0 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPickerTarget(null);
                      openAddForm();
                    }}
                    className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                  >
                    + Crear nueva receta
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerTarget(null)}
                    className="px-5 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ══════════════════════════════════════════════════════════
          MODAL 2: COPY DAY MENU TO OTHER DAYS (4-Part Architecture)
         ══════════════════════════════════════════════════════════ */}
      {createPortal(
        <AnimatePresence>
          {copyModalOpen && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setCopyModalOpen(false);
              }}
            >
              <motion.div
                ref={copyModalRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[85vh] flex flex-col max-w-md w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl cursor-default overflow-hidden outline-none"
              >
                <div className="shrink-0 px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#315efb] dark:text-[#8ba3ff] block">
                      REPLICAR DIETA
                    </span>
                    <h3 className="font-dm-sans text-lg font-bold text-[#171a21] dark:text-white">
                      Copiar menú del {selectedDayMeta.label}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar"
                    onClick={() => setCopyModalOpen(false)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-lg" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-3">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block">
                    Selecciona los días destino
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {DIET_DAYS.filter((d) => d.key !== selectedDay).map((d) => {
                      const checked = copyTargetDays.includes(d.key);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() =>
                            setCopyTargetDays((prev) =>
                              checked ? prev.filter((x) => x !== d.key) : [...prev, d.key]
                            )
                          }
                          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer transition-colors ${
                            checked
                              ? 'bg-[#edf2ff] dark:bg-[#202b4b] border-[#315efb] text-[#2452d5] dark:text-[#a6baff]'
                              : 'bg-[#f7f8fa] dark:bg-[#101216] border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200'
                          }`}
                        >
                          <span>{d.label}</span>
                          {checked && <HiOutlineCheck className="text-sm" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="shrink-0 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setCopyModalOpen(false)}
                    className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCopyDay}
                    className="px-5 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold cursor-pointer"
                  >
                    Aplicar copia
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ══════════════════════════════════════════════════════════
          MODAL 3: QUICK RECIPE PREVIEW FROM DIET (4-Part Architecture)
         ══════════════════════════════════════════════════════════ */}
      {createPortal(
        <AnimatePresence>
          {previewRecipe && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setPreviewRecipe(null);
              }}
            >
              <motion.div
                ref={previewModalRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[88vh] flex flex-col max-w-xl w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl cursor-default overflow-hidden outline-none"
              >
                <div className="shrink-0 px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-2xl shrink-0">{previewRecipe.emoji}</span>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] block">
                        {previewRecipe.category}
                      </span>
                      <h3 className="font-dm-sans text-lg font-bold text-[#171a21] dark:text-white truncate">
                        {previewRecipe.name}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar receta"
                    onClick={() => setPreviewRecipe(null)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
                  {previewRecipe.description ? (
                    <div className="space-y-1.5">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] block">
                        Preparación
                      </span>
                      <AutoFormattedText
                        text={previewRecipe.description}
                        className="text-sm text-[#171a21] dark:text-gray-200"
                      />
                    </div>
                  ) : (
                    <p className="text-xs text-[#737b89]">Sin instrucciones adicionales registradas.</p>
                  )}

                  {previewRecipe.ingredients.length > 0 && (
                    <div className="space-y-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] block">
                        Ingredientes ({previewRecipe.ingredients.length})
                      </span>
                      <div className="space-y-1.5">
                        {previewRecipe.ingredients.map((ing) => (
                          <button
                            key={ing.id}
                            type="button"
                            onClick={() => toggleIngredient(previewRecipe, ing.id)}
                            className="w-full flex items-center justify-between gap-2 px-3.5 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-left cursor-pointer"
                          >
                            <span
                              className={`text-sm ${
                                ing.checked
                                  ? 'line-through text-[#737b89]'
                                  : 'text-[#171a21] dark:text-white font-medium'
                              }`}
                            >
                              {ing.name}
                            </span>
                            {ing.quantity && (
                              <span className="font-mono text-xs text-[#737b89]">{ing.quantity}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {previewRecipe.reference_url && (
                    <a
                      href={previewRecipe.reference_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-white cursor-pointer"
                    >
                      <span>{getReferenceIcon(previewRecipe.reference_url)}</span>
                      <HiOutlineExternalLink className="text-sm" />
                    </a>
                  )}
                </div>

                <div className="shrink-0 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const target = previewRecipe;
                      setPreviewRecipe(null);
                      openEditForm(target);
                    }}
                    className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                  >
                    Editar receta
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRecipe(null)}
                    className="px-5 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ══════════════════════════════════════════════════════════
          MODAL 4: DAY INGREDIENTS SUMMARY (4-Part Architecture)
         ══════════════════════════════════════════════════════════ */}
      {createPortal(
        <AnimatePresence>
          {showIngredientsSummary && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowIngredientsSummary(false);
              }}
            >
              <motion.div
                ref={ingSummaryModalRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[85vh] flex flex-col max-w-lg w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl cursor-default overflow-hidden outline-none"
              >
                <div className="shrink-0 px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] flex items-center justify-between">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#315efb] dark:text-[#8ba3ff] block">
                      INSUMOS DE TU DIETA
                    </span>
                    <h3 className="font-dm-sans text-lg font-bold text-[#171a21] dark:text-white">
                      Ingredientes del {selectedDayMeta.label}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar"
                    onClick={() => setShowIngredientsSummary(false)}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-lg" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-2">
                  {selectedDayIngredients.map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#171a21] dark:text-white truncate">{item.name}</p>
                        <p className="text-[11px] text-[#737b89] truncate">{item.recipesUsed.join(' · ')}</p>
                      </div>
                      {item.quantities.length > 0 && (
                        <span className="font-mono text-xs text-[#171a21] dark:text-gray-200 shrink-0">
                          {item.quantities.join(' + ')}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="shrink-0 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowIngredientsSummary(false)}
                    className="px-5 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* ══════════════════════════════════════════════════════════
          MODAL 5: CREATE / EDIT RECIPE (4-Part Architecture)
         ══════════════════════════════════════════════════════════ */}
      {createPortal(
        <AnimatePresence>
          {showForm && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-md cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) setShowForm(false);
              }}
            >
              <motion.div
                ref={formModalRef}
                role="dialog"
                aria-modal="true"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="bg-white dark:bg-[#181b21] rounded-2xl max-h-[90vh] flex flex-col max-w-2xl w-full border border-[#e3e6eb] dark:border-[#2b3039] shadow-2xl my-4 cursor-default overflow-hidden outline-none"
              >
                {/* 1. Sticky Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                  <div>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-[#315efb] dark:text-[#8ba3ff] block">
                      CATÁLOGO DE PLATILLOS
                    </span>
                    <h3 className="font-dm-sans text-xl font-bold text-[#171a21] dark:text-white">
                      {editingRecipe ? 'Editar receta' : 'Nueva receta'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Cerrar modal"
                    onClick={() => setShowForm(false)}
                    className="min-w-[44px] min-h-[44px] p-2 rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-[#171a21] dark:text-gray-200 flex items-center justify-center cursor-pointer"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
                  {/* 2. Scrollable Body */}
                  <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    {/* Emoji selector */}
                    <div className="space-y-2">
                      <label className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block">
                        Ícono
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {EMOJIS.map((e) => (
                          <button
                            key={e}
                            type="button"
                            onClick={() => setForm({ ...form, emoji: e })}
                            className={`size-11 text-lg rounded-xl border transition-all flex items-center justify-center cursor-pointer ${
                              form.emoji === e
                                ? 'border-[#315efb] bg-[#edf2ff] dark:bg-[#202b4b] scale-105'
                                : 'border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] hover:border-[#315efb]'
                            }`}
                          >
                            {e}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="recipe-name-input"
                          className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block"
                        >
                          Nombre *
                        </label>
                        <input
                          id="recipe-name-input"
                          required
                          value={form.name}
                          onChange={(e) => setForm({ ...form, name: e.target.value })}
                          placeholder="Pechuga a la plancha, Avena proteica..."
                          className="w-full px-3.5 min-h-[44px] py-2.5 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] rounded-xl outline-none text-sm text-[#171a21] dark:text-white placeholder-[#737b89]"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block">
                          Categoría
                        </label>
                        <CustomSelect
                          value={form.category}
                          onChange={(val) => setForm({ ...form, category: val })}
                          options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                        />
                      </div>
                    </div>

                    <RichTextEditor
                      label="Instrucciones & preparación"
                      value={form.description}
                      onChange={(val) => setForm({ ...form, description: val })}
                      placeholder="Pasos de preparación, porciones o notas de cocción..."
                      minHeight="150px"
                      rows={6}
                    />

                    {/* Ingredients */}
                    <div className="space-y-2.5">
                      <label
                        className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block"
                        title="Presiona Enter o el botón Añadir por cada ingrediente"
                      >
                        Ingredientes
                      </label>

                      {editIngredients.length > 0 && (
                        <div className="space-y-1.5">
                          {editIngredients.map((ing) => (
                            <div
                              key={ing.id}
                              className="flex items-center gap-3 px-3.5 py-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] rounded-xl"
                            >
                              <span className="text-sm text-[#171a21] dark:text-gray-100 flex-1">{ing.name}</span>
                              {ing.quantity && (
                                <span className="font-mono text-xs text-[#737b89] bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] px-2 py-0.5 rounded-lg">
                                  {ing.quantity}
                                </span>
                              )}
                              <button
                                type="button"
                                aria-label={`Quitar ${ing.name}`}
                                onClick={() => removeIngredientFromForm(ing.id)}
                                className="min-w-[44px] min-h-[44px] -my-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg flex items-center justify-center cursor-pointer"
                              >
                                <HiX className="text-sm" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="flex flex-wrap sm:flex-nowrap gap-2">
                        <input
                          placeholder="Ingrediente..."
                          value={ingredientForm.name}
                          onChange={(e) => setIngredientForm({ ...ingredientForm, name: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIngredientToForm())}
                          className="flex-1 min-w-[140px] px-3.5 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] rounded-xl outline-none focus:border-[#315efb] text-sm text-[#171a21] dark:text-white placeholder-[#737b89]"
                        />
                        <input
                          placeholder="Cantidad"
                          value={ingredientForm.quantity}
                          onChange={(e) => setIngredientForm({ ...ingredientForm, quantity: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addIngredientToForm())}
                          className="w-28 px-3 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] rounded-xl outline-none focus:border-[#315efb] text-sm text-[#171a21] dark:text-white placeholder-[#737b89] shrink-0"
                        />
                        <button
                          type="button"
                          onClick={addIngredientToForm}
                          className="px-4 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] hover:border-[#315efb] rounded-xl text-xs font-semibold text-[#171a21] dark:text-gray-200 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <HiOutlinePlus />
                          <span>Añadir</span>
                        </button>
                      </div>
                    </div>

                    {/* Reference URL */}
                    <div className="space-y-1.5">
                      <label
                        htmlFor="recipe-url-input"
                        className="font-mono text-[11px] uppercase tracking-wider text-[#737b89] block"
                      >
                        Enlace de referencia (opcional)
                      </label>
                      <input
                        id="recipe-url-input"
                        type="url"
                        value={form.reference_url}
                        onChange={(e) => setForm({ ...form, reference_url: e.target.value })}
                        placeholder="https://youtube.com/watch?v=..."
                        className="w-full px-3.5 min-h-[44px] py-2.5 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] focus:border-[#315efb] rounded-xl outline-none text-sm text-[#171a21] dark:text-white placeholder-[#737b89]"
                      />
                    </div>
                  </div>

                  {/* 3. Sticky Footer */}
                  <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="px-4 min-h-[44px] rounded-xl bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-semibold text-[#171a21] dark:text-gray-200 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-6 min-h-[44px] rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white text-xs font-semibold disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                    >
                      {submitting ? 'Guardando...' : editingRecipe ? 'Guardar cambios' : 'Crear receta'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
