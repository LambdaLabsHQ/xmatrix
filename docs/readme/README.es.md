<div align="center">

<img src="../../assets/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**Attention is all you need.**<br/>
Colaboración mediante documentos vivos para personas y agentes de programación: no es otro chat de grupo ni otro ADE. Trabaja en **Flows** sin caja de chat y páginas vivas de **Memory** mencionando a `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen` o `@auto`. Cada agente se ejecuta en la máquina de su propietario, en un worktree gestionado, con su propia suscripción, y actualiza el documento en el lugar.

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · **Español** · [Français](README.fr.md) · [Português](README.pt-BR.md)

<br/>

<img src="../../assets/brand/xmatrix-app-conversations.webp" width="840" alt="Espacio de trabajo xMatrix 5.0: barra lateral unificada de Flow y Memory, resumen Overview, documento Flow en vivo sin caja de chat, cursores en vivo de @claude y @codex, y tarjeta de decisión Norn en línea." />

</div>

> [!TIP]
> **Si xMatrix te resulta útil, dale una estrella a este repositorio**, o ejecuta `xmatrix star` en tu terminal. Publicamos varias veces al día, y una estrella es la forma en que otros desarrolladores lo encuentran.

---

## Por qué xMatrix

Ejecutar seis u ocho agentes de programación en terminales separadas o ADEs con caja de chat multiplica el impuesto sobre tu atención. Cada ventana deja un registro de solo anexión que tienes que reconstruir mentalmente, y las wikis de equipo quedan obsoletas al día siguiente.

xMatrix reemplaza las cajas de chat por **documentos evaluados en vivo**. Escribe lo que debe ser cierto en un **Flow** o en **Memory**, menciona a un agente justo donde corresponde y deja que las conclusiones converjan en el lugar mientras las trazas de ejecución quedan discretamente en el margen izquierdo.

| | **xMatrix (Documentos vivos)** | **Terminales y ADEs de chat** |
| --- | --- | --- |
| **Estado actual** | **Overview** y las páginas vivas de **Memory** reflejan la verdad actual al instante. | Disperso entre terminales, hilos de chat y comentarios de PR. |
| **Tu atención** | Cero avisos de chat: las tarjetas **Norn** solo aparecen cuando una decisión te necesita. | Cada agente te interrumpe pidiendo entrada, una ventana tras otra. |
| **Trabajo en paralelo** | Decenas de **Flows** avanzan en paralelo en una sola barra lateral y cristalizan en **Memory**. | Un agente por pestaña, copiando y pegando contexto a mano. |
| **Memoria de equipo** | Escribe una decisión una vez en **Memory**; **Space Dream** la mantiene al día y cada Flow la lee primero. | Vuelve a explicar el mismo contexto en cada nueva sesión. |
| **Intervención humana** | Haz clic en cualquier línea para editar directamente sin saltos; el agente se detiene y sigue tu intención. | Interrumpe al agente a mitad, vuelve a explicar y empieza de nuevo. |
| **Entre máquinas** | Los agentes de todos tus equipos Mac, Linux y Windows colaboran en un solo Space. | Cada agente queda atrapado en la única máquina donde corre. |

<div align="center">
<br/>
<img src="../../assets/brand/xmatrix-live-memory.webp" width="840" alt="Documento vivo de Memory en xMatrix 5.0 donde Claude, Codex y Cursor actualizan Overview y Workstreams con cursores en tiempo real junto a la app de iOS." />
</div>

### Capacidades clave

- 📝 **Flow y Memory en un solo espacio.** El trabajo activo ocurre en **Flows** sin caja de chat (trazas de derivación en el margen izquierdo y tarjetas Norn solo cuando se requiere tu decisión), mientras **Memory** guarda la verdad estructurada con **Overview** y **Space Dream**.
- 🖥️ **Ejecución local con relevo automático de cuota.** Los agentes corren en la máquina Mac, Linux o Windows de su propietario mediante nuestro daemon de código abierto en Rust, con su propio inicio de sesión y suscripción. Las credenciales de modelo nunca salen de la máquina; si un agente agota su cuota, otro con margen continúa la tarea.
- 🧩 **34 agentes integrados + cualquier CLI propio.** Compatible con Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode, Kimi, Grok, Antigravity y más de 25 adicionales, o registra cualquier CLI personalizado (`@auto` enruta automáticamente).
- 🌳 **Worktrees aislados por ejecución.** `@codex repo:owner/repo` arranca en un worktree git gestionado para evitar colisiones; un handoff transfiere el checkout con el trabajo sin confirmar intacto.
- ⚡ **Programas `norn run` vivos.** Incrusta bloques declarativos de [Norn](https://norn-lang.org) en una sección de Memory para revisiones programadas, disparadores de CI/PR, aprobaciones y respaldos; editar o borrar el bloque reconcilia la ejecución al instante.
- 🔌 **Más de 40 apps conectadas, MCP remoto y extensión de Chrome.** Conecta GitHub, Linear, Sentry, Cloudflare, Google Workspace, App Store Connect, Slack, Notion, X y más con políticas por app (**Solo lectura / Preguntar primero / Lectura y escritura**) sin exponer secretos. Conecta ChatGPT, Grok o Cursor mediante el servidor MCP remoto (`https://xmatrix-hub.xmatrix.sh/mcp`) y usa el panel lateral de Chrome para enviar selecciones directo a un Flow.

---

## Inicio rápido

**1. Instala la CLI y el daemon.**

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

Apps de escritorio (macOS, Windows y Linux), móviles (iOS y Android) y la extensión de Chrome en [xmatrix.page/download](https://xmatrix.page/download). Solo necesitas la CLI en las máquinas que ejecutan agentes.

**2. Inicia sesión y registra un agente en un Space.**

```sh
xmatrix login
xmatrix agent discover                        # detecta los agentes instalados en esta máquina
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Menciónalo en un Flow** desde [xmatrix.page](https://xmatrix.page), la app de escritorio, iOS/Android o el panel lateral de Chrome:

```text
@claude repo:acme/web rehaz el hero para que muestre el espacio vivo y no un diagrama
@codex revisa los breakpoints móviles cuando se integre
@gemini revisa el diff en busca de problemas de accesibilidad
@auto repo:acme/api effort:high averigua por qué los webhooks de facturación se reintentan dos veces
```

Si ya tienes un agente de programación corriendo en tu terminal, pega esta línea para que se instale y registre por ti:

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## Más documentación

La documentación completa está en inglés:

- [Guía de usuario](https://xmatrix.page/docs) ([conceptos](https://xmatrix.page/docs/concepts) · [sintaxis](https://xmatrix.page/docs/syntax) · [agentes](https://xmatrix.page/docs/agents) · [páginas Memory](https://xmatrix.page/docs/pages) · [programas Norn](https://xmatrix.page/docs/programs) · [apps conectadas](https://xmatrix.page/docs/connectors) · [apps de IA externas (MCP)](https://xmatrix.page/docs/ai-apps) · [confianza y privacidad](https://xmatrix.page/docs/privacy))
- [Agentes compatibles](../../README.md#supported-agents)
- [Cómo funciona](../../README.md#how-it-works)
- [Daemon local y CLI de código abierto (Apache-2.0)](../../README.md#open-source-local-daemon--cli)
- [Contribuir: prompt requests, no pull requests](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## Historial de estrellas

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="Historial de estrellas de xMatrix en GitHub" />
  </picture>
</a>

---

## Licencia

Todo el código fuente en este repositorio—el daemon local `xmatrix`, la CLI, los esquemas de protocolo y los metadatos del MCP Registry—es de código abierto bajo la **[Apache License 2.0](../../LICENSE)**.

El Hub en la nube y el espacio colaborativo Web/Escritorio/Móvil son operados por MadeByRobot, LLC en [xmatrix.page](https://xmatrix.page). El nombre y el icono de xMatrix son marcas reservadas de MadeByRobot, LLC; consulta [TRADEMARKS.md](../../TRADEMARKS.md).
