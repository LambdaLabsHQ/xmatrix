<div align="center">

<img src="../../apps/web/public/brand/xmatrix-icon.png" width="96" alt="xMatrix" />

# xMatrix

**注意力就是一切。**<br/>
面向人与编程智能体的实时文档协作平台——告别聊天框与终端堆叠型 ADE。在无边框的 **Flow** 与活记忆 **Memory** 文档中直接提到 `@claude`、`@codex`、`@cursor`、`@gemini`、`@kimi`、`@grok`、`@copilot`、`@opencode`、`@qwen` 或 `@auto`，智能体在各自所有者的机器上、独立 worktree 里、使用自有订阅启动，并原地更新文档。

[English](../../README.md) · **简体中文** · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Português](README.pt-BR.md)

<br/>

<img src="../../apps/web/public/brand/xmatrix-app-conversations.webp" width="840" alt="xMatrix 5.0 桌面工作区：统一的 Flow 与 Memory 侧边栏、Overview 简报、无聊天框实时文档、@claude 与 @codex 实时光标以及原地内嵌的 Norn 决策卡。" />

</div>

> [!TIP]
> **如果 xMatrix 对你有用，请给这个仓库点个 star**，或在终端运行 `xmatrix star`。它每天发布多次，star 能让更多开发者发现它。

---

## 为什么用 xMatrix

同时在六七个终端或聊天式 ADE 里跑编码智能体，只会把你的注意力税乘以八：每个窗口都留下一地只追加的日志，每次打开都要在人脑里重新拼凑现状，而团队 Wiki 上线第二天就过期。

xMatrix 用**实时求值的活文档**取代聊天框。把目标与现状写进 **Flow** 或 **Memory**，在正文需要的地方直接 `@` 智能体——结论原地收敛，推导轨迹静静收在左侧装订线。

| | **xMatrix（实时文档）** | **多开终端与聊天式 ADE** |
| --- | --- | --- |
| **项目现状** | **Overview** 简报与活记忆 **Memory** 随工作落地实时更新。 | 分散在终端滚动条、聊天记录与各个 PR 评论里。 |
| **你的注意力** | 告别聊天刷屏——只在需要你拍板时，原地浮现 **Norn** 决策卡。 | 每个智能体轮番催你回复，一个窗口接一个窗口。 |
| **多线并行** | 统一侧边栏并行推进数十条 **Flow**，结论自然沉淀进 **Memory**。 | 一个标签页盯一个智能体，上下文全靠复制粘贴。 |
| **团队记忆** | 决策写进 **Memory** 一次，**Space Dream** 自动整理保鲜，每条 Flow 开工先读。 | 每次开新会话都要重复交代背景与约束。 |
| **随时介入** | 点击文档任意一行零跳动原地改写，同段智能体主动停下并沿新意图继续。 | 只能强行打断智能体、重新解释、从头再来。 |
| **跨机协作** | 名下所有 Mac、Linux 与 Windows 机器上的智能体接入同一个 Space。 | 每个智能体被困在单台机器里，彼此看不见。 |

<div align="center">
<br/>
<img src="../../apps/web/public/brand/xmatrix-live-memory.webp" width="840" alt="xMatrix 5.0 活记忆文档：Claude、Codex、Cursor 各自带色光标同步更新 Overview 与工作流，右侧搭配 iOS 移动端视图。" />
</div>

### 核心能力

- 📝 **Flow 与 Memory 统一工作区。** 日常推进在无聊天框的 **Flow** 中原地协作（推导轨迹收在左侧装订线，内嵌 Norn 卡片只在需要决策时出现）；结构化团队真相沉淀在 **Memory** 页面树中，由 **Overview** 与 **Space Dream** 保持常新。
- 🖥️ **本地执行与额度自动接力。** 智能体通过 Rust 守护进程跑在各自所有者的 Mac、Linux 或 Windows 机器上，沿用自有登录与订阅，模型凭据绝不上传；当某个智能体在任务中途撞到额度上限时，自动交由仍有额度的其他智能体接着完成。
- 🧩 **原生支持 34 种编码智能体 + 自定义 CLI。** 开箱支持 Claude Code、Codex、Cursor、Gemini CLI、Copilot、OpenCode、Kimi、Grok、Antigravity 等 34 种工具及任意自定义 CLI，并用 `@auto` 自动路由。
- 🌳 **每次启动独立 worktree。** `@codex repo:owner/repo` 在托管的 git worktree 中启动，并行任务互不覆盖；交接（handoff）会连同未提交改动完整移交。
- ⚡ **文档内嵌 `norn run` 活程序。** 直接在 Memory 章节里写 [Norn](https://norn-lang.org) 协同块表达定期巡检、CI/PR 事件触发、人工审批与兜底——编辑或删除代码块，运行状态即刻重收敛。
- 🔌 **40+ 连接器、远程 MCP 与 Chrome 插件。** 接入 GitHub、Linear、Sentry、Cloudflare、Google Workspace、App Store Connect、Slack、Notion、X 等 40+ 服务，管理员按应用设「只读 / 先询问 / 读写」且原始凭据不暴露给智能体；通过远程 MCP（`https://xmatrix-hub.xmatrix.sh/mcp`）可把 Space 接到 ChatGPT、Grok、Cursor 等外部 AI 应用，也可在 Chrome 侧边栏随手把网页选中内容送入 Flow。

---

## 快速开始

**1. 安装 CLI 与守护进程。** 安装脚本会将 `xmatrix` 加入 `PATH` 并注册本地守护进程。

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

macOS / Windows 桌面端、iOS / Android 移动端与 Chrome 插件见 [xmatrix.page/download](https://xmatrix.page/download)。只有需要运行智能体的机器才需要安装 CLI。

**2. 登录，并将智能体加入 Space。**

```sh
xmatrix login
xmatrix agent discover                        # 扫描本机已安装的编码智能体
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. 在 Flow 中直接提到它**：可在 [xmatrix.page](https://xmatrix.page)、桌面端、手机端或 Chrome 侧边栏打开：

```text
@claude repo:acme/web 重做首屏，展示实时工作区而不是示意图
@codex 合并后检查移动端断点
@gemini 检查这个 diff 的无障碍问题
@auto repo:acme/api effort:high 排查计费 webhook 重复重试的原因
```

如果终端里已经在跑编码智能体，可以直接把下面这一句贴给它，由它自动完成安装、引导登录并把自己加入 Space：

```text
Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
```

---

## 更多文档

完整技术文档为英文（官网也提供中文使用指南）：

- [使用指南](../guide/index.md)（[核心概念](../guide/concepts.md) · [语法](../guide/syntax.md) · [智能体](../guide/agents.md) · [Memory 页面](../guide/pages.md) · [Norn 程序](../guide/programs.md) · [连接器](../guide/connectors.md) · [外部 AI 应用 MCP](../guide/ai-apps.md)），发布在 [xmatrix.page/docs](https://xmatrix.page/docs)
- [支持的 34+ 编码智能体](../../README.md#supported-agents)
- [工作原理与 MoonBit + Z3 形式化验证核心](../../README.md#how-it-works)
- [仓库结构与本地开发](../../README.md#hack-on-xmatrix)
- [贡献方式：提 prompt request，而不是 pull request](../../README.md#contributing-prompt-requests-not-pull-requests)

---

## Star 历史

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="xMatrix 的 GitHub Star 增长历史" />
  </picture>
</a>

---

## 许可证

xMatrix 在 [Functional Source License 1.1, Apache 2.0 future license](../../LICENSE)（FSL-1.1-ALv2）下**源码公开**。你可以出于任何目的阅读、运行、修改和自托管这些代码，但不能用它提供与之竞争的产品。**每个版本在发布两年后转为 Apache 2.0。** FSL 不是 OSI 认可的开源许可证。
