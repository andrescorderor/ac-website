---
name: uanify-security-owasp-rls
description: Compuerta obligatoria de seguridad Shift-Left (OWASP Top 10, autenticación, autorización por rol/tenant, Supabase/Postgres RLS, validación de entradas y protección de secretos). Usar al escribir o revisar auth, APIs, Server Actions, migraciones SQL o integraciones externas.
---

# Skill 04 — Seguridad Shift-Left (OWASP, AuthZ & RLS)

Destilado de prácticas *Shift-Left Security* (`AgentShield / ECC`) y estándares de seguridad de datos de Uanify.

## 1. Secretos y Frontera Cliente / Servidor
- **Cero secretos en código o bundle cliente:** Llaves privadas (`SERVICE_ROLE_KEY`, secretos de Stripe/OpenAI/SMTP, passwords DB) viven exclusivamente en variables de entorno de servidor, jamás con prefijos públicos (`NEXT_PUBLIC_`, `VITE_`, `EXPO_PUBLIC_`).
- Verificar siempre que `.env*` (salvo `.env.example`) y llaves de firma estén excluidos en `.gitignore` antes de cualquier commit.

## 2. Autenticación y Autorización (Zero-Trust en Servidor)
- **La UI no es seguridad:** Ocultar un botón en frontend no protege nada. Todo endpoint, Server Action o RPC debe:
  1. Verificar sesión válida en el servidor (ej. `auth.getUser()`, validación de firma JWT activa).
  2. Verificar **autorización explícita** (¿este usuario activo pertenece al tenant/organización y tiene el rol requerido para este recurso específico? — prevención de **IDOR / Broken Access Control**).

## 3. Seguridad en Base de Datos y Postgres / Supabase RLS
- **RLS habilitado por defecto** en toda tabla expuesta a esquemas accesibles por API (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).
- **Revocar accesos anónimos innecesarios** (`REVOKE ALL ... FROM anon`) cuando el sistema sea privado o autenticado.
- **Políticas RLS eficientes y completas:**
  - Envolver funciones de sesión en `(select auth.uid())` o helpers `SECURITY DEFINER` con `SET search_path = ''` para evitar re-evaluación por fila y ataques de *search_path hijacking*.
  - Incluir tanto `USING` (lectura/borrado/filtro update) como `WITH CHECK` (inserción/valores nuevos de update).
- **Cero inyección SQL o de comandos:** Usar exclusivamente consultas parametrizadas / constructores tipados; jamás interpolar strings del usuario en SQL ni en llamadas a shell.

## 4. Validación de Entradas, Archivos y Errores
- **Validar todo input externo** (tipos, longitud máxima, formato, rangos numéricos positivos en montos, listas blancas para enums y URLs).
- **Subida de archivos:** Validar tipo MIME real, extensión permitida, tamaño máximo y rutas sin *path traversal*; generar nombres seguros.
- **Errores seguros:** Devolver mensajes claros pero genéricos al cliente; nunca filtrar stack traces, estructuras internas de tablas ni tokens en respuestas HTTP o logs públicos.
- **Cabeceras, CORS y Rate Limiting:** Restringir orígenes CORS en producción y proteger endpoints de login, registro, webhooks y llamadas a IA contra abuso o fuerza bruta.
