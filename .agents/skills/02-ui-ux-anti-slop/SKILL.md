---
name: uanify-ui-ux-anti-slop
description: Estándares de diseño UI/UX de alto nivel, Design Tokens, reglas Anti-AI-Slop, accesibilidad WCAG AA y completitud de estados. Usar siempre antes de diseñar o programar pantallas, componentes web/móviles, landing pages o paneles administrativos.
---

# Skill 02 — UI/UX Design System & Reglas Anti-AI-Slop

Destilado crítico de *Design-First Prompting* (`MengTo/Skills`) combinado con la ingeniería de interfaces productivas de Uanify.

## 1. Design-First: Tokens Antes que Pantallas
Nunca improvises colores o tamaños sueltos pantalla por pantalla. Revisa o define primero en `flow/03_design_ux/` (y en variables CSS / Theme del código):
- **Paleta con intención:** Superficie base (`canvas`), superficie elevada (`surface`), tinta primaria (`ink`), texto secundario (`muted`), bordes sutiles (`border`), **1 acento primario de marca** y colores semánticos (`success`, `warning`, `danger`).
- **Escala tipográfica clara:** Máximo 2 familias tipográficas (ej. Sans geométrica/editorial + Monospace para códigos, IDs, montos y métricas). Jerarquía evidente entre título principal, subtítulo, cuerpo y metadatos.
- **Ritmo espacial:** Sistema consistente basado en múltiplos de `4px`/`8px`.

## 2. Prohibiciones Estrictas ("Anti-AI-Slop")
Para evitar interfaces con aspecto genérico generado por IA:
- **NO** uses gradientes neón morado-azul genéricos, sombras difusas pesadas ni cajas arcoíris sin identidad de marca.
- **NO** satures una vista con 10 píldoras, badges y tarjetas del mismo peso visual; cada pantalla debe tener **1 acción primaria obvia** y lectura escaneable en 3 segundos.
- **NO** metas WebGL/3D pesado, partículas ni *glassmorphism* excesivo en paneles operativos B2B o apps de campo donde la prioridad es velocidad, contraste y claridad.
- **NO** inventes textos falsos tipo `"Lorem ipsum"` ni métricas ficticias; usa vocabulario real del dominio del cliente.

## 3. Los 5 Estados Obligatorios de Toda Vista con Datos
Ninguna pantalla o componente asíncrono está terminado si solo contempla el *happy path*:
1. **Loading:** Skeletons o indicadores discretos que respeten el layout sin saltos bruscos (*CLS = 0*).
2. **Empty (Vacío):** Mensaje claro de por qué no hay datos + CTA directo para crear el primer elemento o limpiar filtros.
3. **Error:** Mensaje humano explicando qué falló + acción concreta (`Reintentar`, corregir campo, etc.), sin exponer errores crudos de servidor.
4. **Partial / Edge:** Nombres muy largos (`truncate` / `line-clamp`), `0` elementos, `1,000+` elementos, valores nulos.
5. **Success / Feedback:** Confirmación inmediata al guardar, copiar o eliminar (toast discreto, estado deshabilitado durante `saving` para evitar doble envío, opción `Deshacer` en descartes).

## 4. Responsive Real, Microinteracciones y Accesibilidad (WCAG AA)
- **Responsive sin roturas:** Probar mental y estructuralmente en `360px` (móvil compacto), `768px` (tablet) y `1280px+` (escritorio). Cero scroll horizontal accidental.
- **Movimiento con propósito:** Transiciones rápidas (`150ms–260ms`, curvas suaves tipo `cubic-bezier(0.22, 1, 0.36, 1)`), respetando siempre `prefers-reduced-motion`.
- **Accesibilidad:** Contraste mínimo WCAG AA (`4.5:1` en texto normal), foco visible por teclado, `type="button"` explícito en botones fuera de submit, `aria-label` en botones de solo ícono y `Esc` para cerrar modales/drawers.
