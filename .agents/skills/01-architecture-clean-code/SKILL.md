---
name: uanify-architecture-clean-code
description: Estándares de arquitectura modular, contratos tipados entre aplicaciones/backend, límites de complejidad y mantenibilidad. Usar antes de crear módulos, refactorizar, diseñar esquemas de datos o integrar múltiples apps.
---

# Skill 01 — Arquitectura Modular & Código Limpio

## Principios No Negociables
1. **Separación por Dominio / Feature antes que por tipo técnico gigante:**
   - Evita carpetas cajón de sastre con 80 archivos sueltos. Agrupa por módulo de negocio (`auth`, `orders`, `billing`, `catalog`) con fronteras claras entre **UI (Presentación)**, **Casos de Uso / Estado** y **Acceso a Datos / Infraestructura**.
2. **Límite de tamaño y responsabilidad:**
   - Funciones enfocadas en una sola tarea; archivos idealmente `< 350` líneas. Si un componente o servicio rebasa `400–500` líneas mezclando vista, fetch, transformación y validación, divídelo en submódulos cohesivos.
3. **Contratos Tipados de Extremo a Extremo (Single Source of Truth):**
   - Prohibido usar `any` (TS), `dynamic` injustificado (Dart) o diccionarios sin esquema en fronteras de red.
   - Si el proyecto tiene **2+ superficies** (ej. `web-admin` + `mobile` + `api`), los DTOs, enums de estado y esquemas de validación se documentan en `flow/02_architecture/` (y en `packages/contracts` cuando compartan lenguaje).
4. **Cero Abstracción Prematura (YAGNI):**
   - No inventes microservicios, colas, Redux complejo ni capas genéricas si un monolito modular o BaaS bien indexado resuelve el requerimiento real con menor costo operativo y menor latencia.
5. **Eficiencia de Consultas y Recursos (Cloud / Free-Tier Friendly):**
   - Nunca hagas `SELECT *` en listados; selecciona solo las columnas necesarias.
   - Toda lista potencialmente creciente lleva **paginación** (cursor o límite explícito) e índices en llaves foráneas y columnas de filtro/orden.
   - Archivos binarios pesados (PDFs, videos, imágenes de usuario) van a Object Storage (S3 / R2 / Drive según arquitectura), nunca como blobs pesados dentro de tablas relacionales.
6. **Cambios Quirúrgicos e Idempotentes:**
   - Modifica únicamente los archivos necesarios para la tarea.
   - Toda migración SQL o script de seed debe ser **idempotente** y reversible sin pérdida silenciosa de datos.
7. **Documentación Viva del *Porqué*:**
   - Comenta en código únicamente decisiones no obvias (workarounds, reglas fiscales/negocio, invariantes de concurrencia). Toda decisión estructural relevante se registra en 5–10 líneas en `flow/00_state/DECISIONS_ADR.md`.
