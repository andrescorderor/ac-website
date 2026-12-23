---
name: uanify-project-scaffolder
description: Inicializa un proyecto nuevo desde la plantilla o audita/reestructura uno existente usando la metodología ICM (Folder Structure as Agent Architecture), adaptándose a cualquier topología (1 web, 2 webs, 1 móvil, 2 móviles, web+móvil o multi-repo).
---

# Skill 00 — Project Scaffolder & ICM Topology Architect

Basada en **ICM (*Interpretable Context Methodology*)**: la estructura de carpetas es la arquitectura para humanos y agentes, sin acoplarse a ningún framework de orquestación ni IDE específico.

## Cuándo activar esta skill
- Al arrancar un proyecto nuevo desde `uanify-project-template`.
- Al agregar una nueva superficie a un proyecto activo (ej. nace una segunda app móvil o un panel administrativo).
- En **Modo Reestructuración** al ordenar un proyecto existente para que pase *The Walk Test*.

## Topologías Soportadas (`apps/`)
Adapta `apps/` y `packages/` creando **únicamente** lo que el proyecto realmente necesita (cero carpetas vacías "por si acaso"):

1. **`single-web`** → `apps/web` (ej. Landing, SaaS o Web App Full-Stack).
2. **`two-webs`** → `apps/web-public` + `apps/web-admin` (+ `packages/shared-types` opcional).
3. **`single-mobile`** → `apps/mobile` (+ `apps/api` o `supabase/` si lleva backend propio).
4. **`two-mobiles`** → `apps/mobile-client` + `apps/mobile-operator` *(o `apps/mobile-ios` + `apps/mobile-android` si son nativas separadas)* + `apps/api` o `supabase/`.
5. **`web-and-mobile`** → `apps/web-admin` + `apps/mobile` (+ `apps/api` o `supabase/` + `packages/contracts`).
6. **`full-ecosystem`** → `apps/web-public` + `apps/web-admin` + `apps/mobile-*` + `apps/api` + `packages/contracts`.
7. **Modo `multi-repo`:** Si por cliente o tiendas las apps viven en repos Git separados, registra sus rutas/URLs en `project.manifest.json -> externalSiblingRepos` y coloca un `AGENTS.md` ligero en cada repo hermano apuntando al repositorio maestro.

## Procedimiento Paso a Paso

### Modo A: `Build` (Proyecto Nuevo)
1. **Confirmar 5 datos mínimos con el usuario (si no los dio ya):**
   - Nombre y clave del proyecto + si es `client` (externo) o `internal` (Uanify).
   - Topología exacta (cuántas webs, cuántas apps móviles y qué backend/BD).
   - Stack elegido por superficie (ej. Next.js, Astro, Flutter, React Native, Kotlin/Swift, Node/Express, Supabase).
2. **Ejecutar scaffolding determinista:**
   - Corre `node scripts/init-project.mjs --name "<slug>" --preset "<preset>"` (o ajusta manualmente `project.manifest.json` y `apps/<surface>/CONTEXT.md`).
3. **Crear contrato local `CONTEXT.md` en cada superficie (`apps/<surface>/CONTEXT.md`):**
   - Propósito de esa app, stack/versión, comandos exactos (`dev`, `build`, `lint`, `test`), variables `.env` requeridas (solo nombres) y fronteras (qué NO pertenece a esa app).
4. **Inicializar estado vivo:**
   - Llena `flow/00_state/STATE.md` y el borrador inicial de `flow/01_discovery/PRD_ALCANCE.md`.

### Modo B: `Restructure` (Ordenar Proyecto Existente)
1. Audita el árbol actual en modo **solo lectura** y clasifica archivos en: *Catálogo*, *Contrato*, *Código Activo*, *Configuración/Fábrica* o *Código Muerto/Basura*.
2. Presenta al humano el **mapa de migración** antes de mover o borrar cualquier carpeta.
3. Verifica que tras el reacomodo todos los builds (`web`/`mobile`/`api`) y pipelines CI sigan funcionando y que el repositorio supere **The Walk Test** (orientarse en <60s desde `AGENTS.md`).
