import { motion, AnimatePresence } from 'framer-motion';
import { HiOutlineClock, HiX } from 'react-icons/hi';

export interface MandadoSubModalItem {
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
}

interface MandadoHistoryModalProps {
  item: MandadoSubModalItem | null;
  onClose: () => void;
  getItemCategory: (item: MandadoSubModalItem) => 'comida' | 'insumos';
  getItemType: (item: MandadoSubModalItem) => 'semanal' | 'ocasional';
}

export default function MandadoHistoryModal({
  item,
  onClose,
  getItemCategory,
  getItemType,
}: MandadoHistoryModalProps) {
  const historyDates = item
    ? (() => {
        const list: string[] = [];
        if (Array.isArray(item.purchase_history)) list.push(...item.purchase_history);
        if (item.updated_at && !list.includes(item.updated_at)) list.push(item.updated_at);
        if (item.created_at && !list.includes(item.created_at)) list.push(item.created_at);
        return list.filter(Boolean).sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
      })()
    : [];

  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-[100000] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/70 backdrop-blur-md cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            className="bg-white dark:bg-gray-900 rounded-t-[1.75rem] sm:rounded-3xl p-5 sm:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[88vh] overflow-y-auto max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl space-y-5 cursor-default"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 bg-sky-50 dark:bg-sky-950/50 text-sky-500 rounded-2xl shrink-0">
                  <HiOutlineClock className="text-xl" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-dm-sans text-lg sm:text-xl font-bold text-gray-900 dark:text-white leading-tight">
                    Historial de Compra
                  </h3>
                  <p className="font-inter text-xs text-gray-400 truncate">{item.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar historial"
                className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all cursor-pointer flex items-center justify-center shrink-0"
              >
                <HiX className="text-lg" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-gray-50 dark:bg-gray-800/60 rounded-2xl border border-gray-100 dark:border-gray-700/60 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-syne font-bold uppercase tracking-wider text-gray-400">Estado Actual:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-syne text-[10px] font-bold uppercase tracking-wider ${
                      item.bought
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300'
                        : 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {item.bought ? '✓ Comprado' : '⏳ Pendiente'}
                  </span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="font-syne font-bold uppercase tracking-wider text-gray-400">Categoría &amp; Tipo:</span>
                  <span className="font-dm-sans font-medium text-gray-700 dark:text-gray-200">
                    {getItemCategory(item) === 'comida' ? '🍔 Comida' : '🛒 Insumos'} •{' '}
                    {getItemType(item) === 'semanal' ? '🥗 Semanal' : '📦 Hasta Agotar'}
                  </span>
                </div>

                {item.price !== null && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-syne font-bold uppercase tracking-wider text-gray-400">Precio Registrado:</span>
                    <span className="font-dm-sans font-bold text-gray-900 dark:text-white">
                      ${item.price.toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                  Fechas Registradas ({historyDates.length})
                </h4>

                {historyDates.length === 0 ? (
                  <div className="p-4 text-center text-xs text-gray-400 font-inter bg-gray-50 dark:bg-gray-800/40 rounded-2xl">
                    Aún no se registran fechas de compra para este producto.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1 scrollbar-thin">
                    {historyDates.map((dateStr, idx) => {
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
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100 dark:border-gray-800">
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[48px] py-3 bg-black dark:bg-white text-white dark:text-black rounded-xl font-syne text-xs font-bold uppercase tracking-wider transition-all active:scale-95 text-center shadow-md cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
