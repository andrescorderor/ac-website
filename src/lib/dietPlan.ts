export type DietDayKey =
  | 'lunes'
  | 'martes'
  | 'miercoles'
  | 'jueves'
  | 'viernes'
  | 'sabado'
  | 'domingo';

export type MealSlotKey = 'desayuno' | 'comida' | 'cena' | 'snacks';

export interface DietDishEntry {
  id: string;
  recipeId: string;
  portion?: string;
}

export type DayDietPlan = Record<MealSlotKey, DietDishEntry[]>;

export type WeeklyDietPlan = Record<DietDayKey, DayDietPlan>;

export const DIET_PLAN_STORE_KEY = 'diet_weekly_plan_v1';

export const DIET_DAYS: { key: DietDayKey; label: string; short: string; jsDay: number }[] = [
  { key: 'lunes', label: 'Lunes', short: 'Lun', jsDay: 1 },
  { key: 'martes', label: 'Martes', short: 'Mar', jsDay: 2 },
  { key: 'miercoles', label: 'Miércoles', short: 'Mié', jsDay: 3 },
  { key: 'jueves', label: 'Jueves', short: 'Jue', jsDay: 4 },
  { key: 'viernes', label: 'Viernes', short: 'Vie', jsDay: 5 },
  { key: 'sabado', label: 'Sábado', short: 'Sáb', jsDay: 6 },
  { key: 'domingo', label: 'Domingo', short: 'Dom', jsDay: 0 },
];

export const MEAL_SLOTS: {
  key: MealSlotKey;
  label: string;
  emoji: string;
  suggestedCategories: string[];
}[] = [
  { key: 'desayuno', label: 'Desayuno', emoji: '☀️', suggestedCategories: ['Desayuno', 'Bebida'] },
  { key: 'comida', label: 'Comida', emoji: '🍽️', suggestedCategories: ['Comida', 'Almuerzo', 'General'] },
  { key: 'cena', label: 'Cena', emoji: '🌙', suggestedCategories: ['Cena', 'General'] },
  { key: 'snacks', label: 'Colación / Snack', emoji: '⚡', suggestedCategories: ['Snack', 'Postre', 'Bebida'] },
];

export function createEmptyDayPlan(): DayDietPlan {
  return {
    desayuno: [],
    comida: [],
    cena: [],
    snacks: [],
  };
}

export function createEmptyWeeklyDietPlan(): WeeklyDietPlan {
  return {
    lunes: createEmptyDayPlan(),
    martes: createEmptyDayPlan(),
    miercoles: createEmptyDayPlan(),
    jueves: createEmptyDayPlan(),
    viernes: createEmptyDayPlan(),
    sabado: createEmptyDayPlan(),
    domingo: createEmptyDayPlan(),
  };
}

export function normalizeWeeklyDietPlan(raw: unknown): WeeklyDietPlan {
  const base = createEmptyWeeklyDietPlan();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, any>;

  for (const d of DIET_DAYS) {
    const dayObj = obj[d.key];
    if (!dayObj || typeof dayObj !== 'object') continue;
    for (const slot of MEAL_SLOTS) {
      const arr = dayObj[slot.key];
      if (Array.isArray(arr)) {
        base[d.key][slot.key] = arr
          .filter((entry: any) => entry && typeof entry.recipeId === 'string' && entry.recipeId.trim())
          .map((entry: any, idx: number) => ({
            id: typeof entry.id === 'string' && entry.id ? entry.id : `${d.key}-${slot.key}-${idx}-${Date.now()}`,
            recipeId: String(entry.recipeId),
            portion: typeof entry.portion === 'string' && entry.portion.trim() ? entry.portion.trim() : undefined,
          }));
      }
    }
  }

  return base;
}

export function getTodayDietDayKey(date: Date = new Date()): DietDayKey {
  const jsDay = date.getDay();
  const found = DIET_DAYS.find((d) => d.jsDay === jsDay);
  return found ? found.key : 'lunes';
}

export function countDayDishes(dayPlan: DayDietPlan | undefined, validRecipeIds?: Set<string>): number {
  if (!dayPlan) return 0;
  return MEAL_SLOTS.reduce((acc, slot) => {
    const list = dayPlan[slot.key] || [];
    const count = validRecipeIds ? list.filter((e) => validRecipeIds.has(e.recipeId)).length : list.length;
    return acc + count;
  }, 0);
}

export function countWeeklyDishes(plan: WeeklyDietPlan, validRecipeIds?: Set<string>): number {
  return DIET_DAYS.reduce((sum, d) => sum + countDayDishes(plan[d.key], validRecipeIds), 0);
}
