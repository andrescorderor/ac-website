# CLAUDE.md — Adaptador Claude Code

Este repositorio sigue la arquitectura **ICM (Interpretable Context Methodology)** de Uanify y es agnóstico de herramienta (colaboran socios en Claude Code, VS Code/Cline, Cursor, Codex y Antigravity).

1. Al iniciar sesión, lee **`AGENTS.md`**, **`project.manifest.json`** y **`flow/00_state/STATE.md`**.
2. Carga únicamente las skills de `.agents/skills/*/SKILL.md` relevantes para la tarea actual (no satures la ventana de contexto).
3. Al concluir un bloque significativo de trabajo, aplica `.agents/skills/06-context-handoff/SKILL.md` para dejar `flow/00_state/STATE.md` al día para el siguiente socio o sesión.
