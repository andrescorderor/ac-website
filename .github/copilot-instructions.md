# GitHub Copilot Instructions — Uanify Software Blueprint

Consulta `AGENTS.md`, `project.manifest.json` y `flow/00_state/STATE.md` como fuente de verdad del proyecto.
Antes de generar UI, APIs, migraciones SQL, apps móviles o tests, aplica los criterios de la skill correspondiente en `.agents/skills/*/SKILL.md`. Nunca incluyas secretos hardcodeados, valida entradas en servidor, contempla los 5 estados de UI (loading, empty, error, partial, success) y verifica tipos y compilación.
