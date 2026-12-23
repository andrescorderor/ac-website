# Estado Vivo del Proyecto (`STATE.md`)

- **Proyecto:** `ac-website` (Portafolio/CV Público + Panel Personal PWA)
- **Tipo:** `internal` (Uso personal — `$0 USD` por defecto)
- **Versión en rama de trabajo:** `v10.9.0` (`feat/icm-audit-v2`, lista para revisión antes de mergear a `development`/`production`)
- **Rama de trabajo activa:** `feat/icm-audit-v2` (creada desde `development`, sin push a `production`)
- **Ramas del repo:** `development` → `production` (Netlify CI/CD)
- **Fase Actual ICM:** `04_qa_security` (Bloques A/B/C/D móviles y de higiene aplicados en `feat/icm-audit-v2`; build verificado)
- **Última actualización:** `2026-12-22`

## 1. Superficies Activas (`project.manifest.json`)
- **`web` (`path: "."`, `single-web` overlay):** React 18 + Vite 5 + TypeScript + Tailwind CSS + Framer Motion + Supabase Free Tier + `vite-plugin-pwa`.
  - Web pública / CV y motor SEO: `/` (8 rutas estáticas prerenderizadas).
  - Panel Personal PWA: `/admin/panel` (17 tablas en Supabase con RLS activo).

## 2. Qué ya está funcionando / validado
- `v10.8.4` desplegada y estable en `production` y `development`.
- **Typecheck (`tsc --noEmit`):** Exit code `0` (sin errores).
- **RLS en Supabase:** `17/17` tablas públicas con `rowsecurity = true`.
- **Capa ICM adoptada en modo overlay** (`AGENTS.md`, `CLAUDE.md`, `.clinerules`, `.windsurfrules`, `.cursor/`, `.github/`, `.agents/skills/`, `flow/`, `project.manifest.json`).
- **Reglas históricas preservadas** en `flow/00_state/PROJECT_RULES.md`.
- **Funciones clave recientes:**
  - Mandado semanal con precio opcional (`null`), constructor pre-tienda `Mi Lista` y escáner móvil de tickets.
  - Asistente IA en modo **solo texto** (`v10.8.4`) con cortafuegos `$0 USD` (`src/lib/aiFreeGuard.ts`) y detección dinámica de modelos Flash vigentes.
  - Biblioteca de Prompts (10 plantillas activas en Supabase), Dieta diaria/semanal, Recordatorios recurrentes, Checklist mensual con iteraciones.

## 3. Siguientes Pasos Inmediatos
1. **Aprobación humana de Andrés** sobre qué bloques del diagnóstico en [`flow/04_qa_security/TEST_AND_SECURITY_GATE.md`](../04_qa_security/TEST_AND_SECURITY_GATE.md) se ejecutarán en la nueva versión (`v11.0.0` o `v10.9.0`).
2. **Prioridad sugerida (enfoque app personal):**
   - Bloque A: Armonización visual UI/UX (`WorkspacePrimitives`) en los módulos administrativos restantes.
   - Bloque B: Refactor modular de los 4 archivos más grandes (`MandadoModal`, `Recetas`, `Pendientes`, `CommandPalette`) + limpieza de código muerto (`voiceInput.ts`).
   - Bloque C: Ajustes rápidos de higiene (`ci-quality-gate.yml` para ramas `development`/`production`, `X-Frame-Options`, `SELECT *` críticos y limpieza de dependencias sin uso).

## 4. Bloqueos / Decisiones Abiertas
- Esperando confirmación de Andrés para iniciar refactorización en `feat/icm-audit-v2`.
- Nota de contexto: al ser una **aplicación personal**, se prioriza **arquitectura mantenible, velocidad y consistencia UI/UX** por encima de pruebas automatizadas pesadas o seguridad empresarial.
