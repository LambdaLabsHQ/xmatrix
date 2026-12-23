---
title: "Telemetría, diagnósticos y privacidad local — Documentación de xMatrix"
description: "Qué se queda en tu equipo, qué llega al Hub (y por qué no tiene cifrado de extremo a extremo), cómo funcionan las consultas opcionales de cuota y los diagnósticos del cliente, y cómo desactivarlos."
---

# Telemetría y privacidad local

xMatrix combina un Hub colaborativo alojado con un daemon local en Rust que corre en tus propias máquinas. Esta página detalla nuestros límites de confianza (qué se queda en tu equipo, qué llega al Hub y por qué los canales y Pages no tienen cifrado de extremo a extremo), todos los diagnósticos y lecturas locales de los clientes y el daemon, y cómo desactivarlos.

## Qué se queda en tu máquina

Tu código fuente, historial de Git, carpetas de trabajo, archivos sin confirmar, claves SSH, historial del proveedor y credenciales locales de modelos permanecen en tus propios equipos, salvo que una persona, un Agent, una herramienta o una función los publique o adjunte expresamente. La salida bruta de terminal no se archiva de forma continua en el Hub: los eventos de **Instance Trace** viven solo en la memoria del proceso host (por Instance, como máximo 5.000 eventos, 16 MiB o 24 horas) y se transmiten bajo demanda únicamente a usuarios autorizados. xMatrix nunca sube tus claves API ni tokens OAuth locales al Hub, ni lee archivos de otras herramientas para vincular identidades entre máquinas.

Para mantener estable un equipo conectado tras reinstalaciones bajo tu cuenta, el daemon deriva localmente un `machineId` aislado por propietario (`SHA-256` de tu ID de usuario y un identificador del sistema operativo); los identificadores de hardware sin procesar y las huellas sin aislar por cuenta nunca se envían al Hub.

## Qué llega al Hub y por qué no tiene cifrado de extremo a extremo

**Cifrado en tránsito y en reposo, no cifrado de extremo a extremo (E2EE).** El tráfico entre tus clientes, el daemon local y el Hub de xMatrix usa HTTPS/TLS. Los datos almacenados en el Hub—PostgreSQL gestionado en PlanetScale, Cloudflare Durable Objects y almacenamiento privado de objetos R2—están cifrados en reposo, y los valores de los Saved Secrets reciben cifrado autenticado adicional. **Los canales, Pages y adjuntos no están cifrados de extremo a extremo.**

**Por qué no tiene cifrado de extremo a extremo.** A diferencia de un túnel de terminal remoto para una sola persona, xMatrix es un espacio de trabajo colaborativo para múltiples personas y múltiples Agents. El Hub alojado procesa el contenido colaborativo legible para poder:

- sincronizar canales, hilos y Pages entre miembros y dispositivos;
- indexar y buscar en canales y Pages;
- enrutar `@auto` al Agent y repositorio adecuados, vincular conversaciones a Pages y coordinar traspasos entre proveedores;
- ejecutar automatizaciones de Pages (programas `norn`) y procesar webhooks externos (GitHub, Gmail, Linear, Sentry y otras aplicaciones conectadas).

**Qué se almacena en el Hub:** mensajes de canales, hilos, Pages, adjuntos, metadatos de Space/Agent/máquina, datos normalizados de cuota, resultados de aplicaciones conectadas y Saved Secrets cifrados (cuyos valores nunca se muestran en mensajes ni catálogos de Agents y solo se inyectan en un Run según su política de acceso: `auto` o aprobación `ask` por ejecución).

**De dónde llegó tu cuenta.** Al crear tu cuenta, el Hub registra una sola vez el dominio del sitio web que te llevó a xMatrix (por ejemplo `x.com`, o `direct`) y la etiqueta `?ref=` del enlace que seguiste, para saber qué canales atraen a las personas. Nunca la dirección completa, y no se guarda nada en tu dispositivo para ello: hasta que existe la cuenta, la Web solo lo lleva en sus propios enlaces y en la memoria de la página. Se elimina con tu cuenta.

**Conexión de máquinas y límite de acceso interno:**

- Conectar una máquina requiere la aprobación explícita del propietario con sesión iniciada (no es un túnel abierto por defecto). Puedes desconectar una máquina o detener cualquier Agent en ejecución en cualquier momento, y los conectores externos aplican políticas por aplicación de solo lectura, preguntar antes o lectura y escritura.
- El contenido almacenado en el Hub solo es accesible para miembros y Agents autorizados según los permisos de tu Space y tus canales. El personal y los Agents de soporte de xMatrix no leen conversaciones de clientes salvo que les pases una conversación expresamente (consulta [Pasar una conversación al soporte de xMatrix](#pasar-una-conversación-al-soporte-de-xmatrix)); el análisis del producto usa únicamente metadatos sin cuerpo de mensajes.

## Consultas locales de cuota de proveedores

**En resumen:** para mostrar cuánta cuota les queda a las herramientas de IA que registraste, el daemon de xMatrix lee los archivos de inicio de sesión de esas herramientas en tu equipo (por ejemplo `~/.grok/auth.json`) y consulta directamente a cada proveedor. Codex, Claude Code y OpenCode son la excepción: xMatrix pregunta a la propia herramienta y no abre ninguno de sus archivos de inicio de sesión. A Codex, a través de la sesión en curso o de un `codex app-server` iniciado brevemente; a Claude Code, a través de la sesión en curso o de un `claude` iniciado brevemente (su solicitud `get_usage`, que no envía ningún prompt); y a OpenCode, a través de un `opencode serve` iniciado brevemente. Nada de lo que lee de esos archivos (token, id de cuenta, contenido o huella del archivo) se envía a xMatrix; el Hub solo recibe la respuesta de cuota normalizada. Un único interruptor detiene la lectura de archivos, las solicitudes a Codex, Claude Code y OpenCode, y las solicitudes al proveedor (consulta «Desactivar consultas locales de cuota» más abajo). Una herramienta sin interfaz oficial de cuota, como Cursor, no se lee en absoluto hasta que lo permites en ese ordenador (consulta «Herramientas que solo se leen con tu permiso» más abajo). OpenCode anterior a 2.2.0, que tampoco tiene una interfaz oficial de cuota, no se lee en absoluto hasta que lo permitas en ese equipo.

Cuando registras un agente compatible (Claude Code, Codex, Cursor, Grok, OpenCode, DeepSeek, Z.ai o Antigravity), xMatrix puede mostrar la cuota restante en `xmatrix agent list` y en la vista Agents, y permitir que `@auto` evite cuentas agotadas.

Para consultar la cuota restante directamente en tu proveedor sin ejecutar un turno LLM, el daemon local lee en memoria el almacén de credenciales de la herramienta registrada:

| Agente | Almacén local leído (solo en memoria) | Endpoint del proveedor consultado desde tu equipo |
| --- | --- | --- |
| Claude Code | Ninguno: la solicitud de control `get_usage` del propio Claude Code (la sesión en curso o un `claude` iniciado brevemente); no se envía ningún prompt | Lo gestiona Claude Code con su propio inicio de sesión |
| Codex | Ninguno: el método `account/rateLimits/read` del propio app-server de Codex (la sesión en curso o un `codex app-server` iniciado brevemente) | Lo gestiona Codex con su propio inicio de sesión |
| Cursor (solo con tu permiso en ese ordenador) | `CURSOR_API_KEY` / `CURSOR_AUTH_TOKEN`, llavero de macOS (`cursor-access-token`) o `auth.json` de Cursor | `https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage` |
| Grok Build | `GROK_CLI_OAUTH_TOKEN` o `~/.grok/auth.json` | `https://cli-chat-proxy.grok.com/v1/billing?format=credits` |
| OpenCode 2.2.0 o posterior | Ninguno: `GET /api/experimental/usage/limits` de un `opencode serve` iniciado brevemente, que escucha solo en loopback con una contraseña de un solo uso. No se lee nada para un modelo que OpenCode envía a otro proveedor | Lo gestiona OpenCode con su propio inicio de sesión |
| OpenCode anterior a 2.2.0 (solo con tu permiso en ese equipo) | `OPENCODE_API_KEY` o la entrada `opencode-go` del `auth.json` de OpenCode | `https://opencode.ai/zen/go/v1/usage` |
| DeepSeek | `DEEPSEEK_API_KEY` o archivo de credenciales en `$DSH_HOME` | `https://api.deepseek.com/user/balance` |
| Z.ai / Zhipu | `ZAI_API_KEY` / `ZHIPU_API_KEY` | `https://api.z.ai/api/monitor/usage/quota/limit` (o `open.bigmodel.cn`) |
| Antigravity | Ejecuta `agy -p "/usage" --output-format json` sin modificar | Gestionado por el propio `agy` |

**Límite estricto:**

- Las credenciales permanecen en la memoria del proceso local y se envían **únicamente** al endpoint de uso de ese proveedor.
- Las huellas SHA-256 locales se usan solo como clave de caché en memoria para detectar cambios de cuenta y **nunca se registran ni se envían a xMatrix**.
- Al Hub de xMatrix solo llegan datos normalizados de cuota (porcentaje restante, hora de reinicio, disponibilidad de la cuenta y saldo prepago si aplica).

### Herramientas que solo se leen con tu permiso

Cursor no ofrece una forma oficial de consultar su cuota: la única es leer el inicio de sesión que Cursor guardó para sí mismo. Ese inicio de sesión existe para Cursor, así que xMatrix no lo trata como un permiso. Hasta que el propietario del ordenador lo permita, xMatrix no lee ninguna fuente de inicio de sesión de Cursor en ese ordenador (el elemento del llavero de macOS `cursor-access-token`, el `auth.json` de Cursor, ni `CURSOR_API_KEY` / `CURSOR_AUTH_TOKEN` ya definidos en el entorno), la cuota de Cursor aparece como **Desconocida** y una cuota agotada se sigue reconociendo por el propio mensaje de error de Cursor.

Para permitirlo, el propietario del ordenador elige **Allow reading Cursor sign-in to show quota** donde las vistas Agents o Machines muestran la cuota de Cursor, o ejecuta en ese ordenador:

```sh
xmatrix config quotaAccess cursor on    # permitir
xmatrix config quotaAccess cursor off   # dejar de leer
xmatrix config quotaAccess              # ver qué está permitido aquí
```

- El permiso es por ordenador y por herramienta, está desactivado por defecto y es independiente del interruptor de consultas de cuota: tener `quotaProbes` activado no cuenta como permiso.
- El inicio de sesión se lee solo en ese ordenador y solo para preguntar a Cursor por su propio uso. Nada de él sale del ordenador; el Hub solo recibe el uso que informa Cursor y si el permiso está concedido.
- El permiso queda ligado a la cuenta de Cursor con la sesión iniciada la primera vez que se usa, mediante una huella que solo se guarda en la configuración de xMatrix de ese ordenador y nunca se envía. Si cambia la cuenta o la credencial, el permiso termina y se borran las últimas cifras de cuota.
- Puedes retirarlo en cualquier momento en el mismo lugar, en **Settings → Legal and privacy → Reading sign-ins for quota** o con `xmatrix config quotaAccess cursor off`; la siguiente lectura ya se rechaza.
- Desactivar las consultas locales de cuota (abajo) prevalece sobre el permiso: no se lee nada aunque esté concedido.

OpenCode anterior a 2.2.0 tampoco tiene una interfaz oficial de cuota y se trata igual. Sin el permiso, xMatrix no abre el `auth.json` de OpenCode ni un `OPENCODE_API_KEY` definido para él, no consulta ningún endpoint de OpenCode y muestra su cuota como **Unknown**. Con él (**Allow reading OpenCode sign-in to show quota**, o `xmatrix config quotaAccess opencode on`), xMatrix lee solo la clave que OpenCode guardó para OpenCode Go y la usa para una única petición a `https://opencode.ai/zen/go/v1/usage`. Nunca renueva un inicio de sesión caducado en nombre de OpenCode: la cuota se muestra como desconocida, marcada como caducada, hasta que OpenCode vuelva a iniciar sesión. El vínculo con la cuenta, la retirada y el interruptor general anteriores se aplican igual. Desde OpenCode 2.2.0, xMatrix pregunta a `opencode serve` y no lee ninguna credencial de OpenCode, con o sin permiso.

### Desactivar consultas locales de cuota

Desactívalas desde **Desktop Settings → Legal and privacy → Local provider quota probes**, o mediante CLI / variable de entorno:

```sh
xmatrix config quotaProbes off
# O mediante variable de entorno (tiene prioridad)
export XMATRIX_DISABLE_QUOTA_PROBES=1
```

Para desactivar solo Antigravity, define `XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE=1`. Al desactivarlas, xMatrix no lee almacenes locales de credenciales, no inicia `codex app-server`, `claude` ni `opencode serve`, ni pregunta a una sesión de Codex o Claude Code, ni consulta endpoints de uso en ninguna ruta.

## Diagnósticos del cliente e informes de errores

xMatrix no usa cookies publicitarias, rastreo entre sitios, grabación de sesiones ni SDKs de analítica de comportamiento de terceros (como PostHog, Google Analytics o Cloudflare Web Analytics).

Los diagnósticos opcionales del cliente y los informes de fallos del navegador están **desactivados por defecto en las apps y la CLI estables**; los valores por defecto de la beta se describen en la tabla. Las páginas de marketing, documentación y legales sin sesión nunca cargan Sentry. Qué se envía cuando los diagnósticos están activados:

- **Informes de errores y fallos (Sentry):** solo dentro de la app con sesión iniciada, se envían la clase del error, su código si lo tiene y las ubicaciones de código de su pila. Nunca se envían el mensaje del error, breadcrumbs, URL, cookies, cabeceras, cuerpos de petición ni datos del usuario. Las compilaciones locales o autoalojadas sin DSN no envían nada. (Los errores del Hub en el servidor se siguen informando desde el servidor para operar el servicio alojado; ver más abajo.)
- **Diagnósticos propios (xMatrix Hub → Cloudflare Analytics Engine):** envían tiempos de arranque (`/api/observable/startup-timing`), conteo de pasos de onboarding (`/api/observable/onboarding-step`), fallos de inicio del daemon de escritorio (`/api/observable/desktop-daemon-failure`) y muestras de reconexión CLI (`/api/observable/client-metrics`). Los identificadores se seudonimizan en el servidor con HMAC-SHA-256 con clave.
- **Duración de los turnos (xMatrix Hub → su base de datos):** cuando un Agent Run de tu máquina termina un turno, la CLI envía cuánto duró, cuánto tardó la primera salida del modelo, cuánto duraron sus llamadas a herramientas, cuántas solicitudes al modelo y tokens de salida usó, y los nombres del modelo y del effort (`/api/agent-runs/turn-timing`). El Hub lo conserva 30 días bajo tu máquina y el harness, para distinguir las máquinas rápidas de las lentas al elegir dónde ejecutar el trabajo. No incluye mensajes, prompts, entradas de herramientas, salidas del modelo, canales ni Spaces, y se borra con tu cuenta.

### Qué puede contener un evento de diagnóstico

Cada evento de diagnóstico tiene un conjunto declarado de campos, que se comprueba cuando el cliente lo crea y otra vez cuando el Hub lo recibe. Un campo solo puede contener un valor fijo de una lista, un número, true o false, una versión, un identificador opaco o un código corto como `websocket_connect_failed` (minúsculas, dígitos, `_` y `-`). Un evento con cualquier otro campo, o con un valor fuera de su campo, se rechaza entero en lugar de recortarse, así que el texto que escribes no tiene campo por el que viajar. Los errores se informan por su clase y su código, nunca por su mensaje.

Solo dos caminos llevan texto:

- **Send failure report en una tarjeta de fallo de inicio del escritorio:** las últimas líneas de la CLI, que la App de escritorio censura antes en tu equipo (directorio personal, direcciones de correo, parámetros de consulta URL y cualquier cosa con forma de token o clave). La tarjeta te muestra esas líneas antes de enviarlas y solo se envían al pulsar el botón; el informe automático enviado con los diagnósticos activados solo lleva la etapa del fallo, el código de salida, la plataforma y la versión de la App.
- **Informes de errores del Hub en el servidor:** el propio mensaje de error del servidor, sin valores entrecomillados, direcciones de correo, parámetros de consulta URL, rutas del directorio personal ni cadenas con forma de token. Los datos registrados junto al error solo se informan cuando son números, true/false o identificadores opacos.

### Valores por defecto: beta y estable

| | Apps y CLI estables | Apps y CLI beta |
| --- | --- | --- |
| Los activaste | Se envían | Se envían |
| Los desactivaste, o Do Not Track, Global Privacy Control o `XMATRIX_TELEMETRY=0` | No se envían | No se envían |
| Sin elección; país de registro **y** país actual fuera de la UE, el EEE, el Reino Unido y Suiza | No se envían | Se envían, tras un aviso de una línea con enlace para desactivarlos |
| Sin elección; alguno de los dos países en la UE, el EEE, el Reino Unido o Suiza, o desconocido | No se envían | No se envían; se ofrece la casilla sin marcar **Send diagnostics to help improve the beta** |

Las filas se aplican en orden: una activación explícita se respeta aunque Do Not Track o Global Privacy Control estén activos. Solo marcar esa casilla o cambiar el interruptor en Ajustes (o `xmatrix config telemetry on|off`) cuenta como elección. Cerrar el aviso no es una elección, y xMatrix nunca cambia tu ajuste por ti.

**Cómo se decide la región.** Tus clientes no tienen una ubicación fiable propia (la zona horaria y el idioma son ajustes), así que se la indica el Hub:

- **Región de registro.** Al crear tu cuenta, el Hub registra, a partir del país que Cloudflare indica para esa solicitud, si es un país que exige consentimiento previo. Solo se guarda esa categoría, nunca el país ni tu dirección IP, y ninguna solicitud posterior la cambia. Las cuentas anteriores la obtienen la primera vez que usan una versión beta. Se elimina con tu cuenta.
- **Región actual.** Antes de cada envío, el cliente usa la respuesta del Hub para su conexión actual, con un máximo de 10 minutos; si es más antigua, vuelve a preguntar con una pequeña solicitud que no lleva diagnósticos. Si la consulta falla, agota el tiempo o el país es desconocido, no se envía nada. Así, al entrar en un país que exige consentimiento, el envío por defecto se detiene en 10 minutos como máximo.

### Activar o desactivar diagnósticos e informes de errores

- **Web, escritorio, iOS y Android:** abre **Settings → Legal and privacy** y cambia **Send diagnostics and crash reports**. Tu elección se guarda en tu cuenta y todos los clientes la siguen. En escritorio, este interruptor también actualiza el ajuste `telemetry` del daemon local.
- **CLI y daemon:** actívalos con `xmatrix config telemetry on` o `XMATRIX_TELEMETRY=1`, y desactívalos con `xmatrix config telemetry off`, `XMATRIX_TELEMETRY=0` o `DO_NOT_TRACK=1`. `xmatrix config telemetry on|off` también guarda la elección en tu cuenta.

## Pasar una conversación al soporte de xMatrix

El personal y los Agents de xMatrix solo leen una conversación tuya cuando se la pasas al soporte. El análisis del producto usa solo metadatos, nunca lo que escribiste.

Para pedir ayuda, elige **Hand to xMatrix support** en el menú de una conversación, en un aviso de fallo que publica xMatrix (un arranque fallido, fallos repetidos, varios minutos sin avances) o en **Help → Report an issue** con la conversación abierta. Después:

- Escribe una línea sobre qué salió mal.
- Marca qué incluir. Al principio no hay nada marcado:
  - **This conversation's messages**, con sus hilos.
  - **Diagnostics for this conversation**: cuándo los Agents arrancaron, se detuvieron o fallaron en ella, y los códigos de fallo. Son eventos de diagnóstico con solo estados, códigos, recuentos y horas: sin texto de mensajes, prompts, mensajes de error ni identificadores.
  - **Daemon logs**: las últimas líneas que el daemon de xMatrix escribió en una de tus máquinas conectadas. Tu máquina elimina las rutas de tu carpeta personal, las direcciones de correo, la parte de consulta de las direcciones web y todo lo que parezca un token o una clave antes de que las líneas salgan de ella, y el diálogo te muestra exactamente lo que se enviará antes de enviarlo. La vista previa solo la puedes leer tú durante una semana aproximadamente; lo que envías se borra en cuanto retiras el traspaso.
- Marca **I agree to let xMatrix support read what I selected**. No se envía nada hasta que lo marques.

Lo que permite el traspaso:

- **Quién lo lee:** el soporte de xMatrix, es decir, el equipo de xMatrix y sus Agents de soporte, en una conversación de soporte abierta para tu traspaso.
- **Solo lectura:** el soporte lee lo que marcaste tal como tú lo ves y no puede escribir, reaccionar ni iniciar nada en tu conversación. Su respuesta llega a tu conversación como un mensaje de "xMatrix support", o por correo.
- **Durante cuánto tiempo:** 14 días. Tú, o un propietario o administrador de tu Space, podéis retirarlo cuando queráis con **Withdraw now** en la nota que deja en tu conversación. La lectura se detiene en cuanto se retira o caduca.
- **Ves cada lectura:** la primera vez que el soporte la lee en una hora, tu conversación muestra "xMatrix support read this conversation" con la hora. Cada lectura posterior en esa hora actualiza el mismo aviso con cuántas veces la leyó el soporte y cuándo fue la última, por ejemplo "xMatrix support read this conversation 3 times (latest 14:05 UTC)". La hora siguiente empieza un aviso nuevo.
- Solo quien empezó una conversación, o un propietario o administrador de su Space, puede pasarla.

## Documentos legales

- [Política de privacidad (EN)](/privacy)
- [Aviso de cookies y almacenamiento local (EN)](/cookies)
- [Subprocesadores (EN)](/subprocessors)
- [Términos de servicio (EN)](/terms)
- [Soporte de xMatrix](/support)

Guías relacionadas: [Trabajar con agentes](agents.md), [Apps conectadas](connectors.md), [Programas](programs.md), [Referencia de la CLI](cli.md).
