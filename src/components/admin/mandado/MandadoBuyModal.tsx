import type { FormEvent } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HiOutlineCheckCircle, HiX } from 'react-icons/hi';
import { sanitizePurchaseQuantity } from '@/lib/mandadoSearch';
import type { MandadoSubModalItem } from './MandadoHistoryModal';

interface MandadoBuyModalProps {
  item: MandadoSubModalItem | null;
  spentAmount: string;
  spentQuantity: string;
  onChangeAmount: (value: string) => void;
  onChangeQuantity: (value: string) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  getItemQuantity: (item: MandadoSubModalItem) => string | null;
}

const QUANTITY_CHIPS = ['1 pza', '2 pzas', '1 kg', '1/2 kg', '1 paq', '2 paq', '1 litro'];

export default function MandadoBuyModal({
  item,
  spentAmount,
  spentQuantity,
  onChangeAmount,
  onChangeQuantity,
  onClose,
  onSubmit,
  getItemQuantity,
}: MandadoBuyModalProps) {
  return (
    <AnimatePresence>
      {item && (
        <div
          className="fixed inset-0 z-[100001] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/75 backdrop-blur-md cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 32 }}
            className="bg-white dark:bg-gray-900 rounded-t-[2rem] sm:rounded-[2.5rem] p-5 sm:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-h-[92vh] overflow-y-auto max-w-md w-full border border-gray-100 dark:border-gray-800 shadow-2xl space-y-5 cursor-default"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 rounded-2xl shrink-0">
                  <HiOutlineCheckCircle className="text-2xl" />
                </div>
                <div className="min-w-0">
                  <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400 block">
                    Tachar como Comprado
                  </span>
                  <h3 className="font-dm-sans text-lg sm:text-2xl font-bold text-gray-900 dark:text-white leading-tight truncate">
                    {item.name}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar confirmación de compra"
                className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all shrink-0 cursor-pointer flex items-center justify-center"
              >
                <HiX className="text-xl" />
              </button>
            </div>

            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-syne text-[10px] font-bold uppercase tracking-widest text-gray-500 dark:text-gray-400">
                    ¿Cuánto estás gastando? ($ opcional)
                  </label>
                  {item.price !== null && (
                    <button
                      type="button"
                      onClick={() => onChangeAmount(String(item.price))}
                      className="min-h-[32px] px-2.5 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-gray-500 dark:text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 font-inter text-[10px] font-semibold transition-all cursor-pointer"
                      title="Usar último precio registrado"
                    >
                      Último: ${item.price}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-dm-sans font-bold text-lg text-gray-400 pointer-events-none">
                    $
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    min="0"
                    autoFocus
                    placeholder="Vacío si no tienes el precio"
                    value={spentAmount}
                    onChange={(e) => onChangeAmount(e.target.value)}
                    className="w-full pl-9 pr-28 min-h-[50px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-dm-sans text-base sm:text-lg font-bold text-gray-900 dark:text-white placeholder:font-inter placeholder:font-normal placeholder:text-xs placeholder-gray-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                  />
                  {spentAmount !== '' && (
                    <button
                      type="button"
                      onClick={() => onChangeAmount('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[38px] px-2.5 py-1 rounded-xl bg-gray-200/80 hover:bg-gray-300/80 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 font-syne text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer"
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
                  {sanitizePurchaseQuantity(getItemQuantity(item))
                    ? ` (tenías ${sanitizePurchaseQuantity(getItemQuantity(item))})`
                    : ''}
                </label>
                <input
                  type="text"
                  placeholder="1 kg, 2 paquetes, 500g, 1 litro..."
                  value={spentQuantity}
                  onChange={(e) => onChangeQuantity(e.target.value)}
                  className="w-full px-4 min-h-[48px] py-3 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-2xl outline-none font-inter text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-emerald-500 transition-all"
                />
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {QUANTITY_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => onChangeQuantity(chip)}
                      className="min-h-[40px] px-3.5 py-1 bg-gray-100 dark:bg-gray-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-600 dark:hover:text-emerald-400 text-gray-600 dark:text-gray-300 rounded-xl font-syne text-[10px] font-bold transition-all border border-gray-200/50 dark:border-gray-700/50 cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto min-h-[48px] px-5 py-3 text-xs font-syne font-bold uppercase tracking-wider text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-2xl transition-all text-center order-2 sm:order-1 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[50px] px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-2xl shadow-lg shadow-emerald-600/20 transition-all flex items-center justify-center gap-2 order-1 sm:order-2 cursor-pointer"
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
  );
}
