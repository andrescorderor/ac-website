---
name: uanify-mobile-cross-platform
description: Estándares específicos para aplicaciones móviles (iOS y Android en Flutter, React Native o nativo Kotlin/Swift), ergonomía táctil, resiliencia offline, firmas y cumplimiento de App Store y Google Play. Activar siempre que el proyecto incluya 1 o más apps móviles.
---

# Skill 03 — Ingeniería Móvil (iOS & Android) y Publicación en Tiendas

## 1. Ergonomía Táctil y Layout Nativo
- **Áreas táctiles mínimas:** `44x44 pt` (iOS) / `48x48 dp` (Android) en todo botón, ícono o fila interactiva.
- **Safe Areas y Teclado Virtual:** Respetar notch, Dynamic Island, barra de gestos inferior y asegurar que ningún formulario o botón primario quede tapado al abrir el teclado (`KeyboardAvoidingView` / `resizeToAvoidBottomInset`).
- **Navegación natural:** Respetar gesto/botón físico *Back* en Android y *swipe-back* en iOS; preservar estado de scroll al regresar de una vista detalle.

## 2. Red Inestable, Ciclo de Vida y Rendimiento
- **Asumir red móvil imperfecta:** Timeouts explícitos, reintentos con backoff en lecturas, bloqueo contra doble tap en envíos/pagos (idempotencia) y caché local segura para sesión y datos críticos.
- **Ciclo de vida de la app (`foreground` / `background`):** Pausar timers, streams, GPS o reproductores cuando no correspondan, y refrescar tokens/estado limpiamente al reanudar la app.
- **Listas e imágenes:** Virtualización obligatoria en listas largas (`ListView.builder` / `FlashList` / `LazyColumn`) y caché/compresión de imágenes remotas para no agotar memoria en equipos gama media.

## 3. Ecosistemas con 2+ Apps Móviles (ej. Cliente + Operador/Chofer o iOS + Android separados)
- Alinear **exactamente** contratos de API, payloads de Push Notifications (FCM / APNs) y estados de negocio en `flow/02_architecture/` antes de implementar en cada app.
- Mantener identificadores de paquete claros (`bundleId` / `applicationId`) por ambiente (`dev`, `staging`, `prod`).

## 4. Seguridad Móvil y Cumplimiento de Tiendas (App Store & Google Play)
- **Tokens y credenciales:** Guardar tokens de sesión en almacenamiento cifrado del sistema (`Keychain` en iOS / `EncryptedSharedPreferences` o `Keystore` en Android), nunca en texto plano.
- **Firmas fuera de Git:** `.jks`, `.keystore`, `key.properties`, `.p12` y `.mobileprovision` jamás entran al repositorio; documentar su custodia en el bóveda oficial del proyecto/cliente.
- **Checkpoints obligatorios para aprobación en tiendas:**
  - **Eliminación de cuenta in-app:** Si la app permite crear cuenta de usuario, **ambas tiendas exigen** flujo real para solicitar eliminación de cuenta y datos.
  - **Permisos justificados:** Pedir cámara, ubicación, notificaciones o galería *en contexto* con textos claros (`NS*UsageDescription` en `Info.plist` y permisos mínimos en `AndroidManifest.xml`).
  - **Política de Privacidad pública:** URL HTTPS activa y coherente con los datos recopilados (`Privacy Manifest` en iOS y formulario *Data Safety* en Google Play).
  - **Versionado disciplinado:** Incrementar `versionName` / `CFBundleShortVersionString` y `versionCode` / `CFBundleVersion` de forma sincronizada en cada release.
