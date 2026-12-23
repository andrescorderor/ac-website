<div align="center">
  <img src="public/assets/ac-website-icon.svg" alt="Logo" width="100" />
  
  # Andrés Cordero - Professional Portfolio & Personal Panel PWA (v11.0.0) 🔍✨
  
  **Welcome to my personal ecosystem: a professional portfolio and a custom productivity hub.**  
  Built with UX/UI best practices, premium design, and a focus on mobile-first efficiency.

  [![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
  [![Vite](https://img.shields.io/badge/Vite-B73BFE?style=for-the-badge&logo=vite&logoColor=FFD62E)](https://vitejs.dev/)
  [![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
  [![Supabase](https://img.shields.io/badge/Supabase-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
  [![PWA](https://img.shields.io/badge/PWA-5A0FC8?style=for-the-badge&logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)

</div>

---

## 🚀 Overview (Version 11.0.0)

This repository hosts a dual-purpose platform:
1. **Professional Portfolio & Organic Acquisition Engine:** An interactive technical CV & automated B2B lead-generation hub featuring programmatic SEO service/location pages, technical guides, static HTML prerendering, interactive diagnostic/estimator/QA tools, a zero-cost guided scope assistant, and IndexNow auto-indexing.
2. **Personal Panel PWA (v11.0.0):** An executive personal operating system featuring:
   * **Armonización UX Mobile-First con `WorkspacePrimitives` (`Finanzas`, `Pendientes`, `Deudas`, `Notas`, `Prompts` — `v11.0.0`):** Cabeceras, botones de acción táctiles (`≥ 44px`), limpieza rápida `✕` en búsqueda y ritmo visual consistente en escritorio y celular.
   * **Adopción ICM + Refactor Modular y Ergonomía Móvil (`feat/icm-audit-v2` — `v10.9.0`):**
     * **Capa ICM Overlay (`AGENTS.md`, `project.manifest.json`, `flow/`, `.agents/skills/`):** Estructura agnóstica de IDE sin mover código fuente, con CI adaptado a `[development, production]`, cabecera `X-Frame-Options: DENY` en Netlify y limpieza de código muerto (`voiceInput.ts`).
     * **Modularización Mobile-First de Mandado (`src/components/admin/mandado/`):** Extracción de los 4 sub-modales (`MandadoHistoryModal`, `MandadoBuyModal`, `MandadoStockModal`, `MandadoTripBuilderModal`) en formato **bottom-sheet móvil** con `env(safe-area-inset-bottom)`, `inputMode="decimal"`, botones `≥ 44px` y reducción de `MandadoModal.tsx` en más de **600 líneas**.
     * **Pulido `WorkspacePrimitives` & Móvil:** Ajustes táctiles y scroll con snap en `admin-workspace.css`, migración de `Prompts.tsx` a `WorkspaceHeader` / `FilterToolbar` / `EmptyState` y escape adicional de atributos `href` en `RichTextEditor.tsx`.
   * **Asistente IA Enfocado en Texto (`CommandPalette.tsx`, `DashboardLayout.tsx`, `QuickCaptureModal.tsx` — `v10.8.4`):** Se retiran los controles de dictado por micrófono y lectura por voz del asistente, dejando una experiencia directa y limpia para consultas y registros por texto con protección `$0 USD`.
   * **Detección Dinámica de Modelos Flash Vigentes y Conteo por Consulta (`src/lib/aiFreeGuard.ts` — `v10.8.3`):** Prioriza automáticamente los modelos gratuitos `gemini-*-flash` más recientes descubiertos en la API (ej. `gemini-3.8-flash` / `gemini-2.5-flash`) evitando modelos retirados (`gemini-2.0-flash`) y contabilizando 1 intento por acción del usuario.
   * **Blindaje de Costo $0 USD y Circuito Cortafuegos en Todas las Funciones IA (`src/lib/aiFreeGuard.ts`, `CommandPalette.tsx`, `MandadoScannerModal.tsx` — `v10.8.2`):**
     * **Lista Blanca Estricta de Modelos Gratuitos:** Bloquea cualquier modelo Pro, Ultra o de pago durante el descubrimiento de modelos, permitiendo exclusivamente modelos Flash / Flash-Lite de la capa gratuita (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gemini-2.0-flash-lite`, `gemini-2.0-flash`).
     * **Cortafuegos Inmediato ante Cuota / 429 / Facturación:** Si Gemini devuelve `429`, `RESOURCE_EXHAUSTED`, `quota` o `billing`, detiene al instante el envío sin reintentar otros modelos ni versiones de endpoint, activa bloqueo preventivo local (65s por minuto o hasta el día siguiente si es límite diario/billing) y muestra aviso claro en UI.
     * **Topes Preventivos Locales e Indicador en Vivo:** Limita preventivamente a `8` consultas/minuto y `120` consultas/día con contador real de tokens (`usageMetadata`) e indicador `🛡️ Gratis X/120` en la cabecera del Asistente Voz & IA y del Escáner de Mandado.
   * **Simplificación Visual de Cabecera y Pestañas en Mandado (`MandadoModal.tsx` — `v10.8.1`):**
     * **Cabecera Limpia y Enfocada:** Se retira el contador/barra porcentual de comprados globales, el botón `Renovar` y las pestañas de filtro `Comida` e `Insumos`, dejando una barra ágil enfocada en **`Todos`**, **`Pendientes`** y **`🛒 Mi Lista`** junto con las acciones operativas directas (`⚡ Súper`, `Armar Lista`, `Escanear` y `+ Producto`).
   * **Precio Opcional al Tachar Compras y Constructor Pre-Súper `Mi Lista` en Mandado (`MandadoModal.tsx`, `src/lib/mandadoTripList.ts`, `MandadoScannerModal.tsx`, `CommandPalette.tsx` — `v10.8.0`):**
     * **Registro de Compra sin Precio (Tickets Extraviados o Precio Desconocido):** Al marcar un producto pendiente del mandado como comprado (`Tachar como Comprado`), el monto pasa a ser opcional con botón rápido de 1 toque **`Sin precio`** (y pill restaurable `Último: $X`). Cuando el campo queda vacío, guarda `price: null` sin heredar precios históricos ni insertar gastos ficticios o en `$0` dentro de `finance_expenses` (también soportado en `MandadoScannerModal`).
     * **Armador Pre-Tienda `🛒 Mi Lista` a partir de Pendientes:** Nuevo sub-modal de 4 partes (`📋 Armar Lista` / `Mi Lista (N)`) y botón directo `+ Lista` / `🛒 En lista` en cada fila pendiente para seleccionar, filtrar por tienda o agotados y etiquetar qué artículos comprarás antes de llegar al establecimiento, persistido multi-dispositivo a `$0 USD` mediante `systemStore` (`mandado_trip_list_v1`) con opción de finalizar/limpiar con `Deshacer`.
     * **Filtro Directo en Establecimiento y `⚡ Modo Súper`:** Nueva pestaña `🛒 Mi Lista` con resumen de progreso/estimado restante y selector automático `🛒 Mi Lista | Todos` dentro de `⚡ Modo Súper` para enfocarse únicamente en los artículos elegidos para esa salida, además de sincronización en `CommandPalette.tsx` y contexto del Asistente IA.
   * **Asistente IA por Voz $0 USD con Registro Multi-Módulo y Guardado con Deshacer (`CommandPalette.tsx`, `src/lib/voiceInput.ts`, `src/lib/aiActions.ts`, `DashboardLayout.tsx` — `v10.7.0`):**
     * **Captura de Voz Universal sin Costo ($0 USD):** Botón directo `🎙️ Voz IA` en barra móvil, barra superior de escritorio (`Ctrl + Shift + V`), `QuickCaptureModal` y atajo PWA (`/admin/panel?voice=1`). Combina dictado en vivo con Web Speech API (`es-MX`) y respaldo automático multimodal por `MediaRecorder` hacia Gemini Flash Free Tier (0 bytes en Storage) para compatibilidad total en dispositivos móviles y escritorio, más lectura opcional de respuestas (`speechSynthesis`).
     * **Registro Inteligente de Pendientes, Fechas en Calendario y 8 Módulos en una Sola Frase:** Resuelve fechas relativas exactas (*hoy*, *mañana*, *este viernes*, *cada miércoles*) mediante calendario temporal de 14 días e inserta múltiples registros simultáneos en **Calendario 360° / Recordatorios** (únicos o recurrentes con hora), **Pendientes**, **Finanzas**, **Mandado Semanal**, **Compras**, **Deudas**, **Checklist Mensual** y **Notas**.
     * **Auto-Guardado Instantáneo con `Deshacer` y Refresco en Vivo:** Switch `⚡ Auto-guardar` que ejecuta los registros dictados al instante con botón `↩️ Deshacer` por tarjeta, notificación `toast.undoable` y actualización inmediata de las vistas activas (`ac_panel_data_changed`).
   * **Blindaje de Persistencia y Deduplicación en Escáner y Mandado (`MandadoScannerModal.tsx`, `MandadoModal.tsx` — `v10.6.1`):**
     * **Sincronización Anti-Duplicados y Confirmación de Escritura:** Al completar o agregar productos desde foto/ticket, el escáner sincroniza todas las filas coincidentes por nombre normalizado, valida con `.select('id')` que Supabase confirmó el guardado, espera la recarga de `MandadoModal` antes de cerrar y prioriza registros por `updated_at` reciente para evitar que filas antiguas oculten compras recién registradas.
     * **Protección `Deshacer` en Renovación Semanal:** El botón `Renovar` en `MandadoModal` ahora soporta `toast.undoable` para revertir con 1 toque si se pulsa por accidente.
   * **Optimización Móvil del Escáner de Tickets, Buscador Inteligente de Mandado y Módulo de Compras (`MandadoScannerModal.tsx`, `MandadoModal.tsx`, `CustomSelect.tsx`, `Compras.tsx`, `src/lib/mandadoSearch.ts` — `v10.6.0`):**
     * **Escáner de Tickets sin Filas Manuales & Estado Automático Real:** Se retira la captura manual del escáner móvil para enfocarlo 100% en visión por cámara/ticket; los productos detectados como `+ Nuevo` en tickets y compras ya inician automáticamente en `✓ Ya comprado` (registrando gastos en Finanzas sin edición manual fila por fila), e incluyen referencia visible `Ticket: <nombre detectado>` y suma total activa en vivo.
     * **Selector Buscable en Catálogo (`CustomSelect` + `mandadoSearch.ts`):** Búsqueda instantánea multi-palabra, insensible a acentos y con normalización de plurales en español (`crema cacahuate` → `Crema de cacahuate`, `limones` → `Limón`), mostrando estado (`Pendiente` / `Comprado`), tienda, último precio y stock actual dentro del selector del escáner y del buscador principal de Mandado.
     * **Saneamiento de Cantidades Agotadas y Ergonomía Móvil:** Evita heredar `"0"` o `"0 (Agotado)"` al surtir productos previamente agotados (limpiando el flag agotado al comprarse), compacta la vista previa de foto y cuadrículas 2 columnas en móvil (`Cantidad` + `Precio`), incorpora botón `✕` de limpieza en 1 toque, auto-limpieza tras aplicar escaneo, sub-modal de 4 partes para alta/edición con **detector en vivo de duplicados**, y armonización completa de `Compras.tsx` sobre `WorkspacePrimitives` con edición directa.
   * **Planificador de Dieta Diaria y Semanal en Módulo de Recetas (`Recetas.tsx`, `src/lib/dietPlan.ts`, `CommandPalette.tsx` — `v10.5.0`):**
     * **Configuración por Día y Tiempos de Comida:** Nueva pestaña **Mi Dieta** dentro de `/admin/panel/recetas` para asignar múltiples platillos en **Desayuno, Comida, Cena y Colación / Snack** por cada día de la semana (`Lunes` a `Domingo`) directamente desde tus recetas registradas, con nota opcional de porción/gramaje.
     * **Vista Día, Tablero Semanal, Copiado Rápido e Insumos:** Alternancia entre menú detallado del día y vista de 7 columnas (`Tablero | Lista`), acción **Copiar día a...** para replicar un menú en varios días con 1 clic, **Limpiar día** con `Deshacer`, modal de lectura rápida al tocar cualquier platillo y concentrado de **Ingredientes del día**.
     * **Sincronización Multi-Dispositivo sin SQL y Cobertura en IA:** Persistido en `systemStore` (`diet_weekly_plan_v1`), indexado en `CommandPalette.tsx` e inyectado en el prompt del Asistente de IA.
   * **Depuración del Workspace Personal sin Módulo CRM de Leads (`v10.4.0`):**
     * **Enfoque 100% Personal en el Panel:** Se retira por completo el módulo de CRM de prospectos (`Leads.tsx`, `/admin/panel/leads`, `public_leads`) del menú lateral, rutas, métricas de `DashboardHome`, `CommandPalette`, `pinned.ts` y `Respaldo.tsx` (15 tablas personales).
     * **Envío Público Directo vía EmailJS (`src/lib/contactEmail.ts`):** Los formularios del portafolio público, diagnóstico interactivo, páginas de servicio y asistente guiado continúan enviando notificaciones directas por correo y WhatsApp sin almacenar registros CRM en el panel.
   * **Módulo de Recordatorios con Recurrencia Flexible Multi-Frecuencia (`Recordatorios.tsx`, `src/lib/reminderMeta.ts`, `Calendario.tsx` — `v10.3.0`):**
     * **Evolución de Fechas Importantes a Recordatorios:** Rediseño completo sobre `WorkspacePrimitives` con métricas accionables (*Para hoy*, *Próximos 7 días*, *Recurrentes*, *Activos*), categorías ampliadas (*Personal*, *Trabajo*, *Pago*, *Hogar*, *Salud*, *Cumpleaños*, *Documento*, *Otro*), edición directa restaurada y acción de 1 clic **Marcar hecho hoy / Marcar atendido**.
     * **Motor de Recurrencia por Días de la Semana e Intervalos (`reminderMeta.ts`):** Soporta recordatorios **Una vez**, **Diarios** (*cada N días*), **Semanales con selección de días** (ej. *cada miércoles* o *cada 2 semanas Lun/Mié*), **Quincenales** (*días 1 y 15*), **Mensuales** (*cada N meses*) y **Anuales**, sin requerir migración SQL manual.
     * **Sincronización Integral 360°:** Todas las ocurrencias recurrentes se proyectan automáticamente en la cuadrícula mensual y radar de **Calendario 360°**, **Mi Día Accionable** (`DashboardHome.tsx`), **Búsqueda Global & Asistente IA** (`CommandPalette.tsx`) y alertas **PWA / Web Push** (`notifications.ts` y `scripts/send-push-notifications.mjs`).
   * **Iteraciones Configurables por Mes en Checklist Mensual (`ChecklistMensual.tsx`, `src/lib/checklistMeta.ts`, `CommandPalette.tsx` — `v10.2.0`):**
     * **Meta de Repeticiones Mensuales (`1x` a `31x`):** Permite registrar un solo ítem (ej. *Limpiar el vidrio*) y configurar cuántas veces debe realizarse en el mes mediante botones rápidos (`1x`, `2x`, `3x`, `4x`, `6x`, `8x`) o selector numérico `-` / `+`.
     * **Avance Progresivo por Pulsación y Corrección `-1`:** Cada toque incrementa el contador (`0/4 → 1/4 → 2/4 → 3/4 → 4/4`), enciende segmentos visuales de progreso por ítem, actualiza el `MetricStrip` global de iteraciones del mes y habilita un botón `-1` táctil (`44px`) para restar repeticiones sin reiniciar todo el progreso.
     * **Persistencia Sincronizada sin Migración SQL y Cobertura en IA:** Sincronización multi-dispositivo mediante `monthly_checklist_items`, `monthly_checklist_logs` y `systemStore` (`checklist_progress_v1`), con visibilidad del conteo `X/N` en búsqueda global y contexto del Asistente de IA (`CommandPalette.tsx`).
   * **Rediseño del Workspace Personal Estilo Jira / Linear (`v10.1.0`):**
     * **Primitivas y Sistema de Superficies Compartidas (`WorkspacePrimitives.tsx`, `admin-workspace.css`):** Componentes reutilizables `WorkspaceHeader`, `MetricStrip` (4 y 5 columnas responsivas), `MetricItem`, `FilterToolbar`, `StatusPill`, `EmptyState` y `ViewSwitcher` (`Tablero | Lista`), junto con variables bimodales `#admin-workspace` (`--admin-canvas`, `--admin-surface`, `--admin-line`, `--admin-accent` `#315efb` / `#8ba3ff`) y armonización global de `.surface-card` y `.surface-panel` en los 20 módulos.
     * **Shell Colapsable y Barra Superior de Workspace (`DashboardLayout.tsx`, `Login.tsx`):** Barra lateral colapsable en escritorio (`w-[76px]` ↔ `w-72`, persistida en `localStorage` con `try/catch`), migas de pan `Workspace / <Módulo>`, botón primario compacto `+ Crear`, monograma `AC`, drawer móvil accesible (`Escape`, `safe-area-inset`, `z-[70]`) y pantalla de acceso homologada.
     * **Centro de Mando y Tablero Kanban en CRM (`DashboardHome.tsx`, `Leads.tsx`):** `MetricStrip` de 5 señales clave (incluyendo `Prospectos nuevos`), `Mi Día Accionable` con `StatusPill` y nueva vista **Tablero Kanban de 5 columnas** (`Nuevo → Contactado → En propuesta → Ganado → Descartado`) alternable con **Lista** en `/admin/panel/leads`.
   * **Motor Orgánico y Automatizado de Captación de Clientes + Mini-CRM (`v10.0.0`):**
     * **Atracción Orgánica y Pre-renderizado Estático (`ServiceLandingPage.tsx`, `GuidePage.tsx`, `scripts/prerender-seo.mjs`, `.github/workflows/indexnow.yml`):** 4 páginas SEO dedicadas (`/servicios/desarrollo-software-ia`, `/servicios/digitalizacion-procesos`, `/servicios/pruebas-qa`, `/servicios/leon-guanajuato`), 3 guías técnicas evergreen (`/guias/*`) con `Article`/`Service` JSON-LD, snapshots HTML estáticos generados en cada build y auto-indexación **IndexNow** gratuita al desplegar a `production`.
     * **Herramientas Interactivas de Calificación (`DiagnosticHubPage.tsx` — `/diagnostico`):** Diagnóstico de Madurez Digital/Procesos (score 0–100 + ahorro estimado en horas), Estimador de Alcance y Fases (roadmap visual) y Checklist de Preparación QA — conectados a captura automática de prospectos y WhatsApp prellenado.
     * **Asistente Guiado de Alcance (`ScopeAssistantWidget.tsx`):** Widget flotante sin costo de API en el sitio público que perfila la necesidad en 3 pasos y enlaza al diagnóstico, envío directo de lead o WhatsApp.
     * **Mini-CRM de Prospectos en Panel Privado (`/admin/panel/leads`, `Leads.tsx`, `src/lib/leads.ts`, `supabase/migrations/20261127_create_public_leads.sql`):** Tabla `public_leads` con RLS estricto (`anon` solo `INSERT`; `authenticated` CRUD completo), aviso automático vía EmailJS, notas de seguimiento, cambio de estatus, Undo, cobertura total en `CommandPalette.tsx` y `Respaldo.tsx`.
   * **Optimización Visual y UX Escaneable del Portafolio Público (`v9.2.0`):**
     * **Paleta Editorial de Ingeniería & Menos Texto (`index.css`, `portfolio-home.css`):** Sistema visual cálido de alto contraste (`#f4f4ef` / `#216d59` en claro y `#101614` / `#8bd3b4` en oscuro) con tipografía `Space Grotesk` + `DM Mono` + `DM Sans`, descripciones truncadas a 2 líneas para lectura ágil y modales homologados (`.portfolio-dialog`).
     * **Hero `De la idea a producción` + `AC / SYSTEM MAP` (`PortfolioHome.tsx`, `PipelineVisualizer.tsx`):** Mapa interactivo de 5 nodos conectados por haces SVG animados, disponibilidad y alcance visibles (*León, Guanajuato · Todo México · ES / EN*) y accesos directos de contacto, WhatsApp y CV.
     * **Workbench con Artefactos Visuales, Casos Compactos y FAQ Nativo (`PortfolioHome.tsx`, `Header.tsx`, `Footer.tsx`):** Panel interactivo de 3 disciplinas con diagramas visuales en vivo (*UI/PWA → API → LLM+Vision → Data*, *Roadmap*, *Pipeline E2E*), tarjetas de casos conectadas a `ContactModal`, credenciales compactas y `<details>` colapsables de preguntas clave sincronizados con JSON-LD.
   * **SEO Técnico, Local/Nacional (León, Gto. · Todo México · EN/ES), GEO IA & Conversión B2B (`v9.1.0`):**
     * **Metadatos, JSON-LD `@graph` y Crawler Discovery (`index.html`, `public/robots.txt`, `public/sitemap.xml`, `public/llms.txt`, `netlify.toml`, `vite.config.ts`):** Datos estructurados `WebSite`, `Person`, `ProfessionalService` (`areaServed`: León, Guanajuato, Bajío, CDMX, Monterrey, Guadalajara, Querétaro, México y EE.UU.) y `FAQPage`, geo-etiquetas `MX-GUA`, etiquetas `hreflang` (`es-MX` / `en`), tarjetas Open Graph/Twitter con PNG de marca (`/assets/ac-website-icon-512.png`), exclusión `/admin` en `robots.txt` y perfil estructurado `llms.txt` para buscadores e IA.
     * **Detección Inteligente de Idioma & `<head>` Dinámico (`src/i18n.ts`):** Selección automática vía `?lang=`, preferencia guardada (`ac_public_lang`) o idioma del navegador (`ES`/`EN`), sincronizando `<html lang>`, `<title>`, `description` y Open Graph en rutas públicas.
     * **Soluciones B2B, Cobertura, FAQ y WhatsApp Directo (`Hero.tsx`, `PortfolioHome.tsx`, `ContactModal.tsx`, `Header.tsx`, `Footer.tsx`):** Nueva sección **Soluciones para Empresas** (*Software a Medida e IA*, *Digitalización y Optimización de Procesos*, *Pruebas de Software y Liderazgo QA*) + tira de **Cobertura Operativa** (León/Bajío, Todo México, Bilingüe ES/EN), acordeón accesible de **Preguntas Frecuentes (`#faq-section`)** y selector de área de interés con botón de WhatsApp directo prellenado dentro del modal de contacto.
   * **Rediseño Vanguardista del Portafolio Público / CV Interactivo (`v9.0.0`):**
     * **Identidad `<SignatureMark />` & Cero Fotos Personales:** Centraliza el ícono/firma de marca (`SIGNATURE_ASSET_SRC`) en `Header`, `Hero`, `Modal`, `ContactModal`, `Footer` y `NotFound` bajo una retícula arquitectónica bimodal (`JetBrains Mono`, `DM Sans`, `Inter`, `Syne`) y cursor de precisión sin re-renders (`MotionValue` + `useSpring`).
     * **Consola de Ejecución `0 → PROD` (`PipelineVisualizer.tsx`):** Diagrama SVG animado e interactivo que detalla las 5 etapas (*Idea & Proceso → Arquitectura → Full-Stack + IA → Coordinación QA → Producción*) con telemetría por fase.
     * **Workbench de Capacidades, Stack Dual-Row, Timeline & Casos Filtrables (`PortfolioHome.tsx`):** Rail de progreso por sección (`IntersectionObserver`), workbench interactivo de 4 pilares conectado a modales bilingües ES/EN, doble cinta de tecnologías con filtro por dominio, timeline energizado por scroll (`useScroll`) y casos técnicos/credenciales sincronizados con `portfolioCms.ts`.
     * **Estandarización Total de Modales (`Modal.tsx`, `ContactModal.tsx`):** Cabeceras técnicas unificadas, contenido bilingüe ES/EN para `SD`, `PM` y `QA`, y retroalimentación in-modal al enviar formulario EmailJS.
   * **Escáner Inteligente de Mandado con Lista Preliminar Editable (`Compras.tsx`, `MandadoModal.tsx`, `MandadoScannerModal.tsx` - v8.4.0):**
     * Traslada el escáner con cámara/foto directamente al módulo de **Compras** y dentro del modal de **Mandado** (además de acceso rápido desde Captura Rápida y `CommandPalette`).
     * Analiza fotos de tickets, productos o listas escritas con Gemini Vision cruzando contra tu catálogo actual de Mandado y genera una **lista preliminar 100% editable**: ajusta manualmente filas para **Completar existente** (vinculado por `CustomSelect`, cantidad y precio), **Agregar como nuevo** (categoría, frecuencia, estado inicial), descarta o agrega filas manuales y decide si registrar los precios en Finanzas antes de aplicar en lote.
   * **Resiliencia del Escáner de Tickets & Descubrimiento Gemini 2.5 (`TicketScannerModal.tsx`, `CommandPalette.tsx` - v8.3.3):**
     * Descubrimiento dinámico de modelos activos vía `ListModels` priorizando `gemini-2.5-flash`, `gemini-2.5-flash-lite` y `gemini-2.0-flash` en reemplazo de variantes 1.5 retiradas.
     * Configuración JSON estricta (`responseMimeType: 'application/json'`), filtrado seguro de partes `thought` de Gemini 2.5, banner in-modal de diagnóstico con configuración rápida de API key y actualización automática de caché al guardar el gasto.
   * **Sincronización de Eventos Próximos en Inicio y Calendario (`DashboardHome.tsx`, `Recordatorios.tsx`, `Calendario.tsx` - v8.3.2):**
     * Homologa la consulta y normalización de fechas (`date` / `event_date`) en `DashboardHome` e invalida automáticamente los cachés de Inicio, Calendario 360° y Búsqueda Global al crear, editar, eliminar o restaurar fechas importantes.
   * **Contención de Variables Largas y Tarjetas Limpias en `Prompts` (`Prompts.tsx` - v8.3.1):**
     * Formateo legible y ajuste de línea (`break-words`) en etiquetas de variables largas, contención estricta de grid (`min-w-0` / `overflow-hidden`) y previsualización `<pre>` con ajuste automático de línea (`overflow-wrap: anywhere`) y scroll vertical máximo.
     * Tarjetas laterales compactadas mostrando hasta 3 variables resumidas más contador `+N más`, botones táctiles de `44px` y modal accesible con `useAccessibleModal`.
   * **Blindaje del Panel Privado, Shell Móvil y Accesibilidad Táctil (`v8.3.0`):**
     * **Privacidad en Búsqueda e IA (`CommandPalette.tsx`, `TicketScannerModal.tsx`):** Ocultamiento de secretos de Bóveda en resultados globales (búsqueda solo por título/categoría sin proyectar `content` en caché ni enviarlo a Gemini), envío de la API key mediante cabecera `x-goog-api-key` fuera de la URL y protección `try/catch` en `localStorage`.
     * **Respaldos Validados (`Respaldo.tsx`):** Lista blanca estricta de las 15 tablas permitidas (`ALLOWED_TABLE_IDS`) y validación de filas al restaurar, detección explícita de errores en exportaciones JSON/CSV, versión sincronizada y modal accesible con scroll seguro.
     * **Shell Móvil, Capas Z y Notificaciones (`DashboardLayout.tsx`, `ToastContext.tsx`):** Drawer móvil sobre la barra inferior (`z-[70]`), eliminación del botón hamburguesa duplicado en la cabecera superior, cierre con `Escape`, soporte `env(safe-area-inset-top/bottom)` y toasts anclados sobre la navegación inferior con `aria-live` y objetivos táctiles `≥ 40px`.
     * **Acceso, Papelera y Controles Compartidos (`Login.tsx`, `Papelera.tsx`, `DashboardHome.tsx`, `CustomSelect.tsx`, `CustomDatePicker.tsx`, `RichTextEditor.tsx`, `ChecklistMensual.tsx`):** Manejo `try/catch/finally` en autenticación con etiquetas semánticas (`48px`), confirmación in-app en 2 pasos al eliminar permanentemente de Papelera, `CustomDatePicker` con botón de limpieza hermano (sin botones anidados), `RichTextEditor` con `role="textbox"`/`aria-labelledby` y checkboxes/acciones de checklist operables por teclado a `≥ 44px`.
   * **Modales Públicos Accesibles WAI-ARIA, Ritmo Unificado & Code-Splitting (`v8.2.0`):**
     * Hook compartido `useAccessibleModal` en `Modal.tsx` y `ContactModal.tsx` con `role="dialog"`/`aria-modal`/`aria-labelledby` en el panel, trampa de foco (`Tab`/`Shift+Tab`), restauración del foco y del scroll previo (`overflow`).
     * Rediseño de `ContactModal.tsx` a estructura de 4 partes con un único botón de cierre, etiquetas visibles (`<label>`) y soporte bimodal Claro/Oscuro.
     * Escala tipográfica y ritmo vertical unificados (`py-20 lg:py-28`) en `ExpertiseSection`, `ExperienceSection`, `ProjectsSection` y `CertificationsSection`.
     * División de bundle en `vite.config.ts` (`manualChunks`) y carga diferida de `Login` / `DashboardLayout` en `main.tsx`.
   * **Ritmo Editorial Unificado, Modales Públicos de 4 Partes y Optimización Tipográfica (`v8.1.0`):**
     * Carga tipográfica optimizada en `index.css` eliminando las 3 fuentes sin uso (`Manrope`, `Oswald`, `Space Grotesk`) y conservando únicamente `DM Sans`, `Inter` y `Syne`.
     * Encabezados, anchos (`max-w-7xl`) y escala tipográfica homologados en `ExpertiseSection`, `ExperienceSection`, `ProjectsSection`, `CertificationsSection` y `Footer`.
     * `Modal.tsx` y `ContactModal.tsx` actualizados con cabecera fija, cuerpo scrollable, cierre con `Escape` y validación de clic en backdrop.
   * **Auto-Recuperación ante Despliegues y Chunks Dinámicos (`main.tsx`, `vite.config.ts` - v8.0.3):**
     * Manejo automático de errores `Failed to fetch dynamically imported module` mediante `lazyWithRetry`, listener global `vite:preloadError`, pantalla de recuperación `RouteErrorBoundary`, `navigateFallbackDenylist` en `/assets/` y activación inmediata del Service Worker (`skipWaiting` / `clientsClaim` / `cleanupOutdatedCaches`).
   * **Higiene de Seguridad en Clave Privada VAPID (`scripts/send-push-notifications.mjs` - v8.0.2):**
     * Se elimina la clave privada VAPID codificada como fallback del repositorio para exigir lectura exclusiva desde variables de entorno/GitHub Secrets (`VAPID_PRIVATE_KEY`), permitiendo también rotación por `VITE_VAPID_PUBLIC_KEY`.
   * **Pulido Visual del Portafolio Público (`v8.0.1`):**
     * Calibración tipográfica del `Hero` para evitar saltos a mitad de palabra en títulos largos (`Architecting` / `Arquitectura`), `HeroCircles` orbital renovado sin listeners inactivos, tema editorial claro por defecto con soporte completo en portales/modales al alternar a modo oscuro, botones CTA de alto contraste y tarjetas de `Expertise` con expansión natural sin recortes.
   * **Design System 2.0 & Motion Premium (v8.0.0):**
     * **Portafolio público:** selector **Claro / Oscuro** (preferencia guardada y sincronizada con el sistema), Hero con rotación de frases sin saltos de layout, spotlight reactivo por CSS variables, barra de progreso de scroll, fondos con deriva lenta GPU-friendly y cinta de tecnologías 100% CSS (cero re-renders por frame, pausa al hover/foco).
     * **Accesibilidad y táctil:** `prefers-reduced-motion` global (CSS + `MotionConfig`), controles semánticos en `Header`, contenido de tarjetas de proyectos visible en pantallas táctiles, controles y paginación visibles en móvil (Proyectos y Certificaciones) y timeline con indicador móvil.
     * **Panel privado:** indicador de navegación animado con `layoutId` (spring), transición de vista de 180 ms, `CustomSelect` con teclado completo (flechas, Enter, Escape) y opciones de 44 px, `CustomDatePicker` con celdas táctiles de 44 px, cierre con Escape y posicionamiento seguro en móvil.
   * **Corrección de Eliminación Permanente en Prompts (`Prompts.tsx` - v7.5.1):**
     * Elimina la restauración automática de plantillas por defecto cuando el usuario vacía o borra todas sus plantillas e invalida el caché de búsqueda global al guardar cambios.
   * **Radar de Agenda: Vencidos sin Atender & Próximos 5 Días (`Calendario.tsx`, `DashboardHome.tsx` - v7.5.0):**
     * Incorpora un panel accionable sobre el Calendario 360° para revisar al instante tareas y riegos vencidos junto con todos los compromisos de los próximos 5 días (cruzando límites de mes), con botones de 1-clic **Completar** y **Regar** con soporte Undo y sincronización en `Mi Día Accionable`.
   * **Mini-CMS Portafolio Enfocado en Colecciones (`PortafolioCMS.tsx` - v7.4.6):**
     * Retira el editor estático de Hero & Perfil para centrarse en las colecciones multi-ítem del portafolio público: **Proyectos**, **Experiencia** y **Certificaciones** (conectando `ExperienceSection.tsx` y `CertificationsSection.tsx` a `portfolioCms.ts`).
   * **Fechas Importantes en Vista de Lista Directa (`Recordatorios.tsx` - v7.4.5):**
     * Retira la vista redundante de calendario y el selector `Lista | Calendario` (cubierto de forma integral por Calendario 360°), dejando la lista cronológica directa con búsqueda insensible a acentos.
   * **Bóveda de Textos Directa sin Categorías (`Vault.tsx` - v7.4.4):**
     * Retira filtros y selector de categoría en registros de bóveda para ofrecer una búsqueda plana e inmediata con tolerancia a acentos.
   * **Prompts & Variables Directos sin Categorías (`Prompts.tsx` - v7.4.3):**
     * Retira pills de categoría, etiquetas de categoría y selector de categoría en plantillas para mostrar un flujo limpio y directo con búsqueda insensible a acentos.
   * **Enlaces Rápidos Directos sin Categorías (`Enlaces.tsx` - v7.4.2):**
     * Retira filtros, agrupaciones y selector de categoría en marcadores para mostrar una cuadrícula plana y directa con búsqueda insensible a acentos.
   * **Checklist Mensual Directo sin Categorías (`ChecklistMensual.tsx` - v7.4.1):**
     * Elimina filtros, agrupaciones y selector de categorías para mostrar una lista plana, ágil y directa de tus pendientes mensuales.
   * **Divisor de Cuentas Refinado & Exportación Personalizada (`DivisorCuentas.tsx` - v7.4.0):**
     * Fecha del evento integrada mediante `CustomDatePicker`, listado inicial limpio sin personas prehechas y división proporcional automática por integrantes.
     * Marcador **`Soy yo`** para identificar tu persona/grupo y exportar únicamente tus cobros o deudas reales (`[Me Deben]` / `[Yo Debo]`) al módulo de `Deudas`, sin contar tu consumo propio ni transferencias ajenas.
     * Desglose para WhatsApp reestructurado con formato limpio (`api.whatsapp.com/send`), promedio por persona, saldo individual y símbolos 100% compatibles sin caracteres rotos.
   * **Proyectos Vinculados a Compras & Barra Superior Limpia (`Proyectos.tsx`, `DashboardLayout.tsx` - v7.3.0):**
     * Permite crear sub-tareas dentro de cualquier proyecto vinculándolas directamente a un ítem existente de `Compras` (o creándolo al instante desde el proyecto), con enlace directo al módulo y sincronización bidireccional del estado comprado/completado.
     * Retira el botón validador de alertas del navbar superior de escritorio dejando la barra más despejada.
   * **Calendario 360° de Plantas Limpio (`Calendario.tsx` - v7.2.1):**
     * Muestra únicamente la fecha de riego actual (si toca hoy o está atrasada) o la siguiente fecha próxima por planta, evitando proyectar repeticiones en todo el mes.
   * **Refinamiento de Flujo en `Pendientes` y `Captura Rápida` (v7.2.0):**
     * **Área 100% Seleccionable (`Pendientes.tsx`, `QuickCaptureModal.tsx`):** En el formulario de tareas el campo de Área utiliza únicamente `CustomSelect` con las áreas reales creadas por el usuario (eliminando texto libre y sugerencias predeterminadas).
     * **Etiquetas Propias Reutilizables:** Se eliminan las etiquetas predeterminadas (`SUGGESTED_TAGS`); cualquier etiqueta nueva ingresada en una tarea o en Captura Rápida se guarda en `task_tags` y queda disponible de inmediato como chip seleccionable.
     * **Flujo Directo sin `Status`:** Se retira el selector/ciclo de status de las tarjetas, modal y filtros de `Pendientes`, operando de forma directa con tareas activas y completadas.
   * **Rediseño UX/UI y Responsividad Integral (v7.1.0):**
     * **Jerarquía de Superficies y Contraste Bimodal (`src/index.css`):** Restauración de bordes sutiles en modo oscuro (`.dark-glass`, `.surface-panel`, `.surface-card`), diferenciación clara entre contenedor/columna y tarjeta elevada, y mayor legibilidad tipográfica.
     * **Shell Móvil Limpio y `100dvh` (`DashboardLayout.tsx`):** Cabecera móvil contextual con el nombre del módulo activo y solo acciones esenciales (`+`, `🔍`, Menú), soporte real de altura dinámica (`h-[100dvh]`) y barra inferior táctil mejorada.
     * **Visibilidad Total sin Scroll Horizontal Oculto:** Eliminación de barras de filtros cortadas con `scrollbar-none` en `Pendientes`, `Finanzas`, `Deudas`, `MandadoModal`, `Compras`, `Notas`, `Plantas`, `Recordatorios`, `Vault`, `Prompts`, `ChecklistMensual`, `Papelera` y `Entrenamiento`.
     * **Ergonomía Móvil en Módulos Clave:** `Pendientes.tsx` consolida filtros en un cajón colapsable con contador, menú `⋯` limpio por tarjeta, acento lateral por prioridad y flujo natural sin scroll atrapado en móvil; `DashboardHome.tsx` adopta grid de 2 columnas en móvil; `Finanzas.tsx` presenta KPIs `2×2` y selector de período completo visible; `Calendario.tsx` desplaza suavemente hacia la agenda al tocar un día en móvil; `Hero.tsx` optimiza escala y espaciado en teléfonos angostos.
   * **Ecosistema Completo Personal OS v7.0.0 ($0 USD & Supabase Free-Tier Safe):**
     * **Flujo Diario y Navegación Agrupada (`DashboardHome.tsx`, `DashboardLayout.tsx`, `QuickCaptureModal.tsx`, `CommandPalette.tsx`):**
       * **Vista "Mi Día" Accionable:** Tarjetas interactivas para completar tareas prioritarias en 1 clic, registrar riego de plantas (`💧`), monitorear eventos próximos y consultar el saldo disponible real de la quincena actual.
       * **Captura Rápida Universal (`Ctrl + Shift + N`):** Registro inmediato desde cualquier vista de Tareas, Gastos (con acceso directo al Escáner), Notas y Mandado.
       * **Sidebar en 4 Bloques Semánticos + Rescate de `Enlaces`:** Menú organizado en *Ejecución*, *Finanzas & Hogar*, *Conocimiento & Marca* y *Sistema*.
       * **Asistente IA con Acciones Rápidas:** Generación de tarjetas *"Confirmar y Ejecutar"* (`:::ACTION{...}:::`) para crear tareas, gastos, mandado o notas conversacionalmente.
     * **Evolución de `Pendientes` (`Pendientes.tsx`, `taskMeta.ts`):**
       * Terminología unificada a **Áreas**, **Renombrar Área** con actualización en lote, **Etiquetas Customizadas y Existentes (`#etiqueta`)** con filtro propio y sincronización multi-dispositivo vía `systemStore.ts`.
     * **Nuevos Módulos Dedicados (Lazy-Loaded):**
       * **Calendario Maestro 360° (`/admin/panel/calendario`):** Vista mensual unificada de tareas con vencimiento, recordatorios, riegos proyectados de plantas y gastos/fijos.
       * **Escáner de Tickets con Cámara (`/admin/panel/finanzas`, `TicketScannerModal.tsx`):** Compresión cliente en `<canvas>` + lectura estructurada con Gemini Vision Free Tier (0 bytes en Supabase Storage).
       * **Divisor de Cuentas Grupales (`/admin/panel/divisor`):** Segmentación por personas o grupos (parejas/equipos), cálculo de liquidación mínima, **compartir desglose por WhatsApp** y envío opcional a `Deudas`.
       * **Prompts con Variables (`/admin/panel/prompts`):** Plantillas con variables `{{var}}`, rellenado en vivo y copia en 1 clic.
       * **Mini-CMS del Portafolio (`/admin/panel/portafolio`):** Edición de Hero y Proyectos destacados desde el panel.
       * **Papelera de Reciclaje 30 Días (`/admin/panel/papelera`):** Recuperación segura de elementos eliminados en todos los módulos.
     * **Accesos Directos PWA (`vite.config.ts`):** `shortcuts` corregidos en `manifest.webmanifest` apuntando a `/admin/panel/...`.
   * **Creación Directa de Áreas y Adición Contextual por Columna (`Pendientes.tsx` - v6.27.0):**
     * **Columnas Persistentes:** Permite crear nuevas áreas desde el botón **+ Nueva Área** o al final del tablero, manteniendo visibles las columnas incluso cuando aún tienen 0 tareas y permitiendo agregar tareas directamente dentro de la columna seleccionada.
   * **Refinamiento UX Multi-Ámbito y Ergonomía General (`Pendientes.tsx`, `DashboardLayout.tsx` - v6.26.0):**
     * **Tablero Horizontal Alineado para 5+ Ámbitos:** Columnas con ancho ergonómico, `snap-x` en móvil y scroll interno independiente por columna (`max-h-[65vh]`), manteniendo todas las cabeceras alineadas y con paleta determinística de 6 colores distintos.
     * **Tarjetas Escaneables de Baja Fricción:** Pill único interactivo para ciclar el status en 1 clic (`Pendiente → En Progreso → En Espera → Completada`) y alertas visuales automáticas para fechas vencidas o de hoy.
     * **Ergonomía Global Mejorada:** Contenedor ampliado hasta `max-w-[1600px]` en pantallas grandes y controles táctiles `min-h-[44px]` en la barra superior de escritorio.
   * **Tablero de Pendientes por Ámbitos y Áreas (`Pendientes.tsx`, `taskMeta.ts`, `CommandPalette.tsx` - v6.25.0):**
     * **Columnas por Ámbito / Área:** Agrupación dinámica en columnas (Personal, Trabajo, Social, Emprendimiento o cualquier ámbito personalizado creado al vuelo) con toggle entre vista en **Columnas** y **Lista**, más creación rápida directa en cada columna.
     * **Prioridades y Ordenamiento Automático:** Niveles `Urgente`, `Alta`, `Media` y `Baja` con rotación rápida en 1 clic y ordenamiento automático por prioridad y fecha límite dentro de cada columna.
     * **Estados de Seguimiento y Notas:** Cambio de status en 1 tap (`Pendiente`, `En Progreso`, `En Espera`, `Completada`), edición completa con notas enriquecidas (`RichTextEditor`) y persistencia resiliente en Supabase (columnas nativas con fallback transparente en `description`).
   * **Hipervínculos Reales al Pegar en Descripciones (`RichTextEditor.tsx`, `AutoFormattedText.tsx` - v6.24.0):**
     * **Preservación de Enlaces Copiados del Navegador:** Al pegar links desde Edge/Chrome (`<a href="...">Título</a>`), el editor conserva la URL en formato Markdown `[Título](url)` en lugar de descartar el `href`.
     * **Visualización en Vivo y Renderizado en Tarjetas:** Los enlaces (`[Título](url)` y URLs directas `https://...`) se muestran subrayados en azul dentro del editor y como hipervínculos clicables con icono externo en todas las vistas de detalle/tarjetas.
   * **Blindaje Definitivo contra Egress y Bucle Infinito de Pines (v6.23.0):**
     * **Eliminación de Bucle `ac_pinned_changed` (`pinned.ts`, `DashboardHome.tsx`, `DashboardLayout.tsx`):** Se incorporó sincronización silenciosa (`syncPinnedItemsWithSupabase({ silent: true })`) con comparación de estado previo en `localStorage` para evitar disparar eventos en cascada, cortando de raíz las recargas continuas hacia PostgREST y Auth.
     * **Lectura de Sesión Local:** `fetchStats` y `upsertToSupabase` leen `supabase.auth.getSession()` en lugar de golpear la API de Auth en cada render.
     * **Higiene en Workflows de GitHub Actions:** Actualización de fallback en `send-push-notifications.mjs` hacia la instancia activa `epsrgbfnidejfuysjnli` y saneamiento del endpoint de `keep-alive.yml` para evitar errores `401` en logs.
   * **Mandado Inteligente: Conservación de Último Precio, Unidad y Botón Agotado en Pendientes (v6.22.0):**
     * **Persistencia del Último Precio y Unidad:** La unidad y precio guardados para cada producto reflejan siempre el último dato registrado, ya sea al confirmar una compra en el súper o al crear/editar el producto. Se elimina el concepto de "precio estimado" a favor del precio real más reciente, y la cantidad ingresada sobreescribe limpiamente sin concatenaciones confusas.
     * **Botón ⚠️ Agotado para Productos Pendientes:** El botón de acción rápida para marcar productos agotados ahora está disponible en todos los elementos desmarcados (pendientes de comprar), permitiendo establecer stock 0 y confirmar que están listos para la próxima compra en el mandado.
   * **Módulo Dedicado de Respaldo & Recuperación de Base de Datos (`/admin/panel/respaldo` - v6.21.0):**
     * **Cobertura Total de 15 Tablas:** Exporta e importa íntegramente `finance_salary`, `finance_expenses`, `tasks`, `debts`, `vault_items`, `shopping_list`, `reminders`, `notes`, `bookmarks`, `creative_projects`, `monthly_checklist_items`, `monthly_checklist_logs`, `recipes`, `plants` y `user_pinned_items`.
     * **Recuperación ante Desastres (Disaster Recovery):** Motor de restauración con lectura de archivo JSON, reasignación automática de `user_id` del usuario autenticado para cumplir con RLS, inserción en lotes con `upsert` y reporte de progreso tabla por tabla en tiempo real.
     * **Métricas en Vivo de BD:** Tablero con conteo de registros en producción por cada una de las 15 tablas.
     * **Reporte Multitabla CSV:** Generación tabular con codificación UTF-8 para análisis directo en Excel / Google Sheets.
     * **Saneamiento de CI/CD:** Flujo de GitHub Actions (`database-backup.yml`) actualizado al host activo de Supabase, reemplazando commits directos al repositorio por artifacts seguros con 90 días de retención.
   * **Sincronización Bidireccional de Categorías y Mover Gastos (v6.20.0):** al editar un producto en el Mandado y cambiar su categoría (ej. de Insumos a Comida), se actualizan en cascada sus compras previas en Finanzas (`finance_expenses`). Además, cada tarjeta de gasto en Finanzas ahora cuenta con un botón de 1-tap (`HiOutlineSwitchHorizontal`) para reasignar su categoría al instante.
   * **Stock en Mandado (v6.19.0):** al desmarcar un producto se pregunta cuánto tienes actualmente (`Tengo: X`); la cantidad a comprar se decide en el súper y se suma al stock.
   * **Full Database Migration & 100% Data Restoration (`epsrgbfnidejfuysjnli`):**
     * **100% Data Parity Restored:** Migrated and verified 100% of historical records across all 15 tables: Plants (15), Recipes (39), Notes (56), Bookmarks (2), Vault Items (10), Tasks (24), Debts (4), Reminders (5), Shopping List (136), Monthly Salary ($26,000), Historical Expenses (51), Creative Projects (12), Monthly Checklist Items (7), Monthly Checklist Logs (13), and Pinned Items (2).
     * **Automated Direct Superuser DDL Provisioning:** Executed complete PostgreSQL schema setup directly on the new instance with Row-Level Security (RLS) policies, foreign keys, and indexes.
     * **Executive User Account Recovery:** Activated and confirmed user `andresmcorderor` (`andresmcorderor@admin.com`), remapping all foreign keys cleanly to the new target user UUID (`9ed37c1e-9663-4e58-8365-252c5af11660`).
     * **Permanent Egress & Log Flood Safeguards:** Enforced in-memory caching with 4-minute TTL, pure zero-payload count queries (`{ count: 'exact', head: true }`), 30-minute throttled notification scanning, and scoped pinned-item queries to prevent quota saturation.
   * **Permanent Base Fija Recurrente & Schema Resilience in Finanzas (`Finanzas.tsx`, `MandadoModal.tsx`, `CommandPalette.tsx`):**
     * **Zero-Downtime Schema Resilience:** Fully resolved the `column finance_expenses.date does not exist` database error. Queries in `Finanzas.tsx` and `CommandPalette.tsx` are ordered by `created_at` with safe property access, and inserts feature defensive multi-tier fallback (tries with `date` column, instantly falls back without `date` if the column is absent). Added companion migration `scratch/add_date_column_finance_expenses.sql` for optional database alignment.
     * **Permanent Baseline Expenses (`Base Fija Recurrente`):** Fixed monthly commitments (Internet, Renta, Servicios CFE, Suscripciones) now serve as a permanent financial baseline across all calendar months, ensuring they remain visible and budgeted regardless of which month is selected.
     * **Adaptive Quincenal Allocation:** Base expenses support configurable distribution: **Ambas Quincenas (50% / 50%)**, **Solo 1ª Quincena (Q1)**, or **Solo 2ª Quincena (Q2)**.
     * **Layered Mandado Expense Accumulation:** Supermarket purchases checked off in Modo Súper (`Mandado — ...`) and occasional grocery expenses accumulate dynamically on top of the fixed baseline month-by-month and quincena-by-quincena.
     * **Dual Breakdown Dashboards:** Summary cards for Q1, Q2, and Mes Completo distinctly report `Base Fija: $X` and `Mandado: $Y`, computing true total commitment ($\text{Base} + \text{Mandado}$) and precise remaining salary ($\text{Presupuesto} - \text{Total}$).
     * **1-Tap Recurrence & Quincena Controls:** Interactive chips to toggle between Base Fija and Gasto Ocasional, and 1-tap cycling between distribution modes.
   * **Clean Mobile Navigation Experience (`DashboardLayout.tsx`):**
     * **Closed by Default on Load:** The mobile sidebar navigation drawer is now closed upon loading the application (`isSidebarOpen: false`), eliminating the obstructive overlay backdrop that covered the screen initially on mobile devices.
     * **Automatic Route-Change Dismissal:** When tapping any route or navigating between modules, the mobile drawer automatically closes (`useEffect` on `location.pathname`), keeping the viewport unobstructed.
     * **Accessible On-Demand Controls:** The full drawer can be summoned at any time via the top header hamburger icon (`HiMenuAlt2`) or the bottom thumb-friendly navigation bar ("Más").
   * **Master Engineering Discipline & Production Standards (`AGENTS.md` v6.14.0):**
     * **Production-Grade Mindset (Rule 0):** Zero test/mock/placeholder labels exposed to final users; complete executive polish across all screens.
     * **Strict $0 USD Tier Architecture & Mandatory Payment Alert (Rule 0.1):** 100% cost-free development utilizing open-source and free tiers (Supabase Free, Netlify Free, GitHub Actions, PWA APIs). Mandatory protocol requiring explicit prior approval from Andrés before incurring any recurring or paid external services.
     * **Universal Interactive Cursor Standard (Rule 0.2):** Enforces `cursor: pointer` on all clickable components (buttons, links, select triggers, cards, switches, checkboxes).
     * **Elimination of Native Browser Dialogs (Rule 0.3):** Full prohibition of `alert()`, `confirm()`, `prompt()`, relying exclusively on in-app toasts with non-blocking execution and universal `toast.undoable` support.
     * **Professional Device Neutrality (Rule 0.4):** Avoids explicit device brand names ("iPad", "Tablet") in favor of professional terms (*"Dispositivo móvil"*, *"Pantalla táctil"*).
     * **Visual Hygiene & On-Demand Tooltips (Rule 0.5):** Replaces cluttered permanent helper text with on-demand interactive tooltips (`title="..."` and discreet info icons) and direct verb action buttons.
     * **Strict 4-Part Modal Architecture:** Standardized structure with backdrop dismiss, sticky header with touch `X` button, scrollable central body (`overflow-y-auto`), and sticky footer with secondary Cancel and primary Save controls.
     * **Tactile Ergonomics (WCAG 2.5.5 / 2.5.8):** Minimum 44px-48px touch targets, 8px-12px adjacent button spacing, and `touch-action: manipulation` for mobile responsiveness.
   * **Weekly Mandado & Accent-Insensitive Product Search (`MandadoModal.tsx` & `Compras.tsx`):**
     * **Accent-Insensitive Search:** Built-in diacritic normalization (`normalize = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')`) in both the Weekly Mandado modal and General Shopping List. Users can search naturally without worrying about accents or tildes (e.g. searching *"platano"* finds *"Plátanos"*, *"limon"* finds *"Limón"*, *"azucar"* finds *"Azúcar"*, *"champinon"* finds *"Champiñones"*).
     * **Full Weekly Grocery Transition:** Complete redesign from biweekly (*"quincenal"*) to weekly (*"semanal"*) grocery management, aligning with realistic weekly shopping habits.
     * **$\times 4$ Monthly Expense Projection:** Updated estimated monthly cost projection in product creation to reflect 4 weeks per month (`price * 4`).
     * **1-Tap Weekly List Reset:** Replaced the reset control with *"Desmarca todos los artículos para iniciar una nueva semana"*, preparing the full pantry list for the upcoming week while keeping purchase histories intact.
     * **Backward-Compatible Schema Integration:** Seamlessly maps legacy database items tagged with `'quincenal'` to `'semanal'` without data loss.
   * **Supermarket Check-Off Purchases & Biweekly Expense History (`MandadoModal.tsx` & `Finanzas.tsx`):**
     * **Effortless Product Registration:** Eliminated quantity requirements when adding products to the shopping list, focusing solely on item planning.
     * **Interactive Check-Off Modal in Supermarket Mode (`⚡ Modo Súper`):** Tapping an unbought item in Modo Súper opens a high-contrast, tactile purchase modal asking *"¿Cuánto estás gastando? ($)"* (with pre-filled estimated price) and *"¿Qué cantidad compraste?"* (with 1-tap quick chips: `1 pza`, `2 pzas`, `1 kg`, `1/2 kg`, `1 paq`, `1 litro`).
     * **Automatic Expense Logging with Real Dates:** Every checked-off purchase is instantly logged to `finance_expenses` with today's date, exact price, and quantity.
     * **Biweekly vs. Monthly Financial Tracking (`Finanzas.tsx`):** Complete temporal engine allowing users to view finances by **Mes Completo**, **1ra Quincena (1 - 15)**, or **2da Quincena (16 - Fin)** with dynamic biweekly budget adaptation ($\text{Salario} / 2$).
     * **Quincenal Comparison Dashboard:** Real-time comparison cards showing Q1 vs Q2 total spent, remaining balance (Ahorro / Déficit), and monthly totals.
     * **Chronological Expense History View:** Full timeline of supermarket purchases and recurring services with quincenal badges, date stamps, category tags, and universal `toast.undoable` restoration.
     * **Integrated Date Picker for Services:** Added `CustomDatePicker` to schedule service payments into their exact quincenal billing window.
   * **Bidirectional Debt Management & Net Balance Calculation (`Deudas.tsx` & `CommandPalette.tsx`):** Complete adaptation to track both **Cuentas por Cobrar** (*"Me Deben"*) and **Deudas por Pagar** (*"Yo Debo"*, ej. deudas con familiares como "Deuda para mi hermano"). Includes an intuitive modal with visual type toggle, contextual action buttons (`💰 Marcar como Cobrada` vs `💳 Marcar como Pagada`), live Net Balance metric ($\text{Me Deben} - \text{Yo Debo}$), category filters (`Todas`, `Me Deben`, `Yo Debo`), status sub-filters (`Pendientes`, `Saldadas`), defensive metadata fallback (`[Yo Debo]` prefix) for 100% backward schema compatibility, and full integration into the AI Assistant context prompt and Global Search.
   * **Intuitive One-Touch Debt Collection & Responsive Card View (`Deudas.tsx`):** Complete UX/UI redesign for Cuentas por Cobrar. Replaced confusing passive status pill badges with an explicit, prominent emerald action button (`💰 Marcar como Cobrada`) featuring one-tap completion, optimistic UI updates, and universal `toast.undoable` restoration. Debts now render in an adaptive card grid with debtor initial avatars, highlighted monetary values, concept cards, quick edit modal (`HiOutlinePencil`), reversible reopen controls, and accent-insensitive search.
   * **True Background Web Push Notifications & Quiet In-App Scanning (`sw-push.js`, `send-push-notifications.mjs`, `notifications.ts`):** Complete resolution for mobile and desktop notifications. Implements a dedicated Web Push Service Worker listener (`sw-push.js` via Workbox `importScripts`), a daily server-side dispatcher via GitHub Actions with Node 22 (`realtime: false` to eliminate WebSocket crashes), and an optional Supabase RPC function (`get_daily_notifications_to_send()`) running as `SECURITY DEFINER` to safely aggregate due reminders, pending tasks, and plant watering schedules. When the user opens the application in the foreground (`document.visibilityState === 'visible'`), loud operating-system banners are suppressed, ending redundant in-app popup spam.
   * **Resilient Vault & Multi-Entity Search Resolution (`CommandPalette.tsx` & `Vault.tsx`):** Fixed schema-tolerant query projections for `vault_items` (handling optional `category` column safely with `select('*')`), dynamic contextual snippet highlighting centered around matched search terms (e.g. finding bank items like "BBVA" inside texts/cards), automatic search cache invalidation upon saving/deleting vault entries, and accent-insensitive internal filtering in the Vault module.
   * **Unified In-Place Live Rich Text Editor (`RichTextEditor.tsx`):** Eliminates separate preview panes or tabs entirely. Editing and rich formatted preview happen **directly in the very same input field in real time** (WYSIWYG: titles, bold text, bullet lists, numbered lists rendered in-place as you write) with zero cursor jumping, native list continuation on <kbd>Enter</kbd>, and markdown typing shortcuts.
   * **Universal Accent-Insensitive Global Search (`CommandPalette.tsx`):** All 14 modules (Notas, Tareas, Deudas, Bóveda, Mandado, Proyectos, Recetas, Finanzas, Plantas, Enlaces, Rutinas Gym, etc.) match queries seamlessly whether you type with or without accents/diacritics (`á`, `é`, `í`, `ó`, `ú`, `ñ`).
   * **Supabase Egress Bandwidth Optimization & High-Speed Cache (`cache.ts` / `CommandPalette.tsx`):** Client-side memory + sessionStorage caching with TTL and specific column projections (`select('id, title, ...')`). Drastically reduces outgoing database traffic by ~90% during global searches and AI assistant interactions, guaranteeing compliance with Supabase Free plan limits.
   * **Precise Day-Of Plant Watering Notifications (`notifications.ts`):** Plant watering alerts are strictly scheduled to dispatch **only on the exact day of watering (`diffDays <= 0`)**, eliminating premature "1 day before" advance alerts so you only get notified when your plants actually need water.
   * **Preservation of Purchase State during Mandado Edits (`MandadoModal.tsx`):** Safely preserves bought status when updating details.
   * **Smart Rich Text Editor & Live Preview Mode (`RichTextEditor.tsx`):** Eliminates caret jumping with **smart `Enter` bullet auto-continuation**, numbered lists, and instant markdown tools.
   * **Full Horizontal Overflow Protection:** Multi-layer containment across desktop, mobile and tablet.
   * **Custom Interactive 404 Page (`NotFound.tsx`):** Glassmorphism design, ambient lighting, and one-click restoration navigation.
   * **Dynamic Route Title Synchronization:** Real-time document title updates reflecting the active section.
   * **Safe Environment Protection & API Key Masking:** Comprehensive `.gitignore` protection and `.env.example` templates.
   * **True Full-Screen Supermarket Focus Mode (`⚡ Modo Súper`):** Single-hand shopping with Screen WakeLock.
   * **Universal Toast System & Feedback:** Success, error, information and undoable destructive action management across all 14 modules.
   * **Gym & Workout Routines (Registro de Entrenamiento):** Day A / Day B tracking with failure maximum weights.

---

## 🛠️ Personal Panel PWA - Core Modules

The productivity hub is a mobile-optimized private dashboard with 12 specialized modules:

*   📊 **Finance Manager (Finanzas):** Track monthly expenses, manage salary, category breakdown, and toggle **Privacy Mode** to mask sensitive monetary values.
*   🏋️‍♂️ **Workout Log & Gym Routines (Entrenamiento):** Register tailored Day A / Day B alternation routines (un día sí y un día no) tracking target muscles, series, reps, approximate training weights, and maximum failure weights (`Fallo Max kg`).
*   ✅ **Task Management (Pendientes):** Effective task list with default pending filter, status tabs, real-time search, sticky action modals, and rich formatted task descriptions.
*   📝 **Important Notes (Notas Importantes):** Create and edit rich notes with live in-place formatting (`H3`, `Negrita`, `Viñetas`, `Listas`) directly applied while you type.
*   🪴 **Plant Care Tracker (Mis Plantas):** Monitor watering schedules, species details, location recommendations, and rich care instructions.
*   🔗 **Bookmarks & Quick Links (Enlaces Rápidos):** Organize web tools, portals, and categories for fast access.
*   🔐 **Secure Vault (Bóveda de Textos):** Encrypted-access storage for sensitive texts (IDs, cards) with quick copy-to-clipboard functionality and formatted multiline text preview.
*   🛒 **Smart Shopping List & Mandado Quincenal Modal 🥗:** Bi-weekly routine with **Modo Supermercado Rápido (⚡ Modo Súper a Pantalla Completa)**, whole-card tap-to-complete, screen-lock prevention (`navigator.wakeLock`), and automated breakdown sync into **Finanzas** (`Comida 🍔` & `Insumos 🛒`).
*   📅 **Important Reminders (Fechas Importantes):** Categorized dates & optional times (Birthdays, Documents, Payments) with proximity alerts, recurring support, and rich descriptive notes.
*   💸 **Debt Tracker (Mis Deudas):** Monitor pending payments and collections with default pending filters.
*   🎨 **Creative Projects (Proyectos Creativos):** Private portfolio to manage side projects, track progress, organize sub-tasks, and write rich formatted project briefs.
*   🍳 **Recipe Book (Mis Recetas):** High-protein, healthy and quick recipes categorized with ingredient checklists, direct video links, and step-by-step formatted cooking instructions.
*   📋 **Monthly Checklist (Checklist Mensual):** Auto-resetting monthly routines and recurring payments with progress visualizer.
*   📋 **Monthly Checklist (Checklist Mensual):** Recurring habits and payments tracker that auto-resets every month with historical read-only view.
*   🍽️ **Recipe Book (Mis Recetas):** Recipe manager with ingredient purchase checklists, video/social media reference links, and bullet formatting.

---

## ✨ Design System & Master UX Specs (v11.0.0)

*   🏷️ **Automatic Commit-Based Versioning (`v11.0.0`):** Live versioning indicator displayed seamlessly in desktop and mobile sidebars.
*   📌 **Sincronización Inteligente de Elementos Fijados:** Los elementos completados o eliminados (tareas terminadas, deudas liquidadas, compras realizadas o registros borrados) se purgan automáticamente de los elementos fijados tanto en Supabase como en la vista de inicio, y la navegación dirige con precisión a sus respectivos módulos sin forzar modales.
*   📲 **Soporte Apple Web Push en Segundo Plano (iOS / Móvil):** Arquitectura VAPID con suscripción automática del dispositivo y despacho de notificaciones Push diarias a las 08:00 AM para tareas vencidas, riegos de plantas y eventos.
*   🕒 **Historial de Compras por Producto de Mandado:** Registro y consulta de fechas históricas de compra por cada producto del mandado quincenal e insumos con acceso directo junto a las acciones de editar y eliminar.
*   🖱️ **Universal Backdrop Click-to-Close:** Every modal overlay in the application (`MandadoModal`, `CommandPalette`, `ContactModal`, and all 11 admin module forms) closes instantly when clicking the backdrop overlay outside the modal content area (`onClick` event isolation via `e.target === e.currentTarget` and `e.stopPropagation()`).
*   📌 **Fixed Sticky Header & Footer Layout:** Structural layout isolation for complex modals (`MandadoModal`) featuring locked top controls and locked bottom totals & action buttons, leaving only the central checklist body scrollable.
*   📦 **Item Quantity & Direct Total Price Support:** Dedicated quantity tracking (`Cant: X`) with direct user-entered total prices without forced auto-multiplication.
*   🔍 **In-Modal Search & Category Filter Tabs:** Instant real-time search input (`Buscar en mandado...`) and filter tabs (`Todos`, `Pendientes`, `Comida 🍔`, `Insumos 🛒`) with priority sorting (pending items rendered first).
*   👁️ **Global Privacy Mode & Dark Mode Default:** One-click toggle to mask financial values and default high-contrast dark theme.
*   🪟 **Universal Portal Floating Modals:** Every form across all 11 modules utilizes a React `createPortal` modal system rendered directly into `document.body` with fixed backdrop blurs (`backdrop-blur-sm`), smooth entrance animations, and full z-index isolation.
*   🔽 **100% Unified Custom Dropdowns (`CustomSelect`):** All native selects replaced with custom interactive Framer Motion dropdown components featuring checkmark indicators, keyboard accessibility, and z-index isolation.
*   🍞 **Ultra High Z-Index Toast System (`createPortal` & `z-[999999]`):** Toast notifications render directly to `document.body` above all modals and blur backdrop layers.
*   🔤 **Unified Button Design System:** Harmonized action buttons, filter pills, and modal submit/cancel triggers across all 11 modules (`font-syne text-xs font-bold uppercase tracking-wider`).
*   📱 **Full-Screen Mobile Search & AI Chat:** Command Palette modal (`Ctrl + K`) scales to full-screen on mobile devices for seamless queries and Gemini Flash 1.5 chat interaction.
*   🎨 **Unified Glassmorphism Card System:** Borderless dark glass aesthetic (`dark-glass`) across all 11 modules with consistent shadow effects, hover scaling, and rounded corners (`rounded-[2rem]`).
*   📌 **Universal Pinned Items System:** Filter and collapse/expand pinned items (notes, reminders, tasks, debts, vault items, shopping items, projects, plants) directly from the dashboard home.
*   🔍 **Global Command Palette (`Ctrl + K` / `Cmd + K`):** Dual-mode search modal covering all 11 modules simultaneously, keyboard navigation, result highlighting, category grouping, and **🤖 100% Free AI Assistant Mode** powered by Gemini 1.5 Flash to query live database context.
*   🔔 **PWA Floating Push Notifications:** Native browser & mobile push alerts scanning upcoming reminders, pending tasks, and plant watering schedules.
*   💀 **Unified Skeleton Loaders:** Animated shimmer loading states and smooth spinners across all modules.
*   💾 **Automated Database Backups:** GitHub Actions automation performing daily database pinging and bi-monthly automated JSON backups.

---

## 👨‍💻 About Me

Software Engineer specializing in Frontend Development and Project Management, focusing on creating scalable solutions and interfaces that users love.

🌟 **Highlights:**
- 🛠️ Development of complex web applications and interactive PWAs.
- 🎨 UI/UX Expert with a focus on "Premium & Alive" interfaces.
- 🎓 Software Engineering Graduate | Universidad La Salle Bajío.
- 🏆 1st Place | Hackathon Mejora Regulatoria 2.0.

---

## 🛠️ Tech Stack

*   ⚛️ **React + TypeScript**: Solid, scalable component architecture.
*   ⚡ **Vite**: Ultra-fast development and build environment.
*   🎨 **Tailwind CSS**: Modern utility-first styling with custom glassmorphism and gradients.
*   🔥 **Supabase**: Real-time database, authentication, and secure RLS policies.
*   🎞️ **Framer Motion**: Premium fluid animations and transitions.
*   📲 **Vite PWA Plugin**: For offline support and "Add to Home Screen" capability.

---

## ⚙️ Local Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/andrescorderor/ac-website.git
   ```
2. **Install dependencies:**
   ```bash
   yarn install
   ```
3. **Environment Variables:**
   Create a `.env` file with your Supabase credentials:
   ```env
   VITE_SUPABASE_URL=your_url
   VITE_SUPABASE_ANON_KEY=your_key
   ```
4. **Start the development server:**
   ```bash
   yarn dev
   ```

---

## 📬 Contact

- 💼 **LinkedIn**: [andresmcorderor](https://www.linkedin.com/in/andresmcorderor/)
- 💻 **GitHub**: [andrescorderor](https://github.com/andrescorderor)

---

<div align="center">
  <sub>Made with ❤️, precision, and clean code.</sub>
</div>
