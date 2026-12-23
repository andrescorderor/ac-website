---
name: uanify-qa-testing-verification
description: Metodología de QA/QC profesional, ciclo de verificación antes de entregar, cobertura de casos borde y estrategia de pruebas (unitarias, integración/API y E2E). Usar al implementar lógica crítica, corregir bugs o validar cualquier entregable antes de marcarlo como completado.
---

# Skill 05 — QA, Testing, Casos Borde & Verificación Real

Combina el bucle disciplinado de ingeniería (`Plan → Test → Implement → Verify` de `ECC`) con estándares formales de Aseguramiento de Calidad (QA/QC).

## 1. Regla de Oro: "No Verificado = No Terminado"
Nunca declares una tarea como "lista" basándote solo en que el código "se ve bien". Antes de cerrar:
1. Ejecuta el verificador estático real del proyecto (`typecheck` + `lint` + `build`).
2. Ejecuta o escribe pruebas automatizadas sobre la lógica modificada.
3. Si es un bug, **reproduce primero la causa raíz** (y preferentemente escribe un test que falle antes del fix y pase después — *Red → Green → Refactor*).

## 2. Pirámide Pragmática de Pruebas (Alto Valor, Cero Tests Frágiles)
Prioriza pruebas que atrapen defectos reales de negocio y seguridad:
- **Nivel 1 — Lógica de Negocio y Cálculos (Unitarias rápidas, obligatorias):** Cálculos financieros/impuestos, máquinas de estado, permisos, transformadores de datos y validadores.
- **Nivel 2 — Contratos API, BD y RLS (Integración, críticas):** Verificar que usuario A **no** pueda leer/modificar datos de usuario B, que constraints de BD rechacen datos inválidos y que endpoints respondan códigos HTTP correctos.
- **Nivel 3 — Flujos Críticos de Usuario (E2E Smoke):** Login, flujo principal de creación/pago/operación y cierre de sesión.

## 3. Matriz Obligatoria de Casos Borde (Edge-Case Checklist)
Al implementar o revisar cualquier feature, audita sistemáticamente estos 7 vectores:
1. **Vacíos y Nulos:** `null`, `undefined`, listas con `0` ítems, strings vacíos o solo espacios (`"   "`).
2. **Límites y Formatos:** Montos en `0`, decimales exactos (evitar errores de punto flotante en dinero: usar enteros en centavos o `numeric(12,2)`), textos largos, caracteres especiales/acentos/emojis.
3. **Concurrencia y Doble Acción:** Doble clic rápido en "Guardar" / "Pagar", peticiones fuera de orden (*race conditions*).
4. **Fallas Externas:** Caída o timeout de red/API, token expirado a mitad de sesión, permisos denegados por el usuario.
5. **Autorización Cruzada:** Acceso directo por URL o ID a recursos de otro rol o cliente.
6. **Fechas y Zonas Horarias:** Cortes de fin de mes/año, UTC vs. hora local (`America/Mexico_City`).
7. **Regresión en Otras Superficies:** Si cambiaste un campo en BD o API, ¿sigue funcionando tanto en `web` como en `mobile`?
