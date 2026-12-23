# Registro de Decisiones Arquitectónicas (`DECISIONS_ADR.md`)

Registra aquí en formato breve cualquier decisión estructural, elección de stack o workaround crítico que futuros desarrolladores o agentes **no deban revertir por accidente**.

---

## ADR-001 · Estructura Base ICM en Modo Overlay (`single-web`)
- **Contexto:** `ac-website` ya está en producción (`v10.8.4`) con código en raíz (`src/`). Moverlo a `apps/web/` rompería innecesariamente scripts, Netlify y la historia reciente.
- **Decisión:** Adoptar la capa ICM de `uanify-project-template` en modo **overlay** (`path: "."`, `topologyPreset: "single-web"`), preservando las reglas específicas de `ac-website` en `flow/00_state/PROJECT_RULES.md`.
- **Consecuencia:** Se mantiene 100% compatible el build/deploy actual y cualquier agente/IDE navega bajo demanda con ventana de contexto limpia.

## ADR-002 · Costo $0 USD Estricto y Cortafuegos de IA
- **Contexto:** Uso 100% personal; no se debe generar ningún cargo automático por IA ni infraestructura.
- **Decisión:** Supabase Free Tier + Netlify Free Tier + Google AI Studio en **Nivel gratuito sin facturación**. Todo llamado a Gemini pasa por `src/lib/aiFreeGuard.ts` (solo modelos `gemini-*-flash*` descubiertos en vivo, paro inmediato ante `429`/`RESOURCE_EXHAUSTED`, tope preventivo `8/min` y `120/día`).
- **Consecuencia:** Costo garantizado de `$0.00 USD`. Si alguna vez se migra al SaaS comercial (`propuesta-saas-panel`), las llaves deberán moverse a Supabase Edge Functions.

## ADR-003 · Asistente IA Solo Texto (Retiro de Voz en UI)
- **Contexto:** En `v10.8.4`, Andrés confirmó que prefiere usar el Asistente IA únicamente mediante entrada de texto y consultas rápidas, sin controles de micrófono ni lectura en voz alta.
- **Decisión:** Retirar la UI de voz de `CommandPalette.tsx`, `DashboardLayout.tsx` y `QuickCaptureModal.tsx`. El archivo `src/lib/voiceInput.ts` queda pendiente de limpieza final en el bloque de refactorización.
- **Consecuencia:** Interfaz más limpia y rápida en escritorio y móvil.

## ADR-004 · Priorización Pragmática de App Personal (UI/UX & Mantenibilidad > Overhead Enterprise)
- **Contexto:** Esta instancia es una aplicación personal (un solo usuario autenticado), no un SaaS multi-tenant en producción para clientes externos.
- **Decisión:** No invertir esfuerzo desproporcionado en pirámides pesadas de tests E2E ni endurecimiento enterprise; priorizar **Design System consistente (`WorkspacePrimitives`), descomposición de archivos gigantes (>1,000 líneas), limpieza de deuda técnica y verificación `tsc` + `vite build`**.
- **Consecuencia:** Iteraciones más rápidas y mayor impacto visible en el uso diario.

## ADR-005 · Almacenamiento Flexible con `systemStore` (Sin Migraciones Destructivas)
- **Contexto:** Funcionalidades como `Mi Lista` del mandado (`mandado_trip_list_v1`), plan semanal de dieta (`diet_weekly_plan_v1`) y plantillas de `Prompts` (`prompt_templates`) requieren sincronización multi-dispositivo a `$0 USD`.
- **Decisión:** Persistir estos documentos JSON en `public.notes` bajo categorías prefijadas (`System_Store:*`) vía `src/lib/systemStore.ts`, con respaldo en `localStorage` y caché TTL (`src/lib/cache.ts`).
- **Consecuencia:** Cero riesgo de migraciones SQL destructivas y sincronización instantánea entre escritorio y móvil.
