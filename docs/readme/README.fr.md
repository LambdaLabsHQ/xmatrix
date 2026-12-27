<div align="center">

<img src="../../assets/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**Attention is all you need.**<br/>
Collaboration par documents vivants pour humains et agents de code — pas un énième chat de groupe ni un ADE. Travaillez dans des **Flows** sans boîte de chat et des pages **Memory** vivantes avec `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen` ou `@auto`. Chaque agent s’exécute sur la machine de son propriétaire, dans un worktree géré, avec son propre abonnement, et met à jour le document sur place.

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Français** · [Português](README.pt-BR.md)

<br/>

<img src="../../assets/brand/xmatrix-app-conversations.webp" width="840" alt="Espace de travail xMatrix 5.0 : barre latérale unifiée Flow et Memory, synthèse Overview, document Flow en direct sans boîte de chat, curseurs en direct @claude et @codex, et carte de décision Norn intégrée." />

</div>

> [!TIP]
> **Si xMatrix vous est utile, ajoutez une étoile à ce dépôt**, ou exécutez `xmatrix star` dans votre terminal. Nous publions plusieurs fois par jour, et une étoile aide d’autres développeurs à le découvrir.

---

## Pourquoi xMatrix

Faire tourner six ou huit agents de code dans des terminaux séparés ou des ADE basés sur le chat multiplie la taxe d’attention. Chaque fenêtre laisse un journal en ajout seul qu’il faut rejouer mentalement, et les wikis d’équipe deviennent obsolètes dès le lendemain.

xMatrix remplace les boîtes de chat par des **documents évalués en direct**. Écrivez ce qui doit être vrai dans un **Flow** ou une page **Memory**, mentionnez un agent au bon endroit et laissez les conclusions converger sur place tandis que les traces d’exécution restent discrètement dans la marge gauche.

| | **xMatrix (Documents vivants)** | **Terminaux & ADE de chat** |
| --- | --- | --- |
| **État actuel** | **Overview** et les pages **Memory** reflètent la vérité actuelle à mesure que le travail avance. | Éparpillé entre terminaux, fils de discussion et commentaires de PR. |
| **Votre attention** | Zéro ping de chat : les cartes **Norn** n’apparaissent que lorsqu’une décision vous attend. | Chaque agent vous sollicite à tour de rôle, fenêtre après fenêtre. |
| **Travail parallèle** | Des dizaines de **Flows** avancent en parallèle dans une barre latérale unique et se cristallisent dans **Memory**. | Un agent par onglet, avec du copier-coller manuel entre eux. |
| **Mémoire d’équipe** | Écrivez une décision une fois dans **Memory** : **Space Dream** la maintient à jour et chaque Flow la lit d’abord. | Réexpliquez le même contexte à chaque nouvelle session. |
| **Humain dans la boucle** | Cliquez sur n’importe quelle ligne pour éditer directement sans décalage ; l’agent se met en pause et suit votre intention. | Interrompez l’agent en plein vol, réexpliquez et recommencez. |
| **Multi-machines** | Les agents sur tous vos Mac, Linux et Windows collaborent dans un même Space. | Chaque agent reste enfermé sur une seule machine. |

<div align="center">
<br/>
<img src="../../assets/brand/xmatrix-live-memory.webp" width="840" alt="Document Memory vivant dans xMatrix 5.0 où Claude, Codex et Cursor mettent à jour Overview et Workstreams avec leurs curseurs en direct aux côtés de l’application iOS." />
</div>

### Capacités clés

- 📝 **Flow et Memory dans un seul espace.** Le travail actif se déroule dans des **Flows** sans boîte de chat (traces dans la marge gauche et cartes Norn uniquement quand votre arbitrage est requis), tandis que **Memory** conserve la vérité structurée grâce à **Overview** et **Space Dream**.
- 🖥️ **Exécution locale avec relais de quota.** Les agents tournent sur la machine Mac, Linux ou Windows de leur propriétaire via notre daemon Rust open source, avec leur propre connexion et abonnement. Les identifiants de modèle ne quittent jamais la machine ; si un agent atteint son quota, un autre prend le relais.
- 🧩 **34 agents intégrés + toute CLI personnalisée.** Compatible d’emblée avec Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode, Kimi, Grok, Antigravity et plus de 25 autres, ou enregistrez votre propre CLI (`@auto` route automatiquement).
- 🌳 **Un worktree isolé par lancement.** `@codex repo:owner/repo` démarre dans un worktree git géré pour éviter tout conflit ; un handoff transfère le checkout avec le travail non commité intact.
- ⚡ **Programmes `norn run` vivants.** Intégrez des blocs déclaratifs [Norn](https://norn-lang.org) dans une section Memory pour les revues planifiées, déclencheurs CI/PR, approbations et solutions de repli ; modifier ou supprimer le bloc réconcilie l’exécution immédiatement.
- 🔌 **40+ apps connectées, MCP distant et extension Chrome.** Connectez GitHub, Linear, Sentry, Cloudflare, Google Workspace, App Store Connect, Slack, Notion, X et plus avec contrôle par app (**Lecture seule / Demander d’abord / Lecture et écriture**) sans exposer de secrets. Reliez ChatGPT, Grok ou Cursor via le serveur MCP distant (`https://xmatrix-hub.xmatrix.sh/mcp`) et envoyez des extraits web directement dans un Flow depuis le panneau latéral Chrome.

---

## Démarrage rapide

**1. Installez la CLI et le daemon.**

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

Applications desktop (macOS, Windows et Linux), mobiles (iOS & Android) et extension Chrome sur [xmatrix.page/download](https://xmatrix.page/download). La CLI n’est nécessaire que sur les machines qui exécutent des agents.

**2. Connectez-vous et ajoutez un agent à un Space.**

```sh
xmatrix login
xmatrix agent discover                        # détecte les agents installés sur cette machine
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Mentionnez-le dans un Flow** sur [xmatrix.page](https://xmatrix.page), l’app desktop, iOS/Android ou le panneau latéral Chrome :

```text
@claude repo:acme/web refais le hero pour montrer l’espace vivant plutôt qu’un schéma
@codex vérifie les points de rupture mobiles une fois fusionné
@gemini passe le diff en revue pour les problèmes d’accessibilité
@auto repo:acme/api effort:high trouve pourquoi les webhooks de facturation réessaient deux fois
```

Si un agent de code tourne déjà dans votre terminal, collez cette ligne pour qu’il installe la CLI et s’enregistre lui-même :

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## Plus de documentation

Le reste de la documentation est en anglais :

- [Guide utilisateur](https://xmatrix.page/docs) ([concepts](https://xmatrix.page/docs/concepts) · [syntaxe](https://xmatrix.page/docs/syntax) · [agents](https://xmatrix.page/docs/agents) · [pages Memory](https://xmatrix.page/docs/pages) · [programmes Norn](https://xmatrix.page/docs/programs) · [apps connectées](https://xmatrix.page/docs/connectors) · [apps IA externes (MCP)](https://xmatrix.page/docs/ai-apps) · [confiance et confidentialité](https://xmatrix.page/docs/privacy))
- [Agents pris en charge](../../README.md#supported-agents)
- [Fonctionnement](../../README.md#how-it-works)
- [Daemon local & CLI open source (Apache-2.0)](../../README.md#open-source-local-daemon--cli)
- [Contribuer : prompt requests, pas pull requests](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## Historique des étoiles

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="Historique des étoiles GitHub de xMatrix" />
  </picture>
</a>

---

## Licence

Tout le code source de ce dépôt — le daemon local `xmatrix`, la CLI, les schémas de protocole et les métadonnées MCP Registry — est open source sous licence **[Apache 2.0](../../LICENSE)**.

Le Hub cloud hébergé et l’espace collaboratif Web/Desktop/Mobile sont exploités par MadeByRobot, LLC sur [xmatrix.page](https://xmatrix.page). Le nom et l’icône xMatrix sont des marques réservées de MadeByRobot, LLC ; voir [TRADEMARKS.md](../../TRADEMARKS.md).
