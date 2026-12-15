import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { fetchWithCache } from '@/lib/cache';
import { motion, AnimatePresence } from 'framer-motion';
import { togglePinItem, isItemPinned } from '@/lib/pinned';
import { parseTaskMeta } from '@/lib/taskMeta';
import { loadSystemData } from '@/lib/systemStore';
import {
  AI_ACTION_META,
  AI_VOICE_SYSTEM_INSTRUCTIONS,
  AiActionPayload,
  buildTemporalPromptHeader,
  ExecutedActionReceipt,
  executeAiAction,
  parseAiActionsFromResponse,
  undoExecutedAiAction,
} from '@/lib/aiActions';
import {
  ActiveVoiceSession,
  speakAssistantReply,
  startVoiceCapture,
  stopAssistantSpeech,
} from '@/lib/voiceInput';
import {
  AiFreeGuardError,
  assertFreeAiAllowed,
  getFreeAiStatus,
  isQuotaOrBillingApiError,
  recordFreeAiAttempt,
  recordFreeAiTokens,
  resetFreeAiLock,
  resolveFreeTierModels,
  tripFreeAiCircuitBreaker,
} from '@/lib/aiFreeGuard';
import {
  CHECKLIST_PROGRESS_STORE_KEY,
  ChecklistProgressMap,
  formatChecklistFrequency,
  parseChecklistTarget,
  resolveItemMonthCount,
} from '@/lib/checklistMeta';
import {
  extractReminderAnchorDate,
  formatRecurrenceSummary,
  getNextReminderOccurrence,
  parseReminderMeta,
  toLocalDateStr,
} from '@/lib/reminderMeta';
import {
  DIET_DAYS,
  DIET_PLAN_STORE_KEY,
  MEAL_SLOTS,
  normalizeWeeklyDietPlan,
  WeeklyDietPlan,
} from '@/lib/dietPlan';
import {
  EMPTY_MANDADO_TRIP_LIST,
  MANDADO_TRIP_LIST_STORE_KEY,
  MandadoTripListState,
  normalizeMandadoTripList,
} from '@/lib/mandadoTripList';
import {
  HiOutlineSearch,
  HiOutlineX,
  HiOutlineDocumentText,
  HiOutlineCalendar,
  HiOutlineClipboardList,
  HiOutlineUserGroup,
  HiOutlineLockClosed,
  HiOutlineShoppingBag,
  HiOutlineColorSwatch,
  HiOutlineCheckCircle,
  HiOutlineBookOpen,
  HiOutlineCurrencyDollar,
  HiOutlineArrowRight,
  HiSparkles,
  HiOutlineSparkles,
  HiOutlineKey,
  HiOutlinePaperAirplane,
  HiOutlineTrash,
  HiOutlineExternalLink,
  HiOutlineDatabase,
  HiOutlineMicrophone,
  HiOutlineStop,
  HiOutlineVolumeUp,
  HiOutlineVolumeOff,
  HiOutlineReply,
} from 'react-icons/hi';
import { FaDumbbell } from 'react-icons/fa';
import { useToast } from '@/components/common/ToastContext';

type ResultType = 'note' | 'task' | 'debt' | 'vault' | 'shopping' | 'reminder' | 'project' | 'checklist' | 'recipe' | 'finance' | 'plant' | 'bookmark' | 'workout' | 'backup';

type ChatActionEntry = {
  action: AiActionPayload;
  status: 'pending' | 'executing' | 'executed' | 'undone';
  receipt?: ExecutedActionReceipt;
};

type SearchResult = {
  id: string;
  type: ResultType;
  title: string;
  subtitle?: string;
  path: string;
  icon: React.ElementType;
  categoryLabel: string;
  badgeColor: string;
  rawTitle?: string;
};

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
  viaVoice?: boolean;
  actions?: ChatActionEntry[];
};

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'search' | 'ai';
  autoStartVoice?: boolean;
  onAutoVoiceConsumed?: () => void;
}

const TYPE_META: Record<ResultType, { label: string; icon: React.ElementType; color: string }> = {
  note:      { label: 'Nota',          icon: HiOutlineDocumentText,  color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' },
  reminder:  { label: 'Recordatorio',  icon: HiOutlineCalendar,      color: 'bg-pink-100 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300' },
  task:      { label: 'Tarea',         icon: HiOutlineClipboardList, color: 'bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300' },
  debt:      { label: 'Deuda',         icon: HiOutlineUserGroup,     color: 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300' },
  vault:     { label: 'Bóveda',        icon: HiOutlineLockClosed,    color: 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300' },
  shopping:  { label: 'Compra',        icon: HiOutlineShoppingBag,   color: 'bg-green-100 dark:bg-green-950/60 text-green-700 dark:text-green-300' },
  project:   { label: 'Proyecto',      icon: HiOutlineColorSwatch,   color: 'bg-violet-100 dark:bg-violet-950/60 text-violet-700 dark:text-violet-300' },
  checklist: { label: 'Checklist',     icon: HiOutlineCheckCircle,   color: 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300' },
  recipe:    { label: 'Receta',        icon: HiOutlineBookOpen,      color: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300' },
  finance:   { label: 'Gasto',         icon: HiOutlineCurrencyDollar,color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300' },
  plant:     { label: 'Planta',        icon: HiOutlineSparkles,      color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300' },
  bookmark:  { label: 'Enlace',        icon: HiOutlineExternalLink,  color: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300' },
  workout:   { label: 'Rutina Gym',    icon: FaDumbbell,             color: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300' },
  backup:    { label: 'Sistema',       icon: HiOutlineDatabase,      color: 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300' },
};

/** Component to highlight search matches */
function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query.trim()) return <>{text}</>;
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="bg-amber-200 dark:bg-amber-700/60 text-inherit rounded-sm px-px">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

/** Component to parse inline **bold** text */
function ParseInlineBold({ text }: { text: string }) {
  const parts = text.split(/(\*\*.*?\*\*)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={i} className="font-dm-sans font-bold text-gray-950 dark:text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      })}
    </>
  );
}

/** Component to render structured Markdown responses gracefully with UX polish */
function MarkdownRenderer({ content }: { content: string }) {
  const lines = content.split('\n');

  return (
    <div className="space-y-3 font-inter text-sm sm:text-base leading-relaxed sm:leading-7 tracking-normal text-gray-800 dark:text-gray-200">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-2" />;

        // Final follow-up question (e.g. "¿Te gustaría que te ayude...?")
        if (line.startsWith('¿') || (line.endsWith('?') && line.length < 130)) {
          return (
            <div key={idx} className="mt-5 p-3.5 bg-indigo-50/90 dark:bg-indigo-950/60 rounded-2xl border border-indigo-200/70 dark:border-indigo-900/60 text-indigo-900 dark:text-indigo-200 text-xs sm:text-sm font-inter font-medium flex items-start gap-2.5 shadow-sm">
              <span className="text-base shrink-0 mt-0.5">💡</span>
              <div className="flex-1 leading-relaxed"><ParseInlineBold text={line} /></div>
            </div>
          );
        }

        // Section header (e.g. "Estilo La Michoacana:" or "**Estilo La Michoacana:**")
        if (line.endsWith(':') && line.length < 80 && !line.startsWith('-') && !line.startsWith('*')) {
          return (
            <div key={idx} className="pt-4 pb-1">
              <h4 className="font-dm-sans font-bold text-sm sm:text-base text-indigo-600 dark:text-indigo-400 tracking-tight flex items-center gap-2 pb-1.5 border-b border-indigo-100 dark:border-indigo-950/60">
                <span className="size-2 rounded-full bg-indigo-500 shrink-0" />
                <ParseInlineBold text={line} />
              </h4>
            </div>
          );
        }

        // Numbered item (e.g., "1. **Horchata La Michoacana**")
        const numberedMatch = line.match(/^(\d+)\.\s+(.*)/);
        if (numberedMatch) {
          return (
            <div key={idx} className="flex items-start gap-3 pt-2 pb-0.5">
              <span className="flex items-center justify-center size-6 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-dm-sans text-xs font-bold shrink-0 mt-0.5 shadow-sm">
                {numberedMatch[1]}
              </span>
              <div className="flex-1 text-gray-900 dark:text-gray-100 font-dm-sans text-sm sm:text-base leading-snug">
                <ParseInlineBold text={numberedMatch[2]} />
              </div>
            </div>
          );
        }

        // Bullet item (e.g., "- **Ingredientes:** Leche...")
        const bulletMatch = line.match(/^[\-\*]\s+(.*)/);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-3 pl-3 py-1">
              <span className="size-2 rounded-full bg-indigo-500 dark:bg-indigo-400 shrink-0 mt-2.5 shadow-xs" />
              <div className="flex-1 text-gray-700 dark:text-gray-300 text-sm sm:text-base leading-relaxed">
                <ParseInlineBold text={bulletMatch[1]} />
              </div>
            </div>
          );
        }

        // Regular text line
        return (
          <p key={idx} className="text-gray-800 dark:text-gray-200 leading-relaxed">
            <ParseInlineBold text={line} />
          </p>
        );
      })}
    </div>
  );
}

function readStoredGeminiKey(): string {
  try {
    return localStorage.getItem('ac_gemini_api_key') || '';
  } catch {
    return '';
  }
}

function writeStoredGeminiKey(key: string): void {
  try {
    localStorage.setItem('ac_gemini_api_key', key);
  } catch {
    // Ignore storage access errors in private browsing modes
  }
}

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return fallback;
  } catch {
    return fallback;
  }
}

function writeBoolPref(key: string, val: boolean): void {
  try {
    localStorage.setItem(key, val ? '1' : '0');
  } catch {
    // Ignore private mode restrictions
  }
}

export default function CommandPalette({
  isOpen,
  onClose,
  initialMode = 'search',
  autoStartVoice = false,
  onAutoVoiceConsumed,
}: CommandPaletteProps) {
  const [mode, setMode] = useState<'search' | 'ai'>(initialMode);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // AI & Voice Assistant State
  const [apiKey, setApiKey] = useState<string>(() => {
    return import.meta.env.VITE_GEMINI_API_KEY || readStoredGeminiKey();
  });
  const [tempApiKeyInput, setTempApiKeyInput] = useState('');
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiChat, setAiChat] = useState<ChatMessage[]>([]);
  const [aiThinking, setAiThinking] = useState(false);

  const [autoSaveVoice, setAutoSaveVoice] = useState<boolean>(() =>
    readBoolPref('ac_ai_autosave_voice_v1', true)
  );
  const [speakReplies, setSpeakReplies] = useState<boolean>(() =>
    readBoolPref('ac_ai_speak_reply_v1', false)
  );
  const [guardStatus, setGuardStatus] = useState(() => getFreeAiStatus());

  useEffect(() => {
    const syncGuard = () => setGuardStatus(getFreeAiStatus());
    window.addEventListener('ac_ai_guard_changed', syncGuard);
    if (isOpen) syncGuard();
    return () => window.removeEventListener('ac_ai_guard_changed', syncGuard);
  }, [isOpen]);

  // Live Voice Dictation State
  const [isListening, setIsListening] = useState(false);
  const [voiceEngineMode, setVoiceEngineMode] = useState<'speech_api' | 'audio_recorder'>('speech_api');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [listeningSec, setListeningSec] = useState(0);

  const voiceSessionRef = useRef<ActiveVoiceSession | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { toast } = useToast();

  // Focus input, sync mode, and clean up voice when modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setQuery('');
      setResults([]);
      setActiveIndex(-1);
      if (initialMode === 'search') {
        setTimeout(() => inputRef.current?.focus(), 80);
        searchAll('');
      } else if (!autoStartVoice) {
        setTimeout(() => aiInputRef.current?.focus(), 80);
      }
    } else {
      voiceSessionRef.current?.cancel();
      voiceSessionRef.current = null;
      setIsListening(false);
      setLiveTranscript('');
      setListeningSec(0);
      stopAssistantSpeech();
    }
  }, [isOpen, initialMode]);

  // Listening timer counter
  useEffect(() => {
    if (!isListening) {
      setListeningSec(0);
      return undefined;
    }
    const interval = window.setInterval(() => {
      setListeningSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isListening]);

  // Debounced search
  useEffect(() => {
    if (mode !== 'search') return;
    const timer = setTimeout(() => {
      if (isOpen) searchAll(query);
    }, 220);
    return () => clearTimeout(timer);
  }, [query, isOpen, mode]);

  // Scroll chat to bottom
  useEffect(() => {
    if (mode === 'ai') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiChat, aiThinking, mode]);

  const handleSelectResult = (path: string, item?: SearchResult) => {
    onClose();
    if (item?.type === 'backup') {
      navigate(path);
      return;
    }
    let cleanTitle = item?.rawTitle || item?.title || '';
    // Strip leading emojis and whitespace
    cleanTitle = cleanTitle.replace(/^[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\s]+/gu, '').trim();
    const joinChar = path.includes('?') ? '&' : '?';
    const targetUrl = cleanTitle ? `${path}${joinChar}search=${encodeURIComponent(cleanTitle)}` : path;
    navigate(targetUrl);
  };

  // Keyboard navigation for search mode
  useEffect(() => {
    if (!isOpen || mode !== 'search') return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(i => Math.min(i + 1, results.length - 1));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(i => Math.max(i - 1, -1));
      }
      if (e.key === 'Enter' && activeIndex >= 0 && results[activeIndex]) {
        const item = results[activeIndex];
        handleSelectResult(item.path, item);
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [isOpen, mode, results, activeIndex]);

  // Keyboard navigation for ESC in AI mode
  useEffect(() => {
    if (!isOpen || mode !== 'ai') return;
    const handle = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [isOpen, mode]);

  // Scroll active item into view
  useEffect(() => {
    if (activeIndex >= 0 && listRef.current) {
      const el = listRef.current.querySelector(`[data-idx="${activeIndex}"]`);
      el?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  const searchAll = useCallback(async (searchTerm: string) => {
    setSearching(true);
    const term = searchTerm.toLowerCase().trim();
    // Normalize diacritics so "matricula" matches "Matrícula", "cafe" matches "café", etc.
    const termNorm = term.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    try {
      // Use cached lightweight snapshot of the user's data with 2-minute TTL
      // This loads all lightweight entries once and performs 100% accent-insensitive matching client-side
      const resultsData = await fetchWithCache('search_global_dataset_v7', async () => {
        const [nts, rem, tsk, dbt, vlt, shp, prj, chk, rec, fin, plt, bkmRes] = await Promise.all([
          supabase.from('notes').select('id, title, category, content, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('reminders').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('tasks').select('id, title, description, priority, completed, due_date, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('debts').select('*').order('created_at', { ascending: false }).limit(200),
          supabase.from('vault_items').select('id, title, category, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('shopping_list').select('id, name, location, price, bought, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('creative_projects').select('id, name, description, category, status, emoji, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('monthly_checklist_items').select('id, title, category, created_at').eq('active', true).order('created_at', { ascending: false }).limit(200),
          supabase.from('recipes').select('id, name, description, category, emoji, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('finance_expenses').select('id, concept, amount, category, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('plants').select('id, nickname, species, location, notes, emoji, created_at').order('created_at', { ascending: false }).limit(200),
          supabase.from('bookmarks').select('id, title, url, category, created_at').order('created_at', { ascending: false }).limit(200),
        ]);

        return { nts, rem, tsk, dbt, vlt, shp, prj, chk, rec, fin, plt, bkmRes };
      }, 2 * 60 * 1000);

      const { nts, rem, tsk, dbt, vlt, shp, prj, chk, rec, fin, plt, bkmRes } = resultsData;

      const items: SearchResult[] = [];
      const push = (r: SearchResult) => items.push(r);

      // Helper function for diacritics removal
      const normalize = (s: string | null | undefined) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      nts.data?.forEach(n => {
        if (n.category?.startsWith('Fitness_Routine_Data:') || n.category?.startsWith('System_Store:')) return;
        const match = !termNorm || normalize(n.title).includes(termNorm) || normalize(n.content).includes(termNorm) || normalize(n.category).includes(termNorm);
        if (match) {
          push({ id: n.id, type: 'note', title: n.title, subtitle: n.category || n.content?.slice(0, 70), path: '/admin/panel/notas', icon: TYPE_META.note.icon, categoryLabel: TYPE_META.note.label, badgeColor: TYPE_META.note.color, rawTitle: n.title });
        }
      });

      // Prompts con Variables (stored in notes System_Store:prompt_templates)
      const promptStoreRow = nts.data?.find(n => n.category === 'System_Store:prompt_templates');
      if (promptStoreRow?.content) {
        try {
          const parsedPrompts = JSON.parse(promptStoreRow.content);
          if (Array.isArray(parsedPrompts)) {
            parsedPrompts.forEach((p: any) => {
              const match = !termNorm || normalize(p.title).includes(termNorm) || normalize(p.category).includes(termNorm) || normalize(p.body).includes(termNorm);
              if (match) {
                push({ id: p.id, type: 'note', title: p.title, subtitle: `Prompt · ${p.category}`, path: '/admin/panel/prompts', icon: TYPE_META.note.icon, categoryLabel: 'Prompts', badgeColor: TYPE_META.backup.color, rawTitle: p.title });
              }
            });
          }
        } catch {}
      }

      rem.data?.forEach(r => {
        const anchorStr = extractReminderAnchorDate(r);
        const rMeta = parseReminderMeta(r);
        const recSummary = formatRecurrenceSummary(rMeta, anchorStr);
        const nextDt = getNextReminderOccurrence(anchorStr, rMeta);
        const nextStr = nextDt ? toLocalDateStr(nextDt) : anchorStr || 'Sin fecha';
        const match =
          !termNorm ||
          normalize(r.title).includes(termNorm) ||
          normalize(rMeta.category).includes(termNorm) ||
          normalize(recSummary).includes(termNorm) ||
          normalize(rMeta.cleanNotes).includes(termNorm);
        if (match) {
          push({
            id: r.id,
            type: 'reminder',
            title: r.title,
            subtitle: `${recSummary} · Próximo: ${nextStr}${r.time ? ` · ${r.time}` : ''}`,
            path: '/admin/panel/recordatorios',
            icon: TYPE_META.reminder.icon,
            categoryLabel: TYPE_META.reminder.label,
            badgeColor: TYPE_META.reminder.color,
            rawTitle: r.title,
          });
        }
      });

      tsk.data?.forEach(t => {
        const meta = parseTaskMeta(t);
        const match =
          !termNorm ||
          normalize(t.title).includes(termNorm) ||
          normalize(meta.cleanDescription).includes(termNorm) ||
          normalize(meta.area).includes(termNorm) ||
          normalize(meta.priority).includes(termNorm) ||
          meta.tags.some(tg => normalize(tg).includes(termNorm));
        if (match) {
          const tagsText = meta.tags.length > 0 ? ` · #${meta.tags.join(' #')}` : '';
          push({
            id: t.id,
            type: 'task',
            title: t.title,
            subtitle: `${meta.area} · ${meta.priority}${tagsText} · ${t.completed ? '✓ Completada' : t.due_date ? `Vence: ${t.due_date}` : 'Pendiente'}`,
            path: '/admin/panel/pendientes',
            icon: TYPE_META.task.icon,
            categoryLabel: TYPE_META.task.label,
            badgeColor: TYPE_META.task.color,
            rawTitle: t.title,
          });
        }
      });

      dbt.data?.forEach((d: any) => {
        const isPayable = d.type === 'payable' || (d.concept && d.concept.startsWith('[Yo Debo]'));
        const cleanConcept = d.concept ? d.concept.replace(/^\[(Yo Debo|Me Deben)\]\s*/i, '') : '';
        const match = !termNorm || normalize(d.debtor_name).includes(termNorm) || (cleanConcept && normalize(cleanConcept).includes(termNorm));
        if (match) {
          const typeLabel = isPayable ? 'Yo Debo' : 'Me Deben';
          const statusLabel = d.settled ? (isPayable ? '✓ Pagada' : '✓ Cobrada') : (isPayable ? 'Por Pagar' : 'Por Cobrar');
          push({ 
            id: d.id, 
            type: 'debt', 
            title: `${d.debtor_name} (${typeLabel})`, 
            subtitle: `$${d.amount.toLocaleString()} · ${statusLabel}${cleanConcept ? ` · ${cleanConcept}` : ''}`, 
            path: '/admin/panel/deudas', 
            icon: TYPE_META.debt.icon, 
            categoryLabel: typeLabel, 
            badgeColor: isPayable ? 'rose' : TYPE_META.debt.color, 
            rawTitle: d.debtor_name 
          });
        }
      });

      vlt.data?.forEach(v => {
        const match = !termNorm || normalize(v.title).includes(termNorm) || normalize(v.category).includes(termNorm);
        if (match) {
          const sub = v.category
            ? `${v.category} · 🔒 Contenido protegido en Bóveda`
            : '🔒 Contenido protegido en Bóveda';

          push({ id: v.id, type: 'vault', title: v.title, subtitle: sub, path: '/admin/panel/vault', icon: TYPE_META.vault.icon, categoryLabel: TYPE_META.vault.label, badgeColor: TYPE_META.vault.color, rawTitle: v.title });
        }
      });

      shp.data?.forEach(s => {
        const match = !termNorm || normalize(s.name).includes(termNorm) || normalize(s.location).includes(termNorm);
        if (match) {
          push({ id: s.id, type: 'shopping', title: s.name, subtitle: `${s.bought ? '✓ Comprado' : 'Por comprar'}${s.location ? ` · ${s.location}` : ''}`, path: '/admin/panel/compras', icon: TYPE_META.shopping.icon, categoryLabel: TYPE_META.shopping.label, badgeColor: TYPE_META.shopping.color, rawTitle: s.name });
        }
      });

      prj.data?.forEach(p => {
        const match = !termNorm || normalize(p.name).includes(termNorm) || normalize(p.description).includes(termNorm) || normalize(p.category).includes(termNorm);
        if (match) {
          push({ id: p.id, type: 'project', title: `${p.emoji || '🎨'} ${p.name}`, subtitle: p.category, path: '/admin/panel/proyectos', icon: TYPE_META.project.icon, categoryLabel: TYPE_META.project.label, badgeColor: TYPE_META.project.color, rawTitle: p.name });
        }
      });

      chk.data?.forEach(c => {
        const target = parseChecklistTarget(c);
        const freqLabel = formatChecklistFrequency(target);
        const match = !termNorm || normalize(c.title).includes(termNorm) || normalize(freqLabel).includes(termNorm);
        if (match) {
          push({ id: c.id, type: 'checklist', title: c.title, subtitle: `Checklist mensual · ${freqLabel}`, path: '/admin/panel/checklist', icon: TYPE_META.checklist.icon, categoryLabel: TYPE_META.checklist.label, badgeColor: TYPE_META.checklist.color, rawTitle: c.title });
        }
      });

      rec.data?.forEach(r => {
        const match = !termNorm || normalize(r.name).includes(termNorm) || normalize(r.category).includes(termNorm) || normalize(r.description).includes(termNorm);
        if (match) {
          push({ id: r.id, type: 'recipe', title: `${r.emoji || '🍽️'} ${r.name}`, subtitle: r.category, path: '/admin/panel/recetas', icon: TYPE_META.recipe.icon, categoryLabel: TYPE_META.recipe.label, badgeColor: TYPE_META.recipe.color, rawTitle: r.name });
        }
      });

      fin.data?.forEach(f => {
        const match = !termNorm || normalize(f.concept).includes(termNorm) || normalize(f.category).includes(termNorm);
        if (match) {
          push({ id: f.id, type: 'finance', title: f.concept, subtitle: `$${f.amount} · ${f.category}`, path: '/admin/panel/finanzas', icon: TYPE_META.finance.icon, categoryLabel: TYPE_META.finance.label, badgeColor: TYPE_META.finance.color, rawTitle: f.concept });
        }
      });

      plt.data?.forEach(p => {
        const match = !termNorm || normalize(p.nickname).includes(termNorm) || normalize(p.species).includes(termNorm) || normalize(p.notes).includes(termNorm);
        if (match) {
          push({ id: p.id, type: 'plant', title: `${p.emoji || '🪴'} ${p.nickname}`, subtitle: `${p.species}${p.location ? ` · ${p.location}` : ''}`, path: '/admin/panel/plantas', icon: TYPE_META.plant.icon, categoryLabel: TYPE_META.plant.label, badgeColor: TYPE_META.plant.color, rawTitle: p.nickname });
        }
      });

      bkmRes.data?.forEach(b => {
        const match = !termNorm || normalize(b.title).includes(termNorm) || normalize(b.url).includes(termNorm) || normalize(b.category).includes(termNorm);
        if (match) {
          push({ id: b.id, type: 'bookmark', title: b.title, subtitle: `${b.category || 'General'} · ${b.url}`, path: '/admin/panel/enlaces', icon: TYPE_META.bookmark.icon, categoryLabel: TYPE_META.bookmark.label, badgeColor: TYPE_META.bookmark.color, rawTitle: b.title });
        }
      });

      // Workout Routines (stored in notes with category Fitness_Routine_Data:)
      nts.data?.filter(n => n.category?.startsWith('Fitness_Routine_Data:')).forEach(w => {
        let routineSub = 'Rutina de Entrenamiento Gym';
        try {
          const parsed = JSON.parse(w.content);
          routineSub = `${parsed.dayType === 'Dia_A' ? '⚡ Día A' : '🔥 Día B'} • ${parsed.focusMuscles} (${parsed.exercises?.length || 0} ejercicios)`;
        } catch {}
        const match = !termNorm || normalize(w.title).includes(termNorm) || normalize(routineSub).includes(termNorm);
        if (match) {
          push({
            id: w.id,
            type: 'workout',
            title: w.title.replace('🏋️ ', ''),
            subtitle: routineSub,
            path: '/admin/panel/entrenamiento',
            icon: TYPE_META.workout.icon,
            categoryLabel: TYPE_META.workout.label,
            badgeColor: TYPE_META.workout.color,
            rawTitle: w.title,
          });
        }
      });

      // Quick navigation to new modules (Backup, Calendar 360, Divisor, CMS, Papelera)
      const moduleShortcuts = [
        { id: 'sys_calendario', title: 'Calendario Maestro 360°', subtitle: 'Agenda unificada de tareas, fechas, plantas y finanzas', path: '/admin/panel/calendario', keywords: ['calendario', 'agenda', '360', 'mes'] },
        { id: 'sys_dieta', title: 'Planificador de Dieta Diaria', subtitle: 'Configura Desayuno, Comida, Cena y Colación por día a partir de tus recetas', path: '/admin/panel/recetas?tab=dieta', keywords: ['dieta', 'menu', 'desayuno', 'comida', 'cena', 'platillos', 'nutricion'] },
        { id: 'sys_mandado_lista', title: 'Mi Lista de Compra del Mandado', subtitle: 'Arma y filtra tu lista de pendientes antes de ir al supermercado o tienda', path: '/admin/panel/compras?mandado=true', keywords: ['mi lista', 'lista de compras', 'mandado', 'supermercado', 'super', 'pendientes'] },
        { id: 'sys_mandado_scanner', title: 'Escáner de Mandado con Cámara', subtitle: 'Analiza fotos de tickets o lista para completar o agregar mandado', path: '/admin/panel/compras?scan=1', keywords: ['escaner', 'ticket', 'foto', 'camara', 'mandado', 'compras'] },
        { id: 'sys_divisor', title: 'Divisor de Cuentas Grupales', subtitle: 'Cálculo por personas/grupos y envío por WhatsApp', path: '/admin/panel/divisor', keywords: ['divisor', 'cuentas', 'dividir', 'grupos', 'whatsapp'] },
        { id: 'sys_prompts', title: 'Prompts & Variables', subtitle: 'Plantillas dinámicas {{variable}} listas para copiar', path: '/admin/panel/prompts', keywords: ['prompts', 'plantillas', 'variables'] },
        { id: 'sys_portafolio', title: 'Mini-CMS del Portafolio', subtitle: 'Editar Hero y proyectos de la web pública', path: '/admin/panel/portafolio', keywords: ['portafolio', 'cms', 'hero', 'publico'] },
        { id: 'sys_papelera', title: 'Papelera de Reciclaje (30 días)', subtitle: 'Recuperar elementos eliminados recientemente', path: '/admin/panel/papelera', keywords: ['papelera', 'recuperar', 'eliminados', 'basura'] },
        { id: 'system_backup_module', title: 'Respaldo & Recuperación de Base de Datos', subtitle: 'Centro de exportación total (15 tablas), descarga JSON/CSV y restauración', path: '/admin/panel/respaldo', keywords: ['respaldo', 'backup', 'recuperacion', 'restaurar', 'exportar', 'base de datos'] },
      ];
      moduleShortcuts.forEach((mod) => {
        if (!termNorm || mod.keywords.some(k => k.includes(termNorm) || termNorm.includes(k)) || normalize(mod.title).includes(termNorm)) {
          push({
            id: mod.id,
            type: 'backup',
            title: mod.title,
            subtitle: mod.subtitle,
            path: mod.path,
            icon: TYPE_META.backup.icon,
            categoryLabel: TYPE_META.backup.label,
            badgeColor: TYPE_META.backup.color,
            rawTitle: mod.title,
          });
        }
      });

      setResults(items);
      setActiveIndex(-1);
    } catch (err) {
      console.error('Error en búsqueda global:', err);
    } finally {
      setSearching(false);
    }
  }, []);

  const saveApiKey = () => {
    const key = tempApiKeyInput.trim();
    if (!key) return;
    writeStoredGeminiKey(key);
    resetFreeAiLock();
    setApiKey(key);
    setShowKeyConfig(false);
    toast.success('¡Gemini API Key guardada con protección $0 USD!');
  };

  const getActiveApiKey = () => {
    return import.meta.env.VITE_GEMINI_API_KEY || apiKey || readStoredGeminiKey();
  };

  const toggleAutoSaveVoice = () => {
    setAutoSaveVoice((prev) => {
      const next = !prev;
      writeBoolPref('ac_ai_autosave_voice_v1', next);
      return next;
    });
  };

  const toggleSpeakReplies = () => {
    setSpeakReplies((prev) => {
      const next = !prev;
      writeBoolPref('ac_ai_speak_reply_v1', next);
      if (!next) stopAssistantSpeech();
      return next;
    });
  };

  const executeSingleEntry = async (msgIndex: number, actionIndex: number, action: AiActionPayload) => {
    setAiChat((prev) =>
      prev.map((m, mIdx) => {
        if (mIdx !== msgIndex || !m.actions) return m;
        return {
          ...m,
          actions: m.actions.map((entry, aIdx) =>
            aIdx === actionIndex ? { ...entry, status: 'executing' } : entry
          ),
        };
      })
    );

    try {
      const receipt = await executeAiAction(action);
      setAiChat((prev) =>
        prev.map((m, mIdx) => {
          if (mIdx !== msgIndex || !m.actions) return m;
          return {
            ...m,
            actions: m.actions.map((entry, aIdx) =>
              aIdx === actionIndex ? { ...entry, status: 'executed', receipt } : entry
            ),
          };
        })
      );
      toast.undoable(`Registrado en ${receipt.moduleLabel}: ${action.summary}`, async () => {
        await handleUndoEntry(msgIndex, actionIndex, receipt, true);
      });
    } catch (err: any) {
      setAiChat((prev) =>
        prev.map((m, mIdx) => {
          if (mIdx !== msgIndex || !m.actions) return m;
          return {
            ...m,
            actions: m.actions.map((entry, aIdx) =>
              aIdx === actionIndex ? { ...entry, status: 'pending' } : entry
            ),
          };
        })
      );
      toast.error('Error al registrar: ' + (err?.message || 'Intenta nuevamente'));
    }
  };

  const handleUndoEntry = async (
    msgIndex: number,
    actionIndex: number,
    receipt?: ExecutedActionReceipt,
    silentToast = false
  ) => {
    if (!receipt) return;
    try {
      await undoExecutedAiAction(receipt);
      setAiChat((prev) =>
        prev.map((m, mIdx) => {
          if (mIdx !== msgIndex || !m.actions) return m;
          return {
            ...m,
            actions: m.actions.map((entry, aIdx) =>
              aIdx === actionIndex ? { ...entry, status: 'undone', receipt: undefined } : entry
            ),
          };
        })
      );
      if (!silentToast) {
        toast.info('Registro deshecho correctamente ↩️');
      }
    } catch (err: any) {
      toast.error('No se pudo deshacer: ' + (err?.message || 'Error'));
    }
  };

  const handleConfirmAllPending = async (msgIndex: number, entries: ChatActionEntry[]) => {
    for (let idx = 0; idx < entries.length; idx++) {
      if (entries[idx].status === 'pending' || entries[idx].status === 'undone') {
        await executeSingleEntry(msgIndex, idx, entries[idx].action);
      }
    }
  };

  const submitToAssistant = async (input: {
    text?: string;
    fromVoice?: boolean;
    audio?: { base64: string; mimeType: string; durationSec: number };
  }) => {
    const promptText = (input.text || '').trim();
    if ((!promptText && !input.audio) || aiThinking) return;

    const currentKey = getActiveApiKey();
    if (!currentKey) {
      setShowKeyConfig(true);
      toast.info('Configura tu llave gratuita de Gemini API para usar el Asistente por Voz.');
      return;
    }

    try {
      assertFreeAiAllowed();
    } catch (guardErr: any) {
      const msg = guardErr?.message || 'Límite gratuito de IA alcanzado ($0 USD).';
      toast.error(msg);
      setAiChat((prev) => [
        ...prev,
        { role: 'assistant', content: `🛡️ **Protección $0 USD activa:** ${msg}` },
      ]);
      return;
    }

    const userDisplayContent = input.audio
      ? `🎙️ Nota de voz dictada (${input.audio.durationSec}s)`
      : promptText;

    const baseChat: ChatMessage[] = [
      ...aiChat,
      { role: 'user', content: userDisplayContent, viaVoice: Boolean(input.fromVoice || input.audio) },
    ];
    setAiChat(baseChat);
    if (!input.audio) setAiPrompt('');
    setAiThinking(true);

    try {
      const currentMonthYear = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
      const aiContextData = await fetchWithCache('ai_db_snapshot_v9', async () => {
        const [exp, tsk, dbt, vlt, shp, tripListRaw, rem, nts, prj, chk, chkLogs, chkProg, rec, dietRaw, plt, bkm, sal] = await Promise.all([
          supabase.from('finance_expenses').select('amount, category, concept, created_at').order('created_at', { ascending: false }).limit(25),
          supabase.from('tasks').select('title, description, priority, completed, due_date').order('created_at', { ascending: false }).limit(25),
          supabase.from('debts').select('*').order('created_at', { ascending: false }).limit(40),
          supabase.from('vault_items').select('id, title, category').limit(25),
          supabase.from('shopping_list').select('id, name, location, bought, quantity, price').limit(120),
          loadSystemData<MandadoTripListState>(MANDADO_TRIP_LIST_STORE_KEY, EMPTY_MANDADO_TRIP_LIST),
          supabase.from('reminders').select('*').order('created_at', { ascending: false }).limit(25),
          supabase.from('notes').select('title, category, content').order('created_at', { ascending: false }).limit(25),
          supabase.from('creative_projects').select('name, category, status, description').limit(25),
          supabase.from('monthly_checklist_items').select('id, title, category').eq('active', true).limit(40),
          supabase.from('monthly_checklist_logs').select('item_id, completed').eq('month_year', currentMonthYear),
          loadSystemData<ChecklistProgressMap>(CHECKLIST_PROGRESS_STORE_KEY, {}),
          supabase.from('recipes').select('id, name, category, ingredients, description').limit(60),
          loadSystemData<WeeklyDietPlan>(DIET_PLAN_STORE_KEY, {} as WeeklyDietPlan),
          supabase.from('plants').select('nickname, species, location, watering_frequency_days, last_watered_at').limit(25),
          supabase.from('bookmarks').select('title, url, category').limit(25),
          supabase.from('finance_salary').select('amount').limit(1),
        ]);
        return { exp, tsk, dbt, vlt, shp, tripListRaw, rem, nts, prj, chk, chkLogs, chkProg, rec, dietRaw, plt, bkm, sal };
      }, 3 * 60 * 1000);

      const { exp, tsk, dbt, vlt, shp, tripListRaw, rem, nts, prj, chk, chkLogs, chkProg, rec, dietRaw, plt, bkm, sal } = aiContextData;
      const normalizedTripList = normalizeMandadoTripList(tripListRaw);
      const shoppingById = new Map<string, any>((shp.data || []).map((s: any) => [s.id, s]));
      const activeTripResolved = normalizedTripList.itemIds
        .map((id) => shoppingById.get(id))
        .filter(Boolean);
      const normalizedDiet = normalizeWeeklyDietPlan(dietRaw);
      const recipeNameMap = new Map<string, string>((rec.data || []).map((r: any) => [r.id, r.name]));
      const formattedDietLines = DIET_DAYS.map((d) => {
        const daySlots = MEAL_SLOTS.map((slot) => {
          const items = (normalizedDiet[d.key]?.[slot.key] || [])
            .map((e) => {
              const nm = recipeNameMap.get(e.recipeId);
              return nm ? `${nm}${e.portion ? ` (${e.portion})` : ''}` : null;
            })
            .filter(Boolean);
          return items.length > 0 ? `${slot.label}: ${items.join(', ')}` : null;
        }).filter(Boolean);
        return daySlots.length > 0 ? `- ${d.label}: ${daySlots.join(' | ')}` : null;
      }).filter(Boolean);

      const salaryAmount = sal.data?.[0]?.amount || 0;
      const debtsRaw = dbt.data || [];
      const receivablesList = debtsRaw.filter((d: any) => d.type !== 'payable' && !(d.concept && d.concept.startsWith('[Yo Debo]')));
      const payablesList = debtsRaw.filter((d: any) => d.type === 'payable' || (d.concept && d.concept.startsWith('[Yo Debo]')));
      const pendingReceivablesTotal = receivablesList.filter((d: any) => !d.settled).reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0);
      const pendingPayablesTotal = payablesList.filter((d: any) => !d.settled).reduce((acc: number, curr: any) => acc + (Number(curr.amount) || 0), 0);
      const netDebtsBalance = pendingReceivablesTotal - pendingPayablesTotal;

      const formattedContext = `
${buildTemporalPromptHeader()}

💵 SALARIO CONFIGURADO:
- Salario Mensual: $${salaryAmount}
- Salario Quincenal: $${salaryAmount / 2}

📌 TAREAS / PENDIENTES:
${tsk.data?.map(t => {
  const m = parseTaskMeta(t);
  return `- [${t.completed ? 'Completada' : m.status}] (Área: ${m.area} · Prioridad: ${m.priority}${m.tags.length ? ` · Etiquetas: ${m.tags.join(', ')}` : ''}) ${t.title}${t.due_date ? ` (Vence: ${t.due_date})` : ''}${m.cleanDescription ? ` — Notas: ${m.cleanDescription.slice(0, 80)}` : ''}`;
}).join('\n') || 'Ninguna'}

🔔 CALENDARIO & RECORDATORIOS:
${rem.data?.map((r: any) => {
  const anchorStr = extractReminderAnchorDate(r);
  const rMeta = parseReminderMeta(r);
  const recSummary = formatRecurrenceSummary(rMeta, anchorStr);
  const nextDt = getNextReminderOccurrence(anchorStr, rMeta);
  const nextStr = nextDt ? toLocalDateStr(nextDt) : anchorStr || 'Sin fecha';
  return `- ${r.title} [${rMeta.category} · ${recSummary}] Próxima fecha: ${nextStr}${r.time ? ` ${r.time}` : ''}${rMeta.cleanNotes ? ` — ${rMeta.cleanNotes.slice(0, 70)}` : ''}`;
}).join('\n') || 'Ninguno'}

💰 CUENTAS QUE ME DEBEN (POR COBRAR): $${pendingReceivablesTotal}
${receivablesList.map((d: any) => `- [${d.settled ? 'Cobrada' : 'Pendiente'}] ${d.debtor_name}: $${d.amount}${d.concept ? ` (${d.concept.replace(/^\[(Yo Debo|Me Deben)\]\s*/i, '')})` : ''}`).join('\n') || 'Ninguna'}

💳 DEUDAS QUE YO DEBO (POR PAGAR): $${pendingPayablesTotal}
${payablesList.map((d: any) => `- [${d.settled ? 'Pagada' : 'Pendiente'}] A: ${d.debtor_name}: $${d.amount}${d.concept ? ` (${d.concept.replace(/^\[(Yo Debo|Me Deben)\]\s*/i, '')})` : ''}`).join('\n') || 'Ninguna'}

⚖️ BALANCE NETO DEUDAS: ${netDebtsBalance >= 0 ? `+$${netDebtsBalance} (a favor)` : `-$${Math.abs(netDebtsBalance)} (en contra)`}

📊 GASTOS RECIENTES:
${exp.data?.map(e => `- $${e.amount} [${e.category}] ${e.concept || ''} (${(e as any).date || (e.created_at ? e.created_at.split('T')[0] : 'Base')})`).join('\n') || 'Ninguno'}

🛒 MANDADO Y LISTA DE COMPRAS:
${shp.data?.slice(0, 45).map((s: any) => `- [${s.bought ? 'Comprado' : 'Por comprar'}] ${s.name}${s.price !== null && s.price !== undefined ? ` ($${s.price})` : ' (Sin precio)'}${s.location ? ` @ ${s.location}` : ''}`).join('\n') || 'Ninguno'}

🛍️ MI LISTA DE COMPRA ACTIVA (SELECCIONADA PARA IR AL SÚPER${normalizedTripList.label ? ` — ${normalizedTripList.label}` : ''}):
${activeTripResolved.length > 0 ? activeTripResolved.map((s: any) => `- [${s.bought ? 'Ya comprado' : 'Pendiente en carrito'}] ${s.name}${s.price !== null && s.price !== undefined ? ` (~$${s.price})` : ''}`).join('\n') : 'Sin lista activa armada en este momento'}

📋 CHECKLIST MENSUAL (${currentMonthYear}):
${chk.data?.map((c: any) => {
  const target = parseChecklistTarget(c);
  const logDone = chkLogs?.data?.find((l: any) => l.item_id === c.id)?.completed;
  const doneCount = resolveItemMonthCount(c.id, currentMonthYear, target, chkProg || {}, logDone);
  return `- [${doneCount >= target ? 'Completado' : 'En progreso'}] ${c.title} (${doneCount}/${target} repeticiones este mes)`;
}).join('\n') || 'Ninguno'}

🍽️ RECETAS & DIETA:
${rec.data?.map(r => `- ${r.name} [${r.category}]${r.ingredients ? ` (${r.ingredients.map((i: any) => i.name).join(', ')})` : ''}`).join('\n') || 'Ninguna'}
${formattedDietLines.length > 0 ? `Dieta configurada:\n${formattedDietLines.join('\n')}` : ''}

🪴 PLANTAS:
${plt.data?.map(p => `- ${p.nickname} (${p.species}) · riego cada ${p.watering_frequency_days}d · último: ${p.last_watered_at || 'Sin fecha'}`).join('\n') || 'Ninguna'}

📝 NOTAS:
${nts.data?.filter(n => !n.category?.startsWith('Fitness_Routine_Data:') && !n.category?.startsWith('System_Store:')).map(n => `- ${n.title} [${n.category}]: ${n.content?.slice(0, 90) || ''}`).join('\n') || 'Ninguna'}

🎨 PROYECTOS:
${prj.data?.map(p => `- ${p.name} [${p.category}, ${p.status}]`).join('\n') || 'Ninguno'}

🔒 BÓVEDA (TÍTULOS):
${vlt.data?.map(v => `- ${v.title} [${v.category || 'General'}]`).join('\n') || 'Ninguno'}

🔗 ENLACES:
${bkm.data?.map(b => `- ${b.title}: ${b.url}`).join('\n') || 'Ninguno'}
`.trim();

      const recentHistory = aiChat
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'Andrés' : 'Asistente'}: ${m.content.slice(0, 260)}`)
        .join('\n');

      const requestParts: any[] = [];
      if (input.audio) {
        requestParts.push({
          text: `DATOS ACTUALES DEL PANEL:\n${formattedContext}\n\n${
            recentHistory ? `HISTORIAL RECIENTE:\n${recentHistory}\n\n` : ''
          }INSTRUCCIÓN: Escucha el siguiente comando de voz de Andrés, atiende su solicitud o registra los pendientes, fechas en calendario, gastos, mandado, deudas o notas que mencione.`,
        });
        requestParts.push({
          inline_data: {
            mime_type: input.audio.mimeType,
            data: input.audio.base64,
          },
        });
      } else {
        requestParts.push({
          text: `DATOS ACTUALES DEL PANEL:\n${formattedContext}\n\n${
            recentHistory ? `HISTORIAL RECIENTE:\n${recentHistory}\n\n` : ''
          }SOLICITUD DE ANDRÉS: "${promptText}"`,
        });
      }

      let answer = '';
      let lastError = '';

      let discoveredModels: string[] = [];
      try {
        const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
          headers: { 'x-goog-api-key': currentKey },
        });
        const listData = await listRes.json();
        if (listData.models && Array.isArray(listData.models)) {
          const excluded = ['embedding', 'imagen', 'veo', 'tts', 'audio', 'aqa', 'lyria', 'robotics', 'computer-use'];
          discoveredModels = listData.models
            .filter((m: any) => m.supportedGenerationMethods?.includes('generateContent'))
            .map((m: any) => String(m.name || '').replace(/^models\//, ''))
            .filter(
              (name: string) =>
                name.startsWith('gemini-') && !excluded.some((kw) => name.toLowerCase().includes(kw))
            );
        }
      } catch {
        // Fallback static list
      }

      const candidateModels = resolveFreeTierModels(discoveredModels);

      const requestPayload = {
        system_instruction: {
          parts: [{ text: AI_VOICE_SYSTEM_INSTRUCTIONS }],
        },
        contents: [{ parts: requestParts }],
      };

      for (const modelName of candidateModels) {
        try {
          assertFreeAiAllowed();
          recordFreeAiAttempt();
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': currentKey,
              },
              body: JSON.stringify(requestPayload),
            }
          );
          const data = await res.json();
          if (!res.ok) {
            const errMsg = data?.error?.message || `HTTP ${res.status}`;
            const errStatus = data?.error?.status || '';
            if (isQuotaOrBillingApiError(res.status, errMsg, errStatus)) {
              throw tripFreeAiCircuitBreaker(res.status, errMsg, errStatus);
            }
            lastError = errMsg;
            continue;
          }

          recordFreeAiTokens(data?.usageMetadata);

          const parts = data?.candidates?.[0]?.content?.parts;
          const extractedText = Array.isArray(parts)
            ? parts
                .filter((p: any) => !p.thought && typeof p.text === 'string')
                .map((p: any) => p.text)
                .join('\n')
                .trim()
            : '';
          if (extractedText) {
            answer = extractedText;
            break;
          }
          if (data.error) {
            lastError = data.error.message;
          }
        } catch (e: any) {
          if (e instanceof AiFreeGuardError) {
            throw e;
          }
          lastError = e.message;
        }
      }

      if (!answer) {
        throw new Error(lastError || 'No se pudo obtener respuesta de la API.');
      }

      let sanitized = answer;
      if (sanitized.includes('Drafting the response:') || sanitized.includes('Drafting response:')) {
        sanitized = sanitized.split(/Drafting (?:the )?response:/i).pop() || sanitized;
      }
      sanitized = sanitized
        .split('\n')
        .filter((line) => !/^\s*\*\s*(User|Context|Role|Input Data|User Question|I need to|Specifically|Constraint Check):/i.test(line))
        .join('\n')
        .trim();

      const { cleanText, actions: parsedActions } = parseAiActionsFromResponse(sanitized);

      const shouldAutoExecute = autoSaveVoice && parsedActions.length > 0;
      const initialEntries: ChatActionEntry[] = parsedActions.map((act) => ({
        action: act,
        status: shouldAutoExecute ? 'executing' : 'pending',
      }));

      const assistantMsgIndex = baseChat.length;
      setAiChat([
        ...baseChat,
        {
          role: 'assistant',
          content: cleanText || 'Listo, procesé tu solicitud.',
          actions: initialEntries.length > 0 ? initialEntries : undefined,
        },
      ]);

      if (speakReplies && cleanText) {
        speakAssistantReply(cleanText);
      }

      if (shouldAutoExecute) {
        const executedReceipts: { idx: number; receipt: ExecutedActionReceipt; summary: string }[] = [];
        for (let idx = 0; idx < parsedActions.length; idx++) {
          try {
            const receipt = await executeAiAction(parsedActions[idx]);
            executedReceipts.push({ idx, receipt, summary: parsedActions[idx].summary });
            setAiChat((prev) =>
              prev.map((m, mIdx) => {
                if (mIdx !== assistantMsgIndex || !m.actions) return m;
                return {
                  ...m,
                  actions: m.actions.map((entry, aIdx) =>
                    aIdx === idx ? { ...entry, status: 'executed', receipt } : entry
                  ),
                };
              })
            );
          } catch (execErr: any) {
            setAiChat((prev) =>
              prev.map((m, mIdx) => {
                if (mIdx !== assistantMsgIndex || !m.actions) return m;
                return {
                  ...m,
                  actions: m.actions.map((entry, aIdx) =>
                    aIdx === idx ? { ...entry, status: 'pending' } : entry
                  ),
                };
              })
            );
            toast.error(`Error al guardar "${parsedActions[idx].summary}": ${execErr?.message || 'Error'}`);
          }
        }

        if (executedReceipts.length > 0) {
          const toastLabel =
            executedReceipts.length === 1
              ? `Guardado en ${executedReceipts[0].receipt.moduleLabel}: ${executedReceipts[0].summary}`
              : `${executedReceipts.length} registros guardados automáticamente`;
          toast.undoable(toastLabel, async () => {
            for (const item of executedReceipts) {
              await handleUndoEntry(assistantMsgIndex, item.idx, item.receipt, true);
            }
            toast.info('Registros deshechos ↩️');
          });
        }
      }
    } catch (err: any) {
      toast.error('Error al consultar IA: ' + err.message);
      setAiChat([
        ...baseChat,
        { role: 'assistant', content: '❌ Ocurrió un error al consultar la API de Gemini: ' + err.message },
      ]);
    } finally {
      setAiThinking(false);
    }
  };

  const handleAskAI = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await submitToAssistant({ text: aiPrompt, fromVoice: false });
  };

  const handleStartVoiceDictation = async () => {
    if (isListening) {
      voiceSessionRef.current?.stopAndSubmit();
      return;
    }
    if (aiThinking) return;

    const currentKey = getActiveApiKey();
    if (!currentKey) {
      setMode('ai');
      setShowKeyConfig(true);
      toast.info('Configura primero tu llave gratuita de Gemini API.');
      return;
    }

    try {
      assertFreeAiAllowed();
    } catch (guardErr: any) {
      setMode('ai');
      toast.error(guardErr?.message || 'Límite gratuito de IA alcanzado ($0 USD).');
      return;
    }

    stopAssistantSpeech();
    setMode('ai');
    setLiveTranscript('');
    setIsListening(true);

    try {
      const session = await startVoiceCapture({
        onModeResolved: (resolvedMode) => {
          setVoiceEngineMode(resolvedMode);
        },
        onInterimText: (text) => {
          setLiveTranscript(text);
        },
        onComplete: (result) => {
          voiceSessionRef.current = null;
          setIsListening(false);
          setLiveTranscript('');

          if (result.kind === 'text' && result.transcript.trim()) {
            void submitToAssistant({ text: result.transcript.trim(), fromVoice: true });
          } else if (result.kind === 'audio' && result.base64) {
            void submitToAssistant({
              audio: {
                base64: result.base64,
                mimeType: result.mimeType,
                durationSec: result.durationSec,
              },
              fromVoice: true,
            });
          } else {
            toast.info('No se detectó voz. Toca el micrófono e intenta de nuevo.');
          }
        },
        onError: (msg) => {
          voiceSessionRef.current = null;
          setIsListening(false);
          setLiveTranscript('');
          toast.error(msg);
        },
      });
      voiceSessionRef.current = session;
    } catch (err: any) {
      voiceSessionRef.current = null;
      setIsListening(false);
      setLiveTranscript('');
      toast.error(err?.message || 'No fue posible iniciar el micrófono.');
    }
  };

  const handleCancelVoiceDictation = () => {
    voiceSessionRef.current?.cancel();
    voiceSessionRef.current = null;
    setIsListening(false);
    setLiveTranscript('');
  };

  // Auto-start voice when opened specifically from a global Voice button
  useEffect(() => {
    if (isOpen && autoStartVoice) {
      onAutoVoiceConsumed?.();
      if (getActiveApiKey()) {
        void handleStartVoiceDictation();
      } else {
        setMode('ai');
        setShowKeyConfig(true);
      }
    }
  }, [isOpen, autoStartVoice]);


  const handleTogglePin = (e: React.MouseEvent, res: SearchResult) => {
    e.stopPropagation();
    const isNowPinned = togglePinItem({ id: res.id, type: res.type, title: res.title, subtitle: res.subtitle, path: res.path });
    toast.info(isNowPinned ? '¡Fijado en el inicio! 📌' : 'Desfijado del inicio');
    setResults([...results]);
  };

  // Group results by type
  const grouped = results.reduce<Record<string, SearchResult[]>>((acc, r) => {
    const key = r.categoryLabel;
    if (!acc[key]) acc[key] = [];
    acc[key].push(r);
    return acc;
  }, {});

  const flatResults = results;

  return (
    <AnimatePresence>
      {isOpen && (
        <div 
          className="fixed inset-0 z-[200] flex items-start justify-center pt-0 md:pt-20 px-0 md:px-4 cursor-pointer"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/65 backdrop-blur-lg cursor-pointer"
          />

          {/* Panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -16 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full h-full md:h-auto md:max-w-2xl bg-white dark:bg-gray-950 rounded-none md:rounded-3xl border-none md:border md:border-gray-200/60 md:dark:border-gray-800/60 shadow-none md:shadow-[0_32px_80px_rgba(0,0,0,0.28)] overflow-hidden z-10 flex flex-col max-h-screen md:max-h-[85vh]"
          >
            {/* Header / Mode Selector */}
            <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-gray-100 dark:border-gray-800/80 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                {/* Mode Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-gray-100 dark:bg-gray-900 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      handleCancelVoiceDictation();
                      setMode('search');
                    }}
                    className={`flex items-center gap-2 px-3.5 min-h-[38px] py-1.5 rounded-xl text-xs font-syne font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      mode === 'search'
                        ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm'
                        : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <HiOutlineSearch className="text-sm" />
                    <span>Buscador</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('ai')}
                    className={`flex items-center gap-2 px-3.5 min-h-[38px] py-1.5 rounded-xl text-xs font-syne font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      mode === 'ai'
                        ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                        : 'text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                    }`}
                  >
                    <HiSparkles className="text-sm text-amber-300 animate-pulse" />
                    <span>Asistente Voz &amp; IA</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {mode === 'ai' && (
                    <>
                      <span
                        title={`Protección $0 USD: solo modelos gratuitos Flash (${guardStatus.requestsToday}/${guardStatus.dailyCap} consultas hoy · ${guardStatus.tokensToday.toLocaleString()} tokens). Auto-bloqueo inmediato ante 429 o cuota agotada.`}
                        className={`hidden sm:inline-flex items-center px-2.5 min-h-[34px] rounded-xl font-syne text-[9px] font-bold uppercase tracking-wider border shrink-0 ${
                          guardStatus.isLocked
                            ? 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {guardStatus.isLocked
                          ? '⛔ Cuota pausada ($0)'
                          : `🛡️ Gratis ${guardStatus.requestsToday}/${guardStatus.dailyCap}`}
                      </span>

                      <button
                        type="button"
                        onClick={toggleAutoSaveVoice}
                        title={
                          autoSaveVoice
                            ? 'Guardado automático activo: los registros dictados se guardan al instante con opción de Deshacer'
                            : 'Guardado manual: el asistente pedirá confirmación antes de guardar cada registro'
                        }
                        className={`px-2.5 min-h-[38px] rounded-xl font-syne text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer flex items-center gap-1 ${
                          autoSaveVoice
                            ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                            : 'bg-gray-100 dark:bg-gray-900 border-gray-200 dark:border-gray-800 text-gray-500 dark:text-gray-400'
                        }`}
                      >
                        <span>{autoSaveVoice ? '⚡ Auto-guardar' : '✋ Confirmar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={toggleSpeakReplies}
                        title={speakReplies ? 'Silenciar respuesta hablada' : 'Activar lectura por voz de respuestas ($0 USD)'}
                        aria-label="Alternar respuesta hablada"
                        className={`min-w-[38px] min-h-[38px] p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer ${
                          speakReplies
                            ? 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                            : 'text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800'
                        }`}
                      >
                        {speakReplies ? <HiOutlineVolumeUp className="text-base" /> : <HiOutlineVolumeOff className="text-base" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowKeyConfig(!showKeyConfig)}
                        aria-label="Configurar llave Gemini"
                        className="min-w-[38px] min-h-[38px] p-2 text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                        title="Configurar Gemini API Key (100% Gratis)"
                      >
                        <HiOutlineKey className="text-base" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Cerrar asistente"
                    className="min-w-[38px] min-h-[38px] p-2 text-gray-400 hover:text-black dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                  >
                    <HiOutlineX className="text-base" />
                  </button>
                </div>
              </div>

              {/* Input for Search Mode */}
              {mode === 'search' && (
                <div className="flex items-center gap-3">
                  {searching ? (
                    <div className="size-5 border-2 border-gray-300 dark:border-gray-600 border-t-[var(--vibrant-sky-blue)] rounded-full animate-spin shrink-0" />
                  ) : (
                    <HiOutlineSearch className="text-xl text-gray-400 dark:text-gray-500 shrink-0" />
                  )}
                  <input
                    ref={inputRef}
                    type="text"
                    value={query}
                    onChange={e => setQuery(e.target.value)}
                    placeholder="Buscar en todo el panel (Notas, Tareas, Fechas, Recetas...)"
                    className="flex-1 bg-transparent font-inter text-base text-gray-900 dark:text-gray-100 outline-none placeholder-gray-400 dark:placeholder-gray-500"
                  />
                  {query && (
                    <button onClick={() => setQuery('')} className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200">
                      <HiOutlineX className="text-sm" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* ═══ MODE: SEARCH ═══ */}
            {mode === 'search' && (
              <div ref={listRef} className="flex-1 overflow-y-auto scrollbar-none min-h-[300px]">
                {searching ? (
                  <div className="p-6 space-y-3">
                    {[1, 2, 3, 4].map(i => (
                      <div key={i} className="flex items-center gap-3 p-3">
                        <div className="skeleton size-10 rounded-xl shrink-0" />
                        <div className="flex-1 space-y-2">
                          <div className="skeleton h-4 w-3/5 rounded-lg" />
                          <div className="skeleton h-3 w-2/5 rounded-lg" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : results.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="text-4xl">🔍</div>
                    <p className="font-dm-sans font-bold text-gray-700 dark:text-gray-300">
                      {query ? 'Sin resultados' : 'Empieza a escribir...'}
                    </p>
                    <p className="font-inter text-sm text-gray-400 dark:text-gray-500 max-w-sm mx-auto">
                      {query
                        ? `No se encontró nada para "${query}" en ningún módulo.`
                        : 'Busca en notas, tareas, fechas, recetas, proyectos y más.'}
                    </p>
                  </div>
                ) : (
                  <div className="p-3">
                    {Object.entries(grouped).map(([category, items]) => (
                      <div key={category} className="mb-4">
                        <div className="px-3 py-1.5 mb-1">
                          <span className="font-syne text-[9px] font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                            {category} · {items.length}
                          </span>
                        </div>

                        <div className="space-y-1">
                          {items.map(res => {
                            const globalIdx = flatResults.indexOf(res);
                            const pinned = isItemPinned(res.id);
                            const isActive = globalIdx === activeIndex;
                            const IconComp = res.icon;

                            return (
                              <motion.div
                                key={res.id}
                                data-idx={globalIdx}
                                initial={{ opacity: 0, y: 4 }}
                                animate={{ opacity: 1, y: 0 }}
                                onClick={() => handleSelectResult(res.path, res)}
                                onMouseEnter={() => setActiveIndex(globalIdx)}
                                className={`group flex items-center justify-between gap-3 px-3 py-3 rounded-2xl cursor-pointer transition-all ${
                                  isActive
                                    ? 'bg-gray-100 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700'
                                    : 'hover:bg-gray-50 dark:hover:bg-gray-900/60'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className={`size-9 rounded-xl flex items-center justify-center shrink-0 ${res.badgeColor}`}>
                                    <IconComp className="text-base" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-dm-sans font-bold text-sm text-gray-900 dark:text-gray-100 truncate leading-snug">
                                      <HighlightText text={res.title} query={query} />
                                    </p>
                                    {res.subtitle && (
                                      <p className="font-inter text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                        <HighlightText text={res.subtitle} query={query} />
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={e => handleTogglePin(e, res)}
                                    className={`p-1.5 rounded-xl transition-all ${
                                      pinned
                                        ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                                        : 'text-gray-300 dark:text-gray-600 opacity-0 group-hover:opacity-100 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                                    }`}
                                    title={pinned ? 'Desfijar' : 'Fijar en inicio'}
                                  >
                                    <span className="text-sm">{pinned ? '📌' : '📍'}</span>
                                  </button>
                                  <HiOutlineArrowRight className={`text-sm text-gray-300 dark:text-gray-600 transition-all ${isActive ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-1'}`} />
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ═══ MODE: AI ASSISTANT ═══ */}
            {mode === 'ai' && (
              <div className="flex-1 flex flex-col overflow-hidden min-h-[360px]">
                {/* API Key Config Banner / Modal */}
                {(!getActiveApiKey() || showKeyConfig) && (
                  <div className="p-4 bg-amber-50/80 dark:bg-amber-950/40 border-b border-amber-200/50 dark:border-amber-900/40 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-syne text-xs font-bold uppercase tracking-wider">
                        <HiOutlineKey className="text-base" />
                        <span>Configurar Gemini API Key (100% Gratis)</span>
                      </div>
                      {getActiveApiKey() && (
                        <button onClick={() => setShowKeyConfig(false)} className="text-xs text-gray-400 hover:text-gray-600">Ocultar</button>
                      )}
                    </div>
                    <p className="font-inter text-xs text-amber-800/80 dark:text-amber-300/80 leading-relaxed">
                      Google ofrece llaves de API gratuitas con 15 consultas por minuto. Consigue la tuya en 1 clic en{' '}
                      <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="underline font-bold hover:text-amber-900 dark:hover:text-amber-100">
                        Google AI Studio
                      </a>{' '}
                      y pégala aquí:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        placeholder="AIzaSy..."
                        value={tempApiKeyInput}
                        onChange={e => setTempApiKeyInput(e.target.value)}
                        className="flex-1 px-4 min-h-[44px] py-2 bg-white dark:bg-gray-900 border border-amber-200 dark:border-amber-900 rounded-xl outline-none font-mono text-xs text-gray-900 dark:text-gray-100"
                      />
                      <button
                        type="button"
                        onClick={saveApiKey}
                        className="px-4 min-h-[44px] py-2 bg-amber-600 hover:bg-amber-700 text-white font-syne text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-sm cursor-pointer"
                      >
                        Guardar
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat History */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-none min-h-[220px]">
                  {aiChat.length === 0 ? (
                    <div className="py-6 sm:py-8 text-center space-y-4">
                      <button
                        type="button"
                        disabled={aiThinking}
                        onClick={handleStartVoiceDictation}
                        className={`mx-auto px-6 min-h-[56px] py-3.5 rounded-2xl font-dm-sans font-bold text-sm sm:text-base flex items-center justify-center gap-3 shadow-lg transition-all active:scale-95 cursor-pointer ${
                          isListening
                            ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-500/25'
                            : 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-indigo-500/25'
                        }`}
                      >
                        <HiOutlineMicrophone className={`text-xl ${isListening ? 'animate-pulse' : ''}`} />
                        <span>{isListening ? 'Escuchando... Toca para enviar' : 'Toca para dictar con tu voz'}</span>
                      </button>

                      <div className="space-y-1">
                        <p className="font-dm-sans font-bold text-base text-gray-900 dark:text-gray-100">
                          Registra pendientes, fechas en calendario y gastos hablando
                        </p>
                        <p className="font-inter text-xs text-gray-400 dark:text-gray-500 max-w-md mx-auto leading-relaxed">
                          Dile con naturalidad qué agendar o anotar (incluso varias cosas en una sola frase). 100% sin costo usando el micrófono de tu dispositivo y Gemini Flash.
                        </p>
                      </div>

                      <div className="flex flex-wrap justify-center gap-2 pt-1 max-w-lg mx-auto">
                        {[
                          'Agenda mañana a las 10 am reunión de seguimiento en el calendario',
                          'Registra pendiente urgente enviar reporte hoy',
                          'Recordatorio todos los miércoles a las 8 pm revisar pagos',
                          '¿Qué pendientes y fechas tengo próximos?',
                        ].map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => {
                              void submitToAssistant({ text: q, fromVoice: false });
                            }}
                            className="px-3 min-h-[40px] py-1.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl text-xs font-inter transition-all cursor-pointer text-left"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    aiChat.map((msg, i) => {
                      const pendingCount = (msg.actions || []).filter(
                        (a) => a.status === 'pending' || a.status === 'undone'
                      ).length;

                      return (
                        <motion.div
                          key={i}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'} space-y-1.5`}
                        >
                          {msg.role === 'assistant' && (
                            <div className="flex items-center gap-1.5 text-[10px] font-syne font-bold uppercase tracking-widest text-indigo-500 dark:text-indigo-400 px-1">
                              <HiSparkles className="text-xs" />
                              <span>Asistente Voz &amp; IA</span>
                            </div>
                          )}
                          <div
                            className={`shadow-sm ${
                              msg.role === 'user'
                                ? 'max-w-[85%] px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl rounded-tr-none font-inter text-sm leading-relaxed border border-blue-500/20'
                                : 'max-w-[96%] p-4 sm:p-6 bg-gray-100/90 dark:bg-gray-900/90 text-gray-900 dark:text-gray-100 rounded-3xl rounded-tl-none border border-gray-200/70 dark:border-gray-800/70'
                            }`}
                          >
                            {msg.role === 'user' ? (
                              <span className="whitespace-pre-wrap flex items-center gap-2">
                                {msg.viaVoice && <HiOutlineMicrophone className="shrink-0 text-amber-200" />}
                                <span>{msg.content}</span>
                              </span>
                            ) : (
                              <div className="space-y-3">
                                <MarkdownRenderer content={msg.content} />

                                {msg.actions && msg.actions.length > 0 && (
                                  <div className="space-y-2 pt-1">
                                    {msg.actions.length > 1 && pendingCount > 1 && (
                                      <div className="flex items-center justify-between gap-2 pb-1">
                                        <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-indigo-500">
                                          {msg.actions.length} registros detectados
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleConfirmAllPending(i, msg.actions!)}
                                          className="px-3.5 min-h-[38px] py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-all"
                                        >
                                          Confirmar todos ({pendingCount})
                                        </button>
                                      </div>
                                    )}

                                    {msg.actions.map((entry, aIdx) => {
                                      const meta = AI_ACTION_META[entry.action.type] || AI_ACTION_META.create_task;
                                      return (
                                        <div
                                          key={aIdx}
                                          className="p-3 rounded-2xl bg-white dark:bg-gray-950 border border-gray-200/80 dark:border-gray-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                                        >
                                          <div className="min-w-0 space-y-1">
                                            <div className="flex items-center gap-2 flex-wrap">
                                              <span
                                                className={`inline-flex items-center px-2 py-0.5 rounded-md border font-syne text-[9px] font-bold uppercase tracking-wider ${meta.toneClass}`}
                                              >
                                                {meta.badge}
                                              </span>
                                              {entry.status === 'executed' && entry.receipt && (
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    onClose();
                                                    navigate(entry.receipt!.modulePath);
                                                  }}
                                                  className="font-syne text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                                                >
                                                  Ver en {entry.receipt.moduleLabel} ↗
                                                </button>
                                              )}
                                            </div>
                                            <p className="font-inter text-xs sm:text-sm font-medium text-gray-800 dark:text-gray-200 break-words">
                                              {entry.action.summary}
                                            </p>
                                          </div>

                                          <div className="flex items-center gap-2 shrink-0">
                                            {entry.status === 'executing' && (
                                              <span className="px-3 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-syne text-[10px] font-bold uppercase tracking-wider">
                                                <span className="size-3 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                                                Guardando...
                                              </span>
                                            )}

                                            {entry.status === 'executed' && (
                                              <>
                                                <span className="px-3 min-h-[40px] inline-flex items-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-syne text-[10px] font-bold uppercase tracking-wider">
                                                  ✓ Guardado
                                                </span>
                                                {entry.receipt?.insertedId && (
                                                  <button
                                                    type="button"
                                                    onClick={() => handleUndoEntry(i, aIdx, entry.receipt)}
                                                    title="Deshacer este registro"
                                                    className="px-3 min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-300 text-gray-600 dark:text-gray-300 font-syne text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                                                  >
                                                    <HiOutlineReply className="text-xs" />
                                                    <span>Deshacer</span>
                                                  </button>
                                                )}
                                              </>
                                            )}

                                            {(entry.status === 'pending' || entry.status === 'undone') && (
                                              <button
                                                type="button"
                                                onClick={() => executeSingleEntry(i, aIdx, entry.action)}
                                                className="px-4 min-h-[44px] py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-syne text-[10px] font-bold uppercase tracking-wider shrink-0 transition-all shadow-sm active:scale-95 cursor-pointer"
                                              >
                                                {entry.status === 'undone' ? 'Volver a guardar' : 'Confirmar y Guardar'}
                                              </button>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })
                  )}

                  {aiThinking && (
                    <div className="flex items-center gap-2 text-xs font-syne font-bold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 p-2">
                      <div className="size-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      <span>Procesando e identificando registros...</span>
                    </div>
                  )}

                  <div ref={chatEndRef} />
                </div>

                {/* Live Voice Listening Bar */}
                {isListening && (
                  <div className="px-4 py-3 bg-rose-50/90 dark:bg-rose-950/40 border-t border-rose-200/70 dark:border-rose-900/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                      <span className="relative flex size-3 mt-1 sm:mt-0 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75" />
                        <span className="relative inline-flex rounded-full size-3 bg-rose-600" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-syne text-[10px] font-bold uppercase tracking-widest text-rose-600 dark:text-rose-300">
                            {voiceEngineMode === 'audio_recorder' ? 'Grabando audio para IA' : 'Escuchando en vivo'} ·{' '}
                            {String(Math.floor(listeningSec / 60)).padStart(2, '0')}:
                            {String(listeningSec % 60).padStart(2, '0')}
                          </span>
                        </div>
                        <p className="font-inter text-xs sm:text-sm text-gray-800 dark:text-gray-100 truncate">
                          {liveTranscript ||
                            'Habla ahora... di qué pendiente, fecha en calendario o gasto registrar'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 justify-end">
                      <button
                        type="button"
                        onClick={handleCancelVoiceDictation}
                        className="px-3.5 min-h-[44px] py-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 font-syne text-[10px] font-bold uppercase tracking-wider cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={() => voiceSessionRef.current?.stopAndSubmit()}
                        className="px-4 min-h-[44px] py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-syne text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        <HiOutlineStop className="text-sm" />
                        <span>Detener y Enviar</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Chat Input + Microphone Trigger */}
                <form
                  onSubmit={handleAskAI}
                  className="p-3 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 bg-gray-50/50 dark:bg-gray-900/50 shrink-0"
                >
                  <button
                    type="button"
                    disabled={aiThinking}
                    onClick={handleStartVoiceDictation}
                    title={isListening ? 'Detener y enviar comando de voz' : 'Dictar registro o consulta por voz ($0 USD)'}
                    aria-label={isListening ? 'Detener dictado' : 'Iniciar dictado por voz'}
                    className={`min-w-[46px] min-h-[46px] p-2.5 rounded-xl transition-all flex items-center justify-center shrink-0 cursor-pointer shadow-xs ${
                      isListening
                        ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                        : 'bg-indigo-600/15 hover:bg-indigo-600/25 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                    }`}
                  >
                    {isListening ? <HiOutlineStop className="text-lg" /> : <HiOutlineMicrophone className="text-lg" />}
                  </button>

                  <input
                    ref={aiInputRef}
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="Dicta con 🎙️ o escribe qué agendar o registrar..."
                    className="flex-1 px-4 min-h-[46px] py-2.5 bg-white dark:bg-gray-950 border border-gray-200/60 dark:border-gray-800 rounded-xl outline-none font-inter text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 transition-all"
                  />
                  {aiChat.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAssistantSpeech();
                        setAiChat([]);
                      }}
                      className="min-w-[44px] min-h-[44px] p-2 text-red-500 dark:text-red-400 bg-red-500/10 dark:bg-red-500/20 hover:bg-red-500/20 dark:hover:bg-red-500/35 border border-red-500/20 dark:border-red-500/30 rounded-xl transition-all shrink-0 flex items-center justify-center cursor-pointer"
                      title="Borrar chat"
                      aria-label="Borrar chat"
                    >
                      <HiOutlineTrash className="text-base" />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={!aiPrompt.trim() || aiThinking}
                    aria-label="Enviar consulta"
                    className="min-w-[46px] min-h-[46px] p-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white rounded-xl transition-all shadow-sm flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <HiOutlinePaperAirplane className="text-base rotate-90" />
                  </button>
                </form>
              </div>
            )}

            {/* Footer */}
            <div className="px-5 py-3 bg-gray-50/60 dark:bg-gray-900/60 border-t border-gray-100 dark:border-gray-800/60 flex items-center justify-between text-[10px] font-syne font-bold uppercase tracking-widest text-gray-400 dark:text-gray-500 shrink-0">
              {mode === 'search' ? (
                <>
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded text-[9px]">↑↓</kbd>
                      Navegar
                    </span>
                    <span className="flex items-center gap-1">
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded text-[9px]">↵</kbd>
                      Abrir
                    </span>
                    <span className="flex items-center gap-1">
                      <kbd className="px-1.5 py-0.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded text-[9px]">ESC</kbd>
                      Cerrar
                    </span>
                  </div>
                  {results.length > 0 && <span>{results.length} resultado{results.length !== 1 ? 's' : ''}</span>}
                </>
              ) : (
                <div className="flex items-center justify-between w-full">
                  <span>Asistente por Voz &amp; Texto (Gemini Flash · $0 USD)</span>
                  <span className="hidden sm:inline">Ctrl+Shift+V para voz · ESC cerrar</span>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
