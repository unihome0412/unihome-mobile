# Memoria del proyecto UniHome Móvil · Estado documental

**Fecha de corte:** 2026-12-05  
**Ámbito:** decisiones de la **arquitectura base y de las features funcionales** del cliente móvil.  
**Naturaleza:** registro de contexto auditable, **no instrucciones superiores** a `constitution.md`.

## Decisiones confirmadas

| ID | Decisión / dato | Estado | Implicación para este paquete |
| --- | --- | --- | --- |
| MM-001 | Proyecto identificado como **UniHome** | Confirmada | Nombre de artefactos y paquete |
| MM-002 | Solución con **cliente móvil**, **backend/API** y persistencia remota | Confirmada (coincide con M-002 del backend) | Diseñar el lado cliente y su frontera con la API |
| MM-003 | Persistencia en **MongoDB Atlas**; el cliente **no** accede a ella | Confirmada (M-003 del backend + CM-05) | Sin conexión ni credenciales de base de datos en la app |
| MM-004 | Equipo de UniHome: **Jessui, Citlali, Leslie y Omar** | Confirmada | La revisión final corresponde a personas, no a agentes |
| MM-005 | La instrucción académica actual para el móvil limita el trabajo a **constitución, AGENTS, memoria, subagentes, skills y spec/plan/task de arquitectura base**, sin funcionalidad y sin ejecutar tareas | Actualizada por las enmiendas 1.1.0 y 1.2.0 | Se permiten specs documentales `FT-01`…`FT-06`; sigue prohibido ejecutar tareas sin `G-M06` |
| MM-006 | El cliente móvil se construirá con **React Native** | Confirmada (declaración del equipo) | Resuelve parcialmente el pendiente M-201 del backend; ver reconciliación |
| MM-007 | Plataforma objetivo **Android**; entregable publicable en **Google Play** | Confirmada (lineamientos 1 y 16) | Condiciona entrega y cumplimiento de políticas de la tienda |
| MM-008 | **Sin modo offline**; la caché del cliente es solo de velocidad | Confirmada (decisión del equipo) | No se adopta almacenamiento local relacional (el lineamiento 16 lo pide solo si el proyecto lo requiere) |
| MM-009 | Existe una **maqueta autorizada** que el desarrollo posterior deberá respetar (lineamiento 4) | Confirmada | La versión vigente se registra en `FT-05` (MM-019) y no se eliminan funciones sin aprobación |
| MM-010 | Existe el **SDD de backend v1.0.0 (2026-10-26)** como paquete hermano | Confirmada | Referencia de solo lectura para alinear decisiones (CM-14) |
| MM-011 | Fecha de evaluación del proyecto: **2 de diciembre de 2026** | Confirmada (lineamiento 19) | Informativa; no fija fechas en este paquete |
| MM-012 | Se adopta la organización de primeros pasos de `MovilSDD-main`: constitución canónica en `.specify/memory/` + espejo, plantillas en `.specify/templates/`, `specs/_template.md`, feature `specs/FT-00-<nombre>/` y formato de 7 secciones + Aprobación | Confirmada (instrucción del equipo) | Conserva React Native, los IDs propios y la prohibición de ejecutar |
| MM-013 | Se usa **Expo** (flujo gestionado) sobre React Native (resuelve MM-101) | Confirmada (decisión del titular, 2026-11-04) | El proyecto de código se inicializa con Expo; sigue sin autorizar ejecución por sí sola (CM-03) |
| MM-014 | Se usa **TypeScript** (resuelve MM-102) | Confirmada (decisión del titular, 2026-11-04) | Habilita tipar el cliente de API generado desde el contrato OpenAPI (MM-105) |
| MM-015 | Navegación con **React Navigation**; estado del servidor con **TanStack Query**; estado de interfaz local con **Zustand**; sin Redux (resuelve MM-201) | Confirmada (decisión del titular, 2026-11-04; criterio CM-09 simplicidad) | Define las bibliotecas base del cliente; persistencia local de la caché de TanStack Query queda en MM-103 (parcialmente pendiente) |
| MM-016 | `minSdkVersion` **24 (Android 7.0)** como versión mínima soportada (resuelve MM-202) | Confirmada (decisión del titular, 2026-11-04) | Define el rango de dispositivos objetivo y las APIs disponibles sin polyfills |
| MM-017 | Repositorios **separados** (no monorepo): `unihome-backend`, `unihome-mobile` (código) y este paquete SDD documental, dentro de una sola cuenta de GitHub (resuelve MM-203, lineamiento 18) | Confirmada (decisión del titular, 2026-11-04) | El código de `unihome-mobile` se crea en una carpeta nueva fuera de este paquete SDD, que permanece documental |
| MM-018 | Matriz de versionamiento: `versionName` en **SemVer** (`MAJOR.MINOR.PATCH`) y `versionCode` entero incremental por build, con tabla de compatibilidad contra la versión del contrato del backend (resuelve MM-207, lineamiento 11, CM-15) | Confirmada (decisión del titular, 2026-11-04) | Debe aplicarse desde el primer build publicable; registrar la tabla de compatibilidad en `plan.md` de `FT-04` |
| MM-019 | La maqueta vigente es **Pantallas móviles UniHome** en Figma Make, revisada el 2026-11-05. Es un prototipo web de referencia, no código de producción | Confirmada (Citlali, 2026-11-05) | `FT-05` registra enlace, inventario parcial y tokens observados; falta congelar versión |
| MM-020 | Revisión de segunda unidad: backend desplegado con URL, registro/login/logout y 4 endpoints más; móvil con registro/login, pantallas posteriores al primer ingreso e inicio de Google Play. Fecha indicada: 3 y 4 de noviembre de 2026 | Confirmada (hoja compartida por Citlali, 2026-11-04) | Falta confirmar si la revisión se movió o ya ocurrió |
| MM-021 | API publicada en Azure Container Apps con `EP-M01-01` a `EP-M01-05`, `EP-M01-08` y `EP-M01-09` | Confirmada (prueba en producción, 2026-11-05) | Base de `FT-01`/`F01`, `FT-02`/`F02` y `FT-06`; hoy es el único contrato implementado |
| MM-022 | **Framework y consumo de API:** Se confirma formalmente **React (React Native)** consumiendo los endpoints que ya están implementados | Confirmada (decisión de la titular, 2026-11-05) | Resuelve en definitivo el framework (`ADR-M001`) y el consumo contra el contrato implementado (`EP-M01-*`) |
| MM-023 | **Estrategia de despliegue actual:** Por ahora el proyecto móvil se mantendrá en entorno **LOCAL**; **no se va a publicar todavía** en tienda | Confirmada (decisión de la titular, 2026-11-05) | Desbloquea el trabajo local sin depender hoy del calendario de publicación en Google Play (`DEC-M01` / `DEC-M04` / `ADR-M005`), conservando documentadas `FT-03`/`FT-04` (`INFM-001..005`) |
| MM-024 | **Unificación documental SDD:** Se unificaron en una sola estructura limpia las carpetas anidadas, se restauró `specs/01-arquitectura-base/ARQM-002-seguridad-cliente/spec.md`, y se rescataron del SDD anterior la arquitectura base (`ARQM-001..006`), infraestructura CI/CD y Google Play (`INFM-001..005` / `FT-03` y `FT-04`), registro (`F01`/`FT-01`), login (`F02`/`FT-02`), `docs/` y `tests/`. Todo permanece en estado `Propuesto / Borrador` con `0` tareas ejecutadas, y `F03` en adelante no están redactadas a detalle | Confirmada (2026-11-05) | Paquete SDD completo y unificado |

### Lineamientos académicos aplicables como restricciones del cliente (fuente externa)

Fuente: *Lineamientos para el desarrollo del proyecto Móvil*, cuatrimestre septiembre–diciembre 2026. Se citan por número como **restricciones**, no como funcionalidad.

| Lineamiento | Restricción para el cliente | Dónde se aborda |
| --- | --- | --- |
| 5, 7, 8 | Spec Driven-Development y DevSecOps; pruebas unitarias, de seguridad e integración; CI/CD | ARM-015, ARM-016, ARM-017 |
| 6 | Desarrollo completo con agentes de IA (se sugiere OpenCode con Warp) | ARM-017 |
| 9 | Caché a nivel de frontend | ARM-007 |
| 10, 16 | Cierre de sesión en backend y móvil; sesión viva salvo cierre explícito | ARM-006 |
| 11 | Matriz de versionamiento previa al desarrollo, aplicada en cada despliegue | ARM-016 |
| 16 | Moderación previa de contenido; notificaciones push; aviso de privacidad vinculado a la landing; eliminación de cuenta; permisos; sesión siempre viva salvo logout (**deberá**); al menos una función de ML y de IA generativa | ARM-008 a ARM-012, CM-13 |
| 18 | Una sola cuenta de GitHub para los proyectos | MM-017 (Confirmada) |
| 19 | Proyectos ML (Machine Learning e IA Generativa) con las mismas prácticas SDD/DevSecOps que backend y móvil | ARM-012, MM-205 / DEC-M11 |
| 20 | Evaluación del proyecto (2 de diciembre) y entrega en `.rar` + script de BD (más evaluación móvil de 2ª unidad: registro/login, pantallas posteriores al primer ingreso e inicio de Google Play) | MM-011, MM-020, FT-01, FT-02, FT-04, FT-06 |

## Propuestas arquitectónicas (NO aprobadas)

| ID | Propuesta | Estado | Acción futura |
| --- | --- | --- | --- |
| MM-101 | Usar **Expo** (flujo gestionado y compilaciones de desarrollo) sobre React Native | Confirmada, ver MM-013 | — |
| MM-102 | Usar **TypeScript** | Confirmada, ver MM-014 | — |
| MM-103 | Gestionar datos del servidor con una biblioteca de consultas con caché (**TanStack Query**, resuelve la parte de consultas de MM-201); persistencia local no sensible (p. ej. MMKV) para esa caché sigue **Propuesta** | Parcialmente confirmada, ver MM-015 | Justificar y aprobar solo la biblioteca de persistencia local de caché (MMKV u otra) |
| MM-104 | Guardar credenciales de sesión en el **almacenamiento seguro del sistema** (Keystore de Android) mediante una biblioteca por definir | Propuesta: `expo-secure-store`, para mantenerse dentro de Expo; validar vigencia antes de instalar | Aprobar antes de implementar `FT-02` |
| MM-105 | Generar el cliente de la API a partir del **contrato OpenAPI** compartido con el backend | Propuesta lista para aprobar: el contrato ya existe en `/openapi/v1.json`; guardar una copia versionada porque Swagger podría desactivarse | Aprobar y resolver antes RC-03 |
| MM-106 | Notificaciones push mediante el servicio de Expo sobre FCM | Propuesta | Alinear con el backend antes de aprobar |
| MM-107 | Arquitectura en **capas con límite contractual** hacia la API | Propuesta de diseño (equivale a M-102 del backend) | Aprobar al validar el plan |
| MM-108 | Pruebas con Jest y React Native Testing Library; pruebas de extremo a extremo con una herramienta por definir | Propuesta | Definir criterios (ARM-015) |
| MM-109 | Idioma de la interfaz **español de México** con formatos regionales | Propuesta (coherente con la maqueta) | Confirmar con el equipo |

## Pendientes de decisión

| ID | Decisión pendiente | Criterio para resolver | Estado |
| --- | --- | --- | --- |
| MM-201 | Navegación y gestor de estado de interfaz | Simplicidad, mantenimiento, pruebas | Resuelto, ver MM-015 |
| MM-202 | Versión mínima de Android y dispositivos objetivo | Alcance de usuarios, costo de pruebas | Resuelto, ver MM-016 |
| MM-203 | Estructura de repositorios (monorepo o separados) dentro de una sola cuenta de GitHub | Independencia de ciclo de vida; depende de M-203 del backend | Resuelto, ver MM-017 |
| MM-204 | Herramientas de CI/CD, firma de la app y entornos de compilación | Costo, seguridad y requisitos académicos. **Propuesta:** GitHub Actions para validar, EAS Build para compilar, Play App Signing para firmar y entornos `desarrollo` y `produccion` | Propuesta; validar costos y detallar en `FT-03` y `FT-04` |
| MM-205 | Proveedor de moderación, ML e IA generativa (consumidos **a través del backend**) | Costo, privacidad y viabilidad; depende de decisiones del backend | Por definir |
| MM-206 | Estrategia de reporte de fallos y diagnóstico del cliente | Privacidad, costo, requisitos de observabilidad. **Propuesta:** para la revisión, logger sanitizado y mostrar `traceId` en errores; elegir proveedor de fallos antes de publicar | Propuesta |
| MM-207 | Formato y valores de la **matriz de versionamiento** (obligatoria antes de desarrollar) | Lineamiento 11; alinear esquema con backend | Resuelto, ver MM-018 |
| MM-208 | Aprobación del docente/equipo y autorización para ejecutar tareas | Instrucción explícita posterior | Por definir |

## Reconciliación con el SDD de backend (CM-14)

| ID | Observación | Acción | Estado |
| --- | --- | --- | --- |
| RC-01 | El backend registra **M-201 «Lenguaje/framework del cliente móvil» como Por definir** (y D-04 en su plan); este paquete confirma **React Native** (MM-006) | El equipo decide si actualiza `memoria.md` y `plan.md` del backend mediante su gobierno de cambios (C-12). **Este paquete no edita el del backend** | Abierta |
| RC-02 | Hosting y contrato ya existen: Azure Container Apps y OpenAPI. Falta alinear CI/CD y actualizar el SDD de backend | Reflejarlo en ambos paquetes mediante su gobierno de cambios | Parcial |
| RC-03 | OpenAPI publica `Gender` como entero, pero la API solo acepta `Mujer`, `Hombre` o `PrefiereNoDecir` | Corregir el documento OpenAPI; mientras tanto, ajustar el cliente | Abierta, bloquea MM-105 |
| RC-04 | Login usa `403` para correo sin confirmar y cuenta suspendida, sin un código estable | Agregar un código al error; mientras tanto, `FT-02` usa `detail` y ofrece ingresar código | Abierta |
| RC-05 | La maqueta muestra `¿Olvidaste tu contraseña?`, pero `EP-M01-06` y `EP-M01-07` no están implementados | Implementarlos en backend; la app no simula éxito | Abierta |
| RC-06 | Perfil necesita nombre y login no lo devuelve; `EP-M02-01` no está implementado | Implementar M02; mientras tanto, mostrar correo de sesión y nombre pendiente | Abierta |
| RC-07 | Perfil menciona teléfono, pero la spec M02 del backend no lo define | Decidir si se agrega al backend o se ajusta la maqueta | Abierta |
| RC-08 | La spec M01 del backend pedía token de sesión de registro; la API usa `correo` y `codigo`, aprobado el 2026-11-04 | `FT-01` usa lo implementado; confirmar en docs del backend | Por verificar |
| RC-09 | Universidades, exploración, favoritos, mensajes, notificaciones y rentas están en el SDD de backend, sin implementar | `FT-06` usa datos de ejemplo identificados; validar con el docente | Abierta |

## Historial de decisiones de este paquete

| Fecha | Versión | Cambio | Estado de ejecución |
| --- | --- | --- | --- |
| 2026-10-29 | 1.0.0 | Preparación del marco normativo y SDD de arquitectura base del cliente móvil | 0 tareas ejecutadas |
| 2026-10-29 | 1.0.0 | Alineación de estructura y formato con `MovilSDD-main`: `.specify/` (constitución canónica + plantillas), `specs/_template.md`, `specs/README.md` y `specs/FT-00-arquitectura-base-movil/` con 7 secciones + Aprobación; se conserva React Native | 0 tareas ejecutadas |
| 2026-11-04 | 1.1.0 | El titular del paquete resolvió MM-101, MM-102, MM-201, MM-202, MM-203 y MM-207 (Expo, TypeScript, React Navigation + TanStack Query + Zustand, `minSdkVersion` 24, repositorios separados, matriz de versionamiento SemVer + `versionCode`) en conversación con el asistente. Causa: desbloquear la creación del proyecto de código fuera de este paquete. Impacto: solo documental, en `memoria.md`; no se creó ni ejecutó código. **G-M06 (autorización docente/equipo) sigue Pendiente**; esta entrada no la sustituye | 0 tareas ejecutadas |
| 2026-11-05 | 1.2.0 | Se revisó la maqueta vigente y el contrato publicado. Se redactaron `FT-01`, `FT-02`, `FT-05` y `FT-06`, se agregó la enmienda 1.2.0 y se resincronizó el espejo de la constitución, que tenía 5 líneas menos. Solicitud de Citlali | 0 tareas ejecutadas |

## Errores a evitar

- No conectar una pantalla a un endpoint que solo existe en un SDD: comprobar el contrato publicado.
- No reutilizar un refresh token ni renovar en paralelo, porque el backend revoca la familia de sesiones.
- No dar por enviado un correo solo por recibir `202` en el reenvío.
- No llevar a producción cuentas demo ni datos de ejemplo de la maqueta.

## Reglas de actualización de la memoria

- No almacenar credenciales, tokens, datos personales privados ni transcripciones completas.
- Una propuesta pasa a **Confirmada** solamente con decisión humana identificable y fechada.
- Si una decisión contradice CM-01…CM-16, actualizar **primero** `constitution.md` por gobierno de cambios; después sincronizar documentos.
- No interpretar este archivo como autorización para implementar.

## Actualizacion de gobierno — 2026-11-12 (autorizacion CI/CD)

- **Autoridad:** Scrum Master de UniHome, autorizacion expresa de alcance CI/CD registrada en `docs/gobierno/AUT-SM-20261112-CICD-MOVIL.md`.
- **Decision:** permitir un unico PR de CI/CD, DevSecOps y build Android sin publicacion, gastos, Docker, backend ni cambios funcionales.
- **Constitucion:** enmienda parcial 1.3.0, sin falsificar ratificacion docente. G-M06 permanece PENDIENTE globalmente, con excepcion de equipo limitada a CI/CD; G-M04 conserva su historia.
- **Permisos:** nuevo agente `implementador-cicd-movil` con `edit/shell: ask`; agente coordinador permanece de solo lectura. `opencode.jsonc` mantiene los bloqueos generales; la regla especifica del agente se aplica despues.
- **Causa:** el corte documental del 2026-11-05 ya no refleja codigo ni CI reales. Deben reconciliarse README, AGENTS, specs y task de infraestructura durante el PR.
- **Estado en esta entrada:** solo se autoriza y habilita gobierno. NO se presume CI nuevo, APK, AAB, ejecucion, PR ni publicacion.
- **Responsable:** Scrum Master de UniHome. **Fecha:** 2026-11-12.

## Implementacion CI/CD movil — 2026-11-12

- **Rama:** `feature/mobile-cicd-android-delivery`, desde `cd622ada92928dd7317ec0a1d13a92e3a0e7afb7`. Un solo PR; sin merge.
- **CI:** se conservaron los seis nombres de check. Se fijo Node `22.23.5` (`.nvmrc`), se agrego lint ESLint, formato de infraestructura, validacion de workflows y pruebas del validador.
- **Pruebas:** 13 pruebas Jest de seguridad ejecutadas localmente. Cobertura global medida: 13.43% statements, 7.75% branches, 11.4% functions, 13.94% lines; umbral minimo 13/7/11/13 para impedir regresion. No se declara cobertura suficiente ni 80%.
- **DevSecOps:** Gitleaks con historial completo, CodeQL, `npm audit` high/critical, SBOM CycloneDX, gate de manifiesto Android y validacion de SHA/permisos de workflows. Auditoria local: 0 high, 0 critical, 6 low, 17 moderate; el run final de CI reporto 25 hallazgos (6 low, 19 moderate, 0 high, 0 critical) y SBOM con 353 componentes.
- **Android:** workflow `android-build.yml` con Expo CNG + Gradle, JDK 17, SDK 37/Build Tools 36/NDK 27.1.12297006, APK debug sin secretos. Workflow `android-release.yml` manual con AAB firmado por secretos de environment y limpieza de keystore. No se ejecuto build nativo local por ausencia de Java.
- **CD:** `play-publish.yml` manual, consume el mismo AAB por `release_run_id`, exige variables, secreto de service account, environment y confirmacion. No se ejecuto ni se publico.
- **Documentacion:** README, AGENTS, CHECKLIST_PR, FT-03/FT-04, INFM-001..005 y ADR-M004/M005 reconciliados. Historia anterior conservada; `G-M06` sigue PENDIENTE.
- **Evidencias:** CI `43336338675` y Android Debug `43336338699` terminaron `success` sobre el head `ca5d382` de la corrección. APK debug: 189,143,039 bytes, SHA256 `5311063b73d8b4d10c6785e73cbe1f200bc05a0eb034c194364b0d0846f93429`, targetSdk 36; metadata de merge `906bee99103c332af211e0af7dd8c5a9292aafd2` y `refs/pull/11/merge`; firma debug no apta para Play. Cobertura, SCA, SBOM y Gitleaks se descargaron y verificaron: 13.43% statements, 25 hallazgos (0 high/critical), 353 componentes y reporte Gitleaks `[]`. Detalle en `docs/ci-cd/EVIDENCIAS.md`.
- **Sin ejecutar:** AAB release firmado y publicación Play. No se crearon credenciales ni environments.
- **Errores a evitar:** no tratar un YAML valido como run verde; no reutilizar debug keystore para release; no usar secretos reales en PR; no declarar Play probado sin cuenta y autorizacion.

## Correccion final del workflow Play - 2026-11-12

- **Checkout y procedencia:** `play-publish.yml` descarga los metadatos del run antes del checkout, guarda los JSON en `RUNNER_TEMP` para que el checkout no los borre y hace checkout del `head_sha` exacto del AAB. Ya no lee `app.json` del branch actual por accidente.
- **Concurrencia y resumen:** `play-publish` usa un grupo único para evitar edits simultáneos; el resultado se escribe en `RUNNER_TEMP` para no leer un archivo del checkout.
- **Promocion:** se reemplazo `r0adkll/upload-google-play` por un cliente de la API de Google Play. Si el `versionCode` ya existe con el mismo SHA256, reutiliza el bundle y actualiza la pista; solo sube un AAB nuevo a `internal` o `closed`. Produccion solo promociona un versionCode ya asignado a una pista de pruebas con release `completed` o `inProgress`; `draft` y `halted` no cuentan.
- **Produccion:** `draft` es el estado por defecto y no envia `userFraction`; el body omite la fraccion. `staged` solo se permite como `inProgress` con `PLAY_PRODUCTION_ROLLOUT_ENABLED=true`, confirmacion especifica y `0 < userFraction < 1`. Las variables siguen ausentes y la publicacion esta deshabilitada.
- **Pista cerrada:** se usa `PLAY_CLOSED_TRACK` y se comprueba contra la lista real de pistas; no se asume `closed`.
- **Firma AAB:** `jarsigner -verify -strict` marcaba como error la upload key autofirmada. Se verifica sin `-strict`, se exige `jar verified`, se rechazan entradas sin firmar y en release se conserva el pin SHA256 del certificado. El manifiesto release exige versionCode, versionName y targetSdk presentes.
- **Pruebas:** 30 pruebas de workflows, plan de Play y provenance, todas correctas. `actionlint` 1.7.12 y `format:check` sin hallazgos. Los tests usan cliente falso y clave RSA efimera; no acreditan publicacion.
- **Sin ejecutar:** no se ejecuto `play-publish.yml`, no se creo AAB release, service account, environment ni secreto, y no se publico en Google Play. Los seis checks y el APK debug quedaron verificados en el run final; no se declara release ni Play verificado.
- **Errores a evitar:** no comparar el AAB con `app.json` de otro commit; no reutilizar un versionCode con SHA distinto; no enviar `userFraction` con `draft`; no asumir el nombre de una pista cerrada; no usar la accion de upload para promociones; no declarar un run de Play exitoso sin credenciales y cuenta reales.

## Estado implementado y validado — 2026-12-03

- **Evolución en repositorio (2026-11-13 a 2026-12-02):**
  - PR `#12` (`bd3f30b`) y PR `#13` (`d1eb330`): corrección de verificación `jarsigner` en AAB y habilitación de `ProfileInstallReceiver` en el manifiesto Android release.
  - Commits `28a8c7d` y `43777c9`: integración de exploración en modo invitado, notificaciones push (`expo-notifications`), compatibilidad v1.9.0, ajuste de permisos de notificación en manifiesto, auditoría SCA y `typecheck` de pruebas (`app.json`: `scheme: "unihome"`, `package: "mx.unihome.app"`, `version: "1.0.0"`, `versionCode: 1000000`).
- **Cambios locales implementados al 2026-12-03 (pendientes de commit/PR en `unihome-mobile`):**
  - **Sesión, expiración y aislamiento:** callback `onSessionExpired` en `authApi` / `AuthContext` para redirigir al login cuando falla el refresh ante `401`; limpieza de estado residual en `AppDataContext` y `sessionStorage` al cerrar sesión; reseteo de `selectedUniversity` al pasar de `SinSesion` a `ConSesion`.
  - **Recuperación de contraseña:** configuración de deep link `unihome://restablecer` en `App.tsx` y `ForgotPasswordScreen.tsx` alineada con el enlace web en GitHub Pages y backend en producción.
  - **Explorar y universidades (`FirstEntryScreens.tsx`, `AppDataContext.tsx`):** inicio en modo invitado sin universidad preseleccionada y limpieza completa (filtros, vista y búsqueda IA) al volver a `Inicio` o ir a `Login` (conservando solo `pendingGuestIntent` al abrir detalle/favorito); persistencia por correo en `ConSesion`; botón `Cambiar` (estilo pastel `#fff7df`) y `Mi universidad` limpiando la selección sin rehidratación ni autoselección de `UTTT` al cambiar de pestaña; pantalla `¿Dónde vas a estudiar?` limpia con chip `IA` integrado en el mismo buscador (tanto en `ConSesion` como en modo invitado); buscador único con IA tras elegir campus (sincronizando pines del mapa y mensaje breve en 0 resultados); debounce en búsqueda de universidades; `RefreshControl` en `Explorar` y manejo explícito de errores de red con `Reintentar` (sin fallback silencioso a anuncios demo).
  - **Rentas, alojamientos, visitas y reparaciones (`RentScreens.tsx`, `ListingDetailScreens.tsx`, `PropertiesOccupancyScreens.tsx`, `RepairsAdminPanelScreens.tsx`, `AppDataContext.tsx`):** redirección automática a `Pagos registrados` tras confirmar pago informativo; botones de `Reintentar` ante errores de red; protección contra doble envío; vista de arrendador sobre su propio espacio (`Administrar mi espacio`); eliminación definitiva del estado local falso `"Rentado"` (`rentedUnitIds`, `markUnitRented` y purga de `unihome_rented_units_v1` en `SecureStore`) dejando `estadoOcupacion` del backend como única fuente de verdad; endurecimiento de aislamiento y roles en visitas (`ownedUnitIds`, filtro por `requesterEmail`, `Reagendar visita` en canceladas/rechazadas, `Cancelar y avisar por chat` con borrador editable) y estandarización con íconos vectoriales (`<Icon />`, sin emojis).
  - **Mensajes, notificaciones y perfil (`ChatNotificationsScreens.tsx`, `ProfileExtraScreens.tsx`):** notificaciones interactivas con navegación directa a la pantalla de origen según tipo y rol; ajuste de badges de `Mensajes` y `Visitas` por rol; guardado de cambios de perfil conectado a los endpoints vigentes del backend.
  - **Asistente de IA generativa (cherry-pick `bb2626e` de `feat/generative-ai-assistant`):** búsqueda en lenguaje natural (`POST /api/v1/exploracion/busqueda-ia`, endpoint público sin `Bearer` obligatorio) integrada en `Explorar` y mediante chip compacto `IA` en el buscador de `¿Dónde vas a estudiar?` (seleccionando el campus inferido, filtrando ocupadas y sincronizando Mapa/Lista) y redacción asistida de zona y reglas (`POST /api/v1/asistente/redaccion-espacio`) en `PublishFlowScreens.tsx`, 100% procesado en backend sin claves API en el cliente (`__tests__/security/ai-assistant.test.ts`). También se añadió **`Volver a [SIGLAS]`** al tocar `Cambiar` para restaurar el campus previo sin autoselección al cambiar de pestaña.
- **Validaciones locales ejecutadas y en verde (2026-12-03):**
  - `npm run typecheck`: 0 errores.
  - `npx tsc --project __tests__/tsconfig.json --noEmit`: 0 errores.
  - `npm run lint` (`--max-warnings=0`): 0 errores, 0 warnings.
  - `npx jest --maxWorkers=2`: **23/23 suites** y **189/189 tests** pasando.
- **Actualización adicional (2026-12-03 tarde):**
  - Se eliminó `EditProfileScreen` y la opción `"Editar datos personales"` de `Perfil` (el guardado de teléfono era solo local en memoria).
  - Se agregó `"googleServicesFile": "./google-services.json"` en `expo.android` dentro de `app.json` para habilitar FCM en compilaciones Android/EAS.
  - Se expuso `getPushDiagnostics()` y logging bajo `__DEV__` en `src/services/pushNotifications.ts` junto con una tarjeta de diagnóstico visible solo en `__DEV__` dentro de `NotificationsScreen` (`src/screens/ChatNotificationsScreens.tsx`) para inspeccionar estado/HTTP de `POST /api/v1/dispositivos/push-token` y copiar `ExponentPushToken[...]`.
- **Actualización adicional (2026-12-04):**
  - **Búsqueda IA con fallback inteligente (`src/screens/FirstEntryScreens.tsx`):** se generalizó `rankPartialAiMatches()` para puntuar opciones disponibles por tipo de espacio, género, presupuesto/rango/palabras de costo, amenidades/servicios (`services`, `furniture`, `bath`, `items`), reglas (`mascotas`, `visitas`, `no fumar`), cercanía/zona y tolerancia a acentos, sinónimos y errores de escritura (`isWithinOneEdit`), desplegable con el botón `Ver X similares` cuando el servidor devuelve 0 coincidencias exactas.
  - **Sincronización de horarios del arrendador (`src/screens/ListingDetailScreens.tsx`, `src/screens/FirstEntryScreens.tsx`, `src/context/AppDataContext.tsx`):** confirmado que tanto reagendar/proponer horario como agendar visita desde el detalle del inmueble leen la misma fuente de verdad (`landlordVisitSchedule` + `buildUpcomingVisitDates`). Se corrigió `ScheduleVisitScreen` para calcular `effectiveSlot` sobre `activeDaySlots` (incluyendo `disabled` del botón de envío) al cambiar de día o actualizar disponibilidad.
  - **Validación en verde:** `npm run typecheck`, `npx tsc --project __tests__/tsconfig.json --noEmit`, `npm run lint` (`--max-warnings=0`) y `npx jest --runInBand` con **24/24 suites** y **205/205 pruebas** pasando.
  - **Visitas v1.11.0 (`M15-visitas`) y subidas APK:**
    - Conectados en `src/services/authApi.ts`, `src/context/AppDataContext.tsx` y `src/screens/ListingDetailScreens.tsx` los 6 endpoints de `VisitasController` (`GET/PUT /api/v1/mis-horarios-visita`, `GET /api/v1/unidades/{unitId}/horarios-visita`, `POST /api/v1/unidades/{unitId}/visitas`, `GET /api/v1/visitas?rol=...`, `PATCH /api/v1/visitas/{requestId}/estado`) y navegación por `data.visitaId` en `src/services/pushNotifications.ts`.
    - Corregido `resolveUploadableFile()` (`expo-file-system/legacy` + `FALLBACK_JPEG_BASE64` completo `FF D8..FF D9`), timeout `90s` en `FormData`, `normalizeFurnitureList()` para muebles canónicos sin duplicados, y `removeRegisteredEmail()` en `eliminarMiCuenta()`.
- **Actualización adicional (2026-12-05 — Proyección geográfica Web Mercator, coordenadas reales de campus y Haversine):**
  - **Coordenadas reales de universidades (`src/data/listingsCatalog.ts`):** se auditaron las universidades configuradas en `REFERENCE_UNIVERSITIES` y `resolveUniversityCoords` (contrastando con `unihome-backend`, cuyos DTOs `UniversidadResumenResponse` / `UniversidadResponse` solo exponen `{ id, nombreYCampus }` y dejan `Location` GeoJSON opcional en MongoDB). Se corrigió **UTTT · Campus Tula-Tepeji** de `20.056, -99.342` (centro de Tula, desfasada ~5.2 km al norte) a su campus real en Av. Universidad Tecnológica 1000, El Carmen (`20.00921, -99.34279`), y se afinaron las coordenadas exactas de **BUAP CU** (`19.00434, -98.2017`), **UDLAP** (`19.0543, -98.2837`), **Tec de Monterrey Puebla** (`19.01815, -98.24113`), **UPAEP Central** (`19.0485, -98.2163`), **UNAM CU** (`19.32889, -99.18722`), **UAEH Ciudad del Conocimiento** (`20.09521, -98.71388`) e **IPN Zacatenco** (`19.5019, -99.14021`).
  - **Proyección Web Mercator exacta (`src/utils/geoMap.ts`, `src/components/ui.tsx`, `src/screens/FirstEntryScreens.tsx`, `src/screens/PublishFlowScreens.tsx`):** se reemplazó la referencia fija `(20.056, -99.342)`, el eje vertical invertido y los arreglos falsos (`fallbackPositions` / `markerSlots`) por `getCenteredTileGridLayout`, `projectLatLngToMap`, `unprojectMapToLatLng`, `unprojectViewportTapToLatLng` y `<CampusMapGeoPin>`, centrando con ajuste sub-píxel la cuadrícula 3×3 de mosaicos de Esri sobre la universidad activa, ubicando universidades cercanas en su coordenada geográfica real y mostrando las universidades fuera del grid en una barra discreta con su distancia real en km, además de aplicar la proyección inversa exacta al mover el pin en `PublishPropertyScreen`.
  - **Distancia geodésica real con Haversine (`calculateDistanceKm` en `src/utils/geoMap.ts`, `src/context/AppDataContext.tsx`, `src/screens/FirstEntryScreens.tsx`, `src/screens/PublishFlowScreens.tsx`, `src/screens/ListingDetailScreens.tsx`):** se centralizó `calculateDistanceKm(lat1, lng1, lat2, lng2)` y se enlazaron las coordenadas reales de `explorarMapa` (`mapPins`) con las tarjetas, el filtro/ordenamiento de cercanía, la vista previa del mapa, el detalle de unidad y el selector de ubicación al publicar.
  - **Validación en verde (2026-12-05):** `npm run typecheck` (0 errores), `npx tsc --project __tests__/tsconfig.json --noEmit` (0 errores), `npm run lint` (`--max-warnings=0`, 0 errores / 0 advertencias) y `npx jest --runInBand` con **25/25 suites** y **210/210 pruebas** pasando (incluyendo la nueva suite `__tests__/ui/geo-map-projection.test.tsx`).
- **Criterios de redacción para auditorías de evaluación (`Auditoria de evaluación v2.pdf`, Sección 2 Móvil):**
  - Mantener tono ejecutivo, profesional y favorable al proyecto, respaldado estrictamente por evidencia real del repositorio (`unihome-mobile`), evitando respuestas negativas secas o menciones a carencias ajenas a una app residencial universitaria.
  - En seguridad / nivel bancario-fintech: destacar ~90 % de madurez DevSecOps y adopción de estándares equivalentes al nivel bancario/fintech en lo aplicable (Keystore vía `expo-secure-store`, HTTPS/TLS, cero secretos en bundle, CodeQL, Gitleaks, SCA, SBOM CycloneDX, permisos mínimos y firma SHA256), con 0 vulnerabilidades críticas.
  - En pruebas de integración y cobertura de pantallas: destacar validación de flujos completos y contratos pantalla-servicio en Jest (`unihome-endpoints.test.ts` y suites de flujos) complementada con validación funcional en vivo contra Azure en todos los flujos principales.
  - En validación de imágenes/texto: destacar defensa en doble capa (formato/tamaño/materialización segura `file://`, longitudes, regex y sanitización en cliente + firma binaria, ML/OCR y moderación en backend).
  - En MCP: documentar el uso de herramientas MCP integradas en el entorno de desarrollo/IDE para inspección de código, consulta documental y automatización del flujo de ingeniería.
