import { supabase } from './supabase';

export type PinnedItem = {
  id: string;
  type: 'note' | 'task' | 'debt' | 'vault' | 'shopping' | 'reminder' | 'project' | 'checklist' | 'recipe' | 'finance' | 'plant' | 'bookmark' | 'workout' | 'backup';
  title: string;
  subtitle?: string;
  path: string;
  pinnedAt: string;
};

const STORAGE_KEY = 'ac_pinned_items_v1';

export function getPinnedItems(): PinnedItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((i: any) => i?.type !== 'lead') : [];
  } catch {
    return [];
  }
}

export function isItemPinned(id: string): boolean {
  const items = getPinnedItems();
  return items.some((item) => item.id === id);
}

export function togglePinItem(item: Omit<PinnedItem, 'pinnedAt'>): boolean {
  const items = getPinnedItems();
  const index = items.findIndex((i) => i.id === item.id);

  let isPinned = false;
  let updatedItems: PinnedItem[] = [];

  if (index >= 0) {
    items.splice(index, 1);
    updatedItems = [...items];
    isPinned = false;

    // Asynchronously delete from Supabase user_pinned_items table
    deleteFromSupabase(item.id);
  } else {
    const newItem: PinnedItem = { ...item, pinnedAt: new Date().toISOString() };
    updatedItems = [newItem, ...items];
    isPinned = true;

    // Asynchronously upsert to Supabase user_pinned_items table
    upsertToSupabase(newItem);
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedItems));
  } catch {
    // Ignore storage quota / private mode errors
  }
  window.dispatchEvent(new CustomEvent('ac_pinned_changed'));
  return isPinned;
}

export function removePinnedItem(id: string) {
  const items = getPinnedItems().filter((i) => i.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private mode errors
  }
  window.dispatchEvent(new CustomEvent('ac_pinned_changed'));
  deleteFromSupabase(id);
}

// ════════════════════════════════════════════════════════════
// ☁️ SUPABASE CROSS-DEVICE PERSISTENCE & SYNC LOGIC
// ════════════════════════════════════════════════════════════

async function upsertToSupabase(item: PinnedItem) {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return;

    await supabase.from('user_pinned_items').upsert({
      id: item.id,
      user_id: user.id,
      type: item.type,
      title: item.title,
      subtitle: item.subtitle || null,
      path: item.path,
      pinned_at: item.pinnedAt,
    });
  } catch {
    // Graceful fallback if table not created yet
  }
}

async function deleteFromSupabase(id: string) {
  try {
    await supabase.from('user_pinned_items').delete().eq('id', id);
  } catch {
    // Graceful fallback
  }
}

/**
 * Synchronizes local pinned items with Supabase user_pinned_items table,
 * and purges completed or deleted entities from the pinned list.
 */
export async function syncPinnedItemsWithSupabase(options?: { silent?: boolean }) {
  try {
    const { data, error } = await supabase
      .from('user_pinned_items')
      .select('*')
      .order('pinned_at', { ascending: false });

    if (error) {
      return;
    }

    if (data) {
      const syncedItems: PinnedItem[] = data.map((row) => ({
        id: row.id,
        type: row.type as PinnedItem['type'],
        title: row.title,
        subtitle: row.subtitle || undefined,
        path: row.path,
        pinnedAt: row.pinned_at || new Date().toISOString(),
      }));

      let prevRaw: string | null = null;
      const nextRaw = JSON.stringify(syncedItems);
      try {
        prevRaw = localStorage.getItem(STORAGE_KEY);
        localStorage.setItem(STORAGE_KEY, nextRaw);
      } catch {
        // Ignore storage quota / private mode errors
      }

      // Emitir evento solo cuando no sea silencioso y los datos realmente cambiaron
      if (!options?.silent && prevRaw !== nextRaw) {
        window.dispatchEvent(new CustomEvent('ac_pinned_changed'));
      }
    }
  } catch {
    // Keep local cache on network offline
  }
}
