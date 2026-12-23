# Diagnóstico Técnico y Gate de Calidad (`TEST_AND_SECURITY_GATE.md`)

- **Proyecto:** `ac-website` (`v10.8.4` · rama `feat/icm-audit-v2`)
- **Fecha de auditoría:** `2026-12-22`
- **Modo:** Solo lectura (sin refactorizar código fuente todavía)
- **Contexto de priorización:** **Aplicación de uso personal (`$0 USD`)**. Se reportan hallazgos reales de seguridad con transparencia, pero el plan recomendado prioriza **UI/UX, mantenibilidad y rendimiento** sobre suites de pruebas o controles enterprise.

---

## 📊 Fotografía Real del Código (Métricas Objetivas)

| Métrica | Resultado Actual | Meta Saludable |
| :--- | :--- | :--- |
| Archivos `.ts`/`.tsx` en `src/` | `95` | — |
| Typecheck (`tsc --noEmit`) | **`0` errores** ✅ | `0` errores |
| Archivos sensibles en Git | **`0`** ✅ | `0` |
| Diálogos nativos (`alert`/`confirm`/`prompt`) | **`0`** ✅ | `0` |
| Tablas en Supabase con RLS activo | **`17 / 17`** ✅ | `17 / 17` |
| Archivos `> 1,000` líneas (monolitos) | **`10` archivos** ⚠️ | `< 450` líneas |
| Uso de `any` en TypeScript | **`185`** ⚠️ | Reducir en fronteras críticas |
| Consultas `SELECT *` en Supabase | **`36`** ⚠️ | Columnas explícitas en listas |
| Módulos admin migrados a `WorkspacePrimitives` | **`5` de ~17** ⚠️ | 100% homogéneo |
| Usos de `innerHTML` | **`5`** (`RichTextEditor.tsx`) | Validar/sanitizar |
| `console.log` / `console.debug` | **`1`** | `0` |

---

## 🔴 Crítico (Seguridad / Bugs / Riesgo Operativo)
*(Compacto — solo lo que sí te afecta incluso en una app personal)*

1. **Incompatibilidad de ramas en `.github/workflows/ci-quality-gate.yml`:**
   - El workflow copiado de la plantilla escucha `[main, develop]`, pero este repositorio trabaja con **`[development, production]`**. Si no se ajusta, el CI de higiene nunca correrá en tus PRs/pushes.
2. **Cabecera `X-Frame-Options` faltante en `netlify.toml`:**
   - Ya tienes `X-Content-Type-Options: nosniff` y `Referrer-Policy`, pero falta `X-Frame-Options = "DENY"` (1 línea, cero riesgo de romper nada).
3. **`RichTextEditor.tsx` usa `innerHTML` en 5 puntos:**
   - Riesgo bajo en uso personal (tú eres el único que edita), pero conviene revisar que al pegar texto externo desde el navegador no inyecte scripts o estilos rotos.
4. **Llave de Gemini en cliente (`VITE_GEMINI_API_KEY` / `localStorage`):**
   - **Estado actual aceptable para uso personal** gracias a que Google AI Studio está en **Nivel gratuito sin facturación** + cortafuegos `src/lib/aiFreeGuard.ts`. *(Solo pasaría a bloqueante si alguna vez lo abres a terceros o vinculas tarjeta).*
5. **Tabla `public_leads` sigue existiendo en Supabase** aunque el módulo CRM de Leads se retiró en `v10.4.0`:
   - Tiene RLS activo (`true`). No es urgente, pero conviene documentarla o limpiarla solo si tú lo autorizas.

---

## 🟠 Alto (UX / Arquitectura / Deuda Técnica — *Mayor impacto diario*)

1. **10 archivos monolíticos que superan las 1,000 líneas (dificultan iterar rápido):**
   - `src/components/admin/MandadoModal.tsx` — **`2,374` líneas**
   - `src/pages/admin/Recetas.tsx` — **`1,813` líneas**
   - `src/pages/admin/Pendientes.tsx` — **`1,690` líneas**
   - `src/components/admin/CommandPalette.tsx` — **`1,560` líneas**
   - `src/pages/admin/Finanzas.tsx` — **`1,408` líneas**
   - `src/components/admin/MandadoScannerModal.tsx` — **`1,361` líneas**
   - `src/pages/admin/DashboardHome.tsx` — **`1,177` líneas**
   - `src/pages/admin/Calendario.tsx` — **`1,106` líneas**
   - `src/pages/admin/Deudas.tsx` — **`1,081` líneas**
   - `src/pages/admin/Recordatorios.tsx` — **`1,071` líneas**
   - *Impacto:* Cambios pequeños consumen más contexto, generan más probabilidad de regresiones y hacen más lenta la navegación del código.
2. **Inconsistencia visual en el Panel Administrativo (Design System a mitad de migración):**
   - Solo **5 vistas** usan el sistema unificado `WorkspacePrimitives` (`DashboardHome`, `ChecklistMensual`, `Compras`, `Recetas`, `Recordatorios`).
   - Las demás vistas (`Finanzas`, `Pendientes`, `Deudas`, `Calendario`, `Notas`, `Proyectos`, `Plantas`, `Enlaces`, `Entrenamiento`, `DivisorCuentas`, `Vault`, `Prompts`, `Respaldo`, `Papelera`, `PortafolioCMS`) siguen con estilos anteriores (*glass* pesado / tarjetas heterogéneas).
3. **Código muerto residual de voz tras `v10.8.4`:**
   - `src/lib/voiceInput.ts` ya solo se importa en `CommandPalette.tsx` para `stopAssistantSpeech()`. Puede limpiarse por completo junto con props legacy (`autoStartVoice`, `onOpenVoiceAssistant`).
4. **36 consultas `SELECT *` a Supabase:**
   - En un plan Free Tier (egress limitado), proyectar solo las columnas necesarias en listados (`Mandado`, `Finanzas`, `Pendientes`, `Notas`) ahorra ancho de banda y acelera la carga en 4G desde el celular.
5. **185 usos de `any` en TypeScript:**
   - Concentrados principalmente en payloads de Supabase y modales antiguos. Tipar primero los modelos centrales (`ShoppingItem`, `Task`, `Expense`, `Reminder`) elimina bugs silenciosos de campos nulos/undefined.

---

## 🟢 Mejoras v2 (Pulido y Limpieza)

1. **Dependencias duplicadas o sin uso en `package.json`:**
   - Revisar y podar librerías redundantes para reducir peso de instalación/build (`react-slick`, `slick-carousel`, `keen-slider`, `heroicons-react`, `react-animated-cursor`, `react-cursor-follow`, `@types/react-beautiful-dnd`).
2. **Revisión de los 5 estados (`loading / empty / error / partial / success`) en vistas no migradas:**
   - Homologar skeletons, estados vacíos con CTA claro y mensajes de error con botón *Reintentar* al migrar cada módulo a `WorkspacePrimitives`.
3. **Verificación pragmática de cambios (`npm run build` + `tsc --noEmit`):**
   - Al ser uso personal, no se recomienda montar una suite pesada de E2E; basta con `tsc --noEmit` + `vite build` + verificación rápida en móvil/escritorio de los módulos tocados (y si se desea, 1 test ligero solo para lógica de cálculos en `Finanzas`/`DivisorCuentas`).

---

## ✅ Evidencia de Verificación Actual
- `tsc --noEmit` → **Exit 0** (sin errores de TypeScript).
- `git ls-files` → **0 archivos sensibles versionados**.
- Supabase `pg_tables` → **17/17 tablas públicas con RLS habilitado**.
