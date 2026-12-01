import { useState, useRef, useEffect, useLayoutEffect, useId, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { HiChevronDown, HiOutlineSearch, HiX } from 'react-icons/hi';
import { matchesMultiTokenSearch, scoreMandadoMatch } from '@/lib/mandadoSearch';

export interface Option {
  value: string;
  label: string;
  subtitle?: string;
  keywords?: string;
  badge?: string;
  badgeTone?: 'emerald' | 'amber' | 'sky' | 'neutral';
}

interface CustomSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
}

const BADGE_TONES: Record<NonNullable<Option['badgeTone']>, string> = {
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  neutral: 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300',
};

export default function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Seleccionar...',
  className = '',
  disabled = false,
  searchable,
  searchPlaceholder = 'Buscar opción...',
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    placeAbove: boolean;
    maxListHeight: number;
  }>({
    top: 0,
    left: 0,
    width: 0,
    placeAbove: false,
    maxListHeight: 240,
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const isSearchable = searchable === true || (searchable !== false && options.length >= 10);

  const filteredOptions = useMemo(() => {
    const trimmed = query.trim();
    if (!isSearchable || !trimmed) return options;

    const matched = options.filter((opt) =>
      matchesMultiTokenSearch(`${opt.label} ${opt.subtitle || ''} ${opt.keywords || ''}`, trimmed)
    );

    return matched.sort((a, b) => {
      const scoreDiff = scoreMandadoMatch(trimmed, b.label) - scoreMandadoMatch(trimmed, a.label);
      if (scoreDiff !== 0) return scoreDiff;
      return a.label.localeCompare(b.label, 'es');
    });
  }, [options, query, isSearchable]);

  const updateCoords = () => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom;
    const spaceAbove = rect.top;
    const desiredHeight = isSearchable ? 320 : 260;
    const placeAbove = spaceBelow < Math.min(desiredHeight, 240) && spaceAbove > spaceBelow;

    const availableSpace = placeAbove ? spaceAbove - 12 : spaceBelow - 12;
    const searchChrome = isSearchable ? 64 : 16;
    const maxListHeight = Math.max(140, Math.min(260, availableSpace - searchChrome));

    const minSafeWidth = Math.min(viewportW - 16, Math.max(rect.width, isSearchable ? 260 : rect.width));
    const clampedLeft = Math.max(8, Math.min(rect.left, viewportW - minSafeWidth - 8));

    setCoords({
      top: placeAbove ? rect.top - 6 : rect.bottom + 6,
      left: clampedLeft,
      width: minSafeWidth,
      placeAbove,
      maxListHeight,
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    updateCoords();
    window.addEventListener('resize', updateCoords);
    window.addEventListener('scroll', updateCoords, true);
    return () => {
      window.removeEventListener('resize', updateCoords);
      window.removeEventListener('scroll', updateCoords, true);
    };
  }, [isOpen, isSearchable]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node) &&
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Enfoca el buscador en escritorio al abrir sin provocar salto de teclado en pantallas táctiles
  useEffect(() => {
    if (!isOpen || !isSearchable) return;
    const isFinePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: fine)').matches;
    if (isFinePointer) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [isOpen, isSearchable]);

  // Mantiene visible la opción activa al navegar con teclado
  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      document.getElementById(`${listId}-opt-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, activeIndex, listId]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex((prev) => {
      if (filteredOptions.length === 0) return -1;
      if (prev < 0 || prev >= filteredOptions.length) return 0;
      return prev;
    });
  }, [filteredOptions.length, isOpen]);

  const selectedOption = options.find((opt) => opt.value === value);

  const openMenu = () => {
    if (disabled) return;
    setQuery('');
    updateCoords();
    const currentIdx = options.findIndex((opt) => opt.value === value);
    setActiveIndex(currentIdx >= 0 ? currentIdx : 0);
    setIsOpen(true);
  };

  const closeMenu = (refocus = true) => {
    setIsOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  };

  const selectOption = (val: string) => {
    onChange(val);
    closeMenu();
  };

  const handleNavigationKey = (e: React.KeyboardEvent, fromInput = false) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(filteredOptions.length - 1, prev + 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
      return;
    }
    if (e.key === 'Home' && !fromInput) {
      e.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (e.key === 'End' && !fromInput) {
      e.preventDefault();
      setActiveIndex(Math.max(0, filteredOptions.length - 1));
      return;
    }
    if (e.key === 'Enter' || (!fromInput && e.key === ' ')) {
      e.preventDefault();
      if (filteredOptions[activeIndex]) {
        selectOption(filteredOptions[activeIndex].value);
      } else if (filteredOptions[0]) {
        selectOption(filteredOptions[0].value);
      }
      return;
    }
    if (e.key === 'Tab') {
      setIsOpen(false);
      setQuery('');
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    handleNavigationKey(e, false);
  };

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listId : undefined}
        aria-activedescendant={isOpen && activeIndex >= 0 ? `${listId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={`flex items-center justify-between gap-2 w-full px-4 sm:px-5 min-h-[48px] py-2.5 text-left bg-gray-50/80 dark:bg-gray-800/80 border border-gray-200/80 dark:border-gray-700/80 rounded-xl cursor-pointer hover:border-gray-300 dark:hover:border-gray-500 focus-visible:border-[var(--vibrant-sky-blue)] transition-all font-inter text-sm text-gray-900 dark:text-gray-100 shadow-xs select-none ${
          disabled ? 'opacity-50 cursor-not-allowed' : ''
        }`}
      >
        <span className="min-w-0 flex-1 flex items-center justify-between gap-2">
          <span className={`truncate ${selectedOption ? '' : 'text-gray-400 dark:text-gray-500'}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          {selectedOption?.badge && (
            <span
              className={`px-2 py-0.5 rounded-full font-syne text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                BADGE_TONES[selectedOption.badgeTone || 'neutral']
              }`}
            >
              {selectedOption.badge}
            </span>
          )}
        </span>
        <motion.span
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0 flex"
        >
          <HiChevronDown className="text-gray-400 text-base" />
        </motion.span>
      </button>

      {createPortal(
        <AnimatePresence>
          {isOpen && (
            <motion.div
              ref={dropdownRef}
              initial={{ opacity: 0, y: coords.placeAbove ? 8 : -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: coords.placeAbove ? 8 : -8, scale: 0.97 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              style={{
                position: 'fixed',
                left: coords.left,
                width: coords.width,
                top: coords.placeAbove ? 'auto' : coords.top,
                bottom: coords.placeAbove ? window.innerHeight - coords.top : 'auto',
                zIndex: 999999,
              }}
              className="bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-700 rounded-xl shadow-2xl overflow-hidden flex flex-col"
            >
              {isSearchable && (
                <div className="shrink-0 p-2 border-b border-gray-100 dark:border-gray-800 bg-gray-50/80 dark:bg-gray-900/95">
                  <div className="relative flex items-center">
                    <HiOutlineSearch className="absolute left-3 text-gray-400 text-base pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setActiveIndex(0);
                      }}
                      onKeyDown={(e) => handleNavigationKey(e, true)}
                      placeholder={searchPlaceholder}
                      aria-label={searchPlaceholder}
                      className="w-full pl-9 pr-10 min-h-[40px] py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none focus:border-[var(--vibrant-sky-blue)] font-inter text-xs sm:text-sm text-gray-900 dark:text-white placeholder-gray-400"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery('');
                          setActiveIndex(0);
                          searchInputRef.current?.focus();
                        }}
                        aria-label="Limpiar búsqueda"
                        className="absolute right-1 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                      >
                        <HiX className="text-sm" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div
                id={listId}
                role="listbox"
                style={{ maxHeight: coords.maxListHeight }}
                className="overflow-y-auto py-1 scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700 overscroll-contain"
              >
                {filteredOptions.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs font-inter text-gray-400 dark:text-gray-500">
                    Sin coincidencias para "{query.trim()}"
                  </div>
                ) : (
                  filteredOptions.map((opt, idx) => {
                    const isSelected = value === opt.value;
                    const isActive = idx === activeIndex;
                    return (
                      <div
                        key={opt.value}
                        id={`${listId}-opt-${idx}`}
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectOption(opt.value)}
                        className={`px-4 min-h-[44px] py-2 cursor-pointer font-inter text-sm transition-colors flex items-center justify-between gap-2.5 ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 font-semibold'
                            : isActive
                            ? 'bg-gray-50 dark:bg-gray-800 text-gray-900 dark:text-gray-100'
                            : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate leading-snug">{opt.label}</div>
                          {opt.subtitle && (
                            <div className="text-[11px] font-normal text-gray-400 dark:text-gray-500 truncate">
                              {opt.subtitle}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {opt.badge && (
                            <span
                              className={`px-2 py-0.5 rounded-full font-syne text-[9px] font-bold uppercase tracking-wider ${
                                BADGE_TONES[opt.badgeTone || 'neutral']
                              }`}
                            >
                              {opt.badge}
                            </span>
                          )}
                          {isSelected && <span className="text-xs font-bold">✓</span>}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
