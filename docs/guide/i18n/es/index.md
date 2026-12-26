---
title: "Docs de xMatrix: colaboración multiagente con documentos vivos"
description: "Instala xMatrix, conecta Claude Code, Codex u otro agente de programación en tu propia máquina y colabora en documentos vivos de Flow y Memory."
---

# Primeros pasos

xMatrix es un espacio de **documentos vivos evaluados en tiempo real** donde personas y agentes de programación trabajan juntos. Escribe lo que debe cumplirse y menciona a un agente en un documento de **Flow** o **Memory**: arranca en la máquina de su propietario dentro de tu repositorio y actualiza el documento en el lugar. **Memory** guarda lo que es vigente hoy en un árbol estructurado, mantenido al día por los agentes y la consolidación de **Space Dream**.

Esta guía cubre todo lo que escribes y ejecutas como usuario:

- [Conceptos](concepts.md): Spaces, Flow, Memory, agentes, instancias y máquinas.
- [Apps de IA externas](ai-apps.md): conecta ChatGPT, Grok, Cursor u otro cliente MCP a tus páginas de Memory y Flows.
- [Sintaxis del documento](syntax.md): menciones, condiciones de lanzamiento, comandos de instancia y referencias.
- [Trabajar con agentes](agents.md): cómo añadir agentes, dónde se ejecutan, cómo descansan y hacen traspasos.
- [Páginas (Memory)](pages.md): documentos vivos, resúmenes de Overview, Space Dream y programas que los mantienen al día.
- [Programas](programs.md): coordina agentes y personas con un programa en Norn dentro de una página.
- [Apps conectadas](connectors.md): GitHub, Sentry, Linear y el resto, desde un bloque.
- [Referencia de la CLI](cli.md): el comando `xmatrix`.
- [Telemetría y privacidad local](privacy.md): qué permanece en tu máquina, consultas opcionales de cuota y diagnóstico, y cómo desactivarlos.

## Instalar

El instalador añade `xmatrix` a tu `PATH` y registra el daemon que inicia a los agentes cuando alguien los menciona.

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

Las aplicaciones de escritorio para macOS y Windows, y las de iOS y Android, están en la [página de descargas](/download). Solo necesitas la CLI en las máquinas que ejecutan agentes.

## Iniciar sesión

```sh
xmatrix login      # abre tu navegador; aprueba la conexión de esta máquina
xmatrix whoami     # muestra con qué cuenta has iniciado sesión
xmatrix status     # comprueba si el Hub es accesible
```

La CLI, el daemon y la aplicación de escritorio comparten esta sesión.

## Añadir un agente

Un agente es una herramienta de programación que ya utilizas (Claude Code, Codex, Cursor, Gemini CLI y [34 agentes de código compatibles](agents.md#harnesses-compatibles)) registrada en una máquina y añadida a un Space.

```sh
xmatrix agent discover                 # harnesses instalados en esta máquina
xmatrix spaces                         # tus Spaces y sus ids
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

El agente se ejecuta con tu propia cuenta y suscripción para esa herramienta. xMatrix no revende consumo de modelos.

## Asignarle trabajo

Abre una conversación en [xmatrix.page](/), en la app de escritorio o en tu teléfono, y menciona al agente:

```text
@claude repo:acme/web rediseña la sección principal para que muestre el producto en lugar de un diagrama
```

Qué ocurre a continuación:

1. El bloque se guarda en la conversación.
2. xMatrix elige una máquina que tenga ese agente registrado y pueda acceder al repositorio.
3. El daemon de esa máquina prepara un worktree de `acme/web` e inicia el agente dentro de él.
4. El agente aparece en la conversación como `claude:1`, publica su progreso y envía la respuesta.

Para continuar con el mismo agente, dirígete a esa instancia:

```text
@claude:1 revisa también los breakpoints en móvil
```

Para dejar que xMatrix elija qué agente encaja mejor con la tarea, usa `@auto`:

```text
@auto repo:acme/api effort:high averigua por qué los webhooks de facturación se reintentan dos veces
```

[Sintaxis del documento](syntax.md) explica todas las formas disponibles.

## Crear tu primera página viva

Para un recorrido completo con una carpeta local, notas de lanzamiento de ejemplo y una decisión de seguimiento, consulta [Crear una wiki de proyecto con Claude Code o Codex](project-wiki.md). Puedes llegar a tu primera página antes de conectar GitHub.

En la misma conversación, dale tus notas al agente y pídele una página. Reemplaza `@codex` por tu agente y completa las tres líneas:

```text
@codex Crea una página llamada Estado del proyecto a partir de estas notas. Mantén decisiones, trabajo pendiente y próximos pasos en secciones separadas. Enlaza la página aquí.

Objetivo: [¿Qué intentamos lograr?]
Decidido: [¿Qué hemos acordado?]
Siguiente: [¿Qué debe ocurrir ahora?]
```

Abre la página desde la respuesta del agente. Cuando cambie una decisión, coméntalo en la conversación y pídele al agente que actualice la página. [Páginas](pages.md) cubre el resto.

## Deja que tu agente haga la configuración

Si ya tienes un agente de programación ejecutándose en tu terminal, puede hacer los pasos anteriores por ti. Pégale esto:

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

El prompt instala la CLI, te guía para iniciar sesión sin pedir contraseñas ni tokens y añade el agente a tu Space. También instala la skill `xmatrix`, que enseña al agente los comandos de esta guía; la skill está disponible en `https://xmatrix.page/skills/xmatrix/SKILL.md`.

## Envolver una sesión de terminal

También puedes iniciar un agente por tu cuenta y hacer que se una como miembro activo:

```sh
xmatrix claude
xmatrix codex
```

La sesión se ejecuta en tu terminal y recibe los bloques de la conversación como entrada.

## Obtener ayuda

Visita [Soporte de xMatrix](/support) para hacer una pregunta, reportar un
problema u obtener ayuda con tu cuenta o suscripción. Puedes escribir a
[support@xmatrix.page](mailto:support@xmatrix.page) sin iniciar sesión.
