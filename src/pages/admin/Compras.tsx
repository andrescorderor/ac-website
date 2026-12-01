import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { supabase } from '@/lib/supabase';
import { invalidateCache } from '@/lib/cache';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineCheckCircle,
  HiOutlineLocationMarker,
  HiOutlineTag,
  HiOutlineSearch,
  HiOutlineCamera,
  HiOutlinePencil,
  HiX,
} from 'react-icons/hi';
import { MdOutlineCircle } from 'react-icons/md';
import { useToast } from '@/components/common/ToastContext';
import CustomSelect from '@/components/common/CustomSelect';
import MandadoModal from '@/components/admin/MandadoModal';
import MandadoScannerModal from '@/components/admin/MandadoScannerModal';
import { useAccessibleModal } from '@/components/common/modals/Modal';
import { togglePinItem, isItemPinned } from '@/lib/pinned';
import { moveToTrash } from '@/lib/trash';
import { matchesMultiTokenSearch, scoreMandadoMatch } from '@/lib/mandadoSearch';
import {
  WorkspaceHeader,
  MetricStrip,
  MetricItem,
  FilterToolbar,
  StatusPill,
  EmptyState,
} from '@/components/admin/ui/WorkspacePrimitives';
import { useSearchParams } from 'react-router-dom';

type ShoppingItem = {
  id: string;
  name: string;
  location: string | null;
  price: number | null;
  priority: 'Baja' | 'Media' | 'Alta';
  type?: 'semanal' | 'quincenal' | 'ocasional';
  category?: string | null;
  bought: boolean;
};

type ItemFormState = {
  name: string;
  location: string;
  price: string;
  priority: 'Baja' | 'Media' | 'Alta';
  type: 'semanal' | 'ocasional';
};

const EMPTY_FORM: ItemFormState = {
  name: '',
  location: '',
  price: '',
  priority: 'Media',
  type: 'ocasional',
};

function invalidateComprasCaches() {
  invalidateCache('dashboard');
  invalidateCache('search_global');
  invalidateCache('ai_db_snapshot');
}

export default function Compras() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'bought'>('pending');
  const [searchTerm, setSearchTerm] = useState(searchParams.get('search') || '');
  const [formState, setFormState] = useState<ItemFormState>(EMPTY_FORM);
  const [showQuincenaModal, setShowQuincenaModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);

  const formModalRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const closeFormModal = () => {
    if (submitting) return;
    setShowAddForm(false);
    setEditingItem(null);
    setFormState(EMPTY_FORM);
  };

  useAccessibleModal(showAddForm, closeFormModal, formModalRef);

  useEffect(() => {
    const queryParam = searchParams.get('search');
    if (queryParam !== null) {
      setSearchTerm(queryParam);
      if (queryParam) setFilter('all');
    }
  }, [searchParams]);

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async () => {
    const { data, error } = await supabase
      .from('shopping_list')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) toast.error('Error al cargar lista de compras: ' + error.message);
    else if (data) setItems(data);
    setLoading(false);
  };

  useEffect(() => {
    if (searchParams.get('quincena') === 'true' || searchParams.get('mandado') === 'true') {
      setShowQuincenaModal(true);
    }
    if (searchParams.get('scan') === '1') {
      setShowScannerModal(true);
      const next = new URLSearchParams(searchParams);
      next.delete('scan');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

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

  const openCreateModal = () => {
    setEditingItem(null);
    setFormState(EMPTY_FORM);
    setShowAddForm(true);
  };

  const openEditModal = (item: ShoppingItem) => {
    setEditingItem(item);
    setFormState({
      name: item.name,
      location: item.location || '',
      price: item.price !== null && item.price !== undefined ? String(item.price) : '',
      priority: item.priority || 'Media',
      type: 'ocasional',
    });
    setShowAddForm(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (!formState.name.trim()) {
      toast.error('El nombre del artículo es obligatorio');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        user_id: user.id,
        name: formState.name.trim(),
        location: formState.location.trim() || null,
        price: formState.price ? parseFloat(formState.price) : null,
        priority: formState.priority,
        bought: editingItem ? editingItem.bought : false,
      };

      if (editingItem) {
        const { error } = await supabase.from('shopping_list').update(payload).eq('id', editingItem.id);
        if (error) throw error;

        setItems((prev) => prev.map((i) => (i.id === editingItem.id ? { ...i, ...payload } : i)));
        invalidateComprasCaches();
        setShowAddForm(false);
        setEditingItem(null);
        setFormState(EMPTY_FORM);
        toast.success('Artículo actualizado correctamente ✨');
        return;
      }

      const { data, error } = await supabase.from('shopping_list').insert([payload]).select();
      if (error) throw error;

      if (data) {
        setItems((prev) => [data[0], ...prev]);
        invalidateComprasCaches();
        setFormState(EMPTY_FORM);
        setShowAddForm(false);
        toast.success('Artículo agregado a la lista de compras');
      }
    } catch (err: any) {
      toast.error('Error al guardar artículo: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleBought = async (id: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase.from('shopping_list').update({ bought: !currentStatus }).eq('id', id);
      if (error) throw error;

      setItems((prev) => prev.map((i) => (i.id === id ? { ...i, bought: !currentStatus } : i)));
      invalidateComprasCaches();
      toast.info(!currentStatus ? 'Artículo comprado 🛒' : 'Artículo marcado como pendiente');
    } catch (err: any) {
      toast.error('Error al actualizar estado: ' + err.message);
    }
  };

  const deleteItem = async (id: string) => {
    const itemToDelete = items.find((i) => i.id === id);
    if (!itemToDelete) return;

    try {
      const { error } = await supabase.from('shopping_list').delete().eq('id', id);
      if (error) throw error;

      setItems((prev) => prev.filter((i) => i.id !== id));
      invalidateComprasCaches();
      moveToTrash({
        table: 'shopping_list',
        entityLabel: 'Compra',
        title: itemToDelete.name,
        subtitle: itemToDelete.location || 'Lista de Compras',
        payload: { ...itemToDelete },
      });

      toast.undoable('Artículo movido a Papelera', async () => {
        try {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          if (!user) return;
          const { id: _, created_at: __, ...rest } = itemToDelete as any;
          const { error: restoreErr } = await supabase.from('shopping_list').insert([
            {
              id: itemToDelete.id,
              user_id: user.id,
              ...rest,
            },
          ]);
          if (restoreErr) throw restoreErr;
          await fetchItems();
          invalidateComprasCaches();
          toast.success('Artículo restaurado ↩️');
        } catch (err: any) {
          toast.error('Error al restaurar artículo: ' + err.message);
        }
      });
    } catch (err: any) {
      toast.error('Error al eliminar: ' + err.message);
    }
  };

  const quincenalList = useMemo(() => items.filter(isMandadoItem), [items]);
  const generalList = useMemo(() => items.filter((i) => !isMandadoItem(i)), [items]);

  const trimmedSearch = searchTerm.trim();

  const filteredItems = useMemo(() => {
    const list = generalList.filter((i) => {
      const matchesFilter = filter === 'all' ? true : filter === 'pending' ? !i.bought : i.bought;
      if (!matchesFilter) return false;
      if (!trimmedSearch) return true;
      return matchesMultiTokenSearch(`${i.name} ${i.location || ''} ${i.priority}`, trimmedSearch);
    });

    if (!trimmedSearch) return list;

    return [...list].sort((a, b) => scoreMandadoMatch(trimmedSearch, b.name) - scoreMandadoMatch(trimmedSearch, a.name));
  }, [generalList, filter, trimmedSearch]);

  const pendingGeneral = generalList.filter((i) => !i.bought);
  const boughtGeneral = generalList.filter((i) => i.bought);
  const pendingMandadoCount = quincenalList.filter((i) => !i.bought).length;
  const pendingGeneralBudget = pendingGeneral.reduce((acc, i) => acc + (i.price || 0), 0);

  const getPriorityTone = (p: string): 'danger' | 'warning' | 'neutral' => {
    if (p === 'Alta') return 'danger';
    if (p === 'Media') return 'warning';
    return 'neutral';
  };

  if (loading) {
    return (
      <div className="space-y-6 pb-16">
        <div className="flex justify-between items-end">
          <div className="space-y-2.5">
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-9 w-52" />
          </div>
          <div className="skeleton h-11 w-40 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-36 rounded-2xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <WorkspaceHeader
        eyebrow="SUMINISTROS & DESPENSA"
        title="Lista de Compras"
        description="Gestiona tus compras generales puntuales y accede al control de tu mandado semanal y escáner de tickets."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowScannerModal(true)}
              className="px-3.5 min-h-[44px] py-2 bg-white dark:bg-[#111827] hover:bg-sky-50 dark:hover:bg-sky-950/30 border border-sky-500/30 text-sky-700 dark:text-sky-300 font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              title="Escanea una foto para completar o agregar artículos a tu Mandado"
            >
              <HiOutlineCamera className="text-base" />
              <span>Escanear</span>
            </button>

            <button
              type="button"
              onClick={() => setShowQuincenaModal(true)}
              className="px-3.5 min-h-[44px] py-2 bg-white dark:bg-[#111827] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              title="Abre tu listado de mandado semanal de dieta e insumos"
            >
              <span>🥗 Mandado</span>
              <span className="px-2 py-0.5 bg-emerald-500/15 rounded-full text-[10px] font-bold">
                {pendingMandadoCount}
              </span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 min-h-[44px] py-2 bg-[#315efb] hover:bg-[#254edb] text-white text-sm font-semibold rounded-xl active:scale-[0.98] transition-all flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <HiOutlinePlus className="text-base" />
              <span>Agregar Artículo</span>
            </button>
          </div>
        }
      />

      <MetricStrip>
        <MetricItem
          label="Por comprar"
          value={pendingGeneral.length}
          detail="Compras generales pendientes"
        />
        <MetricItem
          label="Comprados"
          value={boughtGeneral.length}
          detail={`De ${generalList.length} totales`}
        />
        <MetricItem
          label="Mandado por surtir"
          value={pendingMandadoCount}
          detail={`De ${quincenalList.length} en despensa`}
        />
        <MetricItem
          label="Presupuesto pendiente"
          value={`$${pendingGeneralBudget.toLocaleString()}`}
          detail="Estimado general"
        />
      </MetricStrip>

      <FilterToolbar count={`${filteredItems.length} artículo${filteredItems.length !== 1 ? 's' : ''}`}>
        <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Buscar artículo, tienda o prioridad..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Buscar compra general"
            className="w-full pl-10 pr-10 min-h-[44px] py-2 bg-[var(--admin-surface)] border border-[var(--admin-line)] rounded-xl outline-none focus:border-[var(--admin-accent)] font-inter text-sm text-[var(--admin-ink)] placeholder-gray-400 transition-colors"
          />
          <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-lg pointer-events-none" />
          {searchTerm && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                searchInputRef.current?.focus();
              }}
              aria-label="Limpiar búsqueda"
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer"
            >
              <HiX className="text-sm" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'pending', label: `Por Comprar (${pendingGeneral.length})` },
            { id: 'bought', label: `Comprados (${boughtGeneral.length})` },
            { id: 'all', label: `Todos (${generalList.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as 'all' | 'pending' | 'bought')}
              className={`px-3.5 min-h-[44px] py-2 rounded-xl text-xs font-syne font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                filter === tab.id
                  ? 'bg-[var(--admin-ink)] text-[var(--admin-surface)] border-transparent shadow-xs'
                  : 'bg-[var(--admin-surface)] text-gray-600 dark:text-gray-300 border-[var(--admin-line)] hover:border-gray-300 dark:hover:border-gray-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </FilterToolbar>

      {/* Modales de Mandado & Escáner */}
      <MandadoModal
        isOpen={showQuincenaModal}
        onClose={() => {
          setShowQuincenaModal(false);
          fetchItems();
        }}
      />

      <MandadoScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        onApplied={fetchItems}
      />

      {/* Modal Agregar / Editar Artículo (4 Partes) */}
      {createPortal(
        <AnimatePresence>
          {showAddForm && (
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-black/60 backdrop-blur-sm cursor-pointer"
              onClick={(e) => {
                if (e.target === e.currentTarget) closeFormModal();
              }}
            >
              <motion.div
                ref={formModalRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby="compra-modal-title"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="bg-white dark:bg-gray-900 rounded-[2rem] max-h-[90vh] flex flex-col max-w-2xl w-full border border-gray-100 dark:border-gray-800 shadow-2xl my-8 cursor-default overflow-hidden outline-none"
              >
                <div className="flex items-center justify-between p-5 sm:p-7 pb-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
                  <div className="min-w-0">
                    <h2
                      id="compra-modal-title"
                      className="font-dm-sans text-xl sm:text-2xl font-bold text-gray-900 dark:text-white truncate"
                    >
                      {editingItem ? 'Editar Artículo' : 'Agregar Artículo a la Lista'}
                    </h2>
                    <p className="font-inter text-xs text-gray-400">
                      Registra artículos puntuales con tienda estimada y prioridad.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeFormModal}
                    aria-label="Cerrar formulario"
                    className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all cursor-pointer flex items-center justify-center shrink-0"
                  >
                    <HiX className="text-xl" />
                  </button>
                </div>

                <form onSubmit={handleSaveItem} className="flex flex-col flex-1 min-h-0">
                  <div className="p-5 sm:p-7 overflow-y-auto flex-1 space-y-5 overscroll-contain">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Artículo *
                        </label>
                        <input
                          required
                          autoFocus
                          value={formState.name}
                          onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                          placeholder="Cable HDMI, Silla ergonómica, Filtro..."
                          className="w-full px-4 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700 focus:border-[var(--vibrant-sky-blue)] rounded-xl outline-none font-inter text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 transition-all"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Lugar / Tienda
                        </label>
                        <input
                          value={formState.location}
                          onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                          placeholder="Amazon, Mercado Libre, Home Depot..."
                          className="w-full px-4 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700 focus:border-[var(--vibrant-sky-blue)] rounded-xl outline-none font-inter text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 transition-all"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Precio Estimado ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={formState.price}
                          onChange={(e) => setFormState({ ...formState, price: e.target.value })}
                          placeholder="0.00"
                          className="w-full px-4 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700 focus:border-[var(--vibrant-sky-blue)] rounded-xl outline-none font-dm-sans font-bold text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 transition-all"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400 block">
                          Prioridad
                        </label>
                        <CustomSelect
                          searchable={false}
                          value={formState.priority}
                          onChange={(val) => setFormState({ ...formState, priority: val as 'Baja' | 'Media' | 'Alta' })}
                          options={[
                            { value: 'Alta', label: 'Alta 🔴' },
                            { value: 'Media', label: 'Media 🟠' },
                            { value: 'Baja', label: 'Baja ⚪' },
                          ]}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 p-4 sm:p-6 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900/50 shrink-0">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={closeFormModal}
                      className="min-h-[48px] px-6 py-3 rounded-xl font-syne text-xs font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-[48px] px-7 py-3 bg-[#315efb] hover:bg-[#254edb] text-white font-syne text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {submitting ? 'Guardando...' : editingItem ? 'Guardar Cambios' : 'Guardar Artículo'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body
      )}

      {/* Listado de Artículos */}
      {filteredItems.length === 0 ? (
        <EmptyState
          title={trimmedSearch ? `Sin resultados para "${trimmedSearch}"` : 'Tu lista está vacía'}
          detail={
            trimmedSearch
              ? 'Prueba con otro término o limpia el filtro activo.'
              : filter === 'pending'
              ? 'No tienes compras generales pendientes por realizar.'
              : 'No se encontraron artículos con este filtro.'
          }
          action={
            trimmedSearch ? (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[var(--admin-ink)] text-[var(--admin-surface)] font-syne text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                Limpiar búsqueda
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateModal}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#315efb] hover:bg-[#254edb] text-white font-syne text-xs font-bold uppercase tracking-wider cursor-pointer"
              >
                + Agregar Artículo
              </button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {filteredItems.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className={`surface-card p-5 flex flex-col justify-between gap-4 transition-all ${
                item.bought ? 'opacity-65' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => toggleBought(item.id, item.bought)}
                      aria-label={item.bought ? `Marcar ${item.name} como pendiente` : `Marcar ${item.name} como comprado`}
                      className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-2xl transition-transform active:scale-90 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0 -ml-1.5"
                    >
                      {item.bought ? (
                        <HiOutlineCheckCircle className="text-emerald-500" />
                      ) : (
                        <MdOutlineCircle className="text-gray-300 dark:text-gray-600 hover:text-emerald-500" />
                      )}
                    </button>
                    <h4
                      className={`font-dm-sans font-bold text-base sm:text-lg leading-snug pt-1.5 break-words ${
                        item.bought ? 'line-through text-gray-400 dark:text-gray-500' : 'text-[var(--admin-ink)]'
                      }`}
                    >
                      {item.name}
                    </h4>
                  </div>

                  <div className="shrink-0 pt-1">
                    <StatusPill tone={getPriorityTone(item.priority)}>{item.priority}</StatusPill>
                  </div>
                </div>

                {(item.location || item.price !== null) && (
                  <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500 dark:text-gray-400 pt-2.5 border-t border-[var(--admin-line)]">
                    {item.location && (
                      <div className="flex items-center gap-1.5 font-inter min-w-0">
                        <HiOutlineLocationMarker className="text-gray-400 text-sm shrink-0" />
                        <span className="truncate">{item.location}</span>
                      </div>
                    )}

                    {item.price !== null && (
                      <div className="flex items-center gap-1 font-dm-sans font-bold text-[var(--admin-ink)] ml-auto shrink-0">
                        <HiOutlineTag className="text-gray-400 text-sm" />
                        <span>${item.price.toLocaleString()}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex justify-end items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const isNowPinned = togglePinItem({
                      id: item.id,
                      type: 'shopping',
                      title: item.name,
                      subtitle: item.location ? `Lugar: ${item.location}` : 'Lista de Compras',
                      path: '/admin/panel/compras',
                    });
                    toast.info(isNowPinned ? 'Artículo fijado en el inicio 📌' : 'Artículo desfijado');
                    setItems([...items]);
                  }}
                  className={`min-w-[40px] min-h-[40px] p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer ${
                    isItemPinned(item.id)
                      ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                      : 'text-gray-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                  title={isItemPinned(item.id) ? 'Desfijar del inicio' : 'Fijar en la página principal'}
                  aria-label={isItemPinned(item.id) ? `Desfijar ${item.name}` : `Fijar ${item.name}`}
                >
                  {isItemPinned(item.id) ? '📌' : '📍'}
                </button>
                <button
                  type="button"
                  onClick={() => openEditModal(item)}
                  className="min-w-[40px] min-h-[40px] p-2 text-gray-400 hover:text-[var(--admin-ink)] hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                  title="Editar artículo"
                  aria-label={`Editar ${item.name}`}
                >
                  <HiOutlinePencil className="text-base" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem(item.id)}
                  className="min-w-[40px] min-h-[40px] p-2 text-red-500 dark:text-red-400 bg-red-500/10 dark:bg-red-500/20 hover:bg-red-500/20 dark:hover:bg-red-500/35 border border-red-500/20 dark:border-red-500/30 rounded-xl transition-all shrink-0 flex items-center justify-center cursor-pointer"
                  title="Eliminar artículo"
                  aria-label={`Eliminar ${item.name}`}
                >
                  <HiOutlineTrash className="text-base" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}
