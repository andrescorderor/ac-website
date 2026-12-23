import type { FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiX } from 'react-icons/hi';
import type { MandadoSubModalItem } from './MandadoHistoryModal';

interface MandadoStockModalProps {
  item: MandadoSubModalItem | null;
  stockValue: string;
  onChangeStock: (value: string) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}

const STOCK_CHIPS = ['0', '1', '2', '3', 'Poco'];

export default function MandadoStockModal({
  item,
  stockValue,
  onChangeStock,
  onClose,
  onSubmit,
}: MandadoStockModalProps) {
  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-[100001] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/60 backdrop-blur-md cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.form
            onSubmit={onSubmit}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 28 }}
            className="bg-white dark:bg-gray-900 rounded-t-[1.75rem] sm:rounded-[2rem] pb-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[90vh] max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden cursor-default"
          >
            <div className="shrink-0 flex items-center justify-between p-5 sm:p-6 border-b border-gray-100 dark:border-gray-800">
              <div className="min-w-0">
                <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-amber-600 dark:text-amber-400 block">
                  Volver a pendientes
                </span>
                <h3 className="font-dm-sans text-lg sm:text-xl font-bold text-gray-900 dark:text-white truncate">
                  {item.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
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
                onChange={(e) => onChangeStock(e.target.value)}
                className="w-full px-4 py-3 min-h-[48px] bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-inter text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500"
              />
              <div className="flex flex-wrap gap-2">
                {STOCK_CHIPS.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => onChangeStock(chip)}
                    className="cursor-pointer min-h-[42px] px-4 bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-gray-600 dark:text-gray-300 rounded-xl font-syne text-xs font-bold border border-gray-200/50 dark:border-gray-700/50"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
            <div className="shrink-0 flex gap-3 p-5 sm:p-6 border-t border-gray-100 dark:border-gray-800">
              <button
                type="button"
                onClick={onClose}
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
  );
}
