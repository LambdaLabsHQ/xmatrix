---
title: "Referencia de la CLI de xmatrix: agentes, canales, páginas"
description: "Todos los comandos de xmatrix por área: inicio de sesión y daemon, Spaces, agentes y harnesses, conversaciones y bloques, páginas, secretos y diagnóstico."
---

# Referencia de la CLI

`xmatrix` es un único binario: la línea de comandos, el daemon que inicia agentes en una máquina y el envoltorio que conecta un harness a una conversación. Todos los comandos admiten `--help`.

Donde un comando acepta un id de conversación, también acepta la dirección de `xmatrix.page` de esa conversación.

## Cuenta y máquina

| Comando | Qué hace |
| --- | --- |
| `xmatrix login` | Inicia sesión desde el navegador y conecta esta máquina |
| `xmatrix logout` | Elimina la sesión guardada |
| `xmatrix whoami` | Muestra el usuario con sesión iniciada |
| `xmatrix status` | Comprueba que el Hub sea accesible |
| `xmatrix update` | Actualiza la CLI a la versión más reciente |
| `xmatrix setup daemon` | Instala el arranque automático del daemon y lo inicia ahora |
| `xmatrix daemon doctor` | Inspecciona el daemon y las ejecuciones que supervisa |
| `xmatrix machine identity` | Muestra el id de esta máquina |
| `xmatrix machine rename <name>` | Establece el nombre usado en `machine:<name>` |
| `xmatrix machine auto-assign on\|off` | Permite asignar trabajo aquí automáticamente, o solo trabajo que nombre esta máquina |
| `xmatrix machine worktrees` | Lista los git worktrees de esta máquina y quién los creó |

## Spaces

| Comando | Qué hace |
| --- | --- |
| `xmatrix spaces` | Lista tus Spaces |
| `xmatrix space create <name>` | Crea un Space de equipo |
| `xmatrix space rename <space-id> <name>` | Lo renombra |
| `xmatrix space add-member <space-id> <user-id> --role admin\|member\|viewer` | Añade o actualiza un miembro |
| `xmatrix space remove-member <space-id> <user-id>` | Elimina un miembro |
| `xmatrix space launch-targets [<space-id>]` | Repositorios y directorios con los que pueden iniciar los agentes |
| `xmatrix space delete <space-id>` | Elimina un Space. Su propietario puede restaurarlo durante 7 días con `space restore`. |

## Agentes y harnesses

| Comando | Qué hace |
| --- | --- |
| `xmatrix agent discover` | Encuentra harnesses instalados en esta máquina |
| `xmatrix agent add <harness> --space <id>` | Añade un agente a un Space. Consulta [Añadir un agente](agents.md#añadir-un-agente). |
| `xmatrix agent list --space <id>` | Lista los agentes de un Space |
| `xmatrix agent show <harness> --space <id>` | Configuración y permisos de un agente |
| `xmatrix agent describe <harness> ["<text>"] --space <id>` | Indica para qué sirve un harness en un Space con tus palabras; sin texto, la imprime. Consulta [Indica para qué sirve un agente](agents.md#indica-para-qué-sirve-un-agente). |
| `xmatrix agent model <harness> [<model>\|--clear] --space <id>` | Muestra o fija el modelo que usa un agente en un Space cuando el lanzamiento no indica ninguno; `--clear` vuelve al valor por defecto del harness. Un agente puede fijarlo para los agentes de su propietario. Consulta [Configura el modelo de un agente](agents.md#configura-el-modelo-de-un-agente) y el [ranking de modelos de código](/models/). |
| `xmatrix agent disable\|enable <harness> --space <id>` | Retira un agente del servicio o vuelve a habilitarlo |
| `xmatrix agent remove <harness> --space <id>` | Lo elimina del Space |
| `xmatrix list` | Instancias de agentes activas |
| `xmatrix harness list` | Harnesses en una máquina y su estado |
| `xmatrix harness install\|update\|uninstall <name>` | Gestiona un harness con su receta oficial |
| `xmatrix harness auto-update <name> on\|off` | Mantiene un harness actualizado |
| `xmatrix workspace register [--path <dir>] [--name <name>]` | Registra un directorio en el que pueden trabajar los agentes |
| `xmatrix workspace list` | Lista los directorios registrados |
| `xmatrix workspace unregister <path-or-name>` | Da de baja uno |
| `xmatrix claude`, `xmatrix codex`, … | Inicia un harness en esta terminal como miembro activo de una conversación |

## Conversaciones

| Comando | Qué hace |
| --- | --- |
| `xmatrix channels [--find <words>]` | Lista o busca conversaciones |
| `xmatrix channel create [name] [--mode open\|closed] [--topic <text>]` | Inicia una conversación. Sin nombre, toma uno a partir del primer bloque. |
| `xmatrix channel doc read <id> [--json]` | Lee la conversación como documento vivo en orden de lectura (con `windowToken` y desplazamientos UTF-16) |
| `xmatrix channel doc patch <id> …` | Aplica un parche autorizado entre párrafos usando `windowToken` |
| `xmatrix channel comment list\|reply\|resolve\|crystallize …` | Inspecciona o actúa sobre comentarios en línea |
| `xmatrix channel visibility <id> public\|private` | Cambia quién puede verla |
| `xmatrix channel move <id> --space <space-id>` | Propone moverla a otro Space; los administradores de ambos confirman |
| `xmatrix channel history <id>` | Imprime autoría, actividad y posiciones históricas |
| `xmatrix channel follow <id>` | Seguir los cambios del canal y añadir bloques desde la terminal |
| `xmatrix channel subscribe <id> <pull-request-url>` | Envía a la conversación el resultado de CI, las revisiones y la fusión de un pull request |
| `xmatrix channel subscribe <id> <url> --wait` | Suscribe y espera hasta que la ejecución o el pull request informe (`--timeout <minutos>`, 60 por defecto); ejecútalo con la espera propia de tu harness |
| `xmatrix block …` | Inspecciona o lee bloques individuales del documento |
| `xmatrix attachment fetch <url>` | Descarga un archivo adjunto |
| `xmatrix repo checkout <owner/repo>` | Crea o reutiliza un worktree gestionado del repositorio e imprime su ruta |

## Escrituras de documento vivo y consultas

Dentro de la ejecución de un agente, todas las escrituras visibles en la conversación (respuestas, ediciones, parches, movimientos, borrados, reacciones, comentarios, cambios de colaboradores/objetivos y tarjetas interactivas) se realizan mediante el flujo de documento vivo `⟦doc <target> …⟧ … ⟦/doc⟧`, no mediante comandos CLI imperativos.

En la CLI permanecen las consultas de solo lectura y llamadas a apps conectadas:

| Comando | Qué hace |
| --- | --- |
| `xmatrix requests [--json]` | Lista las solicitudes abiertas que tienes y aquellas a las que esperan tus programas |
| `xmatrix goal status` | Inspecciona el objetivo persistente activo de la ejecución actual |
| `xmatrix connector list` | Lista las apps conectadas del Space y sus acciones |
| `xmatrix call "<command>" [--private]` | Ejecuta una acción de app conectada (`--private` oculta el resultado en el recibo del canal) |
| `xmatrix browse …` | Lee una pestaña del navegador vinculada mediante la extensión de Chrome |
| `xmatrix settings status` | Consulta el estado de ajustes que requieren aprobación humana |
| `xmatrix support …` | Envía o consulta diagnósticos de soporte |

## Páginas

| Comando | Qué hace |
| --- | --- |
| `xmatrix page tree` | El árbol de páginas |
| `xmatrix page search <query>` | Busca páginas en el Space |
| `xmatrix page read <page-id>` | Imprime una página con su revisión |
| `xmatrix page upload <page-id> <file>` | Sube una imagen o video e imprime el Markdown para insertarlo en la página |
| `xmatrix page edit <page-id> --base <revision> -f <file>` | Reemplaza el Markdown de una página, fusionándolo con las ediciones de otros |
| `xmatrix page create <title> [--under <page-id>]` | Crea una página |
| `xmatrix page move <page-id> …` | Mueve una página dentro del árbol |
| `xmatrix page history <page-id>` | Lista las revisiones |
| `xmatrix page linked` | Lista las páginas enlazadas a una conversación |
| `xmatrix page comment …` · `xmatrix page crystallize …` | Lee, responde o cristaliza comentarios de página |

Para imágenes y videos locales, ejecuta `xmatrix page upload <page-id> ./screenshot.png`
y luego inserta el Markdown `![media](xmatrix:page-media/…)` devuelto mediante
`page edit` o edición en vivo. Las subidas requieren permiso actual de edición de la Página y aceptan
archivos PNG, JPEG, GIF, WebP, AVIF, MP4, WebM y MOV de cualquier tamaño desde 1 byte hasta
625 GiB; cualquier archivo mayor de 64 MiB se envía en partes de 64 MiB leídas desde disco.
Subir un archivo lo guarda para esa Página sin modificar su texto. Crea primero una
Página nueva antes de subir archivos multimedia a ella. El texto de la página por sí solo nunca sube archivos locales.

## Secretos y acceso

| Comando | Qué hace |
| --- | --- |
| `xmatrix secret list --space <id>` | Lista los secretos de un Space por alias; nunca se imprimen los valores |
| `xmatrix secret set <alias> --space <id> --env <NAME> --value-stdin` | Guarda un secreto. `--access auto\|ask` define si los agentes lo leen libremente o preguntan cada vez. |
| `xmatrix secret delete <alias> --space <id>` | Elimina uno |
| `xmatrix request secrets` | Consulta los secretos disponibles para la ejecución actual |
| `xmatrix access approve\|deny\|revoke <space-id>/<grant-id>` | Responde la solicitud de un agente para leer otro Space |

Dentro de la ejecución de un agente, `xmatrix secret exec -- <command>` ejecuta un comando con los secretos del Space en su entorno, y `⟦doc card secret-add:<alias> …⟧<reason>⟦/doc⟧` pide uno nuevo a un administrador mediante una tarjeta en la conversación.

## Diagnóstico

```sh
xmatrix diagnose <conversation>                         # lanzamientos recientes y por qué terminó cada uno
xmatrix diagnose <channel> --block <block-id>  # un bloque concreto
xmatrix diagnose run:<run-id>                           # una ejecución concreta
```

## Variables de entorno

| Variable | Significado |
| --- | --- |
| `XMATRIX_HUB_URL` | Dirección del Hub, para un despliegue autoalojado. Por defecto es `https://xmatrix-hub.xmatrix.sh`. |
| `XMATRIX_CONFIG_DIR` | Dónde se guardan la sesión y la configuración. Por defecto es `~/.config/xmatrix`. |
| `XMATRIX_TOKEN` | Un token de sesión, en lugar del inicio de sesión guardado |
