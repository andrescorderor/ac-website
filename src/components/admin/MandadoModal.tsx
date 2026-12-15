import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { invalidateCache } from '@/lib/cache';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlinePlus,
  HiOutlineCheckCircle,
  HiOutlineTrash,
  HiOutlineRefresh,
  HiOutlineLocationMarker,
  HiOutlineSearch,
  HiOutlinePencil,
  HiOutlineClock,
  HiOutlineCamera,
  HiOutlineExclamation,
  HiOutlineClipboardList,
  HiOutlineCheck,
  HiX,
} from 'react-icons/hi';
import { MdOutlineCircle } from 'react-icons/md';
import { useToast } from '@/components/common/ToastContext';
import CustomSelect from '@/components/common/CustomSelect';
import MandadoScannerModal from '@/components/admin/MandadoScannerModal';
import { useAccessibleModal } from '@/components/common/modals/Modal';
import { loadSystemData, saveSystemData } from '@/lib/systemStore';
import {
  EMPTY_MANDADO_TRIP_LIST,
  MANDADO_TRIP_LIST_STORE_KEY,
  MandadoTripListState,
  normalizeMandadoTripList,
} from '@/lib/mandadoTripList';
import {
  isExhaustedStockQuantity,
  matchesMultiTokenSearch,
  normalizeMandadoText,
  sanitizePurchaseQuantity,
  scoreMandadoMatch,
} from '@/lib/mandadoSearch';

type ShoppingItem = {
  id: string;
  name: string;
  location: string | null;
  price: number | null;
  priority: 'Baja' | 'Media' | 'Alta';
  type?: 'semanal' | 'quincenal' | 'ocasional';
  category?: string | null;
  bought: boolean;
  quantity?: string | null;
  purchase_history?: string[] | null;
  updated_at?: string | null;
  created_at?: string | null;
};

type MandadoModalProps = {
  isOpen: boolean;
  onClose: () => void;
};

function invalidateMandadoCaches() {
  invalidateCache('dashboard');
  invalidateCache('search_global');
  invalidateCache('ai_db_snapshot');
  invalidateCache('ai_db_snapshot_v8');
}

export default function MandadoModal({ isOpen, onClose }: MandadoModalProps) {
  const { toast } = useToast();
  const mainPanelRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [inputName, setInputName] = useState('');
  const [inputQuantity, setInputQuantity] = useState('');
  const [inputLocation, setInputLocation] = useState('');
  const [inputPrice, setInputPrice] = useState('');
  const [inputType, setInputType] = useState<'semanal' | 'ocasional'>('semanal');
  const [inputCategory, setInputCategory] = useState<'comida' | 'insumos'>('comida');
  const [savingForm, setSavingForm] = useState(false);

  const [historyModalItem, setHistoryModalItem] = useState<ShoppingItem | null>(null);
  const [buyingItem, setBuyingItem] = useState<ShoppingItem | null>(null);
  const [spentAmount, setSpentAmount] = useState<string>('');
  const [spentQuantity, setSpentQuantity] = useState<string>('');
  const [stockItem, setStockItem] = useState<ShoppingItem | null>(null);
  const [stockValue, setStockValue] = useState<string>('');
  const [isFocusMode, setIsFocusMode] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [wakeLock, setWakeLock] = useState<any>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'trip' | 'comida' | 'insumos'>('all');

  // Lista de Compra activa (selección previa antes de llegar al establecimiento)
  const [tripState, setTripState] = useState<MandadoTripListState>(EMPTY_MANDADO_TRIP_LIST);
  const [focusScope, setFocusScope] = useState<'trip' | 'all'>('all');
  const [showTripBuilder, setShowTripBuilder] = useState(false);
  const [draftTripIds, setDraftTripIds] = useState<string[]>([]);
  const [draftTripLabel, setDraftTripLabel] = useState('');
  const [builderSearch, setBuilderSearch] = useState('');
  const [builderFilter, setBuilderFilter] = useState<string>('all');

  const hasNestedOverlayOpen = Boolean(
    showAddForm || historyModalItem || buyingItem || stockItem || showScannerModal || showTripBuilder
  );
  useAccessibleModal(isOpen && !hasNestedOverlayOpen, onClose, mainPanelRef);

  // Solicitar bloqueo de pantalla al entrar a Modo Súper para evitar que se apague en el supermercado
  useEffect(() => {
    if (isFocusMode && 'wakeLock' in navigator) {
      (navigator as any).wakeLock
        ?.request('screen')
        .then((lock: any) => {
          setWakeLock(lock);
        })
        .catch(() => {});
    } else if (!isFocusMode && wakeLock) {
      wakeLock.release().catch(() => {});
      setWakeLock(null);
    }

    return () => {
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, [isFocusMode]);

  const isMandadoItem = (item: ShoppingItem): boolean => {
    if (item.type === 'semanal' || item.type === 'quincenal' || item.type === 'ocasional') return true;
    if (
      item.category === 'semanal' ||
      item.category === 'quincenal' ||
      item.category === 'ocasional' ||
      item.category === 'comida' ||
      item.category === 'insumos'
    ) {
      return true;
    }
    if (
      item.location?.includes('Semanal') ||
      item.location?.includes('Quincenal') ||
      item.location?.includes('Agotar') ||
      item.location?.includes('Agotamiento') ||
      item.location?.includes('Mandado') ||
      item.location?.includes('Comida') ||
      item.location?.includes('Insumos') ||
      item.location?.includes('🍔') ||
      item.location?.includes('🛒') ||
      item.location?.includes('🥗') ||
      item.location?.includes('📦')
    ) {
      return true;
    }
    return false;
  };

  const getItemType = (item: ShoppingItem): 'semanal' | 'ocasional' => {
    if (item.type === 'semanal' || item.type === 'quincenal') return 'semanal';
    if (item.type === 'ocasional') return 'ocasional';
    if (item.category === 'semanal' || item.category === 'quincenal') return 'semanal';
    if (item.category === 'ocasional') return 'ocasional';
    if (
      item.location?.includes('Semanal') ||
      item.location?.includes('Quincenal') ||
      item.name.includes('[Semanal]') ||
      item.name.includes('[Quincenal]')
    ) {
      return 'semanal';
    }
    if (
      item.location?.includes('Ocasional') ||
      item.location?.includes('Agotar') ||
      item.location?.includes('Agotamiento')
    ) {
      return 'ocasional';
    }
    return 'ocasional';
  };

  const getItemCategory = (item: ShoppingItem): 'comida' | 'insumos' => {
    if (item.category === 'comida' || item.category === 'insumos') return item.category as 'comida' | 'insumos';
    if (item.location?.includes('Insumos') || item.location?.includes('Casa') || item.location?.includes('🛒')) {
      return 'insumos';
    }
    return 'comida';
  };

  const getItemQuantity = (item: ShoppingItem): string | null => {
    if (item.quantity !== undefined && item.quantity !== null && String(item.quantity).trim() !== '') {
      return String(item.quantity).trim();
    }
    if (item.location) {
      const match = item.location.match(/Cant:\s*([^—|]+)/i);
      if (match) return match[1].trim();
    }
    return null;
  };

  const getCleanStoreLocation = (location: string | null): string | null => {
    if (!location) return null;
    if (location.includes('—')) {
      const parts = location.split('—');
      const store = parts[parts.length - 1].trim();
      return store || null;
    }
    if (
      location.startsWith('🍔') ||
      location.startsWith('🛒') ||
      location.includes('Semanal') ||
      location.includes('Quincenal') ||
      location.includes('Agotar') ||
      location.includes('Agotamiento')
    ) {
      return null;
    }
    return location.trim();
  };

  const handleOpenCreate = (prefillName = '') => {
    setEditingId(null);
    setInputName(prefillName);
    setInputQuantity('');
    setInputLocation('');
    setInputPrice('');
    setInputType('semanal');
    setInputCategory('comida');
    setShowAddForm(true);
  };

  const handleOpenEdit = (item: ShoppingItem) => {
    setEditingId(item.id);
    setInputName(item.name);
    setInputQuantity(getItemQuantity(item) || '');
    setInputLocation(getCleanStoreLocation(item.location) || '');
    setInputPrice(item.price !== null ? String(item.price) : '');
    setInputType(getItemType(item));
    setInputCategory(getItemCategory(item));
    setShowAddForm(true);
  };

  const closeAddModal = () => {
    if (savingForm) return;
    setShowAddForm(false);
    setEditingId(null);
  };

  useEffect(() => {
    if (isOpen) {
      fetchItemsAndAutoSeed();
      loadSystemData<MandadoTripListState>(MANDADO_TRIP_LIST_STORE_KEY, EMPTY_MANDADO_TRIP_LIST).then((loaded) => {
        const normalized = normalizeMandadoTripList(loaded);
        setTripState(normalized);
        if (normalized.itemIds.length > 0) {
          setFocusScope('trip');
        }
      });
    }
  }, [isOpen]);

  const fetchItemsAndAutoSeed = async () => {
    const { data } = await supabase
      .from('shopping_list')
      .select('*')
      .order('created_at', { ascending: false });

    if (data) {
      setItems(data);

      const existingMandado = data.filter(isMandadoItem);
      if (existingMandado.length === 0) {
        await handleImportInitialList();
      }
    }
  };

  const handleScannerApplied = async () => {
    setSearchTerm('');
    setActiveTab('all');
    await fetchItemsAndAutoSeed();
  };

  const allMandado = items.filter(isMandadoItem);

  const rawQuincenalList = useMemo(() => {
    // Priorizar el registro actualizado más recientemente para evitar que duplicados viejos oculten una compra reciente
    const sortedRecent = [...allMandado].sort((a, b) => {
      const ta = new Date(a.updated_at || a.created_at || 0).getTime();
      const tb = new Date(b.updated_at || b.created_at || 0).getTime();
      if (tb !== ta) return tb - ta;
      return Number(b.bought) - Number(a.bought);
    });
    return sortedRecent.filter(
      (item, index, self) =>
        index === self.findIndex((t) => normalizeMandadoText(t.name) === normalizeMandadoText(item.name))
    );
  }, [allMandado]);

  const frequentStores = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of rawQuincenalList) {
      const store = getCleanStoreLocation(item.location);
      if (store) {
        counts.set(store, (counts.get(store) || 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name]) => name);
  }, [rawQuincenalList]);

  const buildSearchableIndex = (item: ShoppingItem): string => {
    const store = getCleanStoreLocation(item.location) || '';
    const cat = getItemCategory(item) === 'comida' ? 'comida despensa' : 'insumos limpieza hogar';
    const freq = getItemType(item) === 'semanal' ? 'semanal recurrente' : 'ocasional hasta agotar';
    const qty = getItemQuantity(item) || '';
    const status = `${item.bought ? 'comprado' : 'pendiente faltan por comprar'} ${
      isExhaustedStockQuantity(qty) ? 'agotado sin stock' : ''
    }`;
    return `${item.name} ${store} ${cat} ${freq} ${qty} ${status}`;
  };

  const trimmedSearch = searchTerm.trim();

  const rawByIdMap = useMemo(() => {
    const map = new Map<string, ShoppingItem>();
    for (const item of rawQuincenalList) {
      map.set(item.id, item);
    }
    return map;
  }, [rawQuincenalList]);

  const validTripIdSet = useMemo(() => {
    const set = new Set<string>();
    for (const id of tripState.itemIds) {
      if (rawByIdMap.has(id)) set.add(id);
    }
    return set;
  }, [tripState.itemIds, rawByIdMap]);

  const activeTripItems = useMemo(() => {
    return rawQuincenalList.filter((item) => validTripIdSet.has(item.id));
  }, [rawQuincenalList, validTripIdSet]);

  const tripPendingItems = useMemo(() => activeTripItems.filter((i) => !i.bought), [activeTripItems]);
  const tripBoughtCount = activeTripItems.length - tripPendingItems.length;
  const tripRemainingEstimate = useMemo(
    () => tripPendingItems.reduce((acc, i) => acc + (i.price || 0), 0),
    [tripPendingItems]
  );

  const persistTripList = (next: MandadoTripListState) => {
    setTripState(next);
    void saveSystemData(MANDADO_TRIP_LIST_STORE_KEY, next);
    invalidateMandadoCaches();
  };

  const toggleSingleItemInTrip = (itemId: string) => {
    const currentIds = Array.from(validTripIdSet);
    const exists = validTripIdSet.has(itemId);
    const nextIds = exists ? currentIds.filter((id) => id !== itemId) : [...currentIds, itemId];
    persistTripList({
      itemIds: nextIds,
      label: tripState.label,
      updatedAt: new Date().toISOString(),
    });
    if (!exists && currentIds.length === 0) {
      setFocusScope('trip');
    }
  };

  const handleOpenTripBuilder = () => {
    // Conservar los productos pendientes que ya estaban en la lista activa
    const existingPendingTripIds = Array.from(validTripIdSet).filter((id) => {
      const it = rawByIdMap.get(id);
      return it && !it.bought;
    });
    setDraftTripIds(existingPendingTripIds);
    setDraftTripLabel(tripState.label || '');
    setBuilderSearch('');
    setBuilderFilter('all');
    setShowTripBuilder(true);
  };

  const handleSaveTripBuilder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanIds = Array.from(new Set(draftTripIds.filter((id) => rawByIdMap.has(id))));
    const nextState: MandadoTripListState = {
      itemIds: cleanIds,
      label: draftTripLabel.trim(),
      updatedAt: cleanIds.length > 0 ? new Date().toISOString() : null,
    };
    persistTripList(nextState);
    setShowTripBuilder(false);
    if (cleanIds.length > 0) {
      setActiveTab('trip');
      setFocusScope('trip');
      toast.success(`🛒 Lista de compra lista (${cleanIds.length} productos)`);
    } else {
      if (activeTab === 'trip') setActiveTab('pending');
      setFocusScope('all');
      toast.info('Lista de compra vaciada');
    }
  };

  const handleClearTripList = () => {
    if (activeTripItems.length === 0) return;
    const previousSnapshot = { ...tripState, itemIds: Array.from(validTripIdSet) };
    persistTripList(EMPTY_MANDADO_TRIP_LIST);
    if (activeTab === 'trip') setActiveTab('pending');
    setFocusScope('all');

    toast.undoable('Lista de compra finalizada', async () => {
      persistTripList(previousSnapshot);
      setActiveTab('trip');
      setFocusScope('trip');
      toast.success('Lista de compra restaurada ↩️');
    });
  };

  // Candidatos pendientes para el constructor de Lista de Compra
  const pendingCatalogItems = useMemo(() => {
    return rawQuincenalList
      .filter((i) => !i.bought)
      .sort((a, b) => {
        const exA = isExhaustedStockQuantity(getItemQuantity(a)) ? 1 : 0;
        const exB = isExhaustedStockQuantity(getItemQuantity(b)) ? 1 : 0;
        if (exB !== exA) return exB - exA;
        return a.name.localeCompare(b.name, 'es');
      });
  }, [rawQuincenalList]);

  const pendingStoresSummary = useMemo(() => {
    const map = new Map<string, number>();
    let agotadosCount = 0;
    for (const item of pendingCatalogItems) {
      if (isExhaustedStockQuantity(getItemQuantity(item))) agotadosCount++;
      const st = getCleanStoreLocation(item.location);
      if (st) map.set(st, (map.get(st) || 0) + 1);
    }
    const stores = Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([store, count]) => ({ store, count }));
    return { stores, agotadosCount };
  }, [pendingCatalogItems]);

  const visibleBuilderItems = useMemo(() => {
    return pendingCatalogItems.filter((item) => {
      if (builderFilter === '__agotado__' && !isExhaustedStockQuantity(getItemQuantity(item))) {
        return false;
      }
      if (builderFilter !== 'all' && builderFilter !== '__agotado__') {
        const st = getCleanStoreLocation(item.location) || '';
        if (normalizeMandadoText(st) !== normalizeMandadoText(builderFilter)) return false;
      }
      if (builderSearch.trim()) {
        return matchesMultiTokenSearch(buildSearchableIndex(item), builderSearch.trim());
      }
      return true;
    });
  }, [pendingCatalogItems, builderFilter, builderSearch]);

  const draftSet = useMemo(() => new Set(draftTripIds), [draftTripIds]);
  const allVisibleSelected =
    visibleBuilderItems.length > 0 && visibleBuilderItems.every((item) => draftSet.has(item.id));
  const draftEstimatedTotal = useMemo(() => {
    let sum = 0;
    for (const id of draftTripIds) {
      const it = rawByIdMap.get(id);
      if (it?.price) sum += it.price;
    }
    return sum;
  }, [draftTripIds, rawByIdMap]);

  const toggleDraftTripId = (id: string) => {
    setDraftTripIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllVisibleInBuilder = () => {
    const visibleIds = visibleBuilderItems.map((i) => i.id);
    if (allVisibleSelected) {
      const removeSet = new Set(visibleIds);
      setDraftTripIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setDraftTripIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const allTabsSearchMatches = useMemo(() => {
    if (!trimmedSearch) return rawQuincenalList;
    return rawQuincenalList.filter((item) => matchesMultiTokenSearch(buildSearchableIndex(item), trimmedSearch));
  }, [rawQuincenalList, trimmedSearch]);

  const quincenalList = useMemo(() => {
    const filtered = allTabsSearchMatches.filter((item) => {
      if (isFocusMode) {
        if (focusScope === 'trip' && activeTripItems.length > 0) {
          return validTripIdSet.has(item.id);
        }
        return true;
      }
      if (activeTab === 'trip') return validTripIdSet.has(item.id);
      if (activeTab === 'pending') return !item.bought;
      if (activeTab === 'comida') return getItemCategory(item) === 'comida';
      if (activeTab === 'insumos') return getItemCategory(item) === 'insumos';
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (trimmedSearch) {
        const scoreA = scoreMandadoMatch(trimmedSearch, a.name);
        const scoreB = scoreMandadoMatch(trimmedSearch, b.name);
        if (Math.abs(scoreB - scoreA) >= 8) {
          return scoreB - scoreA;
        }
        if (a.bought !== b.bought) return a.bought ? 1 : -1;
        return scoreB - scoreA;
      }
      if (a.bought !== b.bought) return a.bought ? 1 : -1;
      return 0;
    });
  }, [allTabsSearchMatches, activeTab, trimmedSearch, isFocusMode, focusScope, activeTripItems.length, validTripIdSet]);

  // Detector en vivo de duplicados al crear un nuevo producto
  const liveDuplicateMatches = useMemo(() => {
    if (editingId || normalizeMandadoText(inputName).length < 2) return [];
    return rawQuincenalList
      .filter((item) => matchesMultiTokenSearch(`${item.name} ${getCleanStoreLocation(item.location) || ''}`, inputName))
      .sort((a, b) => scoreMandadoMatch(inputName, b.name) - scoreMandadoMatch(inputName, a.name))
      .slice(0, 3);
  }, [editingId, inputName, rawQuincenalList]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputName.trim()) {
      toast.error('Ingresa el nombre del producto para tu mandado');
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    setSavingForm(true);
    try {
      const cleanQty = inputQuantity.trim();
      const cantText = cleanQty ? ` | Cant: ${cleanQty}` : '';
      const storeText = inputLocation.trim();
      const catText = inputCategory === 'comida' ? '🍔 Comida' : '🛒 Insumos';
      const freqText = inputType === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar';
      const locText = storeText
        ? `${catText} | ${freqText}${cantText} — ${storeText}`
        : `${catText} | ${freqText}${cantText}`;

      const itemPrice = inputPrice ? parseFloat(inputPrice) : null;
      const nowIso = new Date().toISOString();

      const existingItem = editingId ? items.find((i) => i.id === editingId) : null;
      const payload: any = {
        user_id: user.id,
        name: inputName.trim(),
        location: locText,
        price: itemPrice,
        quantity: cleanQty || null,
        priority: 'Media',
        type: inputType,
        category: inputCategory,
        bought: existingItem ? existingItem.bought : false,
        updated_at: nowIso,
      };

      if (editingId) {
        let { error } = await supabase.from('shopping_list').update(payload).eq('id', editingId);

        if (
          error &&
          (error.message?.includes('quantity') ||
            error.message?.includes('type') ||
            error.message?.includes('category') ||
            error.message?.includes('updated_at'))
        ) {
          delete payload.quantity;
          delete payload.type;
          delete payload.category;
          delete payload.updated_at;
          const res = await supabase.from('shopping_list').update(payload).eq('id', editingId);
          error = res.error;
        }

        if (error) throw error;

        if (existingItem && getItemCategory(existingItem) !== inputCategory) {
          try {
            await supabase
              .from('finance_expenses')
              .update({ category: inputCategory })
              .ilike('concept', `Mandado — ${existingItem.name}%`);
            window.dispatchEvent(new Event('ac_finance_changed'));
          } catch (syncErr) {
            console.error('Error syncing finance expense category:', syncErr);
          }
        }

        setItems(
          items.map((i) =>
            i.id === editingId
              ? {
                  ...i,
                  ...payload,
                  type: inputType,
                  category: inputCategory,
                  quantity: cleanQty || null,
                  bought: existingItem ? existingItem.bought : i.bought,
                }
              : i
          )
        );
        invalidateMandadoCaches();
        setInputName('');
        setInputQuantity('');
        setInputLocation('');
        setInputPrice('');
        setEditingId(null);
        setShowAddForm(false);
        toast.success('Producto actualizado correctamente ✨');
        return;
      }

      let { data, error } = await supabase.from('shopping_list').insert([payload]).select();

      if (
        error &&
        (error.message?.includes('quantity') ||
          error.message?.includes('type') ||
          error.message?.includes('category') ||
          error.message?.includes('updated_at'))
      ) {
        delete payload.quantity;
        delete payload.type;
        delete payload.category;
        delete payload.updated_at;
        const res = await supabase.from('shopping_list').insert([payload]).select();
        data = res.data;
        error = res.error;
      }

      if (error) throw error;

      if (data) {
        setItems([
          { ...data[0], type: inputType, category: inputCategory, quantity: cleanQty || null, updated_at: nowIso },
          ...items,
        ]);
        invalidateMandadoCaches();
        setInputName('');
        setInputQuantity('');
        setInputLocation('');
        setInputPrice('');
        setShowAddForm(false);
        toast.success(`Producto agregado al Mandado (${inputCategory === 'comida' ? 'Comida 🍔' : 'Insumos 🛒'})`);
      }
    } catch (err: any) {
      toast.error('Error al guardar: ' + err.message);
    } finally {
      setSavingForm(false);
    }
  };

  const handleInitiateBuy = (item: ShoppingItem) => {
    setBuyingItem(item);
    setSpentAmount(item.price !== null && item.price !== undefined ? String(item.price) : '');
    setSpentQuantity(sanitizePurchaseQuantity(getItemQuantity(item)));
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyingItem) return;

    const rawAmount = spentAmount.trim();
    const numericAmount = rawAmount !== '' ? parseFloat(rawAmount) : NaN;
    if (rawAmount !== '' && (Number.isNaN(numericAmount) || numericAmount < 0)) {
      toast.error('Ingresa un monto válido o deja el campo vacío si no tienes el precio.');
      return;
    }

    const hasValidPrice = rawAmount !== '' && !Number.isNaN(numericAmount) && numericAmount > 0;
    const finalPrice: number | null = hasValidPrice ? numericAmount : null;
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];

    const boughtQty = sanitizePurchaseQuantity(spentQuantity);
    const prevStock = sanitizePurchaseQuantity(getItemQuantity(buyingItem));
    const newStock = boughtQty || prevStock || '';
    const cantText = newStock ? ` | Cant: ${newStock}` : '';
    const cleanStore = getCleanStoreLocation(buyingItem.location);
    const catText = getItemCategory(buyingItem) === 'comida' ? '🍔 Comida' : '🛒 Insumos';
    const freqText = getItemType(buyingItem) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar';
    const updatedLocation = cleanStore
      ? `${catText} | ${freqText}${cantText} — ${cleanStore}`
      : `${catText} | ${freqText}${cantText}`;

    let updatedHistory = Array.isArray(buyingItem.purchase_history) ? [...buyingItem.purchase_history] : [];
    updatedHistory = [nowIso, ...updatedHistory.filter((ts) => ts !== nowIso)];

    try {
      const payload: any = {
        bought: true,
        price: finalPrice,
        quantity: newStock || null,
        location: updatedLocation,
        updated_at: nowIso,
        purchase_history: updatedHistory,
      };

      let { error } = await supabase.from('shopping_list').update(payload).eq('id', buyingItem.id);

      if (
        error &&
        (error.message?.includes('quantity') ||
          error.message?.includes('purchase_history') ||
          error.message?.includes('updated_at'))
      ) {
        delete payload.quantity;
        delete payload.purchase_history;
        delete payload.updated_at;
        const res = await supabase.from('shopping_list').update(payload).eq('id', buyingItem.id);
        error = res.error;
      }

      if (error) throw error;

      setItems(
        items.map((i) =>
          i.id === buyingItem.id
            ? {
                ...i,
                bought: true,
                price: finalPrice,
                quantity: newStock || null,
                location: updatedLocation,
                updated_at: nowIso,
                purchase_history: updatedHistory,
              }
            : i
        )
      );

      if (hasValidPrice && finalPrice !== null) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          const cat = getItemCategory(buyingItem);
          const qtySuffix = boughtQty ? ` (${boughtQty})` : '';
          const concept = `Mandado — ${buyingItem.name}${qtySuffix}`;

          const expensePayload: any = {
            user_id: user.id,
            concept,
            amount: finalPrice,
            category: cat,
            created_at: new Date(todayDate + 'T12:00:00Z').toISOString(),
          };

          const { error: insErr } = await supabase.from('finance_expenses').insert([
            {
              ...expensePayload,
              date: todayDate,
            },
          ]);

          if (insErr) {
            await supabase.from('finance_expenses').insert([expensePayload]);
          }

          window.dispatchEvent(new Event('ac_finance_changed'));
        }
      }

      invalidateMandadoCaches();
      toast.success(
        hasValidPrice && finalPrice !== null
          ? `🛒 Comprado: $${finalPrice.toLocaleString()} registrado en Finanzas`
          : '🛒 Comprado (registrado sin precio)'
      );
      setBuyingItem(null);
    } catch (err: any) {
      toast.error('Error al registrar compra: ' + err.message);
    }
  };

  const toggleBought = async (id: string, currentStatus: boolean) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    if (!currentStatus) {
      handleInitiateBuy(item);
      return;
    }

    setStockItem(item);
    setStockValue(sanitizePurchaseQuantity(getItemQuantity(item)));
  };

  const handleConfirmStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockItem) return;
    const id = stockItem.id;
    const stock = stockValue.trim();
    const nowIso = new Date().toISOString();
    const cleanStore = getCleanStoreLocation(stockItem.location);
    const catText = getItemCategory(stockItem) === 'comida' ? '🍔 Comida' : '🛒 Insumos';
    const freqText = getItemType(stockItem) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar';
    const cantText = stock ? ` | Cant: ${stock}` : '';
    const newLocation = cleanStore
      ? `${catText} | ${freqText}${cantText} — ${cleanStore}`
      : `${catText} | ${freqText}${cantText}`;
    try {
      const payload: any = { bought: false, quantity: stock || null, location: newLocation, updated_at: nowIso };
      let { error } = await supabase.from('shopping_list').update(payload).eq('id', id);
      if (error && (error.message?.includes('quantity') || error.message?.includes('updated_at'))) {
        delete payload.quantity;
        delete payload.updated_at;
        const res = await supabase.from('shopping_list').update(payload).eq('id', id);
        error = res.error;
      }
      if (error) throw error;
      setItems(
        items.map((i) =>
          i.id === id ? ({ ...i, bought: false, quantity: stock || null, location: newLocation, updated_at: nowIso } as any) : i
        )
      );
      invalidateMandadoCaches();
      toast.info(stock ? `Pendiente · te quedan ${stock} ⏳` : 'Producto devuelto a pendientes ⏳');
      setStockItem(null);
    } catch (err: any) {
      toast.error('Error al actualizar estado: ' + err.message);
    }
  };

  const handleMarkAsAgotado = async (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const nowIso = new Date().toISOString();
    const cleanStore = getCleanStoreLocation(item.location);
    const catText = getItemCategory(item) === 'comida' ? '🍔 Comida' : '🛒 Insumos';
    const freqText = getItemType(item) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar';
    const cantText = ' | Cant: 0 (Agotado)';
    const newLocation = cleanStore
      ? `${catText} | ${freqText}${cantText} — ${cleanStore}`
      : `${catText} | ${freqText}${cantText}`;

    try {
      const payload: any = { bought: false, quantity: '0 (Agotado)', location: newLocation, updated_at: nowIso };
      let { error } = await supabase.from('shopping_list').update(payload).eq('id', id);
      if (error && (error.message?.includes('quantity') || error.message?.includes('updated_at'))) {
        delete payload.quantity;
        delete payload.updated_at;
        const res = await supabase.from('shopping_list').update(payload).eq('id', id);
        error = res.error;
      }
      if (error) throw error;

      setItems(
        items.map((i) =>
          i.id === id
            ? ({ ...i, bought: false, quantity: '0 (Agotado)', location: newLocation, updated_at: nowIso } as any)
            : i
        )
      );
      invalidateMandadoCaches();
      toast.info('⚠️ Producto marcado como Agotado. Listo para comprar en el mandado.');
    } catch (err: any) {
      toast.error('Error al marcar como agotado: ' + err.message);
    }
  };

  const handleRenewWeekly = async () => {
    if (rawQuincenalList.length === 0) {
      toast.info('No tienes artículos en tu Mandado 🥗');
      return;
    }

    const previouslyBoughtIds = allMandado.filter((i) => i.bought).map((i) => i.id);
    if (previouslyBoughtIds.length === 0) {
      toast.info('Todos los productos ya están pendientes por comprar 🥗');
      return;
    }

    try {
      const { error } = await supabase
        .from('shopping_list')
        .update({ bought: false })
        .in('id', previouslyBoughtIds);

      if (error) throw error;

      setItems((prev) => prev.map((i) => (isMandadoItem(i) ? { ...i, bought: false } : i)));
      invalidateMandadoCaches();
      toast.undoable(`Mandado renovado (${previouslyBoughtIds.length} productos desmarcados)`, async () => {
        try {
          const { error: undoErr } = await supabase
            .from('shopping_list')
            .update({ bought: true })
            .in('id', previouslyBoughtIds);
          if (undoErr) throw undoErr;
          const restoredSet = new Set(previouslyBoughtIds);
          setItems((prev) => prev.map((i) => (restoredSet.has(i.id) ? { ...i, bought: true } : i)));
          invalidateMandadoCaches();
          toast.success('Estado anterior del mandado restaurado ↩️');
        } catch (err: any) {
          toast.error('Error al deshacer renovación: ' + err.message);
        }
      });
    } catch (err: any) {
      toast.error('Error al renovar mandado: ' + err.message);
    }
  };

  const handleImportInitialList = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      toast.error('Usuario no autenticado');
      return;
    }

    const comidaItems = [
      { name: 'Banana peppers', price: null, bought: false },
      { name: 'Pollo (1 kg/semana)', price: 200, bought: true },
      { name: 'Carne', price: 250, bought: true },
      { name: 'Vino', price: 300, bought: true },
      { name: 'Helado Cookies & Cream', price: 160, bought: true },
      { name: 'Aceite', price: 80, bought: true },
      { name: 'Lata de aceitunas', price: 60, bought: true },
      { name: 'Palmitos', price: 60, bought: true },
      { name: 'Aguacate', price: 60, bought: true },
      { name: 'Queso Panela', price: 54, bought: true },
      { name: 'Lechuga', price: 49, bought: true },
      { name: 'Leche', price: 44, bought: true },
      { name: 'Linaza', price: 38, bought: true },
      { name: 'Jitomate', price: 34, bought: true },
      { name: 'San Pellegrino', price: 33, bought: true },
      { name: 'Yema de huevo / Tetrapack', price: 33, bought: true },
      { name: 'Limón', price: 31, bought: true },
      { name: 'Azúcar', price: 30, bought: true },
      { name: 'Champiñones', price: 30, bought: true },
      { name: 'Plátanos', price: 20, bought: true },
      { name: 'Ajonjolí', price: 17, bought: true },
      { name: 'Tortillas', price: 15, bought: true },
      { name: 'Halls', price: 12, bought: true },
      { name: 'Pepinillos', price: 69, bought: true },
      { name: 'Jitomates deshidratados', price: null, bought: true },
      { name: 'Semillas', price: null, bought: true },
      { name: 'Jengibre', price: null, bought: true },
      { name: 'Gordo lobo té', price: null, bought: true },
      { name: 'Pimiento', price: 89, bought: true },
      { name: 'Garrafón', price: null, bought: true },
      { name: 'Rice papers', price: null, bought: true },
      { name: 'Especias', price: null, bought: true },
      { name: 'Sal', price: null, bought: true },
      { name: 'Cúrcuma', price: null, bought: true },
    ];

    const insumosItems = [
      { name: 'Papel de baño', price: 150, bought: true },
      { name: 'Trapeador', price: 130, bought: true },
      { name: 'Jabón ropa', price: 120, bought: true },
      { name: 'Jabón de trastes', price: 82, bought: true },
      { name: 'Cubeta', price: 80, bought: true },
      { name: 'Servilletas', price: 61, bought: true },
      { name: 'Jabón piso Pinol', price: 60, bought: true },
      { name: 'Bote basura grande', price: 40, bought: true },
      { name: 'Ziplock', price: 35, bought: true },
      { name: 'Guantes', price: 30, bought: true },
      { name: 'Bolsas basura', price: null, bought: true },
      { name: 'Mini bote de basura', price: null, bought: true },
      { name: 'Esponja de trastes', price: null, bought: true },
      { name: 'Spray de baño', price: null, bought: true },
      { name: 'Jabón manos', price: null, bought: true },
      { name: 'Bote jabón trastes', price: null, bought: true },
      { name: 'Encendedores', price: null, bought: false },
      { name: 'Perfume / Perfume gym', price: 400, bought: true },
      { name: 'Enjuague bucal', price: 80, bought: true },
      { name: 'Shampoo', price: 80, bought: true },
      { name: 'Crema facial', price: 72, bought: true },
      { name: 'Crema corporal', price: 70, bought: true },
      { name: 'Pasta de Dientes', price: 60, bought: true },
      { name: 'Cera para pelo', price: 56, bought: true },
      { name: 'Desodorante', price: null, bought: true },
      { name: 'Acondicionador', price: null, bought: true },
      { name: 'Exfoliante', price: null, bought: true },
      { name: 'Minoxidil', price: null, bought: true },
      { name: 'Vitaminas 760', price: null, bought: true },
    ];

    const records = [
      ...comidaItems.map((item) => ({
        user_id: user.id,
        name: item.name,
        price: item.price,
        bought: item.bought,
        priority: 'Media',
        location: '🍔 Comida | 🥗 Quincenal',
      })),
      ...insumosItems.map((item) => ({
        user_id: user.id,
        name: item.name,
        price: item.price,
        bought: item.bought,
        priority: 'Media',
        location: '🛒 Insumos | 🥗 Quincenal',
      })),
    ];

    try {
      const { data, error } = await supabase.from('shopping_list').insert(records).select();
      if (error) throw error;

      if (data) {
        setItems([...data, ...items]);
        invalidateMandadoCaches();
        toast.success(`📥 ¡Lista registrada! ${data.length} productos agregados al Mandado`);
      }
    } catch (err: any) {
      toast.error('Error al registrar lista: ' + err.message);
    }
  };

  const deleteItem = async (id: string) => {
    const itemToDelete = items.find((i) => i.id === id);
    if (!itemToDelete) return;

    try {
      const { error } = await supabase.from('shopping_list').delete().eq('id', id);
      if (error) throw error;

      setItems(items.filter((i) => i.id !== id));
      invalidateMandadoCaches();

      toast.undoable('Producto eliminado del mandado', async () => {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return;
          const { id: _, created_at: __, ...rest } = itemToDelete as any;
          const payload: any = {
            id: itemToDelete.id,
            user_id: user.id,
            ...rest,
          };
          let { error: restoreErr } = await supabase.from('shopping_list').insert([payload]);
          if (
            restoreErr &&
            (restoreErr.message?.includes('quantity') ||
              restoreErr.message?.includes('type') ||
              restoreErr.message?.includes('category') ||
              restoreErr.message?.includes('updated_at'))
          ) {
            delete payload.quantity;
            delete payload.type;
            delete payload.category;
            delete payload.updated_at;
            const res = await supabase.from('shopping_list').insert([payload]);
            restoreErr = res.error;
          }
          if (restoreErr) throw restoreErr;
          setItems((prev) => [itemToDelete, ...prev]);
          invalidateMandadoCaches();
          toast.success('Producto del mandado restaurado ↩️');
        } catch (err: any) {
          toast.error('Error al restaurar producto: ' + err.message);
        }
      });
    } catch (err: any) {
      toast.error('Error al eliminar: ' + err.message);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <>
      <AnimatePresence>
        <div
          className={`fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-md cursor-pointer transition-all ${
            isFocusMode ? 'p-0 sm:p-0' : 'p-2 sm:p-6 overflow-y-auto'
          }`}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={mainPanelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Mandado Semanal e Insumos"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={`bg-white dark:bg-gray-900 border-none shadow-2xl flex flex-col overflow-hidden cursor-default transition-all duration-300 outline-none ${
              isFocusMode
                ? 'fixed inset-0 h-screen w-screen max-w-none max-h-none rounded-none p-4 sm:p-6 z-[9999]'
                : 'rounded-[1.5rem] sm:rounded-[2.5rem] p-4 sm:p-7 h-[92vh] max-h-[850px] max-w-3xl w-full my-auto'
            }`}
          >
            {/* ═══ CABECERA FIJA ═══ */}
            <div className="shrink-0 space-y-2.5 sm:space-y-3.5 pb-3 border-b border-gray-200/80 dark:border-white/[0.08]">
              {/* Título & Cerrar */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xl sm:text-2xl shrink-0">🥗</span>
                    <h2 className="font-dm-sans text-lg sm:text-2xl font-bold text-gray-900 dark:text-white truncate">
                      Mandado Semanal & Insumos
                    </h2>
                  </div>
                  <p className="hidden sm:block font-inter text-xs text-gray-400 mt-0.5 truncate">
                    Listado de compras recurrente para tu alimentación semanal e insumos de casa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all shrink-0 flex items-center justify-center cursor-pointer"
                  aria-label="Cerrar mandado"
                >
                  <HiX className="text-xl" />
                </button>
              </div>

              {/* Progreso & Botones de Control */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 sm:p-3.5 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/40 w-full">
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-syne text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      {rawQuincenalList.filter((i) => i.bought).length} de {rawQuincenalList.length} comprados
                    </span>
                    {rawQuincenalList.length > 0 && (
                      <span className="text-xs font-dm-sans font-bold text-emerald-600 dark:text-emerald-400">
                        (
                        {Math.round(
                          (rawQuincenalList.filter((i) => i.bought).length / rawQuincenalList.length) * 100
                        )}
                        %)
                      </span>
                    )}
                  </div>
                  <div className="w-full max-w-xs bg-emerald-200/60 dark:bg-emerald-900/60 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full transition-all duration-500 rounded-full"
                      style={{
                        width: `${
                          rawQuincenalList.length > 0
                            ? (rawQuincenalList.filter((i) => i.bought).length / rawQuincenalList.length) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const nextFocus = !isFocusMode;
                      if (nextFocus && activeTripItems.length > 0) {
                        setFocusScope('trip');
                      }
                      setIsFocusMode(nextFocus);
                    }}
                    className={`px-3 min-h-[44px] py-1.5 font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
                      isFocusMode
                        ? 'bg-amber-500 text-white animate-pulse shadow-amber-500/20'
                        : 'bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/50 dark:hover:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-300/50 dark:border-amber-700/40'
                    }`}
                    title={
                      isFocusMode
                        ? 'Desactivar Modo Supermercado'
                        : 'Activar Modo Supermercado para ir tachando en tienda'
                    }
                  >
                    <span>{isFocusMode ? '🛒 Normal' : '⚡ Súper'}</span>
                  </button>

                  {isFocusMode && activeTripItems.length > 0 && (
                    <div className="flex items-center gap-1 bg-white/80 dark:bg-gray-900/80 p-1 rounded-xl border border-emerald-200/70 dark:border-emerald-800/50">
                      <button
                        type="button"
                        onClick={() => setFocusScope('trip')}
                        className={`px-2.5 min-h-[36px] rounded-lg font-syne text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                          focusScope === 'trip'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        🛒 Mi Lista ({tripPendingItems.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFocusScope('all')}
                        className={`px-2.5 min-h-[36px] rounded-lg font-syne text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                          focusScope === 'all'
                            ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-xs'
                            : 'text-gray-600 dark:text-gray-300'
                        }`}
                      >
                        Todos ({pendingCatalogItems.length})
                      </button>
                    </div>
                  )}

                  {!isFocusMode && (
                    <>
                      <button
                        type="button"
                        onClick={handleOpenTripBuilder}
                        className={`px-3 min-h-[44px] py-1.5 font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer border ${
                          activeTripItems.length > 0
                            ? 'bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-700 dark:text-indigo-300 border-indigo-500/35'
                            : 'bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700'
                        }`}
                        title="Armar tu lista de compra seleccionando productos pendientes antes de ir a la tienda"
                      >
                        <HiOutlineClipboardList className="text-sm" />
                        <span>{activeTripItems.length > 0 ? `Mi Lista (${tripPendingItems.length})` : 'Armar Lista'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowScannerModal(true)}
                        className="px-3 min-h-[44px] py-1.5 bg-sky-500/15 hover:bg-sky-500/25 text-sky-700 dark:text-sky-300 border border-sky-500/30 font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                        title="Analizar ticket o foto para completar o agregar a tu mandado"
                      >
                        <HiOutlineCamera className="text-sm" />
                        <span>Escanear</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenCreate(trimmedSearch)}
                        className="px-3 min-h-[44px] py-1.5 bg-black dark:bg-white text-white dark:text-black font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                      >
                        <HiOutlinePlus className="text-sm" />
                        <span>Producto</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleRenewWeekly}
                        className="px-3 min-h-[44px] py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                        title="Desmarca todos los artículos para iniciar una nueva semana"
                      >
                        <HiOutlineRefresh className="text-sm" />
                        <span>Renovar</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Barra de Filtros y Buscador Inteligente */}
              {!isFocusMode && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 w-full">
                  <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800/80 p-1 rounded-xl overflow-x-auto scrollbar-none shrink-0">
                    {[
                      { key: 'all', short: 'Todos', label: `Todos (${rawQuincenalList.length})` },
                      {
                        key: 'pending',
                        short: `Faltan (${pendingCatalogItems.length})`,
                        label: `Pendientes (${pendingCatalogItems.length})`,
                      },
                      {
                        key: 'trip',
                        short: activeTripItems.length > 0 ? `🛒 Lista (${tripPendingItems.length})` : '🛒 Mi Lista',
                        label:
                          activeTripItems.length > 0
                            ? `🛒 Mi Lista (${tripPendingItems.length}/${activeTripItems.length})`
                            : '🛒 Mi Lista',
                      },
                      { key: 'comida', short: 'Comida', label: 'Comida 🍔' },
                      { key: 'insumos', short: 'Insumos', label: 'Insumos 🛒' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setActiveTab(tab.key as any)}
                        className={`px-2.5 sm:px-3 min-h-[40px] py-1 rounded-lg font-syne text-[10px] sm:text-[11px] font-bold uppercase tracking-wider transition-all text-center whitespace-nowrap cursor-pointer ${
                          activeTab === tab.key
                            ? tab.key === 'trip'
                              ? 'bg-indigo-600 text-white shadow-xs'
                              : 'bg-white dark:bg-[#111827] text-gray-900 dark:text-white shadow-xs'
                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="sm:hidden">{tab.short}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 min-w-0 sm:max-w-xs">
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder="Buscar producto, tienda o estado..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      aria-label="Buscar productos en tu mandado"
                      className="w-full pl-10 pr-10 min-h-[44px] py-1.5 bg-gray-50 dark:bg-gray-800/60 border border-gray-200/80 dark:border-white/10 rounded-xl outline-none text-xs sm:text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500 transition-colors"
                    />
                    <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-base text-gray-400 pointer-events-none" />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Limpiar búsqueda"
                        title="Limpiar búsqueda"
                        className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-200/70 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                      >
                        <HiX className="text-sm" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Banner de Lista de Compra Activa cuando estás en la pestaña Mi Lista */}
              {!isFocusMode && activeTab === 'trip' && activeTripItems.length > 0 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 sm:p-3 rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/50">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-syne text-[11px] font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200">
                        🛒 {tripState.label ? `Lista · ${tripState.label}` : 'Tu Lista de Compra'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-syne text-[10px] font-bold">
                        {tripBoughtCount}/{activeTripItems.length} listos
                      </span>
                      {tripRemainingEstimate > 0 && (
                        <span className="font-dm-sans text-xs font-bold text-gray-700 dark:text-gray-300">
                          · Est. restante ${tripRemainingEstimate.toLocaleString()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={handleOpenTripBuilder}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-white dark:bg-gray-900 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Editar selección
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusScope('trip');
                        setIsFocusMode(true);
                      }}
                      className="min-h-[36px] px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      ⚡ Abrir en Súper
                    </button>
                    <button
                      type="button"
                      onClick={handleClearTripList}
                      className="min-h-[36px] px-2.5 py-1 rounded-xl text-rose-600 dark:text-rose-300 hover:bg-rose-500/10 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                    >
                      Finalizar
                    </button>
                  </div>
                </div>
              )}

              {/* Indicador reactivo de búsqueda activa */}
              {trimmedSearch && (
                <div className="flex items-center justify-between gap-2 px-1 text-[11px] font-inter text-gray-500 dark:text-gray-400">
                  <span>
                    Mostrando <strong className="text-gray-900 dark:text-white">{quincenalList.length}</strong>{' '}
                    {quincenalList.length === 1 ? 'resultado' : 'resultados'} para &ldquo;{trimmedSearch}&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchTerm('')}
                    className="font-syne text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Limpiar filtro
                  </button>
                </div>
              )}
            </div>

            {/* ═══ CUERPO SCROLLABLE DE PRODUCTOS ═══ */}
            <div className="flex-1 min-h-0 overflow-y-auto py-2.5 space-y-2 pr-1 w-full touch-pan-y overscroll-contain scrollbar-thin">
              {quincenalList.length === 0 ? (
                <div className="p-6 sm:p-8 text-center bg-gray-50 dark:bg-gray-800/50 rounded-2xl text-gray-400 space-y-3 my-auto">
                  {trimmedSearch ? (
                    <>
                      <p className="font-dm-sans font-bold text-base text-gray-800 dark:text-gray-200">
                        Sin coincidencias para &ldquo;{trimmedSearch}&rdquo;
                      </p>
                      <p className="font-inter text-xs text-gray-500 dark:text-gray-400">
                        {activeTab !== 'all' && allTabsSearchMatches.length > 0
                          ? `Hay ${allTabsSearchMatches.length} coincidencia(s) en otras pestañas del catálogo.`
                          : 'Este producto aún no aparece en tu mandado.'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        {activeTab !== 'all' && allTabsSearchMatches.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveTab('all')}
                            className="min-h-[44px] px-4 py-2 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-gray-800 dark:text-white font-syne text-xs font-bold uppercase tracking-wider cursor-pointer transition-all"
                          >
                            Ver en Todos ({allTabsSearchMatches.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenCreate(trimmedSearch)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                        >
                          <HiOutlinePlus className="text-base" />
                          <span>Registrar &ldquo;{trimmedSearch}&rdquo;</span>
                        </button>
                      </div>
                    </>
                  ) : activeTab === 'trip' ? (
                    <>
                      <p className="font-dm-sans font-bold text-base text-gray-800 dark:text-gray-200">
                        Aún no has armado tu lista para esta compra
                      </p>
                      <p className="font-inter text-xs text-gray-500 dark:text-gray-400">
                        Elige qué productos pendientes vas a comprar antes de llegar al establecimiento.
                      </p>
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={handleOpenTripBuilder}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                        >
                          <HiOutlineClipboardList className="text-base" />
                          <span>Seleccionar de mis pendientes ({pendingCatalogItems.length})</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-dm-sans font-bold text-base text-gray-800 dark:text-gray-200">
                        No hay productos en esta vista de tu mandado
                      </p>
                      <p className="font-inter text-xs">Presiona &ldquo;+ Producto&rdquo; para registrar artículos.</p>
                    </>
                  )}
                </div>
              ) : isFocusMode ? (
                /* 🛒 MODO SÚPER: tarjetas amplias de toque rápido */
                quincenalList.map((item) => {
                  const qty = getItemQuantity(item);
                  const exhausted = isExhaustedStockQuantity(qty);
                  return (
                    <motion.div
                      key={item.id}
                      layout
                      onClick={() => toggleBought(item.id, item.bought)}
                      className={`flex items-center justify-between p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer select-none active:scale-[0.98] ${
                        item.bought
                          ? 'bg-gray-100/60 dark:bg-gray-800/40 border-gray-200/50 dark:border-gray-800 opacity-40 line-through'
                          : 'bg-white dark:bg-gray-800 border-emerald-300 dark:border-emerald-800 shadow-md hover:border-emerald-500'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0 flex-1 overflow-hidden">
                        <div className="text-3xl sm:text-4xl shrink-0">
                          {item.bought ? (
                            <HiOutlineCheckCircle className="text-emerald-500" />
                          ) : (
                            <div className="size-8 rounded-full border-2 border-emerald-500 flex items-center justify-center text-transparent hover:text-emerald-500 transition-all">
                              ✓
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="font-dm-sans font-bold text-base sm:text-lg text-gray-900 dark:text-white truncate">
                            {item.name}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 text-xs text-gray-500 dark:text-gray-400 truncate">
                            {qty && (
                              <span
                                className={`font-bold ${
                                  exhausted
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-blue-600 dark:text-blue-400'
                                }`}
                              >
                                {exhausted ? '⚠️ Agotado' : `Tengo: ${qty}`}
                              </span>
                            )}
                            {getCleanStoreLocation(item.location) && (
                              <span className="flex items-center gap-1 font-medium truncate">
                                📍 {getCleanStoreLocation(item.location)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-2">
                        {item.price !== null && (
                          <span className="font-syne font-bold text-sm text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700/80 px-2.5 py-1 rounded-xl">
                            ${item.price}
                          </span>
                        )}
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                /* 📋 MODO REGULAR CON CONTROLES DE EDICIÓN */
                quincenalList.map((item) => {
                  const qty = getItemQuantity(item);
                  const exhausted = isExhaustedStockQuantity(qty);
                  return (
                    <div
                      key={item.id}
                      className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-2xl border transition-all gap-2.5 w-full min-w-0 ${
                        item.bought
                          ? 'bg-gray-50/80 dark:bg-gray-800/40 border-gray-100 dark:border-gray-800 opacity-60'
                          : 'bg-white dark:bg-gray-800/90 border-gray-100 dark:border-gray-700 shadow-xs hover:border-gray-200 dark:hover:border-gray-600'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => toggleBought(item.id, item.bought)}
                          className="min-w-[40px] min-h-[40px] flex items-center justify-center text-2xl transition-transform active:scale-90 shrink-0 cursor-pointer rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700/60"
                          title={item.bought ? 'Marcar como pendiente' : 'Marcar como comprado'}
                          aria-label={item.bought ? `Marcar ${item.name} como pendiente` : `Marcar ${item.name} como comprado`}
                        >
                          {item.bought ? (
                            <HiOutlineCheckCircle className="text-emerald-500" />
                          ) : (
                            <MdOutlineCircle className="text-gray-300 dark:text-gray-600 hover:text-emerald-500" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 overflow-hidden">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`font-dm-sans font-bold text-sm sm:text-base break-words ${
                                item.bought ? 'line-through text-gray-400 dark:text-gray-500' : 'text-gray-900 dark:text-white'
                              }`}
                            >
                              {item.name}
                            </span>

                            {qty && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-syne font-bold uppercase tracking-wider shrink-0 ${
                                  exhausted
                                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                    : 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                                }`}
                              >
                                {exhausted ? '⚠️ Agotado' : `Tengo: ${qty}`}
                              </span>
                            )}

                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-syne font-bold uppercase tracking-wider shrink-0 ${
                                getItemCategory(item) === 'comida'
                                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300'
                                  : 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300'
                              }`}
                            >
                              {getItemCategory(item) === 'comida' ? '🍔 Comida' : '🛒 Insumos'}
                            </span>

                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-syne font-bold uppercase tracking-wider shrink-0 ${
                                getItemType(item) === 'semanal'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300'
                              }`}
                            >
                              {getItemType(item) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar'}
                            </span>
                          </div>

                          {getCleanStoreLocation(item.location) && (
                            <span className="font-inter text-xs text-gray-400 dark:text-gray-500 flex items-center gap-1 mt-0.5 truncate">
                              <HiOutlineLocationMarker className="text-xs shrink-0 text-emerald-500" />
                              <span className="truncate">{getCleanStoreLocation(item.location)}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 justify-end flex-wrap sm:flex-nowrap">
                        {!item.bought && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleSingleItemInTrip(item.id)}
                              className={`min-h-[38px] px-2.5 py-1 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1 shrink-0 cursor-pointer border ${
                                validTripIdSet.has(item.id)
                                  ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-gray-100 hover:bg-emerald-50 dark:bg-gray-800 dark:hover:bg-emerald-950/40 border-gray-200/70 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:text-emerald-700 dark:hover:text-emerald-300'
                              }`}
                              title={
                                validTripIdSet.has(item.id)
                                  ? 'Quitar de Mi Lista de compra activa'
                                  : 'Agregar a Mi Lista para comprar en esta vuelta'
                              }
                            >
                              <span>{validTripIdSet.has(item.id) ? '🛒 En lista' : '+ Lista'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleMarkAsAgotado(item.id)}
                              className="min-h-[38px] px-2.5 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                              title="Marcar producto como consumido/agotado para comprar en el mandado"
                            >
                              <span>⚠️ Agotado</span>
                            </button>
                          </>
                        )}

                        {item.price !== null && (
                          <span className="font-dm-sans font-bold text-xs text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700/80 px-2.5 py-1.5 rounded-xl shrink-0">
                            ${item.price.toLocaleString()}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setHistoryModalItem(item)}
                          className="min-w-[38px] min-h-[38px] p-2 text-gray-400 hover:text-sky-500 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-xl transition-all shrink-0 flex items-center justify-center cursor-pointer"
                          title="Ver historial de compras"
                          aria-label={`Ver historial de ${item.name}`}
                        >
                          <HiOutlineClock className="text-base" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEdit(item)}
                          className="min-w-[38px] min-h-[38px] p-2 text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all shrink-0 flex items-center justify-center cursor-pointer"
                          title="Editar producto"
                          aria-label={`Editar ${item.name}`}
                        >
                          <HiOutlinePencil className="text-base" />
                        </button>

                        <button
                          type="button"
                          onClick={() => deleteItem(item.id)}
                          className="min-w-[38px] min-h-[38px] p-2 text-red-500 dark:text-red-400 bg-red-500/10 dark:bg-red-500/20 hover:bg-red-500/20 dark:hover:bg-red-500/35 border border-red-500/20 dark:border-red-500/30 rounded-xl transition-all shrink-0 flex items-center justify-center cursor-pointer"
                          title="Eliminar del mandado"
                          aria-label={`Eliminar ${item.name}`}
                        >
                          <HiOutlineTrash className="text-base" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* ═══ PIE FIJO (SIEMPRE VISIBLE) ═══ */}
            <div className="shrink-0 pt-3 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full bg-white dark:bg-gray-900">
              <div className="text-xs font-inter text-gray-500 space-y-0.5 min-w-0">
                <div>
                  Presupuesto total:{' '}
                  <strong className="text-gray-900 dark:text-white font-dm-sans text-sm">
                    ${rawQuincenalList.reduce((acc, i) => acc + (i.price || 0), 0).toLocaleString()}
                  </strong>
                </div>
                <div className="truncate text-xs">
                  Comida:{' '}
                  <strong className="text-amber-600 dark:text-amber-400 font-dm-sans">
                    $
                    {rawQuincenalList
                      .filter((i) => getItemCategory(i) === 'comida')
                      .reduce((acc, i) => acc + (i.price || 0), 0)
                      .toLocaleString()}
                  </strong>{' '}
                  | Insumos:{' '}
                  <strong className="text-indigo-600 dark:text-indigo-400 font-dm-sans">
                    $
                    {rawQuincenalList
                      .filter((i) => getItemCategory(i) === 'insumos')
                      .reduce((acc, i) => acc + (i.price || 0), 0)
                      .toLocaleString()}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-2 justify-end shrink-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-6 py-2.5 bg-black dark:bg-white text-white dark:text-black font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all hover:scale-105 active:scale-95 text-center shrink-0 cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </motion.div>

          {/* ═══ SUB-MODAL DE 4 PARTES: NUEVO / EDITAR PRODUCTO ═══ */}
          <AnimatePresence>
            {showAddForm && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md cursor-pointer"
                onClick={(e) => {
                  if (e.target === e.currentTarget) closeAddModal();
                }}
              >
                <motion.form
                  onSubmit={handleAddItem}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  className="bg-white dark:bg-gray-900 rounded-[1.75rem] sm:rounded-[2rem] max-h-[90vh] max-w-lg w-full border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden cursor-default"
                >
                  {/* 2. Cabecera fija */}
                  <div className="shrink-0 flex items-center justify-between gap-3 p-4 sm:p-6 border-b border-gray-100 dark:border-gray-800">
                    <div className="min-w-0">
                      <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                        {editingId ? 'Modo Edición' : 'Catálogo de Mandado'}
                      </span>
                      <h3 className="font-dm-sans text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">
                        {editingId ? '✏️ Editar Producto' : '✨ Nuevo Producto'}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={closeAddModal}
                      aria-label="Cerrar formulario de producto"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0 cursor-pointer"
                    >
                      <HiX className="text-xl" />
                    </button>
                  </div>

                  {/* 3. Cuerpo scrollable */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-4 overscroll-contain">
                    <div className="space-y-1.5">
                      <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                        Nombre del Producto *
                      </label>
                      <input
                        type="text"
                        required
                        autoFocus
                        placeholder="Claras de Huevo San Juan, Leche..."
                        value={inputName}
                        onChange={(e) => setInputName(e.target.value)}
                        className="w-full px-4 min-h-[48px] py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                      />

                      {/* Detector en vivo de duplicados */}
                      {liveDuplicateMatches.length > 0 && (
                        <div className="mt-2 p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/50 space-y-2">
                          <div className="flex items-center gap-1.5 font-syne text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                            <HiOutlineExclamation className="text-sm shrink-0" />
                            <span>Ya registrado en tu mandado:</span>
                          </div>
                          <div className="space-y-1.5">
                            {liveDuplicateMatches.map((match) => (
                              <div
                                key={match.id}
                                className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/80 dark:bg-gray-900/70 border border-amber-200/50 dark:border-amber-800/40"
                              >
                                <div className="min-w-0 flex-1">
                                  <p className="font-dm-sans font-bold text-xs text-gray-900 dark:text-white truncate">
                                    {match.name}
                                  </p>
                                  <p className="font-inter text-[11px] text-gray-500 dark:text-gray-400 truncate">
                                    {match.bought ? '✓ Comprado' : '⏳ Pendiente'}
                                    {getCleanStoreLocation(match.location)
                                      ? ` · ${getCleanStoreLocation(match.location)}`
                                      : ''}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {match.bought && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowAddForm(false);
                                        toggleBought(match.id, match.bought);
                                      }}
                                      className="min-h-[36px] px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                    >
                                      Pedir
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(match)}
                                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                                  >
                                    Editar
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          {editingId ? 'Stock actual' : 'Cantidad / Unidad'}
                        </label>
                        <input
                          type="text"
                          placeholder="1 Litro, 500g, 2 paq"
                          value={inputQuantity}
                          onChange={(e) => setInputQuantity(e.target.value)}
                          className="w-full px-3.5 min-h-[48px] py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-1">
                          <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
                            Precio ($)
                          </label>
                          {inputPrice && inputType === 'semanal' && (
                            <span className="font-syne text-[9px] font-bold text-emerald-600 dark:text-emerald-400 truncate">
                              ×4: ${(parseFloat(inputPrice) * 4 || 0).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <input
                          type="number"
                          step="0.5"
                          placeholder="65.00"
                          value={inputPrice}
                          onChange={(e) => setInputPrice(e.target.value)}
                          className="w-full px-3.5 min-h-[48px] py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-sm font-dm-sans font-bold text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Categoría *
                        </label>
                        <CustomSelect
                          searchable={false}
                          value={inputCategory}
                          onChange={(val) => setInputCategory(val as any)}
                          options={[
                            { value: 'comida', label: '🍔 Comida & Despensa' },
                            { value: 'insumos', label: '🛒 Insumos & Limpieza' },
                          ]}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Tipo de Compra *
                        </label>
                        <CustomSelect
                          searchable={false}
                          value={inputType}
                          onChange={(val) => setInputType(val as any)}
                          options={[
                            { value: 'semanal', label: '🥗 Semanal (Recurrente)' },
                            { value: 'ocasional', label: '📦 Hasta Agotar (Ocasional)' },
                          ]}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                        Tienda / Pasillo
                      </label>
                      <input
                        type="text"
                        placeholder="Walmart, Costco, HEB, Frutería..."
                        value={inputLocation}
                        onChange={(e) => setInputLocation(e.target.value)}
                        className="w-full px-4 min-h-[48px] py-2.5 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                      />
                      {frequentStores.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {frequentStores.map((store) => (
                            <button
                              key={store}
                              type="button"
                              onClick={() => setInputLocation(store)}
                              className={`min-h-[36px] px-3 py-1 rounded-lg font-syne text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                                normalizeMandadoText(inputLocation) === normalizeMandadoText(store)
                                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-gray-100 dark:bg-gray-800 border-gray-200/70 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-emerald-500/40'
                              }`}
                            >
                              {store}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4. Pie fijo */}
                  <div className="shrink-0 flex gap-3 p-4 sm:p-6 border-t border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/60">
                    <button
                      type="button"
                      disabled={savingForm}
                      onClick={closeAddModal}
                      className="cursor-pointer min-h-[48px] px-5 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingForm}
                      className="cursor-pointer flex-1 min-h-[48px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {editingId ? <HiOutlinePencil className="text-base" /> : <HiOutlinePlus className="text-base" />}
                      <span>{savingForm ? 'Guardando...' : editingId ? 'Guardar Cambios' : 'Guardar'}</span>
                    </button>
                  </div>
                </motion.form>
              </div>
            )}
          </AnimatePresence>


          {/* ═══ SUB-MODAL: HISTORIAL DE COMPRA ═══ */}
          <AnimatePresence>
            {historyModalItem && (
              <div
                className="fixed inset-0 z-[100000] flex items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-md cursor-pointer"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setHistoryModalItem(null);
                }}
              >
                <motion.div
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  className="bg-white dark:bg-gray-900 rounded-3xl p-6 sm:p-8 max-h-[85vh] overflow-y-auto max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl space-y-6 my-auto cursor-default"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 bg-sky-50 dark:bg-sky-950/50 text-sky-500 rounded-2xl shrink-0">
                        <HiOutlineClock className="text-xl" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-dm-sans text-xl font-bold text-gray-900 dark:text-white leading-tight">
                          Historial de Compra
                        </h3>
                        <p className="font-inter text-xs text-gray-400 truncate">{historyModalItem.name}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHistoryModalItem(null)}
                      aria-label="Cerrar historial"
                      className="min-w-[40px] min-h-[40px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all cursor-pointer flex items-center justify-center"
                    >
                      <HiX className="text-lg" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div className="p-4 bg-gray-50 dark:bg-gray-800/60 rounded-2xl border border-gray-100 dark:border-gray-700/60 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-syne font-bold uppercase tracking-wider text-gray-400">
                          Estado Actual:
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full font-syne text-[10px] font-bold uppercase tracking-wider ${
                            historyModalItem.bought
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {historyModalItem.bought ? '✓ Comprado' : '⏳ Pendiente'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between text-xs">
                        <span className="font-syne font-bold uppercase tracking-wider text-gray-400">
                          Categoría & Tipo:
                        </span>
                        <span className="font-dm-sans font-medium text-gray-700 dark:text-gray-200">
                          {getItemCategory(historyModalItem) === 'comida' ? '🍔 Comida' : '🛒 Insumos'} •{' '}
                          {getItemType(historyModalItem) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar'}
                        </span>
                      </div>

                      {historyModalItem.price !== null && (
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-syne font-bold uppercase tracking-wider text-gray-400">
                            Precio Registrado:
                          </span>
                          <span className="font-dm-sans font-bold text-gray-900 dark:text-white">
                            ${historyModalItem.price.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                        Fechas Registradas (
                        {(() => {
                          const historyList: string[] = [];
                          if (Array.isArray(historyModalItem.purchase_history)) {
                            historyList.push(...historyModalItem.purchase_history);
                          }
                          if (historyModalItem.updated_at && !historyList.includes(historyModalItem.updated_at)) {
                            historyList.push(historyModalItem.updated_at);
                          }
                          if (historyModalItem.created_at && !historyList.includes(historyModalItem.created_at)) {
                            historyList.push(historyModalItem.created_at);
                          }
                          return historyList.length;
                        })()}
                        )
                      </h4>

                      {(() => {
                        const historyList: string[] = [];
                        if (Array.isArray(historyModalItem.purchase_history)) {
                          historyList.push(...historyModalItem.purchase_history);
                        }
                        if (historyModalItem.updated_at && !historyList.includes(historyModalItem.updated_at)) {
                          historyList.push(historyModalItem.updated_at);
                        }
                        if (historyModalItem.created_at && !historyList.includes(historyModalItem.created_at)) {
                          historyList.push(historyModalItem.created_at);
                        }

                        const sorted = historyList
                          .filter(Boolean)
                          .sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

                        if (sorted.length === 0) {
                          return (
                            <div className="p-4 text-center text-xs text-gray-400 font-inter bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                              Aún no se registran fechas de compra para este producto.
                            </div>
                          );
                        }

                        return (
                          <div className="space-y-2 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
                            {sorted.map((dateStr, idx) => {
                              const dateObj = new Date(dateStr);
                              const formattedDate = !isNaN(dateObj.getTime())
                                ? dateObj.toLocaleDateString('es-MX', {
                                    weekday: 'short',
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : dateStr;

                              return (
                                <div
                                  key={idx}
                                  className="flex items-center justify-between p-3 bg-white dark:bg-gray-800/80 rounded-xl border border-gray-100 dark:border-gray-700/60 shadow-2xs"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                                    <span className="font-dm-sans text-xs font-medium text-gray-800 dark:text-gray-200 truncate capitalize">
                                      {formattedDate}
                                    </span>
                                  </div>
                                  {idx === 0 && (
                                    <span className="px-2 py-0.5 rounded-full text-[8px] font-syne font-bold uppercase tracking-wider bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                                      Última compra
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-gray-800">
                    <button
                      type="button"
                      onClick={() => setHistoryModalItem(null)}
                      className="w-full min-h-[44px] py-3 bg-black dark:bg-white text-white dark:text-black rounded-xl font-syne text-xs font-bold uppercase tracking-wider transition-all hover:scale-105 active:scale-95 text-center shadow-md cursor-pointer"
                    >
                      Entendido
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>


          {/* ═══ MODAL: TACHAR COMPRA EN TIENDA (MODO SÚPER) ═══ */}
          <AnimatePresence>
            {buyingItem && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-md cursor-pointer"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setBuyingItem(null);
                }}
              >
                <motion.div
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.92, y: 30 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.92, y: 30 }}
                  className="bg-white dark:bg-gray-900 rounded-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 max-h-[90vh] overflow-y-auto max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl space-y-5 my-auto cursor-default"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-2xl shrink-0">
                        <HiOutlineCheckCircle className="text-2xl" />
                      </div>
                      <div className="min-w-0">
                        <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                          Tachar como Comprado
                        </span>
                        <h3 className="font-dm-sans text-xl sm:text-2xl font-bold text-gray-900 dark:text-white leading-tight truncate">
                          {buyingItem.name}
                        </h3>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBuyingItem(null)}
                      aria-label="Cerrar confirmación de compra"
                      className="min-w-[40px] min-h-[40px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all shrink-0 cursor-pointer flex items-center justify-center"
                    >
                      <HiX className="text-xl" />
                    </button>
                  </div>

                  <form onSubmit={handleConfirmPurchase} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
                          ¿Cuánto estás gastando? ($ opcional)
                        </label>
                        {buyingItem.price !== null && (
                          <button
                            type="button"
                            onClick={() => setSpentAmount(String(buyingItem.price))}
                            className="min-h-[28px] px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-gray-500 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 font-inter text-[10px] font-semibold transition-all cursor-pointer"
                            title="Usar último precio registrado"
                          >
                            Último: ${buyingItem.price}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 font-dm-sans font-bold text-lg text-gray-400 pointer-events-none">
                          $
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          autoFocus
                          placeholder="Vacío si no tienes el precio"
                          value={spentAmount}
                          onChange={(e) => setSpentAmount(e.target.value)}
                          className="w-full pl-9 pr-28 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-dm-sans text-base sm:text-lg font-bold text-gray-900 dark:text-white placeholder:font-inter placeholder:font-normal placeholder:text-xs placeholder-gray-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                        />
                        {spentAmount !== '' && (
                          <button
                            type="button"
                            onClick={() => setSpentAmount('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] px-2.5 py-1 rounded-xl bg-gray-200/80 hover:bg-gray-300/80 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-syne text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
                            title="Dejar sin precio cuando no conservas el ticket"
                          >
                            Sin precio
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
                        ¿Cuánto compraste?
                        {sanitizePurchaseQuantity(getItemQuantity(buyingItem))
                          ? ` (tenías ${sanitizePurchaseQuantity(getItemQuantity(buyingItem))})`
                          : ''}
                      </label>
                      <input
                        type="text"
                        placeholder="1 kg, 2 paquetes, 500g, 1 litro..."
                        value={spentQuantity}
                        onChange={(e) => setSpentQuantity(e.target.value)}
                        className="w-full px-4 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-inter text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500 transition-all"
                      />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {['1 pza', '2 pzas', '1 kg', '1/2 kg', '1 paq', '2 paq', '1 litro'].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => setSpentQuantity(chip)}
                            className="min-h-[36px] px-3 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 dark:hover:text-emerald-400 text-gray-600 dark:text-gray-300 rounded-xl font-syne text-[10px] font-bold transition-all border border-gray-200/50 dark:border-gray-700/50 cursor-pointer"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        onClick={() => setBuyingItem(null)}
                        className="w-full sm:w-auto min-h-[48px] px-5 py-3 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-all text-center order-2 sm:order-1 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="flex-1 min-h-[48px] px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 order-1 sm:order-2 cursor-pointer"
                      >
                        <HiOutlineCheckCircle className="text-xl" />
                        <span>Confirmar Compra</span>
                      </button>
                    </div>
                  </form>
                </motion.div>
              </div>
            )}
          </AnimatePresence>


          {/* ═══ MODAL: STOCK ACTUAL AL DESMARCAR ═══ */}
          <AnimatePresence>
            {stockItem && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setStockItem(null);
                }}
              >
                <motion.form
                  onSubmit={handleConfirmStock}
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.94, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.94, y: 20 }}
                  className="bg-white dark:bg-gray-900 rounded-[2rem] max-h-[90vh] max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden cursor-default"
                >
                  <div className="shrink-0 flex items-center justify-between p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800">
                    <div className="min-w-0">
                      <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 block">
                        Volver a pendientes
                      </span>
                      <h3 className="font-dm-sans text-xl font-bold text-gray-900 dark:text-white truncate">
                        {stockItem.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStockItem(null)}
                      aria-label="Cerrar captura de stock"
                      className="cursor-pointer min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0"
                    >
                      <HiX className="text-xl" />
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-3">
                    <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                      ¿Cuánto tienes actualmente?
                    </label>
                    <input
                      type="text"
                      autoFocus
                      placeholder="1, 2 litros, medio paquete..."
                      value={stockValue}
                      onChange={(e) => setStockValue(e.target.value)}
                      className="w-full px-4 py-3 min-h-[48px] bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-inter text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                    />
                    <div className="flex flex-wrap gap-2">
                      {['0', '1', '2', '3', 'Poco'].map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setStockValue(chip)}
                          className="cursor-pointer min-h-[40px] px-3.5 bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-gray-600 dark:text-gray-300 rounded-xl font-syne text-xs font-bold border border-gray-200/50 dark:border-gray-700/50"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="shrink-0 flex gap-3 p-5 sm:p-6 border-t border-gray-100 dark:border-gray-800">
                    <button
                      type="button"
                      onClick={() => setStockItem(null)}
                      className="cursor-pointer min-h-[48px] px-5 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="cursor-pointer flex-1 min-h-[48px] bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl"
                    >
                      Guardar
                    </button>
                  </div>
                </motion.form>
              </div>
            )}
          </AnimatePresence>

          {/* ═══ SUB-MODAL DE 4 PARTES: ARMAR LISTA DE COMPRA (PRE-SÚPER) ═══ */}
          <AnimatePresence>
            {showTripBuilder && (
              <div
                className="fixed inset-0 z-[100001] flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md cursor-pointer"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setShowTripBuilder(false);
                }}
              >
                <motion.div
                  onClick={(e) => e.stopPropagation()}
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  className="bg-white dark:bg-gray-900 rounded-[1.75rem] sm:rounded-[2rem] max-h-[90vh] max-w-2xl w-full border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden cursor-default"
                >
                  {/* 2. Cabecera fija */}
                  <div className="shrink-0 flex items-center justify-between gap-3 p-4 sm:p-6 border-b border-gray-100 dark:border-gray-800">
                    <div className="min-w-0">
                      <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                        Preparar compra antes de ir a tienda
                      </span>
                      <h3 className="font-dm-sans text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">
                        🛒 Armar Lista de Compra
                      </h3>
                      <p className="font-inter text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                        Selecciona de tus {pendingCatalogItems.length} pendientes lo que sí comprarás en esta vuelta.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowTripBuilder(false)}
                      aria-label="Cerrar constructor de lista de compra"
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0 cursor-pointer"
                    >
                      <HiX className="text-xl" />
                    </button>
                  </div>

                  {/* 3. Cuerpo central scrollable */}
                  <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3.5 overscroll-contain">
                    {/* Etiqueta opcional de tienda / salida */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="Tienda o nota opcional (Walmart, Costco, Súper...)"
                        value={draftTripLabel}
                        onChange={(e) => setDraftTripLabel(e.target.value)}
                        className="w-full px-4 min-h-[44px] py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-xs sm:text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                      />

                      <div className="relative">
                        <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-base pointer-events-none" />
                        <input
                          type="text"
                          placeholder="Filtrar productos pendientes..."
                          value={builderSearch}
                          onChange={(e) => setBuilderSearch(e.target.value)}
                          className="w-full pl-10 pr-10 min-h-[44px] py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-xs sm:text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                        />
                        {builderSearch && (
                          <button
                            type="button"
                            onClick={() => setBuilderSearch('')}
                            aria-label="Limpiar búsqueda de pendientes"
                            className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                          >
                            <HiX className="text-sm" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Chips de filtro rápido por agotados / tiendas + seleccionar visibles */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 scrollbar-none">
                        <button
                          type="button"
                          onClick={() => setBuilderFilter('all')}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
                            builderFilter === 'all'
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                              : 'bg-gray-100 dark:bg-gray-800 border-gray-200/70 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                          }`}
                        >
                          Todos ({pendingCatalogItems.length})
                        </button>

                        {pendingStoresSummary.agotadosCount > 0 && (
                          <button
                            type="button"
                            onClick={() => setBuilderFilter('__agotado__')}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
                              builderFilter === '__agotado__'
                                ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            ⚠️ Agotados ({pendingStoresSummary.agotadosCount})
                          </button>
                        )}

                        {pendingStoresSummary.stores.map((s) => (
                          <button
                            key={s.store}
                            type="button"
                            onClick={() => {
                              setBuilderFilter(s.store);
                              if (!draftTripLabel.trim()) setDraftTripLabel(s.store);
                            }}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
                              normalizeMandadoText(builderFilter) === normalizeMandadoText(s.store)
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-gray-100 dark:bg-gray-800 border-gray-200/70 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            📍 {s.store} ({s.count})
                          </button>
                        ))}
                      </div>

                      {visibleBuilderItems.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleSelectAllVisibleInBuilder}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer"
                        >
                          {allVisibleSelected ? 'Quitar visibles' : `Marcar visibles (${visibleBuilderItems.length})`}
                        </button>
                      )}
                    </div>

                    {/* Listado de pendientes seleccionables */}
                    {pendingCatalogItems.length === 0 ? (
                      <div className="p-6 text-center rounded-2xl bg-gray-50 dark:bg-gray-800/50 space-y-1.5">
                        <p className="font-dm-sans font-bold text-sm text-gray-800 dark:text-gray-200">
                          No tienes productos pendientes por comprar
                        </p>
                        <p className="font-inter text-xs text-gray-500 dark:text-gray-400">
                          Cuando desmarques artículos o renueves tu semana aparecerán aquí para armar tu lista.
                        </p>
                      </div>
                    ) : visibleBuilderItems.length === 0 ? (
                      <div className="p-6 text-center rounded-2xl bg-gray-50 dark:bg-gray-800/50 space-y-2">
                        <p className="font-dm-sans font-bold text-sm text-gray-800 dark:text-gray-200">
                          Sin pendientes que coincidan con este filtro
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setBuilderSearch('');
                            setBuilderFilter('all');
                          }}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-gray-800 dark:text-white font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Ver todos los pendientes
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {visibleBuilderItems.map((item) => {
                          const selected = draftSet.has(item.id);
                          const qty = getItemQuantity(item);
                          const exhausted = isExhaustedStockQuantity(qty);
                          const store = getCleanStoreLocation(item.location);

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => toggleDraftTripId(item.id)}
                              className={`w-full min-h-[54px] p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                                selected
                                  ? 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-500/60 dark:border-emerald-500/50 shadow-xs'
                                  : 'bg-white dark:bg-gray-800/80 border-gray-100 dark:border-gray-700/80 hover:border-emerald-300 dark:hover:border-emerald-700'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <span
                                  className={`size-6 rounded-lg flex items-center justify-center shrink-0 border transition-all ${
                                    selected
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'bg-gray-50 dark:bg-gray-900 border-gray-300 dark:border-gray-600 text-transparent'
                                  }`}
                                >
                                  <HiOutlineCheck className="text-sm" />
                                </span>

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-dm-sans font-bold text-sm text-gray-900 dark:text-white truncate">
                                      {item.name}
                                    </span>
                                    {qty && (
                                      <span
                                        className={`px-2 py-0.5 rounded-full text-[9px] font-syne font-bold uppercase tracking-wider shrink-0 ${
                                          exhausted
                                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                            : 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300'
                                        }`}
                                      >
                                        {exhausted ? '⚠️ Agotado' : `Tengo: ${qty}`}
                                      </span>
                                    )}
                                  </div>
                                  {store && (
                                    <span className="font-inter text-[11px] text-gray-500 dark:text-gray-400 block truncate mt-0.5">
                                      📍 {store}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {item.price !== null && (
                                <span className="font-syne font-bold text-xs text-gray-700 dark:text-gray-200 bg-gray-100 dark:bg-gray-700/80 px-2.5 py-1 rounded-xl shrink-0">
                                  ${item.price.toLocaleString()}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* 4. Pie fijo */}
                  <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-6 border-t border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/60">
                    <div className="flex items-center justify-between sm:justify-start gap-2.5 text-xs font-inter text-gray-600 dark:text-gray-300">
                      <span>
                        <strong className="font-dm-sans text-sm text-gray-900 dark:text-white">
                          {draftTripIds.length}
                        </strong>{' '}
                        {draftTripIds.length === 1 ? 'producto seleccionado' : 'productos seleccionados'}
                        {draftEstimatedTotal > 0 ? ` · ~$${draftEstimatedTotal.toLocaleString()}` : ''}
                      </span>
                      {draftTripIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setDraftTripIds([])}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                        >
                          Vaciar
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 justify-end">
                      <button
                        type="button"
                        onClick={() => setShowTripBuilder(false)}
                        className="cursor-pointer min-h-[48px] px-4 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-all"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveTripBuilder}
                        className="cursor-pointer min-h-[48px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl shadow-md transition-all flex items-center justify-center gap-1.5"
                      >
                        <HiOutlineClipboardList className="text-base" />
                        <span>Guardar Lista ({draftTripIds.length})</span>
                      </button>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </div>
      </AnimatePresence>
      <MandadoScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        onApplied={handleScannerApplied}
      />
    </>,
    document.body
  );
}
