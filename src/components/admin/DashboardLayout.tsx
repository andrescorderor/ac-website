import { useState, useEffect, useRef } from 'react';
import { Outlet, useNavigate, Link, useLocation } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { motion, AnimatePresence } from 'framer-motion';
import { ToastProvider, useToast } from '@/components/common/ToastContext';
import { ThemeProvider, useTheme } from '@/components/common/ThemeContext';
import {
  requestNotificationPermission,
  registerPushSubscription,
  getNotificationPermissionState,
  sendBrowserNotification,
  scanAndNotifyUpcomingEvents,
} from '@/lib/notifications';
import CommandPalette from '@/components/admin/CommandPalette';
import '@/components/admin/ui/admin-workspace.css';
import QuickCaptureModal from '@/components/admin/QuickCaptureModal';
import { syncPinnedItemsWithSupabase } from '@/lib/pinned';
import {
  HiOutlineViewGrid,
  HiOutlineCurrencyDollar,
  HiOutlineClipboardList,
  HiOutlineUserGroup,
  HiOutlineLockClosed,
  HiOutlineShoppingBag,
  HiOutlineCalendar,
  HiOutlineClock,
  HiOutlineDocumentText,
  HiOutlineLogout,
  HiOutlineSun,
  HiOutlineMoon,
  HiOutlineBell,
  HiBell,
  HiOutlineSearch,
  HiX,
  HiOutlineColorSwatch,
  HiOutlineCheckCircle,
  HiOutlineBookOpen,
  HiOutlineSparkles,
  HiOutlineDatabase,
  HiOutlineDotsHorizontal,
  HiOutlinePlus,
  HiOutlineTrash,
  HiOutlineExternalLink,
  HiOutlineCalculator,
  HiOutlineTemplate,
  HiOutlineGlobe,
  HiOutlineChevronDoubleLeft,
  HiOutlineChevronDoubleRight,
  HiOutlineMicrophone,
} from 'react-icons/hi';
import { FaDumbbell } from 'react-icons/fa';

const menuGroups = [
  {
    title: 'Ejecución',
    items: [
      { icon: HiOutlineViewGrid, label: 'Inicio', path: '/admin/panel' },
      {
        icon: HiOutlineCalendar,
        label: 'Calendario 360°',
        path: '/admin/panel/calendario',
      },
      {
        icon: HiOutlineClipboardList,
        label: 'Pendientes',
        path: '/admin/panel/pendientes',
      },
      {
        icon: HiOutlineColorSwatch,
        label: 'Proyectos',
        path: '/admin/panel/proyectos',
      },
      {
        icon: HiOutlineCheckCircle,
        label: 'Checklist',
        path: '/admin/panel/checklist',
      },
    ],
  },
  {
    title: 'Finanzas & Hogar',
    items: [
      {
        icon: HiOutlineCurrencyDollar,
        label: 'Finanzas',
        path: '/admin/panel/finanzas',
      },
      {
        icon: HiOutlineShoppingBag,
        label: 'Compras',
        path: '/admin/panel/compras',
      },
      {
        icon: HiOutlineUserGroup,
        label: 'Deudas',
        path: '/admin/panel/deudas',
      },
      {
        icon: HiOutlineCalculator,
        label: 'Divisor Cuentas',
        path: '/admin/panel/divisor',
      },
      {
        icon: HiOutlineBookOpen,
        label: 'Recetas',
        path: '/admin/panel/recetas',
      },
      {
        icon: HiOutlineSparkles,
        label: 'Plantas',
        path: '/admin/panel/plantas',
      },
    ],
  },
  {
    title: 'Conocimiento & Marca',
    items: [
      {
        icon: HiOutlineDocumentText,
        label: 'Notas',
        path: '/admin/panel/notas',
      },
      {
        icon: HiOutlineExternalLink,
        label: 'Enlaces',
        path: '/admin/panel/enlaces',
      },
      {
        icon: HiOutlineTemplate,
        label: 'Prompts',
        path: '/admin/panel/prompts',
      },
      {
        icon: HiOutlineLockClosed,
        label: 'Bóveda',
        path: '/admin/panel/vault',
      },
      {
        icon: HiOutlineClock,
        label: 'Recordatorios',
        path: '/admin/panel/recordatorios',
      },
      {
        icon: FaDumbbell,
        label: 'Gym & Rutinas',
        path: '/admin/panel/entrenamiento',
      },
      {
        icon: HiOutlineGlobe,
        label: 'Portafolio CMS',
        path: '/admin/panel/portafolio',
      },
    ],
  },
  {
    title: 'Sistema',
    items: [
      {
        icon: HiOutlineTrash,
        label: 'Papelera',
        path: '/admin/panel/papelera',
      },
      {
        icon: HiOutlineDatabase,
        label: 'Respaldo',
        path: '/admin/panel/respaldo',
      },
    ],
  },
];

// Bottom nav shows only the most-used 5 modules for thumb-friendly mobile nav
const bottomNavItems = [
  { icon: HiOutlineViewGrid, label: 'Inicio', path: '/admin/panel' },
  {
    icon: HiOutlineCurrencyDollar,
    label: 'Finanzas',
    path: '/admin/panel/finanzas',
  },
  {
    icon: HiOutlineClipboardList,
    label: 'Tareas',
    path: '/admin/panel/pendientes',
  },
  { icon: HiOutlineBookOpen, label: 'Recetas', path: '/admin/panel/recetas' },
  { icon: HiOutlineDotsHorizontal, label: 'Más', path: null },
];

export default function DashboardLayout() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <DashboardLayoutContent />
      </ToastProvider>
    </ThemeProvider>
  );
}

function DashboardLayoutContent() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ac_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [loading, setLoading] = useState(true);
  const [notifPermission, setNotifPermission] = useState<string>(
    getNotificationPermissionState(),
  );
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [paletteInitialMode, setPaletteInitialMode] = useState<'search' | 'ai'>('search');
  const [autoStartVoice, setAutoStartVoice] = useState(false);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const openGlobalSearch = () => {
    setPaletteInitialMode('search');
    setAutoStartVoice(false);
    setIsSearchOpen(true);
  };

  const openVoiceAssistant = () => {
    setPaletteInitialMode('ai');
    setAutoStartVoice(true);
    setIsSearchOpen(true);
  };
  const mainRef = useRef<HTMLDivElement>(null);
  const { isDarkMode, toggleDarkMode } = useTheme();
  const { toast } = useToast();

  const toggleDesktopSidebar = () => {
    setIsDesktopCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ac_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore private mode restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isSidebarOpen) return undefined;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isSidebarOpen]);

  useEffect(() => {
    checkUser();
    syncPinnedItemsWithSupabase({ silent: true });
  }, []);

  const routeTitles: Record<string, string> = {
    '/admin/panel': 'Inicio • Panel Privado',
    '/admin/panel/finanzas': 'Finanzas • Panel Privado',
    '/admin/panel/pendientes': 'Pendientes & Tareas • Panel Privado',
    '/admin/panel/deudas': 'Deudas & Cobros • Panel Privado',
    '/admin/panel/vault': 'Bóveda de Textos • Panel Privado',
    '/admin/panel/compras': 'Lista de Compras & Mandado • Panel Privado',
    '/admin/panel/recordatorios': 'Recordatorios • Panel Privado',
    '/admin/panel/enlaces': 'Enlaces Rápidos • Panel Privado',
    '/admin/panel/notas': 'Notas Importantes • Panel Privado',
    '/admin/panel/entrenamiento': 'Gym & Rutinas • Panel Privado',
    '/admin/panel/proyectos': 'Proyectos Creativos • Panel Privado',
    '/admin/panel/checklist': 'Checklist Mensual • Panel Privado',
    '/admin/panel/recetas': 'Recetario Fitness • Panel Privado',
    '/admin/panel/plantas': 'Mis Plantas • Panel Privado',
    '/admin/panel/respaldo': 'Respaldo & Recuperación • Panel Privado',
    '/admin/panel/calendario': 'Calendario 360° • Panel Privado',
    '/admin/panel/prompts': 'Prompts & Variables • Panel Privado',
    '/admin/panel/divisor': 'Divisor de Cuentas • Panel Privado',
    '/admin/panel/portafolio': 'Mini-CMS Portafolio • Panel Privado',
    '/admin/panel/papelera': 'Papelera de Reciclaje • Panel Privado',
  };

  const activeRouteLabel = (
    routeTitles[location.pathname] || 'Panel Privado'
  ).split(' • ')[0];

  useEffect(() => {
    const title = routeTitles[location.pathname] || 'Panel Privado';
    document.title = `${title} | Andrés Cordero`;
  }, [location.pathname]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('voice') === '1') {
      openVoiceAssistant();
      params.delete('voice');
      const cleanSearch = params.toString();
      navigate(
        `${location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`,
        { replace: true },
      );
    }
  }, [location.search, location.pathname]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'n'
      ) {
        e.preventDefault();
        setIsQuickCaptureOpen((prev) => !prev);
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === 'v'
      ) {
        e.preventDefault();
        openVoiceAssistant();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isSearchOpen) {
          setIsSearchOpen(false);
        } else {
          openGlobalSearch();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSearchOpen]);

  const checkUser = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      navigate('/admin');
    } else {
      setLoading(false);
      scanAndNotifyUpcomingEvents();
      if ('Notification' in window && Notification.permission === 'granted') {
        registerPushSubscription();
      }
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate('/');
  };

  const handleToggleNotifications = async () => {
    if (!('Notification' in window)) {
      toast.error('Tu navegador no soporta notificaciones flotantes PWA.');
      return;
    }

    if (Notification.permission === 'denied') {
      toast.info(
        'Las notificaciones están bloqueadas en tu navegador. Habilítalas en la configuración de la página.',
      );
      return;
    }

    const granted = await requestNotificationPermission();
    setNotifPermission(getNotificationPermissionState());

    if (granted) {
      toast.success('¡Notificaciones PWA activadas!');
      sendBrowserNotification('🔔 Notificaciones Activadas', {
        body: 'Te notificaremos automáticamente sobre tus próximas fechas importantes y tareas pendientes.',
      });
      scanAndNotifyUpcomingEvents({ forceSystemNotification: true });
    }
  };

  if (loading) return null;

  return (
    <div
      id="admin-workspace"
      className="h-[100dvh] bg-[var(--admin-canvas)] text-[var(--admin-ink)] flex overflow-hidden transition-none"
    >
      {/* Universal Command Palette Search & Voice AI Modal */}
      <CommandPalette
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          setAutoStartVoice(false);
        }}
        initialMode={paletteInitialMode}
        autoStartVoice={autoStartVoice}
        onAutoVoiceConsumed={() => setAutoStartVoice(false)}
      />

      {/* Universal Quick Capture Modal */}
      <QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        onClose={() => setIsQuickCaptureOpen(false)}
        onOpenVoiceAssistant={openVoiceAssistant}
      />

      {/* ═══ Desktop Sidebar (Jira-style collapsible workspace rail) ═══ */}
      <aside
        className={`hidden lg:flex flex-col h-[100dvh] sticky top-0 shrink-0 bg-white dark:bg-[#181b21] border-r border-[#e3e6eb] dark:border-[#2b3039] transition-none ${
          isDesktopCollapsed ? 'w-[76px]' : 'w-64 xl:w-72'
        }`}
      >
        <div
          className={`p-3.5 border-b border-[#e3e6eb] dark:border-[#2b3039] shrink-0 flex ${
            isDesktopCollapsed
              ? 'flex-col items-center gap-2'
              : 'items-center gap-3'
          }`}
        >
          <Link
            to="/admin/panel"
            aria-label="Ir al inicio"
            className="size-11 shrink-0 rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] p-2 hover:border-[#315efb] transition-colors flex items-center justify-center cursor-pointer"
          >
            <img
              src="/assets/ac-website-icon.svg"
              alt="AC"
              className="size-full object-contain"
            />
          </Link>

          {!isDesktopCollapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-dm-sans font-bold text-sm tracking-tight whitespace-nowrap text-[#171a21] dark:text-[#f3f4f6]">
                Workspace
              </span>
              <span className="font-mono text-[10px] text-[#737b89] dark:text-[#9ca3af] tracking-wider">
                AC / PERSONAL
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleDesktopSidebar}
            className={`${
              isDesktopCollapsed ? '' : 'ml-auto'
            } min-w-[44px] min-h-[44px] rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] text-[#737b89] dark:text-[#9ca3af] hover:text-[#171a21] dark:hover:text-white hover:bg-[#f7f8fa] dark:hover:bg-[#252a32] flex items-center justify-center cursor-pointer transition-colors`}
            aria-label={
              isDesktopCollapsed
                ? 'Expandir menú lateral'
                : 'Contraer menú lateral'
            }
            title={
              isDesktopCollapsed
                ? 'Expandir menú lateral'
                : 'Contraer menú lateral'
            }
          >
            {isDesktopCollapsed ? (
              <HiOutlineChevronDoubleRight />
            ) : (
              <HiOutlineChevronDoubleLeft />
            )}
          </button>
        </div>

        <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto scrollbar-none">
          {menuGroups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!isDesktopCollapsed && (
                <span className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#737b89] dark:text-[#9ca3af] block">
                  {group.title}
                </span>
              )}
              {group.items.map((item) => {
                const isActive =
                  location.pathname === item.path ||
                  (item.path !== '/admin/panel' &&
                    location.pathname.startsWith(`${item.path}/`));
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    title={isDesktopCollapsed ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={`relative flex items-center ${
                      isDesktopCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
                    } min-h-[44px] py-2 rounded-xl transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? 'text-white dark:text-[#101216]'
                        : 'text-[#5c6472] dark:text-[#9ca3af] hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] hover:text-[#171a21] dark:hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 40,
                        }}
                        className="absolute inset-0 rounded-xl bg-[#171a21] dark:bg-[#f3f4f6] shadow-xs"
                      />
                    )}
                    <item.icon className="relative z-10 text-lg shrink-0" />
                    {!isDesktopCollapsed && (
                      <span className="relative z-10 text-[13px] font-medium whitespace-nowrap">
                        {item.label}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-2.5 border-t border-[#e3e6eb] dark:border-[#2b3039] shrink-0 space-y-1">
          <button
            type="button"
            onClick={handleToggleNotifications}
            className={`w-full flex items-center ${
              isDesktopCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
            } min-h-[44px] rounded-xl transition-colors text-[#5c6472] dark:text-[#c0c5ce] hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] cursor-pointer`}
            title="Activar o probar notificaciones PWA"
            aria-label="Notificaciones PWA"
          >
            {notifPermission === 'granted' ? (
              <HiBell className="text-lg shrink-0 text-emerald-500" />
            ) : (
              <HiOutlineBell className="text-lg shrink-0 text-amber-500" />
            )}
            {!isDesktopCollapsed && (
              <span className="text-[12px] font-medium whitespace-nowrap">
                {notifPermission === 'granted'
                  ? 'Notificaciones activas'
                  : 'Activar alertas'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            className={`w-full flex items-center ${
              isDesktopCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
            } min-h-[44px] rounded-xl transition-colors text-[#5c6472] dark:text-amber-300 hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] cursor-pointer`}
            title={
              isDarkMode ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'
            }
            aria-label={
              isDarkMode ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'
            }
          >
            {isDarkMode ? (
              <HiOutlineSun className="text-lg shrink-0 text-amber-400" />
            ) : (
              <HiOutlineMoon className="text-lg shrink-0 text-[#5c6472]" />
            )}
            {!isDesktopCollapsed && (
              <span className="text-[12px] font-medium text-[#171a21] dark:text-[#f3f4f6] whitespace-nowrap">
                {isDarkMode ? 'Modo claro' : 'Modo oscuro'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center ${
              isDesktopCollapsed ? 'justify-center px-0' : 'gap-3 px-3'
            } min-h-[44px] rounded-xl transition-colors text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer`}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
          >
            <HiOutlineLogout className="text-lg shrink-0" />
            {!isDesktopCollapsed && (
              <span className="text-[12px] font-medium">Salir</span>
            )}
          </button>

          <div
            className={`text-center select-none pt-1 ${
              isDesktopCollapsed ? 'hidden' : ''
            }`}
          >
            <span className="font-mono text-[10px] font-medium tracking-wider text-[#737b89] dark:text-[#9ca3af] block">
              VERSIÓN v10.8.3
            </span>
          </div>
        </div>
      </aside>

      {/* ═══ Mobile Header ═══ */}
      <header
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
        className="lg:hidden fixed top-0 left-0 right-0 bg-white/95 dark:bg-[#181b21]/95 backdrop-blur-xl border-b border-[#e3e6eb] dark:border-[#2b3039] z-40"
      >
        <div className="min-h-16 flex items-center justify-between gap-3 px-3.5 sm:px-4">
          <Link
            to="/admin/panel"
            className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
          >
            <div className="size-10 rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] p-2 flex items-center justify-center shrink-0">
              <img
                src="/assets/ac-website-icon.svg"
                alt="AC Logo"
                className="size-full object-contain"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-dm-sans font-bold text-sm sm:text-base tracking-tight text-[#171a21] dark:text-white truncate">
                {activeRouteLabel}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] dark:text-[#9ca3af] truncate">
                AC / WORKSPACE
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={openVoiceAssistant}
              className="min-w-[44px] min-h-[44px] p-2 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/35 text-indigo-600 dark:text-indigo-300 rounded-xl transition-transform active:scale-95 flex items-center justify-center cursor-pointer"
              title="Dictar pendientes o fechas por voz a la IA"
              aria-label="Asistente por voz IA"
            >
              <HiOutlineMicrophone className="text-lg" />
            </button>

            <button
              type="button"
              onClick={() => setIsQuickCaptureOpen(true)}
              className="min-w-[44px] min-h-[44px] px-3 bg-[#315efb] hover:bg-[#254edb] text-white rounded-xl transition-transform active:scale-95 flex items-center justify-center gap-1 cursor-pointer"
              title="Crear elemento rápido"
              aria-label="Crear elemento rápido"
            >
              <HiOutlinePlus className="text-lg" />
            </button>

            <button
              type="button"
              onClick={openGlobalSearch}
              className="min-w-[44px] min-h-[44px] p-2 bg-[#f7f8fa] dark:bg-[#101216] border border-[#e3e6eb] dark:border-[#2b3039] rounded-xl text-[#171a21] dark:text-gray-200 transition-colors active:scale-95 flex items-center justify-center cursor-pointer"
              title="Buscar en todo el panel"
              aria-label="Buscar en todo el panel"
            >
              <HiOutlineSearch className="text-lg" />
            </button>
          </div>
        </div>
      </header>

      {/* ═══ Mobile Sidebar Overlay ═══ */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="lg:hidden fixed inset-0 bg-black/50 backdrop-blur-sm z-[60] cursor-pointer"
          />
        )}
      </AnimatePresence>

      {/* ═══ Mobile Sidebar Panel ═══ */}
      <motion.aside
        role={isSidebarOpen ? 'dialog' : undefined}
        aria-modal={isSidebarOpen || undefined}
        aria-label="Menú completo"
        aria-hidden={!isSidebarOpen}
        style={{
          paddingTop: 'env(safe-area-inset-top)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        initial={{ x: '-100%' }}
        animate={{ x: isSidebarOpen ? 0 : '-100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        className="lg:hidden fixed top-0 left-0 bottom-0 w-[82%] max-w-xs bg-white dark:bg-[#181b21] z-[70] flex flex-col shadow-2xl border-r border-[#e3e6eb] dark:border-[#2b3039]"
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-[#e3e6eb] dark:border-[#2b3039] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-10 rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] p-2 flex items-center justify-center shrink-0">
              <img
                src="/assets/ac-website-icon.svg"
                alt="AC Logo"
                className="size-full object-contain"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-dm-sans font-bold text-base tracking-tight text-[#171a21] dark:text-white truncate">
                Workspace
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#737b89] dark:text-[#9ca3af] truncate">
                AC / PERSONAL
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Cerrar menú completo"
            className="min-w-[44px] min-h-[44px] p-2 rounded-xl text-[#737b89] hover:text-[#171a21] dark:hover:text-white hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] transition-colors flex items-center justify-center cursor-pointer shrink-0"
          >
            <HiX className="text-xl" />
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-4 overflow-y-auto py-3">
          {menuGroups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              <span className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#737b89] dark:text-[#9ca3af] block">
                {group.title}
              </span>
              {group.items.map((item) => {
                const isActive =
                  location.pathname === item.path ||
                  (item.path !== '/admin/panel' &&
                    location.pathname.startsWith(`${item.path}/`));
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => setIsSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3 min-h-[44px] py-2 rounded-xl transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#171a21] dark:bg-[#f3f4f6] text-white dark:text-[#101216]'
                        : 'text-[#5c6472] dark:text-[#9ca3af] hover:bg-[#f1f3f6] dark:hover:bg-[#252a32]'
                    }`}
                  >
                    <item.icon className="text-lg shrink-0" />
                    <span className="text-[13px] font-medium">
                      {item.label}
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-[#e3e6eb] dark:border-[#2b3039] shrink-0 space-y-1">
          <button
            type="button"
            onClick={handleToggleNotifications}
            className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-[#5c6472] dark:text-[#c0c5ce] hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] transition-colors cursor-pointer"
          >
            {notifPermission === 'granted' ? (
              <HiBell className="text-lg text-emerald-500" />
            ) : (
              <HiOutlineBell className="text-lg text-amber-500" />
            )}
            <span className="text-[13px] font-medium text-[#171a21] dark:text-[#f3f4f6]">
              {notifPermission === 'granted'
                ? 'Notificaciones activas'
                : 'Activar alertas'}
            </span>
          </button>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-[#5c6472] dark:text-amber-400 hover:bg-[#f1f3f6] dark:hover:bg-[#252a32] transition-colors cursor-pointer"
          >
            {isDarkMode ? (
              <HiOutlineSun className="text-lg text-amber-400" />
            ) : (
              <HiOutlineMoon className="text-lg" />
            )}
            <span className="text-[13px] font-medium text-[#171a21] dark:text-[#f3f4f6]">
              {isDarkMode ? 'Modo claro' : 'Modo oscuro'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <HiOutlineLogout className="text-lg" />
            <span className="text-[13px] font-medium">Cerrar sesión</span>
          </button>

          <div className="text-center select-none pt-1.5">
            <span className="font-mono text-[10px] font-medium tracking-wider text-[#737b89] dark:text-[#9ca3af] block">
              VERSIÓN v10.8.3
            </span>
          </div>
        </div>
      </motion.aside>

      {/* ═══ Main Content ═══ */}
      <main ref={mainRef} className="flex-1 overflow-y-auto overflow-x-hidden">
        {/* Desktop Top Bar */}
        <header className="hidden lg:flex h-16 items-center justify-between px-6 xl:px-8 bg-white dark:bg-[#181b21] border-b border-[#e3e6eb] dark:border-[#2b3039] sticky top-0 z-30 gap-6">
          <div className="flex items-center gap-5 flex-1 min-w-0">
            <div className="flex items-center gap-2 shrink-0 text-xs">
              <span className="font-mono text-[11px] text-[#737b89] dark:text-[#9ca3af]">
                Workspace
              </span>
              <span className="text-[#c0c5ce] dark:text-[#4b5563]">/</span>
              <span className="font-semibold text-[#171a21] dark:text-[#f3f4f6]">
                {activeRouteLabel}
              </span>
            </div>

            <button
              type="button"
              aria-label="Buscar en todo el panel"
              onClick={openGlobalSearch}
              className="flex items-center gap-3 px-3.5 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] hover:bg-[#eef0f4] dark:hover:bg-[#20242c] border border-[#e3e6eb] dark:border-[#2b3039] rounded-xl text-sm text-[#737b89] dark:text-[#9ca3af] max-w-md w-full transition-colors cursor-pointer"
            >
              <HiOutlineSearch
                aria-hidden="true"
                className="text-base shrink-0"
              />
              <span className="truncate">
                Buscar tareas, recordatorios, notas o finanzas...
              </span>
              <kbd className="ml-auto px-2 py-0.5 bg-white dark:bg-[#181b21] border border-[#e3e6eb] dark:border-[#2b3039] rounded-md text-[10px] font-mono shrink-0">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={openVoiceAssistant}
              className="flex items-center gap-2 px-3.5 min-h-[44px] py-2 bg-indigo-600/15 hover:bg-indigo-600/25 border border-indigo-500/35 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
              title="Dictar registros por voz a la IA (Ctrl + Shift + V)"
            >
              <HiOutlineMicrophone className="text-base" />
              <span>Voz IA</span>
            </button>

            <button
              type="button"
              onClick={() => setIsQuickCaptureOpen(true)}
              className="flex items-center gap-2 px-4 min-h-[44px] py-2 bg-[#315efb] hover:bg-[#254edb] text-white rounded-xl text-sm font-semibold active:scale-[0.98] transition-all cursor-pointer"
              title="Crear (Ctrl + Shift + N)"
            >
              <HiOutlinePlus className="text-base" />
              <span>Crear</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              className="flex items-center gap-2 px-3.5 min-h-[44px] py-2 bg-[#f7f8fa] dark:bg-[#101216] hover:bg-[#eef0f4] dark:hover:bg-[#20242c] rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] text-xs font-medium text-[#171a21] dark:text-[#f3f4f6] transition-colors cursor-pointer"
              title={
                isDarkMode ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'
              }
            >
              {isDarkMode ? (
                <>
                  <HiOutlineSun className="text-base text-amber-400" />
                  <span>Claro</span>
                </>
              ) : (
                <>
                  <HiOutlineMoon className="text-base text-[#5c6472]" />
                  <span>Oscuro</span>
                </>
              )}
            </button>

            <div
              className="size-10 rounded-xl border border-[#e3e6eb] dark:border-[#2b3039] bg-[#f7f8fa] dark:bg-[#101216] text-[#171a21] dark:text-[#f3f4f6] shrink-0 flex items-center justify-center font-mono text-xs font-semibold select-none"
              aria-label="Andrés Cordero"
              title="Andrés Cordero · Workspace Personal"
            >
              AC
            </div>
          </div>
        </header>

        <div className="px-3.5 sm:px-6 md:p-8 lg:p-8 xl:p-10 pt-[calc(env(safe-area-inset-top,0px)+4.75rem)] pb-bottom-nav lg:pt-8 lg:pb-10 max-w-[1600px] mx-auto min-h-full">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </div>
      </main>

      {/* ═══ Mobile Bottom Navigation Bar ═══ */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-[#181b21]/95 backdrop-blur-2xl border-t border-[#e3e6eb] dark:border-[#2b3039] shadow-[0_-4px_24px_rgba(0,0,0,0.06)]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex items-center justify-around px-1.5 py-1.5">
          {bottomNavItems.map((item) => {
            const isActive =
              item.path &&
              (location.pathname === item.path ||
                (item.path !== '/admin/panel' &&
                  location.pathname.startsWith(`${item.path}/`)));
            if (!item.path) {
              return (
                <button
                  key="mas"
                  type="button"
                  onClick={() => setIsSidebarOpen(true)}
                  className="flex flex-col items-center justify-center gap-0.5 px-3 min-h-[44px] py-1.5 rounded-xl transition-all active:scale-95 text-[#737b89] dark:text-[#9ca3af] cursor-pointer"
                >
                  <item.icon className="text-xl" />
                  <span className="font-mono text-[10px] font-medium">
                    {item.label}
                  </span>
                </button>
              );
            }
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`relative flex flex-col items-center justify-center gap-0.5 px-3 min-h-[44px] py-1.5 rounded-xl transition-all active:scale-95 cursor-pointer ${
                  isActive
                    ? 'text-[#315efb] dark:text-[#8ba3ff] bg-[#edf2ff] dark:bg-[#202b4b]'
                    : 'text-[#737b89] dark:text-[#9ca3af] hover:text-[#171a21] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="bottomNavIndicator"
                    className="absolute -top-1 w-7 h-0.5 bg-[#315efb] dark:bg-[#8ba3ff] rounded-full"
                  />
                )}
                <item.icon className="text-xl" />
                <span className="font-mono text-[10px] font-medium">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
