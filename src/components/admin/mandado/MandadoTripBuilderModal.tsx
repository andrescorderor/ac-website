import type { FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiOutlineCheck, HiOutlineClipboardList, HiOutlineSearch, HiX } from 'react-icons/hi';
import { isExhaustedStockQuantity, normalizeMandadoText } from '@/lib/mandadoSearch';
import type { MandadoSubModalItem } from './MandadoHistoryModal';

interface MandadoTripBuilderModalProps {
  isOpen: boolean;
  pendingCatalogItems: MandadoSubModalItem[];
  visibleBuilderItems: MandadoSubModalItem[];
  pendingStoresSummary: { stores: { store: string; count: number }[]; agotadosCount: number };
  draftTripIds: string[];
  draftSet: Set<string>;
  draftTripLabel: string;
  builderSearch: string;
  builderFilter: string;
  allVisibleSelected: boolean;
  draftEstimatedTotal: number;
  onChangeLabel: (val: string) => void;
  onChangeSearch: (val: string) => void;
  onChangeFilter: (val: string) => void;
  onToggleItem: (id: string) => void;
  onToggleSelectAllVisible: () => void;
  onClearDraft: () => void;
  onClose: () => void;
  onSave: (e: FormEvent) => void;
  getItemQuantity: (item: MandadoSubModalItem) => string | null;
  getCleanStoreLocation: (loc: string | null) => string | null;
}

export default function MandadoTripBuilderModal({
  isOpen,
  pendingCatalogItems,
  visibleBuilderItems,
  pendingStoresSummary,
  draftTripIds,
  draftSet,
  draftTripLabel,
  builderSearch,
  builderFilter,
  allVisibleSelected,
  draftEstimatedTotal,
  onChangeLabel,
  onChangeSearch,
  onChangeFilter,
  onToggleItem,
  onToggleSelectAllVisible,
  onClearDraft,
  onClose,
  onSave,
  getItemQuantity,
  getCleanStoreLocation,
}: MandadoTripBuilderModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[100001] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/70 backdrop-blur-md cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            className="bg-white dark:bg-gray-900 rounded-t-[1.75rem] sm:rounded-[2rem] h-[92vh] sm:h-auto sm:max-h-[90vh] max-w-2xl w-full border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden cursor-default"
          >
            {/* Cabecera fija */}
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
                onClick={onClose}
                aria-label="Cerrar constructor de lista de compra"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 shrink-0 cursor-pointer"
              >
                <HiX className="text-xl" />
              </button>
            </div>

            {/* Cuerpo scrollable */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-3.5 overscroll-contain">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Tienda o nota opcional (Walmart, Costco, Súper...)"
                  value={draftTripLabel}
                  onChange={(e) => onChangeLabel(e.target.value)}
                  className="w-full px-4 min-h-[46px] py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-xs sm:text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                />

                <div className="relative">
                  <HiOutlineSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-base pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Filtrar productos pendientes..."
                    value={builderSearch}
                    onChange={(e) => onChangeSearch(e.target.value)}
                    className="w-full pl-10 pr-10 min-h-[46px] py-2 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl outline-none text-xs sm:text-sm font-inter text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
                  />
                  {builderSearch && (
                    <button
                      type="button"
                      onClick={() => onChangeSearch('')}
                      aria-label="Limpiar búsqueda de pendientes"
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 cursor-pointer"
                    >
                      <HiX className="text-sm" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 scrollbar-none">
                  <button
                    type="button"
                    onClick={() => onChangeFilter('all')}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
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
                      onClick={() => onChangeFilter('__agotado__')}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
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
                        onChangeFilter(s.store);
                        if (!draftTripLabel.trim()) onChangeLabel(s.store);
                      }}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer border ${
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
                    onClick={onToggleSelectAllVisible}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all cursor-pointer"
                  >
                    {allVisibleSelected ? 'Quitar visibles' : `Marcar visibles (${visibleBuilderItems.length})`}
                  </button>
                )}
              </div>

              {pendingCatalogItems.length === 0 ? (
                <div className="p-6 text-center rounded-2xl bg-gray-50 dark:bg-gray-800/50 space-y-1.5">
                  <p className="font-dm-sans font-bold text-sm text-gray-800 dark:text-gray-200">
                    No tienes productos pendientes por comprar
                  </p>
                  <p className="font-inter text-xs text-gray-500 dark:text-gray-400">
                    Cuando desmarques artículos o los marques como agotados aparecerán aquí para armar tu lista.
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
                      onChangeSearch('');
                      onChangeFilter('all');
                    }}
                    className="min-h-[44px] px-4 py-1.5 rounded-xl bg-gray-200/80 dark:bg-gray-700 text-gray-800 dark:text-white font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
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
                        onClick={() => onToggleItem(item.id)}
                        className={`w-full min-h-[56px] p-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.99] ${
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

            {/* Pie fijo con safe-area iOS */}
            <div className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/60">
              <div className="flex items-center justify-between sm:justify-start gap-2.5 text-xs font-inter text-gray-600 dark:text-gray-300">
                <span>
                  <strong className="font-dm-sans text-sm text-gray-900 dark:text-white">{draftTripIds.length}</strong>{' '}
                  {draftTripIds.length === 1 ? 'producto seleccionado' : 'productos seleccionados'}
                  {draftEstimatedTotal > 0 ? ` · ~$${draftEstimatedTotal.toLocaleString()}` : ''}
                </span>
                {draftTripIds.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearDraft}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                  >
                    Vaciar
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2.5 justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="cursor-pointer min-h-[48px] px-4 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={onSave}
                  className="cursor-pointer flex-1 sm:flex-none min-h-[48px] px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl shadow-md transition-all flex items-center justify-center gap-1.5"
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
  );
}
