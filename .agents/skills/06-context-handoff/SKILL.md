---
name: uanify-context-handoff
description: Persistencia de contexto y memoria del proyecto entre sesiones, socios y distintos IDEs (Claude Code, Cline, Cursor, Codex, Antigravity). Usar al finalizar un bloque de trabajo, antes de cambiar de IDE/agente o al tomar una decisión arquitectónica relevante.
---

# Skill 06 — Persistencia de Contexto & Handoff Multi-IDE

Principio central (*ECC + ICM*): **"Optimiza la ventana de contexto activa; persiste todo lo demás en archivos deterministas del repositorio."**

## Por qué existe esta skill
En Uanify varios colaboradores y distintos agentes/IDEs pueden trabajar sobre el mismo repositorio en diferentes momentos. Ningún conocimiento crítico del proyecto debe quedarse atrapado únicamente dentro del chat privado de una herramienta.

## Qué actualizar al cerrar un bloque importante

1. **`flow/00_state/STATE.md` (Máximo 80–120 líneas, lectura instantánea):**
   - **Qué está en producción / funcionando hoy** (con fecha).
   - **Qué se acaba de completar** en la sesión actual (archivos clave tocados y verificación ejecutada).
   - **Qué sigue inmediatamente** (próximos 1–3 pasos accionables).
   - **Bloqueos o decisiones pendientes** que requieren confirmación humana o del cliente.
2. **`flow/00_state/DECISIONS_ADR.md` (Solo si hubo decisión estructural):**
   - Agrega una entrada breve (`ADR-00X · Fecha · Título`): *Contexto → Decisión tomada → Por qué (y qué alternativa se descartó) → Consecuencias/Workarounds que NO se deben borrar*.
3. **`project.manifest.json` (Solo si cambió la topología o stack):**
   - Mantén al día la lista de `surfaces` (`apps/*`), paquetes compartidos o repos hermanos.

## Regla de Seguridad en Handoffs
Jamás escribas contraseñas, tokens, API keys ni cadenas de conexión con credenciales dentro de `STATE.md`, `DECISIONS_ADR.md` ni ningún documento versionado. Referencia únicamente los **nombres** de las variables definidas en `.env.example`.
