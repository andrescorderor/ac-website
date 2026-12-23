## Resumen del Cambio
- **Superficie(s) afectada(s) (`apps/*` / `packages/*`):**
- **Etapa ICM / Tarea relacionada:**

## Quality, UX & Security Gate (Obligatorio)
- [ ] **Arquitectura & Tipos:** `build`, `lint` y `typecheck` pasan sin errores ni `any` injustificados.
- [ ] **UI / UX (si toca interfaz):** Contempla estados `loading`, `empty`, `error` y `success`; responsive verificado; sin estilos genéricos (*AI slop*); accesible con teclado/táctil.
- [ ] **Seguridad (OWASP / RLS):** Cero secretos en código; inputs validados en servidor; permisos/RLS verificados contra acceso cruzado entre usuarios/tenants.
- [ ] **QA & Casos Borde:** Probados vacíos, errores de red, doble clic/concurrencia y límites.
- [ ] **Memoria Actualizada:** `flow/00_state/STATE.md` (y `DECISIONS_ADR.md` si hubo decisión estructural) actualizado.
