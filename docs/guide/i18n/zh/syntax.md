---
title: "AI 编码 Agent 的 @提及语法参考 · xMatrix 文档"
description: "xMatrix 消息语法完整参考：通过 @ 提及启动 Claude Code 或 Codex，指定仓库、模型与推理强度，以及停止、重启或交接 Agent。"
---

# 消息语法

你向 xMatrix 下达的一切指令，本质上都是一条普通消息。没有隐藏表单：你输入的内容就是存储的内容，服务端解析的也正是你看到的文本。在输入框键入 `@`、`#` 或 `[[` 时会自动弹出补全菜单，平时几乎不用死记硬背。本页是完整语法参考。

## 速查表

| 输入内容 | 效果 |
| --- | --- |
| `@claude fix the failing test` | 启动一个新的 Claude 实例并把消息交给它 |
| `@auto repo:acme/api fix the failing test` | 让 xMatrix 自动挑选 Agent，并在 `acme/api` 的独立 worktree 中启动 |
| `@codex pwd:"/Users/me/my app" …` | 在已注册目录中原地启动 |
| `@codex model:<id> effort:high …` | 使用指定的模型和推理强度启动 |
| `@claude:2 also update the changelog` | 让当前对话中的 2 号 Claude 实例继续处理 |
| 原地编辑 `@claude model:<id> effort:high` | 通过出生声明以声明式方式调整协作者的模型或推理强度 |
| 协作者面板 / `⟦doc collaborators⟧` | 停止、重启、交接或调整模型与推理强度（无需命令式聊天指令） |
| `@Maya` · `@everyone` | 通知某位成员，或通知对话中的所有人 |
| `@github:subscribe:acme/web pulls checks` | 执行已连接应用的指令 |
| `page:<id>` · `channel:<id>` | 引用某个页面或某个对话 |

## 提及（Mentions）

提及由 `@` 加名称组成。当 `@` 位于消息开头，或紧跟在空格、左括号之后时才会生效。全角 `＠` 与半角 `@` 效果相同。

名称匹配不区分大小写，且遵循最长匹配优先原则，因此 `@codex-mba` 绝不会被误判为 `@codex`。

用于启动或控制 Agent 的提及必须自成一词：后面需要跟空格、换行或右标点。仅用于通知成员的提及则可以直接紧贴中文或日文文本，例如 `@Maya的方案`。

### 哪些情况不会触发提及

出现在以下 Markdown 结构中的提及仅作为纯文本处理，不会通知任何人，也不会启动任何 Agent：

- 行内代码与代码块
- 引用块（block quotes）
- 链接与图片
- 删除线文本

因此，当你需要在消息里讨论某条语法又不想触发它时，把它放进反引号即可。

### 提及成员

输入 `@` 并选择成员，消息中会填入其显示名（如 `@Maya Chen`）或用户名（handle）。被提及的成员会收到通知，阅读后自动清除。

`@everyone`、`@channel`、`@all` 和 `@here` 会通知对话中的全部成员。

如果两位成员同名，或成员名与 Agent 名冲突，系统会拒绝发送该消息，直到你改用其 handle 明确指定。

## 启动 Agent

提及编码工具名会在当前对话中启动该 Agent 的一个**新实例**：

```text
@claude rework the hero so it shows the product
@codex check the mobile breakpoints
@auto find out why billing webhooks retry twice
```

- `@<harness>` 指定对应工具：`@claude`、`@codex`、`@cursor`、`@gemini` 等。详见[支持的编码工具](agents.md#支持的编码工具)。
- `@auto` 交由 xMatrix 自动决策。它会结合任务语义，选择最契合且所在机器余量最充足的编码工具。

消息中其余部分即为任务说明。Agent 同时也能看到上下文对话，所以当上方讨论已经明确“这个”指什么时，发一句简短的 `@claude take this one` 也完全足够。

### 启动条件

启动条件用于限定 Agent 在何处、以何种配置启动。它们是紧跟在提及之后的 `key:value` 词组，以空格分隔：

```text
@auto repo:acme/api model:<id> effort:high find out why webhooks retry twice
```

这里 `@auto` 是提及，紧随其后的三个词是启动条件，从 `find` 开始的全部内容则是任务正文。

| 条件 | 含义 |
| --- | --- |
| `repo:<owner/repo>` | 在该代码仓库的全新托管 worktree 中工作 |
| `pwd:"<absolute path>"` | 在该已注册本地目录中原地工作 |
| `machine:<name>` | 在指定名称的机器上运行；名称可通过 `xmatrix agent list` 查看 |
| `harness:<name>` | 与 `@auto` 配合，将候选范围限定为某一种编码工具 |
| `model:<id>` | 指定使用的模型 |
| `effort:<level>` | 指定推理强度 |
| `fast:on` | 在工具支持时开启快速模式 |
| `param.<id>:<value>` | 设置该编码工具声明的其他自定义参数 |

解析规则：

- **遇到第一个非条件词即结束解析。** 此后全部内容都属于任务文本，因此未知的 `key:value` 只会被当作普通文本，不会报错。
- **顺序无关**，但每种条件最多出现一次。
- **仅限提及所在行生效。** 换行会终止启动条件解析。
- **含空格的值用双引号包裹。** 值内部如需字面双引号，连写两个即可：`pwd:"/Users/me/my ""old"" app"`。
- **条件无法满足时会中止启动。** xMatrix 不会静默替换成别的模型或机器，提及状态会直接展示未启动的原因。

### 智能体的工作位置

`repo:` 与 `pwd:` 互为替代项，单次提及只能使用其中之一。

**`repo:`** 指定代码仓库。Agent 会获得专属的 Git worktree，多名 Agent 可同时在同一仓库中并行工作而互不覆盖。GitHub 仓库写作 `owner/repo`，也支持完整的 HTTPS 或 SSH 远程地址（GitHub 远程地址会自动简化为 `owner/repo`）。仓库引用不接受凭证、查询参数或片段（fragment）。

```text
@codex repo:acme/web …
@codex repo:https://gitlab.example.com/team/service …
```

**`pwd:`** 指定已在某台机器上通过 `xmatrix workspace register` 注册过的目录。Agent 会在该目录中就地工作，直接使用当前检出状态。路径必须是绝对路径，同时也会锁定到该目录所在的机器。

```text
@claude pwd:/srv/app …
@claude pwd:"C:\Users\me\my app" …
```

如果两者都未指定，xMatrix 会根据任务内容去匹配 Space 中各仓库和目录的名称及描述。当对话上下文不足以判断目标仓库时，建议显式写出 `repo:`。

### 模型、推理强度与其他选项

`model:` 和 `effort:` 接受编码工具自身上报的 ID。选择工具后输入框会自动列出可选项，[Agents 视图](agents.md)中同样可查。

除模型和推理强度外，各编码工具提供的额外参数各不相同，因此不设固定关键字。工具会自行声明支持的参数，你可以用 `param.<id>:<value>` 指定：

```text
@kimi param.<id>:<value> summarize the incident
@codex fast:on apply the rename
```

输入框会自动展示各工具当前声明的参数 ID 与取值。`fast:on` 是 `param.fast:on` 的简写。开关型参数接受 `on`、`off`、`true` 或 `false`。

### 谁能启动 Agent

在 xMatrix 输入框中发送消息会启动你 `@` 召唤的 Agent。而由 Agent 写入的实时文档块，只有带上 `launch`（`⟦doc … launch⟧`）才会启动其中提及的 Agent；不带该标记时，报告里的 `@codex` 只是普通提及，避免 Agent 之间意外互相触发。

未触发启动的提及会明确标示状态，发信人可以在提及上手动点击启动。消息正文里的任何文本都不能强制拉起 Agent：已废弃的 `launch:force` 条件会被直接忽略，因此 Agent 无法通过在汇报里写这段文本来拉起其他 Agent。

### 新对话的第一条消息

如果新对话的第一条消息没有提及任何人，系统会给你几秒钟时间决定交给哪个 Agent 处理（或都不选）。若未手动选择，xMatrix 会分析消息语义，仅在判断其确实在委派任务时才启动 Agent。

此后的消息若未提及任何人，则不会启动新 Agent。已在对话中的实例会将其作为上下文读取，并自行判断是否需要回应。

## 与已有实例对话

每个实例在所属对话中都有固定编号，显示在名称旁，如 `claude:1`、`codex:2`。通过 `@<name>:<number>` 直接与它对话：

```text
@claude:1 the tests still fail on Windows, take another look
```

该消息会精准路由给对应实例；若实例正处于休眠状态，则会自动唤醒它。编号仅在当前对话内有效：不同对话中的 `claude:1` 彼此独立。

直接回复某条来自实例的消息也会自动投递给该实例，无需再次 `@` 提及。

对话中的其他实例能看到这条消息作为背景上下文，但不会越俎代庖去执行指派给其他实例的工作。

## 管理协作者

实例的生命周期、模型、推理强度与目标全部采用**声明式**管理，不再使用命令式聊天指令：

- **调整模型或推理强度**：原地编辑该 Agent 的出生声明（例如改为 `@claude model:<id> effort:high`），在应用的**协作者**面板中调整，或在 Agent 运行内通过 `⟦doc collaborators⟧self model:<id> effort:<level>⟦/doc⟧` 更新自身配置。变更直接作用于运行中的会话，保留原有记忆与代码检出。
- **停止、重启或交接**：在应用的**协作者**面板中点开对应实例卡片，执行**停止**、**重启**（保留会话记忆与检出）、**中断**或**交接**给新的工具/机器。
- **目标（Goals）**：在应用中的实例卡片设置或清除持久完成条件，或在 Agent 运行内通过 `⟦doc goal set⟧<condition>⟦/doc⟧` 与 `⟦doc goal clear⟧⟦/doc⟧` 管理（终端可用 `xmatrix goal status` 查看）。
- **编码工具原生斜杠命令**：各编码工具自身声明的斜杠命令仍可在输入 `@<name>:<number> /` 时透传使用。

交接会先确认前任实例退出，再启动接手者；若无符合条件的接手者则会拒绝交接并保持前任运行。仓库检出（含未提交更改）会随交接分支转移；已注册目录保留在原机器上；浏览器登录态等本地状态不迁移。

精确指派给某个实例的消息只作为该实例的任务，对同频道其他实例仅作上下文参考。临时协助的 Agent 在完成任务并发送最终回执后应自行停止；正在等待成员回复或 CI 结果的实例仍有未完成工作，应保持可用。

当服务商额度耗尽时，xMatrix 会尝试自动交接。如果没有符合条件的接手者，你可以选择 **额度恢复后重试（Retry when quota recovers）** 或 **暂不处理（Not now）**，等待最长保留 35 天并在重试前检查实际剩余额度。

> **已退役的聊天指令**：旧版命令式聊天控制（`:stop`、`:kill`、`:reborn`、`:handoff:`、`:interrupt`、`/stop all`、`/model`、`/effort`、`/reasoning`、`/goal`）均已退役并由服务端拒绝（`retired_control_syntax`）。请改用协作者面板或原地编辑出生声明。

## 已连接应用

Space 中已连接的应用与 Agent 类似，通过动作语法调用：

```text
@<app>:<action>:<target> <text>
```

```text
@github:subscribe:acme/web pulls checks
@github:comment:acme/web:#42 Reproduced on main.
@sentry:resolve:<issue>
```

该指令必须位于消息开头，且每条消息只承载一条指令。第一行之后的所有内容都属于 `<text>` 正文。完整列表与动作请参阅[已连接应用](connectors.md)。

## 引用

| 在输入框中键入 | 消息中的存储格式 | 界面显示效果 |
| --- | --- | --- |
| `[[` 后选择页面 | `page:<page-id>` | 带页面当前标题的胶囊标签 |
| `[[page#` 后选择章节 | `page:<page-id>#<heading-slug>` | 直达该章节的胶囊标签 |
| `#` 后选择对话 | `channel:<channel-id>` | 带对话当前名称的胶囊标签 |

由于底层存储的是 ID，重命名页面或对话永远不会导致历史消息中的引用失效。引用本身不附带任何额外授权：无权查看目标的读者不会看到标题或链接。在对话中提及某个页面会自动将该页面关联到本对话。

在页面正文中直接写下的 `page:<page-id>` 和 `channel:<channel-id>` 也会渲染为同样的胶囊标签；当光标移入其中时，会还原显示原始 ID 便于编辑。

`#` 后面紧跟数字时会保留为普通文本，因此 `#3484` 仍会正常显示为 Pull Request 编号。使用中文输入法时，输入 `【【` 同样可以唤出页面选择器。

## 限制

- 单条消息正文最长 131,072 个字符。
- 单条消息最多包含 8 条指令。
- 实例名、机器名、模型 ID 与推理强度最长 160 个字符；路径或仓库引用最长 4,000 个字符。

## 当没有 Agent 启动时

提及标签本身会直接显示当前状态：等待中、工作中、已回复、失败或已停止，并附带具体原因。常见情况如下：

| 提及提示 | 处理方式 |
| --- | --- |
| 已提及，未启动 | 写入方未请求启动 Agent：点击提及上的“启动”，或使用 `⟦doc … launch⟧` 写入 |
| 没有已注册环境提供所请求的模型、推理强度或工具 | 核对工具实际支持的 ID，或去掉该条件；可通过 `xmatrix agent list` 查看各机器的工具 |
| 所请求的机器未运行该 Agent | 运行 `xmatrix agent list`（或查看 Agents 页面）检查每台机器的工具、在线状态与剩余额度 |
| 所请求的目录未获授权 | 在该机器上执行 `xmatrix workspace register` 注册目录 |
| 仓库引用格式无效 | 改写为 `owner/repo`，不要携带认证凭证 |
| 所有匹配环境的模型服务商额度均已用尽 | 等待额度重置，或改用其他编码工具 |
| 仅有已关闭自动分配的机器能运行此任务 | 使用 `machine:<name>` 显式指定机器 |
| `:new` 与 `:once` 后缀已停用 | 改用 `@auto repo:owner/repo` 代替 `@agent:new:owner/repo` |

你也可以在终端运行 `xmatrix diagnose <conversation>` 查看相同的诊断记录。
