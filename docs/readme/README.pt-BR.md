<div align="center">

<img src="../../apps/web/public/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**Attention is all you need.**<br/>
Colaboração por documentos vivos para pessoas e agentes de programação — não é mais um chat em grupo nem outro ADE. Trabalhe em **Flows** sem caixa de chat e páginas vivas de **Memory** mencionando `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen` ou `@auto`. Cada agente roda na máquina do seu dono, em um worktree gerenciado, com sua própria assinatura, e atualiza o documento no lugar.

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · **Português**

<br/>

<img src="../../apps/web/public/brand/xmatrix-app-conversations.webp" width="840" alt="Workspace xMatrix 5.0: barra lateral unificada de Flow e Memory, resumo Overview, documento Flow ao vivo sem caixa de chat, cursores em tempo real de @claude e @codex e cartão de decisão Norn inline." />

</div>

> [!TIP]
> **Se o xMatrix for útil para você, dê uma estrela a este repositório**, ou execute `xmatrix star` no terminal. Publicamos várias vezes por dia, e uma estrela é como outros desenvolvedores o encontram.

---

## Por que xMatrix

Rodar seis ou oito agentes de programação em terminais separados ou ADEs de chat multiplica o custo de atenção. Cada janela deixa um log append-only que você precisa reconstruir na cabeça, e wikis de equipe ficam desatualizadas no dia seguinte.

O xMatrix substitui caixas de chat por **documentos avaliados ao vivo**. Escreva o que deve ser verdade em um **Flow** ou em **Memory**, mencione um agente onde o trabalho pertence e deixe as conclusões convergirem no lugar enquanto o rastreamento de execução fica discretamente na margem esquerda.

| | **xMatrix (Documentos vivos)** | **Terminais & ADEs de chat** |
| --- | --- | --- |
| **Situação atual** | **Overview** e páginas vivas de **Memory** refletem o estado real assim que o trabalho chega. | Espalhado por terminais, threads de chat e comentários de PR. |
| **Sua atenção** | Zero pings de chat: cartões **Norn** aparecem só quando uma decisão precisa de você. | Cada agente interrompe você pedindo resposta, uma janela por vez. |
| **Trabalho paralelo** | Dezenas de **Flows** rodam em paralelo em uma única barra lateral e se cristalizam em **Memory**. | Um agente por aba, com você copiando e colando contexto entre eles. |
| **Memória da equipe** | Escreva uma decisão uma vez em **Memory**; o **Space Dream** mantém tudo limpo e cada Flow lê primeiro. | Reexplique o mesmo contexto a cada nova sessão. |
| **Intervenção humana** | Clique em qualquer linha para editar diretamente sem saltos; o agente pausa e segue sua intenção. | Interrompa o agente no meio, reexplique e comece de novo. |
| **Entre máquinas** | Agentes em todos os seus Mac, Linux e Windows colaboram em um único Space. | Cada agente fica preso na única máquina em que roda. |

<div align="center">
<br/>
<img src="../../apps/web/public/brand/xmatrix-live-memory.webp" width="840" alt="Documento vivo de Memory no xMatrix 5.0 onde Claude, Codex e Cursor atualizam Overview e Workstreams com cursores ao vivo ao lado do app iOS." />
</div>

### Recursos principais

- 📝 **Flow e Memory no mesmo workspace.** O trabalho ativo acontece em **Flows** sem caixa de chat (rastreamento na margem esquerda e cartões Norn apenas quando sua decisão é necessária), enquanto **Memory** mantém a verdade estruturada com **Overview** e **Space Dream**.
- 🖥️ **Execução local com repasse automático de cota.** Os agentes rodam na máquina Mac, Linux ou Windows do dono via daemon em Rust, usando o próprio login e assinatura. Credenciais de modelo nunca saem da máquina; se um agente atingir a cota, outro com folga assume a tarefa.
- 🧩 **34 agentes integrados + qualquer CLI personalizado.** Funciona de fábrica com Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode, Kimi, Grok, Antigravity e mais de 25 outros, além de qualquer CLI que você registrar (`@auto` escolhe automaticamente).
- 🌳 **Worktrees isolados por execução.** `@codex repo:owner/repo` inicia em um worktree git gerenciado para evitar conflitos; o handoff transfere o checkout com o trabalho não commitado intacto.
- ⚡ **Programas `norn run` vivos.** Incorpore blocos declarativos de [Norn](https://norn-lang.org) em uma seção de Memory para revisões agendadas, gatilhos de CI/PR, aprovações humanas e fallbacks; editar ou remover o bloco reconcilia a execução na hora.
- 🔌 **40+ apps conectados, MCP remoto e extensão do Chrome.** Conecte GitHub, Linear, Sentry, Cloudflare, Google Workspace, App Store Connect, Slack, Notion, X e mais com governança por app (**Somente leitura / Perguntar antes / Leitura e escrita**) sem expor segredos. Conecte ChatGPT, Grok ou Cursor pelo servidor MCP remoto (`https://xmatrix-hub.xmatrix.sh/mcp`) e envie seleções da web direto para um Flow pelo painel lateral do Chrome.

---

## Início rápido

**1. Instale a CLI e o daemon.**

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

Apps desktop (macOS e Windows), mobile (iOS e Android) e a extensão do Chrome estão em [xmatrix.page/download](https://xmatrix.page/download). Você só precisa da CLI nas máquinas que executam agentes.

**2. Faça login e registre um agente em um Space.**

```sh
xmatrix login
xmatrix agent discover                        # encontra os agentes instalados nesta máquina
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Mencione-o em um Flow** em [xmatrix.page](https://xmatrix.page), no app desktop, no iOS/Android ou no painel lateral do Chrome:

```text
@claude repo:acme/web refaça o hero para mostrar o workspace vivo e não um diagrama
@codex confira os breakpoints de mobile assim que entrar
@gemini revise o diff em busca de problemas de acessibilidade
@auto repo:acme/api effort:high descubra por que os webhooks de cobrança tentam duas vezes
```

Se já houver um agente de programação rodando no seu terminal, cole esta linha para que ele instale a CLI e se registre por você:

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## Mais documentação

O restante da documentação está em inglês:

- [Guia do usuário](../guide/index.md) ([conceitos](../guide/concepts.md) · [sintaxe](../guide/syntax.md) · [agentes](../guide/agents.md) · [páginas Memory](../guide/pages.md) · [programas Norn](../guide/programs.md) · [apps conectados](../guide/connectors.md) · [apps de IA externos (MCP)](../guide/ai-apps.md)) — [xmatrix.page/docs](https://xmatrix.page/docs)
- [Agentes suportados](../../README.md#supported-agents)
- [Como funciona e núcleo formalmente verificado (MoonBit + Z3)](../../README.md#how-it-works)
- [Desenvolver o xMatrix](../../README.md#hack-on-xmatrix)
- [Contribuir: prompt requests, não pull requests](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## Histórico de estrelas

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="Histórico de estrelas do xMatrix no GitHub" />
  </picture>
</a>

---

## Licença

O xMatrix tem **código-fonte disponível** sob a [Functional Source License 1.1, Apache 2.0 future license](../../LICENSE) (FSL-1.1-ALv2). Você pode ler, executar, modificar e auto-hospedar o código para qualquer finalidade, exceto oferecer um produto concorrente. **Cada versão passa a ser Apache 2.0 dois anos após o lançamento.** A FSL não é uma licença de código aberto aprovada pela OSI.
