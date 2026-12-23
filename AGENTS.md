# AGENTS.md — Catálogo Raíz del Proyecto (Uanify Blueprint)

> **Regla de Ventana de Contexto:** Este archivo es un **Catálogo ICM** (enrutador ligero). No cargues todos los archivos del repositorio a la vez: lee primero `project.manifest.json` y `flow/00_state/STATE.md`, y luego abre **únicamente** la skill o etapa que corresponda a tu tarea actual.

## 1. Orientación Rápida (The Walk Test — 60 segundos)
1. **Topología del proyecto (web pública/CV + panel personal PWA):** [`project.manifest.json`](./project.manifest.json)
2. **Estado vivo, bloqueos y siguiente paso:** [`flow/00_state/STATE.md`](./flow/00_state/STATE.md)
3. **Decisiones arquitectónicas tomadas (ADRs):** [`flow/00_state/DECISIONS_ADR.md`](./flow/00_state/DECISIONS_ADR.md)
4. **Reglas históricas y convenciones específicas de `ac-website`:** [`flow/00_state/PROJECT_RULES.md`](./flow/00_state/PROJECT_RULES.md)

## 2. Secuencia ICM del Ciclo de Vida (`flow/`)
Cada etapa tiene su contrato `CONTEXT.md` (*Inputs → Proceso → Outputs → Check Humano*):
- `flow/01_discovery/` → Alcance IN/OUT, actores, reglas de negocio y criterios de éxito.
- `flow/02_architecture/` → Modelo de datos, seguridad/RLS, contratos API y topología `apps/`.
- `flow/03_design_ux/` → Design tokens, jerarquía visual, flujos y los 5 estados por pantalla.
- `flow/04_qa_security/` → Matriz de pruebas (casos borde/regresión) y auditoría OWASP/RLS.
- `flow/05_release_ops/` → Despliegue, DNS, tiendas (App Store / Google Play), costos y handover.

## 3. Estantes de Código (`apps/` y `packages/`)
- `apps/` → Contiene las aplicaciones ejecutables definidas en `project.manifest.json` (ej. `web`, `admin`, `mobile`, `mobile-driver`, `api`). Cada subcarpeta incluye su propio `CONTEXT.md` con stack, comandos y límites.
- `packages/` → Contratos, tipos o utilidades compartidas entre múltiples `apps/` (solo cuando existan 2+ apps).

## 4. Skills Quirúrgicas Bajo Demanda (`.agents/skills/`)
Lee el `SKILL.md` correspondiente **antes** de ejecutar ese tipo de trabajo:
- **Iniciar o reestructurar topología del proyecto:** [`.agents/skills/00-project-scaffolder/SKILL.md`](./.agents/skills/00-project-scaffolder/SKILL.md)
- **Arquitectura, módulos y código limpio:** [`.agents/skills/01-architecture-clean-code/SKILL.md`](./.agents/skills/01-architecture-clean-code/SKILL.md)
- **UI/UX, Design Tokens y Anti-AI-Slop (Web & Apps):** [`.agents/skills/02-ui-ux-anti-slop/SKILL.md`](./.agents/skills/02-ui-ux-anti-slop/SKILL.md)
- **Apps Móviles (iOS / Android / Flutter / RN / Tiendas):** [`.agents/skills/03-mobile-cross-platform/SKILL.md`](./.agents/skills/03-mobile-cross-platform/SKILL.md)
- **Seguridad Shift-Left (OWASP, AuthZ, RLS, Secretos):** [`.agents/skills/04-security-owasp-rls/SKILL.md`](./.agents/skills/04-security-owasp-rls/SKILL.md)
- **QA, Testing, Casos Borde y Verificación:** [`.agents/skills/05-qa-testing-verification/SKILL.md`](./.agents/skills/05-qa-testing-verification/SKILL.md)
- **Cierre de sesión y Handoff Multi-IDE / Multi-Socio:** [`.agents/skills/06-context-handoff/SKILL.md`](./.agents/skills/06-context-handoff/SKILL.md)

## 5. Invariantes Inquebrantables (Todo Agente / Todo IDE)
1. **Loop obligatorio:** `Plan → Contrato/Test → Implementar → Revisar Seguridad/UX → Verificar (build/lint/test) → Actualizar STATE.md`.
2. **Cero secretos en Git:** Jamás hardcodear ni commitear `.env*`, tokens, certificados `.p12`/`.mobileprovision` ni keystores `.jks`.
3. **Human-in-the-Loop:** Pedir confirmación explícita antes de migraciones destructivas en BD, despliegues a producción, borrado de archivos o cambios de costos/infraestructura.
